// Hidden page that holds a direct data connection to your partner, so play, pause and chat
// skip the relays. A background worker cannot hold WebRTC itself. The relays stay on as backup.
let port = null, channel = null;
const post = (m) => { if (!port) connect(); try { port?.postMessage(m); } catch { /* reconnecting */ } };
const isUp = () => channel?.readyState === 'open';

const peer = new BubsPeer({
  signal: (data) => post({ rtc: data }),
  open(pc) {
    const ch = channel = pc.createDataChannel('sync', { negotiated: true, id: 1 });
    const tell = () => { if (ch === channel) post({ up: isUp() }); };
    ch.onopen = ch.onclose = tell;
    ch.onmessage = (e) => { try { post({ msg: JSON.parse(e.data) }); } catch { /* ignore */ } };
  },
  change() { if (!peer.up) post({ up: false }); else if (isUp()) post({ up: true }); },
});

function connect() {
  try { port = chrome.runtime.connect({ name: 'direct' }); } catch { return; } // extension was reloaded
  port.onMessage.addListener((m) => {
    if (m.stop) peer.stop();
    else if (m.call) startCall();
    else if (m.rtc) peer.receive(m.rtc);
    else if (m.send && isUp()) channel.send(JSON.stringify(m.send));
  });
  port.onDisconnect.addListener(() => { void chrome.runtime.lastError; port = null; setTimeout(() => { if (!port) connect(); }, 1000); });
  port.postMessage({ up: isUp() });
}
// Once the camera has been allowed, a call needs no window: the call page runs in here instead.
function startCall() {
  if (document.querySelector('iframe')) return;
  const f = document.createElement('iframe');
  f.src = 'call.html#hidden';
  document.body.append(f);
}
connect();
peer.start(30000);
