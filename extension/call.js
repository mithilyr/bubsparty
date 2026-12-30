// Camera and voice call. Media goes straight from one browser to the other (WebRTC, encrypted).
// Set-up messages travel over the party's own encrypted link.
// Runs in an extension page, so one permission covers every site and the call keeps going when
// the movie page changes. The first time that is a small window, because the browser has to ask
// for the camera somewhere. After that it is a frame in the hidden page (direct.html).
const HIDDEN = location.hash === '#hidden';
const $ = (id) => document.getElementById(id);
const ui = Object.fromEntries(['home', 'stage', 'them', 'voice', 'self', 'msg', 'bar', 'mic', 'cam', 'float', 'end', 'lobby', 'go', 'away'].map((k) => [k, $(k)]));

// Small on purpose: a face in a corner needs little, and the movie needs the rest.
const VIDEO = { width: { ideal: 424 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 20 } };
const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
const VIDEO_BPS = 250_000;
const AUDIO_BPS = 32_000;
let port = null, started = false, partner = 'your partner';
let dc = null, connectedOnce = false;
let inPage = false; // the movie page can show the cameras itself
const tracks = { audio: null, video: null };
let theirs = { mic: false, cam: false };

// ---------- signalling ----------
function connect() {
  try { port = chrome.runtime.connect({ name: 'call' }); } catch { return window.close(); } // extension was reloaded
  port.onMessage.addListener((m) => {
    if (m.stop) return hangUp();
    if (m.toggle && started) setTrack(m.toggle, !tracks[m.toggle]);
    if ('page' in m) inPage = m.page;
    if (m.shown) window.documentPictureInPicture?.window?.close(); // the movie page shows us now
    if (m.partner) { partner = m.partner; paint(); }
    if (m.data && started) peer.receive(m.data);
  });
  port.onDisconnect.addListener(() => { void chrome.runtime.lastError; port = null; setTimeout(connect, 1000); });
  if (started) post({ t: 'live' });
}
const post = (m) => { try { port?.postMessage(m); } catch { /* reconnecting */ } };

const peer = new BubsPeer({
  signal: (data) => post({ t: 'rtc', data }),
  open(pc) {
    theirs = { mic: false, cam: false };
    ui.them.srcObject = ui.voice.srcObject = null;
    dc = pc.createDataChannel('state', { negotiated: true, id: 0 });
    dc.onopen = tellState;
    dc.onmessage = (e) => { try { const s = JSON.parse(e.data); theirs = { mic: !!s.mic, cam: !!s.cam }; paint(); } catch { /* ignore */ } };
    pc.ontrack = (e) => {
      const out = e.track.kind === 'video' ? ui.them : ui.voice;
      out.srcObject = new MediaStream([e.track]);
      out.play().catch(() => {});
    };
  },
  async offer(pc) {
    if (pc.getTransceivers().length) return;
    pc.addTransceiver('audio'); pc.addTransceiver('video');
    await applyTracks();
  },
  async answer(pc) {
    for (const t of pc.getTransceivers()) t.direction = 'sendrecv';
    await applyTracks();
  },
  change() {
    if (peer.up) connectedOnce = true;
    if (!peer.pc) { dc = null; theirs = { mic: false, cam: false }; ui.them.srcObject = ui.voice.srcObject = null; }
    paint();
  },
});

// ---------- is your partner talking? ----------
// The connection already measures loudness, so no extra audio processing is needed.
const TALK_ON = 0.03, TALK_OFF = 0.015, HANG_MS = 700;
let talking = false, lastLoud = 0;
function listen() {
  const receiver = peer.up && theirs.mic && peer.pc.getReceivers().find((r) => r.track.kind === 'audio');
  const level = receiver ? receiver.getSynchronizationSources()[0]?.audioLevel ?? 0 : 0;
  const now = Date.now();
  if (level > (talking ? TALK_OFF : TALK_ON)) lastLoud = now;
  const next = now - lastLoud < HANG_MS;
  if (next !== talking) { talking = next; post({ t: 'talking', on: talking }); }
}
setInterval(listen, 150);

async function applyTracks() {
  if (!peer.pc) return;
  for (const { sender, receiver } of peer.pc.getTransceivers()) {
    const kind = receiver.track.kind;
    await sender.replaceTrack(tracks[kind]);
    const p = sender.getParameters();
    if (!p.encodings?.length) continue;
    p.encodings[0].maxBitrate = kind === 'video' ? VIDEO_BPS : AUDIO_BPS;
    if (kind === 'video') { p.encodings[0].maxFramerate = 15; p.degradationPreference = 'maintain-framerate'; }
    else { p.encodings[0].priority = 'high'; }
    await sender.setParameters(p).catch(() => {});
  }
}
const tellState = () => { if (dc?.readyState === 'open') dc.send(JSON.stringify({ mic: !!tracks.audio, cam: !!tracks.video })); };

// ---------- microphone and camera ----------
let problem = '', denied = false;
async function setTrack(kind, on) {
  if (!on) {
    const t = tracks[kind];
    tracks[kind] = null;
    t?.stop(); // turns the camera light off too
  } else if (!tracks[kind]) {
    const what = kind === 'audio' ? 'microphone' : 'camera';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ [kind]: kind === 'audio' ? AUDIO : VIDEO });
      tracks[kind] = s.getTracks()[0];
      if (kind === 'video') tracks.video.contentHint = 'motion';
      tracks[kind].onended = () => { tracks[kind] = null; refresh(kind); }; // unplugged
      problem = '';
    } catch (e) {
      denied ||= e.name === 'NotAllowedError';
      problem = e.name === 'NotAllowedError' ? `Your ${what} is blocked. Click the icon at the left of this window's address bar and allow it.`
        : e.name === 'NotFoundError' ? `No ${what} found.`
        : `Your ${what} is busy in another app. Close that app and try again.`;
    }
  }
  await refresh(kind);
}
async function refresh(kind) {
  if (kind === 'video') {
    ui.self.srcObject = tracks.video && new MediaStream([tracks.video]);
    if (tracks.video) ui.self.play().catch(() => {});
  }
  await applyTracks(); tellState(); paint();
}

// ---------- screen ----------
function paint() {
  const up = peer.up;
  ui.self.hidden = !tracks.video;
  ui.them.style.visibility = up && theirs.cam ? 'visible' : 'hidden';
  for (const [b, kind, word] of [[ui.mic, 'audio', 'microphone'], [ui.cam, 'video', 'camera']]) {
    b.title = `Turn ${word} ${tracks[kind] ? 'off' : 'on'}`;
    b.setAttribute('aria-pressed', String(!!tracks[kind]));
  }
  ui.msg.textContent = problem ? problem
    : !peer.remote ? `Waiting for ${partner} to join the call`
    : peer.tries > 1 && !up ? 'Your two networks refuse a direct connection. Try another Wi-Fi or a phone hotspot.'
    : !up ? (connectedOnce ? 'Reconnecting…' : 'Connecting…')
    : !theirs.cam ? `${partner}’s camera is off${theirs.mic ? '' : ' and they are muted'}`
    : '';
  dispatchEvent(new Event('bubs'));
}
// What the cameras in the movie page (cams.js) may see and do.
window.bubsCall = {
  get live() { return started; },
  state: () => ({
    mic: !!tracks.audio, cam: !!tracks.video, self: ui.self.srcObject, them: ui.them.srcObject,
    msg: ui.msg.textContent, problem, waiting: peer.up ? '' : `Waiting for ${partner}`,
  }),
  toggle: (kind) => setTrack(kind, !tracks[kind]),
  end: () => hangUp(),
  listen,
};

// A picture-in-picture window stays above everything, including a full-screen movie.
async function floatWindow() {
  if (!('documentPictureInPicture' in window)) { ui.float.hidden = true; return; }
  let pip;
  try { pip = await documentPictureInPicture.requestWindow({ width: 300, height: 240 }); } catch { return; } // needs a click, the Float button gives one
  const css = pip.document.createElement('link');
  css.rel = 'stylesheet'; css.href = chrome.runtime.getURL('call.css');
  pip.document.head.append(css);
  pip.document.title = 'bubsparty call';
  move(pip.document.body, true);
  // Move back straight away: once that window is gone Chrome strips the buttons' listeners.
  pip.addEventListener('pagehide', () => { if (!ended) move(ui.home, false); });
}
function move(to, floating) {
  to.append(ui.stage);
  ui.float.hidden = floating; ui.away.hidden = !floating;
  for (const v of [ui.them, ui.self, ui.voice]) if (v.srcObject) v.play().catch(() => {}); // moving an element pauses it
}

ui.go.onclick = () => { ui.go.disabled = true; begin(inPage ? null : floatWindow()); }; // floating must start inside the click
async function begin(floating) {
  started = true;
  ui.lobby.hidden = true; ui.bar.hidden = false; paint();
  await floating;
  await setTrack('audio', true);
  const micProblem = problem;
  await setTrack('video', true);
  problem ||= micProblem; paint();
  if (HIDDEN && denied) return needWindow();
  post({ t: 'live' });
  peer.start();
}
// The browser cannot ask for permission in a hidden page, so hand over to the window.
function needWindow() { post({ t: 'window' }); hangUp(); }
async function beginHidden() {
  const states = await Promise.all(['camera', 'microphone'].map((name) => navigator.permissions.query({ name }).then((p) => p.state, () => '')));
  if (states.every((s) => s === 'granted')) begin(null); else needWindow();
}
ui.mic.addEventListener('click', () => setTrack('audio', !tracks.audio));
ui.cam.addEventListener('click', () => setTrack('video', !tracks.video));
ui.float.addEventListener('click', floatWindow);
// Let go of everything before the page unloads: Chrome can crash a page that closes
// while live video is still inside its floating window.
const closeWindow = async () => HIDDEN ? frameElement?.remove() : chrome.tabs.remove((await chrome.tabs.getCurrent()).id);
let ended = false;
function shutdown() {
  if (ended) return;
  ended = true; started = false;
  peer.stop();
  for (const k of ['audio', 'video']) { tracks[k]?.stop(); tracks[k] = null; }
  ui.self.srcObject = null;
  ui.home.append(ui.stage);
  window.documentPictureInPicture?.window?.close();
}
function hangUp() { shutdown(); setTimeout(closeWindow, 150); }
ui.end.addEventListener('click', hangUp);
addEventListener('beforeunload', shutdown);
addEventListener('pagehide', shutdown);
connect();
if (HIDDEN) beginHidden();
