// Holds the party: the encrypted link, the shared state, and which tab and frame has the video.
importScripts('core.js', 'link.js');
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
let direct = null;         // { port, up } the hidden page with the direct link
let directOpening = false;
let follower = 0;          // timer before following to the next episode
const seen = new Set();    // message ids, since each message can arrive by several routes
let callPort = null;       // the call window, if open

// ---------- storage ----------
const ready = (async () => {
  me = (await chrome.storage.local.get('me')).me ?? null;
  if (!me) { me = { id: crypto.randomUUID(), name: '', code: '' }; await chrome.storage.local.set({ me }); }
  party = (await chrome.storage.session.get('party')).party ?? null;
  if (party) await connect();
})();
const saveMe = () => chrome.storage.local.set({ me });
function saveParty() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => chrome.storage.session.set({ party }), 100);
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
  const msg = { t, from: me.id, name: me.name, ...data, id: crypto.randomUUID() };
  if (direct?.up) direct.port.postMessage({ send: msg });
  return link.send(msg);
}

async function openDirect() {
  if (direct || directOpening || !chrome.offscreen) return;
  directOpening = true;
  try {
    if (!await chrome.offscreen.hasDocument()) {
      await chrome.offscreen.createDocument({ url: 'direct.html', reasons: ['WEB_RTC'], justification: 'Direct connection to your partner for faster syncing.' });
    }
  } catch (e) { console.warn('bubsparty: no direct link, using relays', e.message); }
  directOpening = false;
}
function closeDirect() {
  direct?.port.postMessage({ stop: true });
  direct = null;
  setTimeout(() => { if (!party) chrome.offscreen?.closeDocument().catch(() => {}); }, 400);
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
const wirePage = () => party?.page && { url: party.page.url, title: party.page.title, age: Date.now() - party.page.at };

function beat() {
  if (!party) return;
  send('beat', { state: wireState(), page: wirePage(), blocked: myBlocked, inCall: !!callPort?.live, t0: Date.now() });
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
  p.seen = Date.now(); p.name = name;
  if (isNew) { note(`${name} is here`); beat(); openDirect(); }

  if (m.t === 'beat') {
    heard = true;
    p.blocked = !!m.blocked;
    if (m.inCall && !p.inCall && !callPort) note(`${name} started a call`);
    p.inCall = !!m.inCall;
    if (typeof m.t0 === 'number') send('pong', { to: from, t0: m.t0 });
    if (m.page && C.isWebUrl(m.page.url)) {
      const title = String(m.page.title || '').slice(0, 200);
      p.page = { url: m.page.url.slice(0, 4000), title, at: Date.now() - (Number(m.page.age) || 0) - p.rtt / 2 };
      if (party.joining) openPartnerPage(p.page.url);
    }
    takeState(m.state, p, from);
  } else if (m.t === 'pong' && m.to === me.id && typeof m.t0 === 'number') {
    const rtt = Date.now() - m.t0;
    if (rtt >= 0 && rtt < 5000) p.rtt = p.rtt ? Math.min(rtt, p.rtt * 1.1) : rtt;
  } else if (m.t === 'state') {
    takeState(m.state, p, from);
  } else if (m.t === 'chat' && typeof m.text === 'string' && m.text.trim()) {
    addChat({ kind: 'them', name, text: m.text.slice(0, 1000) });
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
    if (what) note(`${p.name} ${what}`);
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
  if (!party || port.sender?.tab?.id !== party.tabId) return port.postMessage({ t: 'ctx', stop: true });
  if (port.name === 'ui') { uis.add(port); handle = fromUi; port.postMessage(uiState()); font().then((data) => port.postMessage({ t: 'font', data })).catch(() => {}); }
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
  else if (m.t === 'blocked') { myBlocked = m.on; changed(); beat(); }
  else if (m.t === 'ready') send('ready', { item: m.item });
  else if (m.t === 'state' && port === activeFrame()) {
    const rev = Math.max(m.state.rev, (party.room?.rev ?? -1) + 1);
    setRoom({ ...m.state, rev, at: Date.now(), by: me.id, url: party.page?.url ?? '' }, true);
    changed();
  }
}

// ---------- call window ----------
function attachCall(port) {
  if (!party || port.sender?.origin !== chrome.runtime.getURL('').slice(0, -1)) { port.postMessage({ stop: true }); return () => {}; }
  callPort = { port, live: false };
  port.onDisconnect.addListener(() => { if (callPort?.port === port) { callPort = null; duck(false); beat(); changed(); } });
  port.postMessage({ partner: [...peers.values()][0]?.name });
  return (m) => {
    if (callPort?.port !== port) return;
    if (m.t === 'live') { callPort.live = true; beat(); changed(); }
    else if (m.t === 'talking') duck(m.on);
    else if (m.t === 'rtc') send('rtc', { ch: 'call', data: m.data });
  };
}
const duck = (on) => activeFrame()?.postMessage({ t: 'duck', on: on && me.duck !== false });
async function openCall() {
  if (!party) return;
  const url = chrome.runtime.getURL('call.html');
  const [open] = await chrome.tabs.query({ url });
  if (open) { await chrome.windows.update(open.windowId, { focused: true }); return; }
  await chrome.windows.create({ url, type: 'popup', width: 380, height: 360 });
}

async function inject(frameIds) {
  if (!party?.tabId) return;
  const target = { tabId: party.tabId, frameIds };
  try {
    await chrome.scripting.executeScript({ target, files: ['core.js', 'content.js'] });
    if (!frameIds.includes(0)) return;
    await chrome.scripting.executeScript({ target: { tabId: party.tabId }, files: ['ui.js'] });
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
  if (party.tabId) {
    try { await chrome.tabs.update(party.tabId, focus ? { url, active: true } : { url }); return; } catch { /* tab is gone */ }
  }
  party.joining = false;
  const tab = await chrome.tabs.create({ url });
  party.tabId = tab.id;
  party.page = { url, title: '', at };
  saveParty(); beat();
}

chrome.webNavigation.onCommitted.addListener(async (d) => {
  await ready;
  if (d.tabId !== party?.tabId || d.frameId !== 0) return;
  const r = party.room;
  if (r?.hold && r.hold !== 'count' && r.by === me.id) setRoom({ ...r, hold: '', at: Date.now(), rev: r.rev + 1 }, true);
  myBlocked = false;
});
chrome.webNavigation.onDOMContentLoaded.addListener(async (d) => {
  await ready;
  if (d.tabId === party?.tabId) inject([d.frameId]);
});
chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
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
  party.chat = [...party.chat, { id: crypto.randomUUID(), ...line }].slice(-100);
  saveParty();
}
const note = (text) => addChat({ kind: 'note', text });

function status() {
  const partner = [...peers.values()][0] ?? null;
  const f = frames.get(activeFrame());
  const mine = C.normUrl(party?.page?.url ?? '');
  const elsewhere = partner?.page && C.normUrl(partner.page.url) !== mine && partner.page.at > (party?.page?.at ?? 0) + 1500;
  const r = C.settle(party?.room, Date.now());
  return {
    direct: !!direct?.up, duck: me.duck !== false, dock: me.dock !== false,
    name: me.name, code: me.code, inParty: !!party, joining: !!party?.joining, online,
    partner: partner && { name: partner.name, blocked: partner.blocked, inCall: !!partner.inCall },
    inCall: !!callPort,
    goTo: elsewhere ? partner.page : null,
    hasVideo: !!f, mode: f?.mode ?? '', blocked: myBlocked,
    hold: r?.hold ? { kind: r.hold, mine: r.by === me.id, rev: r.rev, left: r.at + C.COUNT_MS - Date.now() } : null,
    page: party?.page ?? null,
  };
}
let fontData = null;
const font = () => (fontData ??= fetch(chrome.runtime.getURL('fonts/jakarta.woff2')).then((r) => r.arrayBuffer())
  .then((b) => btoa(Array.from(new Uint8Array(b), (c) => String.fromCharCode(c)).join(''))));
const uiState = () => ({ t: 'ui', status: status(), chat: party?.chat ?? [] });
const toUi = (m) => { for (const u of uis) u.postMessage(m); };
function changed() {
  if (party) toUi(uiState());
  chrome.runtime.sendMessage({ t: 'status', status: status() }).catch(() => {}); // popup, if open
  chrome.action.setBadgeText({ text: !party ? '' : peers.size ? '♥' : '…' });
  chrome.action.setBadgeBackgroundColor({ color: '#ff6b57' });
}

function fromUi(m) {
  if (!party) return;
  if (m.t === 'chat' && m.text.trim()) {
    const text = m.text.trim().slice(0, 1000);
    addChat({ kind: 'me', name: me.name, text }); send('chat', { text }); changed();
  } else if (m.t === 'react') send('react', { emoji: m.emoji });
  else if (m.t === 'go') { const p = [...peers.values()][0]; if (p?.page) openPartnerPage(p.page.url); }
  else if (m.t === 'dock') { me.dock = !!m.on; saveMe(); changed(); }
  else if (m.t === 'call') openCall();
  else if (m.t === 'countdown') activeFrame()?.postMessage({ t: 'countdown' });
}

// ---------- popup ----------
async function begin(tab) {
  if (party) await leave();
  party = { tabId: null, joining: !tab, guest: !tab, room: null, page: null, chat: [] };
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
  link = null; online = false; myBlocked = false;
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
  async status() {},
  async name({ name }) { me.name = String(name).trim().slice(0, 24); await saveMe(); },
  async create() { if (!me.code) { me.code = newCode(); await saveMe(); } },
  async pair({ code }) {
    const good = parseCode(code);
    if (!good) return { error: 'That code is not complete. Copy the whole thing and paste it again.' };
    me.code = good; await saveMe();
  },
  async unpair() { await leave(); me.code = ''; await saveMe(); },
  async start() {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || !C.isWebUrl(tab.url)) return { error: 'Open the show or movie in this tab first, then press Start.' };
    await begin(tab);
  },
  async join() { await begin(null); },
  async duck({ on }) { me.duck = !!on; await saveMe(); if (!on) duck(false); },
  async call() { await openCall(); },
  async leave() { await leave(); },
};
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.tab && !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  if (!Object.hasOwn(commands, m?.cmd ?? '')) return;
  ready.then(() => commands[m.cmd](m)).then(
    (r) => reply({ ...r, status: status() }),
    (e) => { console.error(e); reply({ error: 'Something failed: ' + e.message, status: status() }); },
  );
  return true;
});
