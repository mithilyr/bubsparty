// Encrypted link between the two browsers.
// Both sides connect to free public MQTT relays. The room code never leaves the
// browser: it is turned into a topic name and an AES-256 key, so a relay only
// ever sees scrambled bytes.
(() => {
  const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no lookalikes
  const CODE_LENGTH = 20; // 100 bits
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function newCode() {
    const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
    return formatCode([...bytes].map((b) => ALPHABET[b & 31]).join(''));
  }
  const formatCode = (raw) => raw.match(/.{1,5}/g).join('-');
  function parseCode(input) {
    const raw = String(input).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.length !== CODE_LENGTH || [...raw].some((c) => !ALPHABET.includes(c))) return null;
    return formatCode(raw);
  }

  async function deriveRoom(code) {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'HKDF', false, ['deriveBits', 'deriveKey']);
    const hkdf = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('bubsparty-v1'), info: enc.encode(info) });
    const id = new Uint8Array(await crypto.subtle.deriveBits(hkdf('topic'), base, 128));
    const key = await crypto.subtle.deriveKey(hkdf('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { topic: 'bp1/' + [...id].map((b) => b.toString(16).padStart(2, '0')).join(''), key };
  }

  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
    const out = new Uint8Array(12 + body.length);
    out.set(iv); out.set(body, 12);
    return out;
  }
  async function open(key, bytes) {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
    return JSON.parse(dec.decode(plain));
  }

  // --- the small part of MQTT 3.1.1 we need ---
  const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(type, body) {
    const len = [];
    let n = body.length;
    do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; len.push(b); } while (n);
    const out = new Uint8Array(1 + len.length + body.length);
    out[0] = type; out.set(len, 1); out.set(body, 1 + len.length);
    return out;
  }
  const connectPacket = (id) => packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str(id)]);
  const subscribePacket = (topic) => packet(0x82, [0, 1, ...str(topic), 0]);
  function publishPacket(topic, payload) {
    const head = str(topic);
    const body = new Uint8Array(head.length + payload.length);
    body.set(head); body.set(payload, head.length);
    return packet(0x30, body);
  }
  const PING = packet(0xc0, []);

  // Packets can be split or merged across WebSocket frames.
  function makeParser(onPacket) {
    let buf = new Uint8Array(0);
    return (chunk) => {
      const next = new Uint8Array(buf.length + chunk.length);
      next.set(buf); next.set(chunk, buf.length);
      buf = next;
      for (;;) {
        if (buf.length < 2) return;
        let len = 0, mul = 1, i = 1, b;
        do {
          if (i >= buf.length) return;
          b = buf[i++]; len += (b & 127) * mul; mul *= 128;
        } while (b & 128 && i < 5);
        if (buf.length < i + len) return;
        onPacket(buf[0] >> 4, buf.slice(i, i + len));
        buf = buf.slice(i + len);
      }
    };
  }

  class Link {
    constructor({ code, onMessage, onStatus, relays = RELAYS }) {
      this.code = code; this.onMessage = onMessage; this.onStatus = onStatus; this.relays = relays;
      this.conns = relays.map(() => ({ ws: null, ready: false, wait: 1000, timer: 0, seen: 0 }));
      this.seenIds = new Set();
      this.closed = false;
      this.queue = Promise.resolve();
    }

    async start() {
      this.room = await deriveRoom(this.code);
      if (this.closed) return;
      this.conns.forEach((_, i) => this.dial(i));
      this.pinger = setInterval(() => this.ping(), 20000);
    }

    get online() { return this.conns.some((c) => c.ready); }

    dial(i) {
      if (this.closed) return;
      const c = this.conns[i];
      const ws = c.ws = new WebSocket(this.relays[i], 'mqtt');
      ws.binaryType = 'arraybuffer';
      const giveUp = setTimeout(() => { if (!c.ready) ws.close(); }, 10000);
      const id = 'bp' + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
      const parse = makeParser((type, body) => {
        if (type === 2) {
          if (body[1] !== 0) return ws.close();
          ws.send(subscribePacket(this.room.topic));
        } else if (type === 9) {
          if (body[2] === 0x80) return ws.close();
          c.ready = true; c.wait = 1000;
          this.onStatus(this.online);
        } else if (type === 3) {
          const tlen = (body[0] << 8) | body[1];
          this.receive(body.slice(2 + tlen));
        }
      });
      ws.onopen = () => ws.send(connectPacket(id));
      ws.onmessage = (e) => { c.seen = Date.now(); parse(new Uint8Array(e.data)); };
      ws.onerror = () => {};
      ws.onclose = () => {
        clearTimeout(giveUp);
        if (c.ws !== ws) return;
        c.ready = false; c.ws = null;
        if (this.closed) return;
        this.onStatus(this.online);
        c.timer = setTimeout(() => this.dial(i), c.wait);
        c.wait = Math.min(c.wait * 2, 15000);
      };
    }

    ping() {
      for (const c of this.conns) {
        if (!c.ready) continue;
        if (Date.now() - c.seen > 50000) { c.ws.close(); continue; } // went silent, redial
        c.ws.send(PING);
      }
    }

    receive(bytes) {
      // Queued so messages are handled in the order they arrived.
      this.queue = this.queue.then(async () => {
        let msg;
        try { msg = await open(this.room.key, bytes); } catch { return; } // not ours
        if (this.closed || !msg || typeof msg.id !== 'string' || this.seenIds.has(msg.id)) return;
        this.seenIds.add(msg.id); // the second relay delivers a copy
        if (this.seenIds.size > 500) this.seenIds.delete(this.seenIds.values().next().value);
        this.onMessage(msg);
      }).catch((e) => console.error('bubsparty', e));
    }

    async send(msg) {
      if (!this.room || this.closed) return;
      const id = msg.id ?? crypto.randomUUID();
      this.seenIds.add(id); // relays echo our own messages back
      const data = publishPacket(this.room.topic, await seal(this.room.key, { ...msg, id }));
      for (const c of this.conns) if (c.ready && c.ws.readyState === 1) c.ws.send(data);
    }

    close() {
      this.closed = true;
      clearInterval(this.pinger);
      for (const c of this.conns) { clearTimeout(c.timer); c.ws?.close(); }
    }
  }

  globalThis.BubsLink = { Link, newCode, parseCode, deriveRoom, seal, open, makeParser, publishPacket };
})();
