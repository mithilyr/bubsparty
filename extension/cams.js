// Both cameras, shown inside the movie page. The call itself runs in an extension page (call.js). This
// one only displays the same streams, so nothing is sent or encoded twice. The site cannot see into it.
const $ = (id) => document.getElementById(id);
const them = $('them'), self = $('self'), msg = $('msg'), mine = $('mine'), mic = $('mic'), cam = $('cam');
let call = null, port = null, misses = 0;

// The call runs in its own window, or in a frame of the hidden page.
const find = () => { try { return chrome.extension.getViews().flatMap((w) => [w, ...Array.from(w.frames)]).find((w) => w.bubsCall?.live) ?? null; } catch { return null; } };
function show(video, stream) {
  if (video.srcObject !== stream) { video.srcObject = stream; if (stream) video.play().catch(() => {}); }
}
function paint() {
  const s = call.bubsCall.state();
  show(them, s.them); show(self, s.self);
  them.hidden = !!s.msg; msg.textContent = s.problem ? s.waiting : s.msg;
  self.hidden = !s.cam; mine.textContent = s.problem || (s.cam ? '' : 'Your camera is off');
  for (const [b, on, word] of [[mic, s.mic, 'microphone'], [cam, s.cam, 'camera']]) {
    b.setAttribute('aria-pressed', String(on)); b.title = `Turn ${word} ${on ? 'off' : 'on'}`;
  }
  $('deck').classList.toggle('off', !s.mic || !s.cam);
}
function look() {
  if (call && !call.closed && call.bubsCall?.live) return;
  call = find();
  if (!call) { if (++misses === 6) port?.postMessage({ t: 'lost' }); return; }
  misses = 0;
  call.addEventListener('bubs', paint);
  paint(); port.postMessage({ t: 'shown' });
}
mic.onclick = () => call?.bubsCall.toggle('audio');
cam.onclick = () => call?.bubsCall.toggle('video');
$('end').onclick = () => call?.bubsCall.end();
// The small floating box is 312 or 270 wide. Clicking a picture there puts everything back beside the movie.
for (const t of document.querySelectorAll('.tile')) {
  t.onclick = () => { if (innerWidth <= 320) port?.postMessage({ t: 'place' }); };
  t.onpointerenter = () => { t.title = innerWidth <= 320 ? 'Put back beside the movie' : ''; };
}
$('go').onclick = () => port?.postMessage({ t: 'countdown' });
$('brb').onclick = () => port?.postMessage({ t: 'brb' });
for (const e of ['❤️', '😂', '😭', '😱', '😘']) {
  const b = document.createElement('button');
  b.textContent = e; b.ariaLabel = `Send ${e}`;
  b.onclick = () => port?.postMessage({ t: 'react', emoji: e });
  $('emojis').append(b);
}
addEventListener('pagehide', () => { try { call?.removeEventListener('bubs', paint); } catch { /* gone */ } });

// Only the party's own tab may show this. The background closes the door on any other page.
function connect() {
  try { port = chrome.runtime.connect({ name: 'cams' }); } catch { return; }
  port.onMessage.addListener((m) => { if (m.ok) { document.body.hidden = false; look(); } });
  port.onDisconnect.addListener(() => { void chrome.runtime.lastError; setTimeout(connect, 1000); });
}
document.body.hidden = true;
connect();
setInterval(() => { if (!document.body.hidden) look(); }, 1000);
// This page is visible while the call page is not, so its timer is not slowed down.
setInterval(() => { try { call?.bubsCall.listen(); } catch { call = null; } }, 150);
