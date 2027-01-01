// Runs in every frame of the party tab. Finds the video, reports what you do to it,
// and applies what your partner does.
(() => {
  if (window.__bubsVideo) return;
  window.__bubsVideo = true;
  const C = globalThis.BubsCore;
  const on = (domain) => location.hostname === domain || location.hostname.endsWith('.' + domain);
  const SITE = on('netflix.com') ? 'netflix' : on('disneyplus.com') ? 'disney' : on('tv.apple.com') ? 'apple' : '';
  const TICK = 500;

  let port = null;
  let ctx = { active: false, mayStart: false, partner: false, me: '', url: '', pageAt: 0 };
  let room = null;
  let v = null;
  let mode = '';          // see BubsCore.relate
  let settled = false;    // true once my video has caught up with the room
  let blocked = false;    // the browser refused autoplay
  let quiet = false;      // playing without sound until the first click, because the browser wants one
  let attachedAt = 0;
  let mySeek = null;      // target of a seek we made ourselves
  let lastSeekAt = 0;
  let mismatched = false; // play state differed from the room on the last look
  let driftSeeks = 0;     // catch-up seeks since the room last changed
  let userSeek = 0;       // timer while someone is dragging the seek bar
  let pausedSeeks = 0;    // seeks made for the current paused revision
  let myRate = 1;
  let stallSince = 0;
  let wasSynced = false;  // we were watching together before the current clip loaded
  let lastTime = 0;
  let lastInfo = '';
  let deepScanAt = 0;
  let timer = 0;
  // next episode
  let myItem = null;      // which item of the evening my player shows, null until known
  let myDur = 0;          // its length on this computer
  let reloaded = false;   // the player loaded something since we were last in sync
  let loadedAt = 0;
  let swapAt = 0;         // the address changed, the player may still show the old video
  let awaiting = 0;       // since when I am waiting for my partner to load the new video
  let readyFor = '';      // item my partner says is loaded
  let saidReady = '';

  // ---------- finding the video ----------
  const area = (el) => { const r = el.getBoundingClientRect(); return Math.round(r.width * r.height); };

  function allVideos() {
    let list = [...document.querySelectorAll('video')];
    if (!list.some((x) => area(x) > 0) && Date.now() - deepScanAt > 3000) {
      deepScanAt = Date.now(); // some players hide the video inside web components
      const walk = (root) => {
        for (const el of root.querySelectorAll('*')) {
          if (!el.shadowRoot) continue;
          list.push(...el.shadowRoot.querySelectorAll('video'));
          walk(el.shadowRoot);
        }
      };
      walk(document);
    }
    return list;
  }

  function pickVideo() {
    const mine = v && v.isConnected && v.readyState > 0 ? area(v) : 0;
    let best = mine ? v : null, bestArea = mine * 1.2; // do not flip between similar sizes
    for (const el of allVideos()) {
      const a = area(el);
      if (el !== v && el.readyState > 0 && a > bestArea && a > 20000) { best = el; bestArea = a; }
    }
    if (best !== v) attach(best);
  }

  const EVENTS = ['volumechange', 'play', 'pause', 'seeking', 'seeked', 'ratechange', 'loadedmetadata'];
  function attach(el) {
    if (v) EVENTS.forEach((n) => v.removeEventListener(n, onEvent));
    unduck();
    v = el;
    if (v) { reloaded = true; loadedAt = Date.now(); EVENTS.forEach((n) => v.addEventListener(n, onEvent)); unsettle(); myRate = v.playbackRate; }
  }
  function unsettle() { settled = false; attachedAt = Date.now(); mode = ''; stallSince = 0; mySeek = null; clearTimeout(userSeek); userSeek = 0; }

  // ---------- the player, with each site's quirks ----------
  let clock = null; // Disney+: { pos, dur, at } from site.js
  if (SITE === 'disney') {
    document.addEventListener('bubs-time', (e) => {
      const [pos, dur] = String(e.detail).split('|').map(Number);
      if (pos >= 0 && dur > 0) clock = { pos, dur, at: Date.now() };
    });
  }
  const clockOk = () => clock && Date.now() - clock.at < 2000;
  const command = (action, time) => document.dispatchEvent(new CustomEvent('bubs-cmd', { detail: JSON.stringify({ action, time }) }));

  function pos() {
    if (SITE !== 'disney') return v.currentTime;
    if (!clockOk()) return 0;
    return clock.pos + (v.paused || v.readyState < 3 ? 0 : ((Date.now() - clock.at) / 1000) * v.playbackRate);
  }
  // Without Disney's own clock, share play and pause only rather than wrong positions.
  const dur = () => (SITE !== 'disney' ? C.duration(v.duration) : clockOk() ? clock.dur : C.LIVE);
  const usable = () => v.readyState > 0 && (SITE !== 'disney' || clockOk() || Date.now() - attachedAt > 8000);

  function deepFind(selector, root = document) {
    const hit = root.querySelector(selector);
    if (hit) return hit;
    for (const el of root.querySelectorAll('*')) {
      const inner = el.shadowRoot && deepFind(selector, el.shadowRoot);
      if (inner) return inner;
    }
    return null;
  }
  function nativePlay() {
    v.play()?.then(() => setBlocked(false), (err) => {
      if (err?.name !== 'NotAllowedError') return;
      const el = v;
      if (!el || el.muted) { settled = false; return setBlocked(true); }
      // Browsers let a video start by itself only without sound. So start it, and add the sound on the first click.
      el.muted = true;
      el.play().then(() => { setBlocked(false); setQuiet(true); }, () => { el.muted = false; settled = false; setBlocked(true); });
    });
  }
  function setQuiet(on) { if (quiet !== on) { quiet = on; post({ t: 'quiet', on }); } }
  // The click that turns the sound on must not also pause the movie for both of you.
  let swallow = 0;
  function onPress(e) {
    if (!e.isTrusted) return;
    if (e.type === 'pointerdown' && quiet && v) {
      v.muted = false; setQuiet(false);
      const r = v.getBoundingClientRect(), onVideo = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (onVideo && e.target?.popover !== 'manual') swallow = Date.now() + 1000;
    }
    if (Date.now() > swallow) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'click') swallow = 0;
  }
  const PRESS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];
  for (const n of PRESS) addEventListener(n, onPress, true);
  // Try the site's way first. If nothing happened shortly after, use the plain one.
  let fallback = 0;
  function press(playing) {
    const plain = () => (playing ? nativePlay() : v.pause());
    let tried = false;
    if (SITE === 'netflix') { command(playing ? 'play' : 'pause'); tried = true; }
    if (SITE === 'apple') {
      const button = deepFind(playing ? '.playback-play__play' : '.playback-play__pause');
      if (button) { button.click(); tried = true; }
    }
    clearTimeout(fallback);
    if (!tried) return plain();
    fallback = setTimeout(() => { if (v && room && room.paused === !playing && v.paused === playing) plain(); }, 700);
  }

  // ---------- quieter movie while your partner talks ----------
  let loud = null, setTo = 0, ramp = 0; // loud: the volume to return to
  function duck(quiet) {
    if (!v || (quiet ? loud !== null || v.muted : loud === null)) return;
    if (quiet) loud = v.volume;
    const el = v, from = v.volume, to = quiet ? loud * 0.3 : loud;
    let step = 0;
    clearInterval(ramp);
    // Many small steps: a few big ones can be heard as clicks.
    ramp = setInterval(() => {
      step++;
      el.volume = setTo = from + (to - from) * (1 - Math.cos(Math.PI * step / 30)) / 2;
      if (step === 30) { clearInterval(ramp); if (!quiet) loud = null; }
    }, 16);
  }
  function unduck() { clearInterval(ramp); if (v && loud !== null) v.volume = setTo = loud; loud = null; }
  addEventListener('pagehide', unduck);

  // ---------- telling the room ----------
  const post = (m) => { try { port?.postMessage(m); } catch { /* reconnecting */ } };

  // A person's action counts for more than automatic waiting and resuming, so a pause
  // pressed while the other side is loading always wins.
  const PERSON = 10, AUTO = 1;
  function publish(over = {}, weight = PERSON) {
    const state = {
      paused: v.paused, hold: '', time: pos(), rate: room?.rate ?? 1, item: myItem ?? room?.item ?? 0,
      duration: dur(), rev: room ? room.rev + weight : 0, ...over,
    };
    room = { ...state, at: Date.now(), by: ctx.me, url: ctx.url };
    pausedSeeks = 0;
    settled = true;
    post({ t: 'state', state });
  }

  // Same address but a different long video: the site moved to the next episode by itself.
  const isFresh = () => reloaded && myDur > 0 && dur() >= C.EPISODE && Math.abs(dur() - myDur) > 1;
  function relate() {
    if (room && isFresh() && myItem !== null && room.item > myItem) { myItem = null; myDur = 0; } // partner got there first
    return C.relate(room, { duration: dur(), url: ctx.url, pageAt: ctx.pageAt, item: myItem, fresh: isFresh() });
  }
  // My own player is loading or showing an ad, so leave it alone.
  const holding = () => (room?.hold === 'buffer' || room?.hold === 'ad') && room.by === ctx.me;
  const itemId = () => `${C.normUrl(room.url)}#${room.item}`;

  // My player shows something new: make it what we are both watching.
  function introduce() {
    const moved = !!room && (isFresh() || !C.sameItem(room.url, ctx.url));
    const together = !!room && ctx.partner && dur() >= C.EPISODE;
    myItem = (room?.item ?? 0) + (moved ? 1 : 0);
    myDur = dur(); reloaded = false; wasSynced = false;
    awaiting = together ? Date.now() : 0;
    publish(together && !v.paused ? { paused: true, hold: 'next' } : {});
    if (room.hold) follow(true);
  }
  // After a skip. If my partner was buffering, the wait ends here; their player asks for a new one if it needs to.
  const stillPaused = () => room.paused && room.hold !== 'buffer';
  const drift = () => (room.duration === C.LIVE ? 0 : pos() - C.expected(room, Date.now()));

  function onEvent(e) {
    if (e.type === 'loadedmetadata') { reloaded = true; loadedAt = Date.now(); swapAt = pausedSeeks = 0; return unsettle(); }
    if (e.type === 'volumechange') { if (quiet && !v.muted) setQuiet(false); if (loud !== null && Math.abs(v.volume - setTo) > 0.01) { clearInterval(ramp); loud = null; } return; } // you changed it, yours wins
    // Disney's clock trails a seek by a moment, so time is compared as well.
    const ours = e.type.startsWith('seek') && mySeek !== null
      && (Math.abs(pos() - mySeek) < 1.5 || (SITE === 'disney' && Date.now() - lastSeekAt < 1500));
    if (e.type === 'seeked') mySeek = null;
    if (!ctx.active || !settled || !room || !v.isConnected || v.ended || !usable() || ours) return;
    if (relate() !== 'sync') return;

    if (holding()) {
      if (e.type === 'pause') publish({ paused: true });
      return;
    }
    // Only a mismatch with the room is a person doing something. Everything else is our own echo.
    if (e.type === 'play' || e.type === 'pause') {
      if (v.paused === room.paused) return;
      if (!v.paused && awaiting) {
        // The site starting the new video by itself is not a person skipping the wait.
        if (room.hold !== 'next') { awaiting = Date.now(); publish({ paused: true, hold: 'next' }); follow(true); return; }
        if (Date.now() - awaiting < 1500) return;
        awaiting = 0;
      }
      publish();
    } else if (e.type === 'seeking') {
      // Do not wait for 'seeked': on a slow stream that can take seconds.
      if (SITE !== 'disney' && Math.abs(drift()) < 1.5) return;
      clearTimeout(userSeek);
      userSeek = setTimeout(() => {
        userSeek = 0;
        if (v?.isConnected && ctx.active && room && relate() === 'sync' && Math.abs(drift()) >= 1.5) publish({ paused: stillPaused() });
      }, SITE === 'disney' ? 600 : 250);
    } else if (e.type === 'seeked' && !userSeek) {
      if (Math.abs(drift()) >= 1.5) publish({ paused: stillPaused() });
    } else if (e.type === 'ratechange' && v.playbackRate !== myRate) {
      myRate = v.playbackRate;
      if (myRate !== room.rate && myRate > 0) publish({ rate: myRate });
    }
  }

  // ---------- following the room ----------
  function seek(to) {
    const max = dur() === C.LIVE ? to : dur() - 0.5;
    mySeek = Math.max(0, Math.min(to, max));
    lastSeekAt = Date.now();
    if (SITE === 'netflix' || SITE === 'disney') command('seek', mySeek);
    else v.currentTime = mySeek;
  }
  function setRate(r) { if (v.playbackRate !== r) { myRate = r; v.playbackRate = r; } }
  function setBlocked(on) { if (blocked !== on) { blocked = on; post({ t: 'blocked', on }); } }

  function follow(now = false) {
    if (!v || !room || userSeek || holding() || !usable()) return;
    // A click's own 'pause' event can arrive just after this check. Look twice before
    // overriding, or we would undo what the person just did.
    if (v.paused === room.paused) mismatched = false;
    else if (!now && !mismatched) { mismatched = true; return; }
    const d = drift();
    if (room.paused) {
      if (!v.paused) press(false);
      setRate(room.rate);
      if (Math.abs(d) > 0.5 && pausedSeeks < 2 && !v.seeking) { pausedSeeks++; seek(room.time); }
      if (blocked) setBlocked(false);
    } else {
      const over = dur() !== C.LIVE && C.expected(room, Date.now()) >= dur() - 0.5;
      if (v.ended || over) return;
      if (v.paused) press(true);
      else setBlocked(false);
      const gap = Math.abs(d), sinceSeek = Date.now() - lastSeekAt;
      if (gap > 2 || (gap > 0.8 && sinceSeek > Math.min(15000, 3000 * (1 + driftSeeks)))) {
        setRate(room.rate);
        if (sinceSeek > 3000) driftSeeks++, seek(C.expected(room, Date.now()));
      } else if (gap > 0.3) setRate(room.rate * (1 - Math.sign(d) * (gap > 0.5 ? 0.1 : 0.05))); // small enough to go unnoticed
      else if (gap < 0.1) setRate(room.rate);
    }
    if (v.paused === room.paused && Math.abs(drift()) < 2) settled = true;
    else if (!blocked && Date.now() - attachedAt > 15000) settled = true;
  }

  function setMode(m) { if (mode !== m) { mode = m; post({ t: 'mode', mode }); } }

  function tick() {
    if (!port) return connect();
    pickVideo();
    const info = v ? { t: 'info', area: area(v), duration: dur() } : { t: 'info', area: 0, duration: 0 };
    const key = `${info.area > 0}|${Math.round(info.area / 5000)}|${info.duration}`;
    if (key !== lastInfo) { lastInfo = key; post(info); }
    if (!ctx.active || !v || !usable()) return;
    if (swapAt && Date.now() - swapAt < 4000) return;
    swapAt = 0;
    room = C.settle(room, Date.now());

    const now = relate();
    if (now === 'replace') {
      if (ctx.mayStart) { introduce(); setMode('sync'); }
      return;
    }
    if (now === 'ad' && wasSynced && !room.paused) {
      // An ad started on my side: have my partner wait so nobody misses anything.
      wasSynced = false;
      publish({ paused: true, hold: 'ad', time: lastTime, duration: room.duration }, AUTO);
    }
    setMode(now);
    if (now !== 'sync') return;
    myItem ??= room.item;
    if (room.by !== ctx.me) {
      awaiting = 0;
      if (v.readyState >= 3 && !v.seeking && saidReady !== itemId()) { saidReady = itemId(); post({ t: 'ready', item: saidReady }); }
    } else if (room.hold === 'next' && (readyFor === itemId() || !ctx.partner || Date.now() - awaiting > 20000)) {
      awaiting = 0;
      publish({ paused: false }, AUTO);
      return follow(true);
    } else if (readyFor === itemId()) awaiting = 0;

    if (holding()) {
      // Wait for a little buffer, or we would stop again a second later.
      const enough = v.readyState === 4 || (v.readyState === 3 && Date.now() - room.at > 4000);
      if (enough && !v.seeking) {
        // After an ad the player may restart anywhere, so go back to where we left off.
        publish(room.hold === 'ad' ? { paused: false, time: room.time } : { paused: false }, AUTO);
        follow(true);
      }
      return;
    }
    const stalled = settled && !v.paused && !room.paused && !v.ended && room.duration !== C.LIVE && v.readyState < 3;
    if (!stalled) stallSince = 0;
    else if (!stallSince) stallSince = Date.now();
    else if (Date.now() - stallSince > 1000) {
      stallSince = 0;
      return publish({ paused: true, hold: 'buffer' }, AUTO);
    }
    if (settled) { lastTime = pos(); wasSynced = true; myDur = dur(); reloaded = false; }
    follow();
  }

  // The countdown ends on my own clock, so both sides start together without a message.
  let starter = 0;
  function startLater() {
    clearTimeout(starter);
    if (room?.hold !== 'count') return;
    starter = setTimeout(() => {
      room = C.settle(room, Date.now());
      if (v && ctx.active && room && !room.paused && relate() === 'sync') follow(true);
    }, Math.max(0, room.at + C.COUNT_MS - Date.now()) + 5);
  }

  // ---------- background connection ----------
  function connect() {
    try { port = chrome.runtime.connect({ name: 'video' }); }
    catch { clearInterval(timer); window.__bubsVideo = false; attach(null); return; } // extension was reloaded
    lastInfo = '';
    port.onMessage.addListener((m) => {
      if (m.t === 'duck') return duck(m.on);
      if (m.t === 'ready') { readyFor = m.item; return; }
      if (m.t === 'jump') { // a time in the chat was clicked
        if (v && room && usable() && room.duration !== C.LIVE && relate() === 'sync') {
          publish({ time: Math.min(m.time, dur() - 1), paused: stillPaused() });
          lastSeekAt = driftSeeks = 0; follow(true);
        }
        return;
      }
      if (m.t === 'pause') { // brb
        if (v && room && usable() && relate() === 'sync' && (!room.paused || room.hold)) { awaiting = 0; publish({ paused: true }); follow(true); }
        return;
      }
      if (m.t === 'countdown') {
        if (v && room && usable() && relate() === 'sync') { awaiting = 0; publish({ paused: true, hold: 'count' }); startLater(); follow(true); }
        return;
      }
      if (m.t !== 'ctx') return;
      if (m.stop) { clearInterval(timer); attach(null); port.disconnect(); port = null; window.__bubsVideo = false; return; }
      if (ctx.url && !C.sameItem(ctx.url, m.ctx.url)) {
        myItem = null; myDur = 0; wasSynced = false; awaiting = 0;
        if (Date.now() - loadedAt > 2000) swapAt = Date.now();
        unsettle();
      }
      ctx = m.ctx;
      const next = C.settle(m.room, Date.now());
      if (next && room && !m.force && next.rev < room.rev) return; // we are already ahead
      const changed = next?.rev !== room?.rev || next?.by !== room?.by;
      room = next;
      if (changed) { pausedSeeks = driftSeeks = 0; lastSeekAt = 0; }
      if (changed) startLater();
      if (changed && v && ctx.active && room && !swapAt && usable() && relate() === 'sync') { setMode('sync'); follow(true); }
    });
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; port = null; });
  }

  // A player inside another site's frame needs the chat inside that frame while it is full screen.
  document.addEventListener('fullscreenchange', () => { if (window !== top && document.fullscreenElement) post({ t: 'full' }); });

  connect();
  timer = setInterval(tick, TICK);
  tick();
})();
