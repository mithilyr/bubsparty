// Holds the party: the encrypted link, the shared state, and which tab and frame has the video.
importScripts('core.js', 'link.js', 'look.js', 'invite.js');
const C = globalThis.BubsCore;
const { Link, newCode, parseCode } = globalThis.BubsLink;

const BEAT_MS = 5000;
const GONE_MS = 16000;

let me = null;       // { id, name, code } kept on this computer
let party = null;    // { tabId, joining, room, page, chat } kept until the browser closes
let link = null;
let online = false;
let onlineAt = 0;
let heard = false;
let beatTimer = 0;
let saveTimer = 0;
const peers = new Map();   // id -> { name, seen, page, blocked, rtt }
const frames = new Map();  // port -> { frameId, area, duration, mode }
const uis = new Set();
let myBlocked = false;
let myQuiet = false;       // my movie plays without sound until I click
let closing = null;        // the hidden page is being closed
let direct = null;         // { port, up } the hidden page with the direct link
let directOpening = false;
let follower = 0;          // timer before following to the next episode
const seen = new Set();    // message ids, since each message can arrive by several routes
let last = null;           // { url, title, time, duration } where we stopped, for Resume
let callPort = null;       // the call window, if open

// ---------- storage ----------
const ready = (async () => {
  me = (await chrome.storage.local.get('me')).me ?? null;
  last = (await chrome.storage.local.get('last')).last ?? null;
  if (!me) { me = { id: crypto.randomUUID(), name: '', code: '' }; await chrome.storage.local.set({ me }); }
  if (!me.face) { const all = globalThis.BubsLook.names; me.face = all[Math.floor(Math.random() * all.length)]; await saveMe(); }
  party = (await chrome.storage.session.get('party')).party ?? null;
  if (party) await connect();
})();
const saveMe = () => chrome.storage.local.set({ me });
function saveParty() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => chrome.storage.session.set({ party }), 100);
}

// ---------- rating ----------
// Both choose in secret. The page only learns your partner's score after you gave yours.
const MOVIE = 45 * 60; // shorter things are episodes and clips, so do not ask by itself
const rateKey = () => (party?.room ? `${party.room.url}#${party.room.item}`.slice(0, 4100) : '');
function openRate(key, title = C.showTitle(party.page?.title ?? '', party.page?.url ?? '')) {
  if (party.rate?.key !== key) party.rate = { key, title: String(title).slice(0, 60), mine: 0, theirs: 0 };
  party.rate.open = true;
  saveParty(); changed();
}
const wireScore = () => (party.rate?.mine ? { key: party.rate.key, title: party.rate.title, n: party.rate.mine } : null);
function takeScore(s, name) {
  if (typeof s?.key !== 'string' || !(s.n >= 1 && s.n <= 5) || s.key.length > 4200) return;
  if (party.rate?.key !== s.key) openRate(s.key, s.title);
  if (party.rate.theirs) return;
  party.rate.theirs = Math.round(s.n);
  reveal(name); saveParty(); changed();
}
function reveal(name) {
  const { mine, theirs, title } = party.rate;
  if (!mine || !theirs) return;
  party.rate.open = true;
  note(`${title || 'This one'}: you gave it ${mine}, ${name} gave it ${theirs}`);
}

// ---------- be right back ----------
const AWAY_MS = 5 * 60000;
const left = (until) => (until ? until - Date.now() : null);
function setAway(until) {
  party.away = until; saveParty();
  send('away', { left: left(until) }); changed();
}
function takeAway(p, value, name) {
  const was = p.away;
  p.away = typeof value === 'number' && Number.isFinite(value) ? Date.now() + Math.max(-36e5, Math.min(36e5, value)) : 0;
  if (!was && p.away) note(`${name} will be right back`);
  if (was && !p.away) note(`${name} is back`);
}

// Keep the place in the movie, so both of you can go on from there another day.
function remember() {
  const r = C.settle(party?.room, Date.now()), page = party?.page;
  if (!r || !page || r.duration < C.EPISODE || !C.sameItem(r.url, page.url)) return;
  const time = Math.floor(C.expected(r, Date.now()));
  const next = time > r.duration * 0.97 ? null : { url: page.url, title: C.showTitle(page.title, page.url), time, duration: r.duration };
  if (time > r.duration * 0.97 && r.duration >= MOVIE && party.rate?.key !== rateKey()) openRate(rateKey());
  if (time < 60 || (next && last?.url === next.url && last.time === time)) return;
  last = next; chrome.storage.local.set({ last });
}

// ---------- link ----------
async function connect() {
  heard = false; peers.clear();
  link?.close();
  link = new Link({
    code: me.code,
    onMessage: receive,
    onStatus: (up) => { const was = online; online = up; if (up && !was) { onlineAt = Date.now(); beat(); } changed(); },
  });
  await link.start();
  clearInterval(beatTimer);
  beatTimer = setInterval(beat, BEAT_MS);
  chrome.alarms.create('wake', { periodInMinutes: 0.5 });
}

// Every message takes both routes. The first copy counts, so the direct link makes things
// fast and the relays make them certain.
function send(t, data = {}) {
  if (!link) return;
  const msg = { t, from: me.id, name: me.name, face: me.face, ...data, id: crypto.randomUUID() };
  if (direct?.up) direct.port.postMessage({ send: msg });
  return link.send(msg);
}

async function openDirect() {
  if (direct || directOpening || !chrome.offscreen) return;
  directOpening = true;
  try {
    await closing; // a page left over from the last party would never connect again
    if (!await chrome.offscreen.hasDocument()) {
      await chrome.offscreen.createDocument({ url: 'direct.html', reasons: ['WEB_RTC', 'USER_MEDIA'], justification: 'Direct connection to your partner for syncing and calls.' });
    }
  } catch (e) { console.warn('bubsparty: no direct link, using relays', e.message); }
  directOpening = false;
}
function closeDirect() {
  direct?.port.postMessage({ stop: true });
  direct = null;
  closing = new Promise((r) => setTimeout(r, 400)).then(() => chrome.offscreen?.closeDocument()).catch(() => {});
}
function attachDirect(port) {
  if (!party) { port.postMessage({ stop: true }); return () => {}; }
  direct = { port, up: false };
  port.onDisconnect.addListener(() => { if (direct?.port === port) direct = null; });
  return (m) => {
    if (direct?.port !== port) return;
    if (m.rtc) send('rtc', { ch: 'direct', data: m.rtc });
    else if (m.msg) receive(m.msg);
    else if ('up' in m && direct.up !== m.up) { direct.up = m.up; if (m.up) beat(); changed(); }
  };
}

function wireState() {
  const r = C.settle(party?.room, Date.now());
  if (!r) return null;
  const { at, ...rest } = r;
  return { ...rest, age: Math.max(0, Date.now() - at) };
}
const wirePage = () => party?.page && { url: party.page.url, title: party.page.title, age: Date.now() - party.page.at, video: !!activeFrame() };

function beat() {
  if (!party) return;
  remember();
  send('beat', { state: wireState(), page: wirePage(), blocked: myBlocked, inCall: !!callPort?.live, away: left(party.away), score: wireScore(), t0: Date.now() });
  const cutoff = Date.now() - GONE_MS;
  for (const [id, p] of peers) if (p.seen < cutoff) dropPeer(id);
  sendCtx(); // the start-up grace period may have ended
}

function dropPeer(id) {
  const p = peers.get(id);
  if (!p) return;
  peers.delete(id);
  note(`${p.name} left`);
  const r = party?.room;
  if (r?.hold && r.hold !== 'count' && r.by === id) setRoom({ ...r, hold: '', paused: false, at: Date.now(), rev: r.rev + 1, by: me.id }, true);
  sendCtx(); changed();
}

function receive(m) {
  if (typeof m?.id !== 'string' || seen.has(m.id)) return;
  seen.add(m.id);
  if (seen.size > 500) seen.delete(seen.values().next().value);
  if (!party || typeof m.from !== 'string' || m.from === me.id) return;
  const from = m.from.slice(0, 40);
  const name = String(m.name || 'Partner').slice(0, 24);
  if (m.t === 'bye') return dropPeer(from);

  let p = peers.get(from);
  const isNew = !p;
  if (!p) { p = { name, seen: 0, page: null, blocked: false, rtt: 0 }; peers.set(from, p); }
  p.seen = Date.now(); p.name = name; p.face = String(m.face ?? '').slice(0, 12);
  if (isNew) { note(`${name} is here`); beat(); openDirect(); if (me.gifKey) send('gifkey', { key: me.gifKey }); }

  if (m.t === 'beat') {
    heard = true;
    p.blocked = !!m.blocked;
    if (m.inCall && !p.inCall && !callPort) note(`${name} started a call`);
    p.inCall = !!m.inCall;
    takeAway(p, m.away, name);
    if (m.score) takeScore(m.score, name);
    if (typeof m.t0 === 'number') send('pong', { to: from, t0: m.t0 });
    if (m.page && C.isWebUrl(m.page.url)) {
      const title = String(m.page.title || '').slice(0, 200);
      p.page = { url: m.page.url.slice(0, 4000), title, at: Date.now() - (Number(m.page.age) || 0) - p.rtt / 2, video: m.page.video };
      // Joining goes to where my partner is now, even if the link is older than that.
      if (party.joining || (party.landing && p.page.video !== false && !C.sameItem(party.page?.url ?? '', p.page.url))) openPartnerPage(p.page.url);
      party.landing = false;
    }
    takeState(m.state, p, from);
  } else if (m.t === 'pong' && m.to === me.id && typeof m.t0 === 'number') {
    const rtt = Date.now() - m.t0;
    if (rtt >= 0 && rtt < 5000) p.rtt = p.rtt ? Math.min(rtt, p.rtt * 1.1) : rtt;
  } else if (m.t === 'state') {
    takeState(m.state, p, from);
  } else if (m.t === 'chat' && typeof m.text === 'string' && m.text.trim()) {
    addChat({ kind: 'them', name, text: m.text.slice(0, 1000), mid: cleanId(m.mid) });
  } else if (m.t === 'gif') {
    const gif = C.cleanGif(m.gif);
    if (gif) addChat({ kind: 'them', name, text: gif.title, gif, mid: cleanId(m.mid) });
  } else if (m.t === 'away') {
    takeAway(p, m.left, name);
  } else if (m.t === 'score') {
    takeScore(m.score, name);
  } else if (m.t === 'rate' && typeof m.key === 'string' && m.key.length < 4200) {
    openRate(m.key, m.title);
  } else if (m.t === 'seen') {
    party.seen = cleanId(m.mid); saveParty();
  } else if (m.t === 'typing') {
    toUi({ t: 'typing' }); return;
  } else if (m.t === 'gifkey') {
    if (!me.gifKey && !me.gifOff && goodKey(m.key)) { me.gifKey = m.key; saveMe(); }
  } else if (m.t === 'rtc' && m.data && typeof m.data === 'object') {
    if (m.ch === 'direct') direct?.port.postMessage({ rtc: m.data });
    else callPort?.port.postMessage({ partner: name, data: m.data });
    return;
  } else if (m.t === 'ready' && typeof m.item === 'string') {
    activeFrame()?.postMessage({ t: 'ready', item: m.item });
    return;
  } else if (m.t === 'react' && typeof m.emoji === 'string') {
    toUi({ t: 'react', emoji: m.emoji.slice(0, 8) });
  }
  changed();
}

const cleanId = (id) => (typeof id === 'string' ? id.slice(0, 40) : '');

function takeState(raw, p, from) {
  const s = C.cleanState(raw);
  if (!s) return;
  const { age, ...rest } = s;
  const now = Date.now();
  const next = C.settle({ ...rest, at: now - age - p.rtt / 2 }, now);
  const cur = C.settle(party.room, now);
  if (cur && cur.rev === next.rev && cur.by === next.by) {
    // Same change seen again. An earlier start time means this copy travelled faster.
    if (from === next.by && !cur.paused && next.at < cur.at - 30) setRoom({ ...cur, at: next.at });
    return;
  }
  if (!C.newer(next, cur)) return;
  if (next.by === from) {
    const what = C.describe(cur, next, Date.now());
    if (what) note(`${p.name} ${what}`, /^(jumped|paused|pressed play)/.test(what));
    maybeFollow(cur, next);
  }
  setRoom(next);
}

// Partner moved on to the next episode: go along, if I was watching the same thing on the same
// site. My own site often moves on by itself at that moment, so give it a chance first.
function maybeFollow(prev, next) {
  const here = party.page?.url;
  if (!prev || !here || !C.sameItem(prev.url, here) || C.sameItem(next.url, here)) return;
  if (!C.sameSite(next.url, here) || !C.isWebUrl(next.url) || next.duration < C.EPISODE) return;
  clearTimeout(follower);
  follower = setTimeout(() => {
    const now = party?.page?.url;
    if (now && party.room?.url === next.url && C.sameItem(prev.url, now)) openPartnerPage(next.url, false);
  }, 2500);
}

function setRoom(room, tell = false) {
  party.room = room;
  saveParty();
  sendCtx(true);
  if (tell) send('state', { state: wireState() });
}

// ---------- the video tab ----------
const activeFrame = () => {
  let best = null;
  for (const [port, f] of frames) if (f.area > 0 && (!best || f.area > frames.get(best).area)) best = port;
  return best;
};

function ctxFor(port) {
  return {
    active: port === activeFrame(),
    // Someone who joins waits longer, or their freshly loaded video would override the host's.
    mayStart: !!party.room || (heard && !party.guest) || (online && Date.now() - onlineAt > (party.guest ? 12000 : 3000)),
    partner: peers.size > 0, me: me.id, url: party.page?.url ?? '', pageAt: party.page?.at ?? 0,
  };
}
function sendCtx(force = false) {
  if (!party) return;
  for (const port of frames.keys()) port.postMessage({ t: 'ctx', ctx: ctxFor(port), room: party.room, force });
}

chrome.runtime.onConnect.addListener(async (port) => {
  const early = []; // messages that arrive while storage is still loading
  let handle = (m) => early.push(m);
  let gone = false;
  port.onMessage.addListener((m) => handle(m));
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    gone = true; uis.delete(port);
    if (frames.delete(port)) { sendCtx(); changed(); }
  });
  await ready;
  if (gone) return;
  if (port.name === 'call') { handle = attachCall(port); early.forEach((m) => handle(m)); return; }
  if (port.name === 'direct') {
    if (port.sender?.origin !== chrome.runtime.getURL('').slice(0, -1)) return;
    handle = attachDirect(port); early.forEach((m) => handle(m)); return;
  }
  if (port.name === 'cams') {
    if (!party || !fromUs(port) || port.sender.tab?.id !== party.tabId) return;
    handle = fromCams; early.forEach((m) => handle(m)); port.postMessage({ ok: true }); return;
  }
  if (!party || port.sender?.tab?.id !== party.tabId) return port.postMessage({ t: 'ctx', stop: true });
  if (port.name === 'ui') { uis.add(port); handle = (msg) => fromUi(msg, port); port.postMessage(uiState()); font().then((data) => port.postMessage({ t: 'font', data })).catch(() => {}); }
  else {
    frames.set(port, { area: 0, duration: 0, mode: '' });
    handle = (m) => fromVideo(port, m);
    port.postMessage({ t: 'ctx', ctx: ctxFor(port), room: party.room });
  }
  early.forEach((m) => handle(m));
});

function fromVideo(port, m) {
  const f = frames.get(port);
  if (!f || !party) return;
  if (m.t === 'info') { f.area = m.area; f.duration = m.duration; sendCtx(); changed(); }
  else if (m.t === 'mode') { f.mode = m.mode; changed(); }
  else if (m.t === 'quiet') { myQuiet = m.on; changed(); }
  else if (m.t === 'blocked') { myBlocked = m.on; changed(); beat(); }
  else if (m.t === 'ready') send('ready', { item: m.item });
  else if (m.t === 'full') {
    chrome.scripting.executeScript({ target: { tabId: party.tabId, frameIds: [port.sender.frameId] }, files: ['look.js', 'ui.js'] })
      .catch((e) => console.warn('bubsparty: no chat in this full screen player', e.message));
  }
  else if (m.t === 'state' && port === activeFrame()) {
    const rev = Math.max(m.state.rev, (party.room?.rev ?? -1) + 1), now = Date.now();
    const next = { ...m.state, rev, at: now, by: me.id, url: party.page?.url ?? '' };
    // Mentioned on both sides, so you both know why the movie moved, stopped or went on.
    const what = peers.size ? C.describe(C.settle(party.room, now), next, now) : '';
    if (what) note(what === 'is buffering' ? 'You are buffering' : `You ${what}`);
    setRoom(next, true);
    if (party.away && !m.state.paused) setAway(0); // you pressed play, so you are back
    changed();
  }
}

// ---------- call window ----------
const fromUs = (port) => port.sender?.origin === chrome.runtime.getURL('').slice(0, -1);
// The movie page shows the cameras now, so the call window can get out of the way. Once per call.
async function camsShown() {
  if (!callPort?.live || callPort.away || callPort.hidden) return;
  callPort.away = true;
  callPort.port.postMessage({ shown: true });
  await chrome.windows.update(callPort.port.sender.tab.windowId, { state: 'minimized' }).catch(() => {});
  const tab = party?.tabId && await chrome.tabs.get(party.tabId).catch(() => null);
  if (tab) chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
}
function attachCall(port) {
  if (!party || port.sender?.origin !== chrome.runtime.getURL('').slice(0, -1)) { port.postMessage({ stop: true }); return () => {}; }
  callPort = { port, live: false, hidden: !port.sender.tab };
  port.onDisconnect.addListener(() => { if (callPort?.port === port) { callPort = null; duck(false); beat(); changed(); } });
  port.postMessage({ partner: [...peers.values()][0]?.name, page: uis.size > 0 });
  return (m) => {
    if (callPort?.port !== port) return;
    if (m.t === 'live') { callPort.live = true; beat(); changed(); }
    else if (m.t === 'window') callWindow();
    else if (m.t === 'talking') duck(m.on);
    else if (m.t === 'rtc') send('rtc', { ch: 'call', data: m.data });
  };
}
const duck = (on) => activeFrame()?.postMessage({ t: 'duck', on: on && me.duck !== false });
function fromCams(m) {
  if (m.t === 'shown') camsShown();
  else if (m.t === 'place') toUi({ t: 'place' });
  else if (m.t === 'countdown' || m.t === 'brb') fromUi(m);
  else if (m.t === 'react' && typeof m.emoji === 'string') { fromUi(m); toUi(m); }
  else if (m.t === 'lost' && callPort?.live && callPort.hidden) {
    // This browser will not share the hidden page's cameras. Use the window from now on.
    party.windowCall = true;
    callPort.port.postMessage({ stop: true });
    setTimeout(callWindow, 500);
  }
}
async function openCall() {
  if (!party) return;
  const url = chrome.runtime.getURL('call.html');
  const [open] = await chrome.tabs.query({ url });
  if (open) { await chrome.windows.update(open.windowId, { state: 'normal', focused: true }); return; }
  if (callPort) return; // a hidden call is on already
  // The movie page shows the cameras, so without one the call needs its window.
  if (!uis.size || party.windowCall || !await hiddenCall()) await callWindow();
}
async function hiddenCall() {
  await openDirect();
  for (let i = 0; i < 30 && !direct; i++) await new Promise((r) => setTimeout(r, 100));
  if (!direct) return false;
  direct.port.postMessage({ call: true });
  return true;
}
async function callWindow() {
  const url = chrome.runtime.getURL('call.html');
  if (!party || (await chrome.tabs.query({ url })).length) return;
  await chrome.windows.create({ url, type: 'popup', width: 380, height: 360 });
}

async function inject(frameIds) {
  if (!party?.tabId) return;
  const target = { tabId: party.tabId, frameIds };
  try {
    await chrome.scripting.executeScript({ target, files: ['core.js', 'content.js'] });
    if (!frameIds.includes(0)) return;
    await chrome.scripting.executeScript({ target: { tabId: party.tabId }, files: ['look.js', 'ui.js'] });
    const { hostname } = new URL(party.page.url);
    if (/(^|\.)(netflix|disneyplus)\.com$/.test(hostname)) {
      await chrome.scripting.executeScript({ target: { tabId: party.tabId }, files: ['site.js'], world: 'MAIN' });
    }
  } catch (e) { console.warn('bubsparty: could not run in frame', frameIds, e.message); }
}

async function useTab(tab) {
  party.tabId = tab.id; party.joining = false;
  party.page = { url: tab.url || tab.pendingUrl || '', title: tab.title || '', at: Date.now() };
  saveParty();
  const all = await chrome.webNavigation.getAllFrames({ tabId: tab.id }).catch(() => null);
  for (const f of all ?? []) if (/^(https?|about|blob):/.test(f.url)) await inject([f.frameId]);
}

async function openPartnerPage(url, focus = true) {
  if (!C.isWebUrl(url)) return;
  // Going to where my partner is must not look like me choosing something newer, even if the
  // site redirects me. Otherwise we would chase each other.
  const at = party.room && C.sameItem(party.room.url, url) ? party.room.at - 1 : Date.now();
  party.going = { at, until: Date.now() + 10000 };
  party.joining = false;
  if (party.tabId) {
    try { await chrome.tabs.update(party.tabId, focus ? { url, active: true } : { url }); party.page ??= { url, title: '', at }; saveParty(); return; } catch { /* tab is gone */ }
  }
  const tab = await chrome.tabs.create({ url });
  party.tabId = tab.id;
  party.page = { url, title: '', at };
  saveParty(); beat();
  // A quick page can be ready before its tab is known here. Running twice does no harm.
  const now = await chrome.tabs.get(tab.id).catch(() => null);
  if (now?.status === 'complete') inject([0]);
}

// Opened from an invite link, in the tab where it was clicked: join right there.
async function landOn(tabId, url) {
  const open = party?.tabId && party.tabId !== tabId && C.sameItem(party.page?.url ?? '', url) && await chrome.tabs.get(party.tabId).catch(() => null);
  if (open) { // already watching this together in another tab
    await chrome.tabs.update(open.id, { active: true });
    return void chrome.tabs.update(tabId, { url: chrome.runtime.getURL('popup.html') });
  }
  if (party) await leave();
  party = { tabId, joining: !url, landing: !!url, guest: true, room: null, page: url ? { url, title: '', at: 1 } : null, going: { at: 1, until: Date.now() + 15000 }, chat: [] };
  saveParty();
  await chrome.tabs.update(tabId, { url: url || chrome.runtime.getURL('popup.html') });
  await connect();
  changed();
}
const landed = new Map(); // tab -> when, because one link is noticed more than once
async function invited(tabId, url) {
  const found = globalThis.BubsInvite.read(url), code = found && parseCode(found.code);
  if (!code || Date.now() - (landed.get(tabId) ?? 0) < 1500) return;
  landed.set(tabId, Date.now());
  const page = C.isWebUrl(found.page) ? found.page : '';
  await ready;
  // Your own partner's code joins at once. Any page can open a link, so a new code waits for your click.
  if (code === me.code && me.name) return landOn(tabId, page);
  await chrome.tabs.update(tabId, { url: `${chrome.runtime.getURL('popup.html')}#${new URLSearchParams({ pair: code, ...(page && { page }) })}` });
}
chrome.webNavigation.onBeforeNavigate.addListener((d) => { if (d.frameId === 0) invited(d.tabId, d.url).catch((e) => console.warn('bubsparty: invite', e.message)); });

chrome.webNavigation.onCommitted.addListener(async (d) => {
  await ready;
  if (d.tabId !== party?.tabId || d.frameId !== 0) return;
  const r = party.room;
  if (r?.hold && r.hold !== 'count' && r.by === me.id) setRoom({ ...r, hold: '', at: Date.now(), rev: r.rev + 1 }, true);
  myBlocked = myQuiet = false;
});
chrome.webNavigation.onDOMContentLoaded.addListener(async (d) => {
  await ready;
  if (d.tabId === party?.tabId) inject([d.frameId]);
});
chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.url && globalThis.BubsInvite.read(change.url)) return void invited(tabId, change.url).catch(() => {});
  await ready;
  if (tabId !== party?.tabId || !(change.url || change.title) || !C.isWebUrl(tab.url)) return;
  const moved = C.normUrl(tab.url) !== C.normUrl(party.page?.url ?? '');
  party.page = { url: tab.url, title: tab.title || '', at: !moved ? party.page.at : Date.now() < (party.going?.until ?? 0) ? party.going.at : Date.now() };
  saveParty(); sendCtx(); beat(); changed();
});
chrome.tabs.onRemoved.addListener(async (tabId) => { await ready; if (tabId === party?.tabId) leave(); });
chrome.alarms.onAlarm.addListener(() => {}); // waking the worker is enough, start-up reconnects

// ---------- chat and panel ----------
function addChat(line) {
  if (!party) return;
  const id = crypto.randomUUID();
  party.chat = [...party.chat, { id, at: Date.now(), ...line }].slice(-100);
  saveParty();
  return id;
}
// 'show' brings a hidden chat out for a moment. A bad connection does not repeat the same line.
function note(text, show = false) {
  const prev = party?.chat.at(-1);
  if (prev?.kind !== 'note' || prev.text !== text) addChat({ kind: 'note', text, show });
}

function status() {
  const partner = [...peers.values()][0] ?? null;
  const f = frames.get(activeFrame());
  const mine = C.normUrl(party?.page?.url ?? '');
  // Whoever has a video open is the one to go to. If both or neither do, it is whoever moved last.
  const apart = partner?.page && C.normUrl(partner.page.url) !== mine, has = partner?.page?.video;
  const elsewhere = apart && (has === undefined || has === !!f ? partner.page.at > (party?.page?.at ?? 0) + 1500 : has);
  const r = C.settle(party?.room, Date.now());
  return {
    direct: !!direct?.up, duck: me.duck !== false, dock: me.dock !== false,
    name: me.name, code: me.code, inParty: !!party, joining: !!party?.joining, online,
    face: me.face, times: me.times !== false,
    partner: partner && { name: partner.name, face: partner.face, blocked: partner.blocked, inCall: !!partner.inCall },
    inCall: !!callPort, cams: !!callPort?.live,
    goTo: elsewhere ? partner.page : null,
    hasVideo: !!f, mode: f?.mode ?? '', blocked: myBlocked, quiet: myQuiet, share: shareUrl,
    hold: r?.hold ? { kind: r.hold, mine: r.by === me.id, rev: r.rev, left: r.at + C.COUNT_MS - Date.now() } : null,
    page: party?.page ?? null, gifs: !!me.gifKey, gifTitle: gifTitle(),
    away: left(party?.away), theirAway: left(partner?.away), paused: r?.paused ?? true,
    rate: party?.rate?.open ? { title: party.rate.title, mine: party.rate.mine, chosen: !!party.rate.theirs, theirs: party.rate.mine ? party.rate.theirs : 0 } : null,
    seen: party?.seen ?? '', length: r?.duration ?? 0,
    last: last && { title: last.title || new URL(last.url).hostname, time: C.clock(last.time) },
  };
}
let fontData = null;
const font = () => (fontData ??= fetch(chrome.runtime.getURL('fonts/jakarta.woff2')).then((r) => r.arrayBuffer())
  .then((b) => btoa(Array.from(new Uint8Array(b), (c) => String.fromCharCode(c)).join(''))));
const uiState = () => ({ t: 'ui', status: status(), chat: party?.chat ?? [] });
const toUi = (m) => { for (const u of uis) u.postMessage(m); };
function changed() {
  if (party) toUi(uiState());
  callPort?.port.postMessage({ page: uis.size > 0 });
  chrome.runtime.sendMessage({ t: 'status', status: status() }).catch(() => {}); // popup, if open
  chrome.action.setBadgeText({ text: !party ? '' : peers.size ? '♥' : '…' });
  chrome.action.setBadgeBackgroundColor({ color: '#ff6b57' });
}

// ---------- GIFs (KLIPY) ----------
// One of you gets a free key. It stays on your two computers and travels only over the party's encrypted link.
const goodKey = (k) => typeof k === 'string' && /^[\w-]{16,128}$/.test(k);
async function klipy(key, q) {
  const url = new URL(`https://api.klipy.com/api/v1/${key}/gifs/${q ? 'search' : 'trending'}`);
  url.search = new URLSearchParams({ page: 1, per_page: 24, format_filter: 'webp,gif', ...(q && { q }) });
  let r;
  try { r = await fetch(url, { credentials: 'omit' }); } catch { throw Error('KLIPY can’t be reached. Check your internet connection.'); }
  if (r.status === 429) throw Error('KLIPY’s hourly limit is used up. Try again later.');
  if ([401, 403, 404].includes(r.status)) throw Object.assign(Error('KLIPY does not accept this key. Copy it again from partner.klipy.com.'), { badKey: true });
  if (!r.ok) throw Error('KLIPY has a problem right now. Try again later.');
  const pick = (file, sizes) => { for (const s of sizes) { const f = file?.[s]?.webp ?? file?.[s]?.gif; if (f?.url) return { url: f.url, w: f.width, h: f.height }; } };
  const list = (await r.json())?.data?.data;
  return (Array.isArray(list) ? list : []).map((g) => {
    const small = C.cleanGif({ ...pick(g.file, ['xs', 'sm', 'md', 'hd']), title: g.title });
    const send = C.cleanGif({ ...pick(g.file, ['sm', 'md', 'hd', 'xs']), title: g.title });
    return small && send && { small, send };
  }).filter(Boolean);
}
async function findGifs(m, port) {
  const answer = (data) => { try { port.postMessage({ t: 'gifs', n: m.n, ...data }); } catch { /* page is gone */ } };
  if (!me.gifKey) return answer({ error: 'nokey' });
  try { answer({ items: await klipy(me.gifKey, String(m.q ?? '').trim().slice(0, 100)) }); } catch (e) { answer({ error: e.message }); }
}
function gifTitle() {
  const auto = C.showTitle(party?.page?.title ?? '', party?.page?.url ?? '');
  return party?.gifTitle?.auto === auto ? party.gifTitle.title : auto;
}

function fromUi(m, port) {
  if (!party) return;
  if (m.t === 'chat' && m.text.trim()) {
    const text = m.text.trim().slice(0, 1000);
    send('chat', { text, mid: addChat({ kind: 'me', name: me.name, text }) }); changed();
  } else if (m.t === 'react') send('react', { emoji: m.emoji });
  else if (m.t === 'typing') send('typing');
  else if (m.t === 'brb') { if (!party.away) { activeFrame()?.postMessage({ t: 'pause' }); setAway(Date.now() + AWAY_MS); } }
  else if (m.t === 'later') { if (party.away) setAway(Math.max(Date.now(), party.away) + AWAY_MS); }
  else if (m.t === 'back') {
    if (!party.away) return;
    setAway(0);
    if (![...peers.values()].some((p) => p.away)) activeFrame()?.postMessage({ t: 'countdown' });
  }
  else if (m.t === 'score') {
    if (!party.rate || party.rate.mine || !(m.n >= 1 && m.n <= 5)) return;
    party.rate.mine = m.n; send('score', { score: wireScore() });
    reveal([...peers.values()][0]?.name ?? 'your partner'); saveParty(); changed();
  }
  else if (m.t === 'rated') { if (party.rate) { party.rate.open = false; saveParty(); changed(); } }
  else if (m.t === 'invite') commands.settings({ at: 'invite' });
  else if (m.t === 'seen' && m.mid !== party.told) { party.told = m.mid; saveParty(); send('seen', { mid: m.mid }); }
  else if (m.t === 'jump' && m.time >= 0) activeFrame()?.postMessage({ t: 'jump', time: m.time });
  else if (m.t === 'gifs' && port) findGifs(m, port);
  else if (m.t === 'gif') {
    const gif = C.cleanGif(m.gif);
    if (gif) { send('gif', { gif, mid: addChat({ kind: 'me', name: me.name, text: gif.title, gif }) }); changed(); }
  } else if (m.t === 'gifTitle') {
    party.gifTitle = { auto: C.showTitle(party.page?.title ?? '', party.page?.url ?? ''), title: String(m.title).trim().slice(0, 60) };
    saveParty(); changed();
  }
  else if (m.t === 'go') { const p = [...peers.values()][0]; if (p?.page) openPartnerPage(p.page.url); }
  else if (m.t === 'dock') commands.set({ key: 'dock', value: m.on });
  else if (m.t === 'settings') commands.settings({ at: m.at });
  else if (m.t === 'call') openCall();
  else if (m.t === 'countdown') activeFrame()?.postMessage({ t: 'countdown' });
}

// ---------- popup ----------
// The page an invite leads to: the one we are watching, or else the one in front of you.
let shareUrl = '';
async function findShare() {
  let tab = null;
  if (!party) {
    const w = await chrome.windows.getLastFocused({ populate: true, windowTypes: ['normal'] }).catch(() => null);
    tab = w?.tabs?.find((t) => t.active) ?? null;
  }
  const url = party ? party.page?.url : tab?.url;
  shareUrl = C.isWebUrl(url) && !/^https:\/\/github\.com\/mithilyr\/bubsparty/.test(url) ? url : '';
  return tab;
}
async function begin(tab, room = null) {
  if (party) await leave();
  party = { tabId: null, joining: !tab, guest: !tab, room, page: null, chat: [] };
  if (tab) await useTab(tab);
  saveParty();
  await connect();
  changed();
}

async function leave() {
  if (!party) return;
  const r = party.room;
  if (r?.hold && r.by === me.id) setRoom({ ...r, hold: '', at: Date.now(), rev: r.rev + 1 }, true);
  const old = link;
  link = null; online = false; myBlocked = myQuiet = false;
  clearInterval(beatTimer); clearTimeout(follower);
  duck(false);
  chrome.alarms.clear('wake');
  for (const p of [...frames.keys(), ...uis]) p.postMessage({ t: 'ctx', stop: true });
  callPort?.port.postMessage({ stop: true }); callPort = null;
  frames.clear(); uis.clear(); peers.clear();
  party = null;
  closeDirect();
  clearTimeout(saveTimer);
  await chrome.storage.session.remove('party');
  changed();
  await old?.send({ t: 'bye', from: me.id, name: me.name, id: crypto.randomUUID() }).catch(() => {});
  setTimeout(() => old?.close(), 500);
}

const commands = {
  async status() { await findShare(); },
  async share() {
    const tab = await findShare(), share = shareUrl;
    if (!party && share && tab) await begin(tab);
    return { share };
  },
  async name({ name }) { me.name = String(name).trim().slice(0, 24); await saveMe(); },
  async create() { if (!me.code) { me.code = newCode(); await saveMe(); } },
  async pair({ code }) {
    const good = parseCode(code);
    if (!good) return { error: 'That code is not complete. Copy the whole thing and paste it again.' };
    me.code = good; await saveMe();
  },
  async unpair() { await leave(); me.code = ''; await saveMe(); last = null; await chrome.storage.local.remove('last'); },
  async start() {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || !C.isWebUrl(tab.url)) return { error: 'Open the show or movie in this tab first, then press Start.' };
    await begin(tab);
  },
  async resume() {
    if (!last || !C.isWebUrl(last.url)) return { error: 'There is nothing to go on with yet.' };
    const { url, time, duration } = last;
    const [open] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const tab = open?.url && C.sameItem(open.url, url) ? open : await chrome.tabs.create({ url });
    // Start paused at that place. The low revision lets a party that is already running win.
    await begin(tab, { paused: true, hold: '', time, rate: 1, duration, item: 0, rev: -1, by: me.id, url, at: Date.now() + 1000 });
  },
  // From a bubsparty tab the movie opens in that same tab, so no stray page stays behind.
  async join({ page }, tab) {
    if (tab) await landOn(tab.id, C.isWebUrl(page) ? page : '');
    else await begin(null);
  },
  async gifkey({ key }) {
    key = String(key).trim();
    if (!key) { me.gifKey = ''; me.gifOff = true; await saveMe(); changed(); return; }
    if (!goodKey(key)) return { error: 'That key is not complete. Copy the whole key from partner.klipy.com.' };
    try { await klipy(key, ''); } catch (e) { if (e.badKey) return { error: e.message }; }
    me.gifKey = key; me.gifOff = false; await saveMe();
    send('gifkey', { key }); changed();
  },
  async set({ key, value }) {
    if (key === 'face') { if (globalThis.BubsLook.names.includes(value)) me.face = value; }
    else if (['times', 'dock', 'duck'].includes(key)) me[key] = !!value;
    await saveMe();
    if (key === 'duck' && !value) duck(false);
    if (key === 'face') beat(); // your partner sees the new picture at once
    changed();
  },
  async settings({ at } = {}) { // a small window, so the movie stays where it is
    const url = chrome.runtime.getURL('settings.html');
    const [open] = await chrome.tabs.query({ url: url + '*' });
    const to = url + (['guide', 'gifs', 'invite'].includes(at) ? '#' + at : '');
    if (open) { await chrome.tabs.update(open.id, { url: to, active: true }); await chrome.windows.update(open.windowId, { focused: true }); }
    else await chrome.windows.create({ url: to, type: 'popup', width: 470, height: 720 });
  },
  async rate() {
    if (!party?.room) return { error: 'Open the movie first.' };
    openRate(rateKey()); send('rate', { key: party.rate.key, title: party.rate.title });
  },
  async call() { await openCall(); },
  async leave() { await leave(); },
};
// Keyboard shortcuts. The keys can be changed on the browser's own shortcuts page.
chrome.commands?.onCommand.addListener(async (name) => {
  await ready;
  if (!party) return;
  if (name === 'mic') { if (callPort?.live) callPort.port.postMessage({ toggle: 'audio' }); }
  else toUi({ t: 'key', name });
});
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.tab && !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  if (!Object.hasOwn(commands, m?.cmd ?? '')) return;
  ready.then(() => commands[m.cmd](m, sender.tab)).then(
    (r) => reply({ ...r, status: status() }),
    (e) => { console.error(e); reply({ error: 'Something failed: ' + e.message, status: status() }); },
  );
  return true;
});
