// One WebRTC connection between two pages. Shared by the call window and the direct sync link.
// Set-up messages go over the party's encrypted link, so nobody else can join or listen.
class BubsPeer {
  // on: { signal(data), open(pc), offer(pc), answer(pc), change() }
  constructor(on) {
    this.on = on;
    this.sid = crypto.randomUUID();
    this.remote = ''; this.pc = null; this.tries = 0; this.timer = 0;
    this.chain = Promise.resolve(); // handle signals strictly one after another
  }
  static ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]; // add a TURN server here if you ever need one

  get up() { return this.pc?.connectionState === 'connected'; }
  say(data) { this.on.signal({ ...data, sid: this.sid, to: this.remote }); }
  run(job) { this.chain = this.chain.then(job).catch((e) => console.warn('bubsparty rtc', e)); }

  // Keep knocking until connected. Messages can get lost, and the other side may come later.
  start(slowest = 3000) {
    let wait = 3000;
    const knock = () => {
      if (this.up) wait = 3000;
      else { this.say({ k: 'hello' }); wait = Math.min(slowest, wait * 1.5); }
      this.timer = setTimeout(knock, wait);
    };
    clearTimeout(this.timer);
    knock();
  }
  stop() {
    clearTimeout(this.timer);
    if (this.remote) this.say({ k: 'bye' });
    this.drop();
  }

  receive(m) { this.run(() => this.handle(m)); }
  async handle(m) {
    if (typeof m.sid !== 'string' || m.sid === this.sid) return;
    if (m.k === 'hello') {
      const fresh = m.sid !== this.remote;
      if (fresh) { this.remote = m.sid; this.tries = 0; this.create(); }
      if (!m.reply) this.say({ k: 'hello', reply: true });
      // The higher id makes the offer, so both sides never offer at once.
      if (this.sid > this.remote && (fresh || !this.pc.remoteDescription)) await this.offer();
      return;
    }
    if (m.sid !== this.remote || m.to !== this.sid) return;
    if (m.k === 'bye') { this.drop(); this.on.change(); return; }
    if (m.k !== 'sdp' || !this.pc) return;
    if (m.sdp?.type === 'offer') {
      await this.pc.setRemoteDescription(m.sdp);
      await this.on.answer?.(this.pc);
      await this.pc.setLocalDescription();
      await this.describe();
    } else if (m.sdp?.type === 'answer' && this.pc.signalingState === 'have-local-offer') {
      await this.pc.setRemoteDescription(m.sdp);
    }
  }

  close() {
    if (this.pc) { this.pc.onconnectionstatechange = this.pc.ontrack = null; this.pc.close(); }
    this.pc = null;
  }
  drop() { this.close(); this.remote = ''; }

  create() {
    this.close();
    const pc = this.pc = new RTCPeerConnection({ iceServers: BubsPeer.ICE, bundlePolicy: 'max-bundle' });
    this.on.open(pc);
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      if (this.up) this.tries = 0;
      if (pc.connectionState === 'failed') {
        const wait = Math.min(60000, 1000 * 2 ** this.tries++);
        if (this.sid > this.remote) setTimeout(() => { if (pc === this.pc && !this.up) this.run(() => this.offer(true)); }, wait);
      }
      this.on.change();
    };
  }

  async offer(iceRestart = false) {
    if (!this.pc) return;
    await this.on.offer?.(this.pc);
    await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart }));
    await this.describe();
  }

  // Send one complete message once addresses are gathered, rather than many small ones.
  async describe() {
    const pc = this.pc;
    if (pc.iceGatheringState !== 'complete') {
      await new Promise((done) => {
        const t = setTimeout(done, 2000);
        pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
      });
    }
    if (pc === this.pc) this.say({ k: 'sdp', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
  }
}
