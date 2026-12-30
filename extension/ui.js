// The chat bubble on top of the page. Runs in the top frame only.
(() => {
  if (window.__bubsUi) return;
  window.__bubsUi = true;

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .wrap { --ink: #171012; --core: #21181b; --raised: #35282c; --line: rgb(255 241 230 / .09); --cream: #fff1e6; --soft: #cdb8b4; --coral: #ff6b57; --peach: #ffd9b8;
      --spring: cubic-bezier(.32, .72, 0, 1); --lift: inset 0 0 0 1px var(--line), 0 28px 64px -18px rgb(23 8 10 / .75), 0 6px 20px -8px rgb(23 8 10 / .5);
      font: 400 14px/1.45 BubsJakarta, system-ui, sans-serif; word-spacing: .07em; color: var(--cream); width: 312px; position: relative; -webkit-font-smoothing: antialiased; }
    .wrap.min { width: auto; }
    button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 0; transition: transform .35s var(--spring), background-color .35s var(--spring), opacity .35s var(--spring); }
    button:active { transform: scale(.95); }
    button:focus-visible { outline: 2px solid var(--peach); outline-offset: 2px; }
    svg { display: block; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
    [hidden] { display: none !important; }

    /* A dark tray holds the controls, a lighter plate inside it holds the conversation. */
    .panel { padding: 5px; border-radius: 26px; background: var(--ink); display: flex; flex-direction: column; height: min(440px, calc(100vh - 40px)); box-shadow: var(--lift); transform-origin: 100% 100%; animation: open .42s var(--spring); }
    .min .panel { display: none; }
    @keyframes open { from { transform: translateY(14px) scale(.96); opacity: 0; } }
    header { display: flex; align-items: center; gap: 2px; padding: 4px 3px 8px 10px; cursor: grab; touch-action: none; user-select: none; }
    header:active { cursor: grabbing; }
    .who { flex: 1; margin-left: 8px; font-weight: 600; letter-spacing: -.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .icon { width: 36px; height: 36px; border-radius: 50%; color: var(--soft); display: grid; place-items: center; }
    .icon svg { width: 19px; height: 19px; }
    .icon:hover { background: var(--raised); color: var(--cream); }
    .icon.ring { background: var(--coral); color: #2a1214; }
    .go { width: auto; height: 28px; margin-right: 3px; padding: 0 9px 0 10px; border-radius: 14px; box-shadow: inset 0 0 0 1px rgb(255 241 230 / .18); font-size: 13px; font-weight: 600; letter-spacing: .06em; }

    /* Two hearts: apart while you wait, touching once you are together. */
    .pair { display: flex; flex: none; width: 30px; }
    .pair svg { width: 18px; height: 18px; flex: none; transition: transform .7s var(--spring), opacity .7s var(--spring); }
    .pair .you { fill: var(--coral); stroke: none; transform: translateX(-3px) rotate(-9deg); z-index: 1; }
    .pair .them { stroke: var(--peach); opacity: .5; transform: rotate(9deg); }
    .pair.on .you { transform: translateX(1px) rotate(-9deg); }
    .pair.on .them { fill: var(--peach); stroke: none; opacity: 1; transform: translate(-6px, -1.5px) rotate(9deg); }

    /* Docked: the same tray, fixed to the edge, with the page made narrower beside it. */
    .wrap.docked { width: 336px; height: 100vh; }
    .docked .panel { height: 100%; padding: 6px 6px 8px; border-radius: 0; box-shadow: inset 1px 0 0 var(--line); animation: dock .5s var(--spring); }
    .docked header { cursor: default; padding: 6px 3px 8px 10px; }
    .docked .big { right: 336px; }
    @keyframes dock { from { transform: translateX(100%); } }

    .plate { flex: 1; min-height: 0; display: flex; flex-direction: column; border-radius: 21px; background: var(--core); box-shadow: inset 0 0 0 1px var(--line), inset 0 1px 0 rgb(255 241 230 / .06); overflow: hidden; }
    .banner { margin: 6px 6px 0; padding: 9px 9px 9px 13px; min-height: 40px; border-radius: 15px; background: rgb(255 217 184 / .11); color: var(--peach); font-size: 13px; font-weight: 500; line-height: 1.4; display: flex; gap: 10px; align-items: center; animation: say .4s var(--spring); }
    .banner span { flex: 1; overflow-wrap: anywhere; }
    .cta { background: var(--peach); color: #3a2320; border-radius: 15px; min-height: 30px; padding: 0 13px; font-size: 13px; font-weight: 600; flex: none; }
    .cta:hover { background: #ffe6cf; }
    .log { flex: 1; overflow-y: auto; padding: 14px 12px 10px; display: flex; flex-direction: column; gap: 6px; scrollbar-width: thin; scrollbar-color: #4a393e transparent; overscroll-behavior: contain; }
    .log > :first-child { margin-top: auto; }
    .line { max-width: 84%; padding: 8px 13px; border-radius: 18px; overflow-wrap: anywhere; white-space: pre-wrap; }
    .fresh { animation: say .4s var(--spring); }
    @keyframes say { from { transform: translateY(8px); opacity: 0; } }
    .them.line { background: var(--raised); align-self: flex-start; border-bottom-left-radius: 6px; }
    .me { background: var(--coral); color: #2a1214; font-weight: 500; align-self: flex-end; border-bottom-right-radius: 6px; }
    .note { align-self: center; color: #b39e9b; font-size: 12px; padding: 3px 0; text-align: center; }
    .emojis { display: flex; justify-content: space-between; padding: 2px 10px 8px; }
    .emojis button { font-size: 20px; line-height: 1; width: 42px; height: 38px; border-radius: 19px; }
    .emojis button:hover { background: var(--raised); transform: translateY(-2px) scale(1.08); } .emojis button:active { transform: scale(.88); }
    form { position: relative; margin: 0; padding: 5px 0 0; }
    input { width: 100%; height: 44px; font: inherit; color: var(--cream); background: transparent; border: 0; border-radius: 21px; padding: 0 48px 0 15px; box-shadow: inset 0 0 0 1px var(--line); transition: box-shadow .3s var(--spring); }
    input:focus { outline: 0; box-shadow: inset 0 0 0 1.5px var(--peach); }
    input::placeholder { color: #a08b88; }
    .send { position: absolute; right: 5px; bottom: 5px; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--coral); color: #2a1214; }
    .send svg { width: 17px; height: 17px; stroke-width: 1.8; }
    input:placeholder-shown + .send { opacity: 0; transform: scale(.7); pointer-events: none; }

    .pill { display: none; position: relative; width: 50px; height: 50px; border-radius: 50%; background: var(--ink); box-shadow: var(--lift); opacity: .6; }
    .pill .pair { width: 28px; }
    .pill:hover, .pill:focus-visible, .pill.new { opacity: 1; }
    .min .pill { display: grid; place-items: center; margin-left: auto; touch-action: none; animation: open .42s var(--spring); }
    .count { position: absolute; top: -2px; right: -2px; min-width: 20px; height: 20px; border-radius: 10px; background: var(--coral); color: #2a1214; font-size: 11px; font-weight: 700; line-height: 20px; padding: 0 5px; }
    .toast { position: absolute; right: 0; bottom: calc(100% + 10px); width: max-content; max-width: 270px; background: var(--ink); border-radius: 19px; padding: 10px 15px; font-weight: 500; line-height: 1.4; box-shadow: var(--lift); overflow-wrap: anywhere; animation: say .4s var(--spring); }
    .toast .cta { display: block; margin: 9px 0 3px; }

    .big { position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none; background: radial-gradient(circle at 50% 50%, rgb(23 16 18 / .72), transparent 46vh); }
    .big b { font-size: min(40vh, 320px); font-weight: 600; line-height: 1; letter-spacing: -.05em; font-variant-numeric: tabular-nums; animation: beat 1s var(--spring) both; }
    @keyframes beat { 0% { transform: scale(1.28); opacity: 0; } 28%, 76% { transform: none; opacity: 1; } 100% { transform: scale(.9); opacity: 0; } }
    .float { position: absolute; bottom: 60px; font-size: 40px; pointer-events: none; animation: rise 2.4s cubic-bezier(.16, 1, .3, 1) forwards; }
    @keyframes rise { 0% { transform: translateY(0) scale(.5); opacity: 0; } 15% { transform: translateY(-40px) scale(1.1); opacity: 1; } 55% { opacity: 1; } 100% { transform: translateY(-240px); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) {
      *, .big b { animation: none !important; transition: none !important; }
      .float { animation: fade 1.6s forwards !important; }
    }
    @keyframes fade { to { opacity: 0; } }
  `;

  // Build with DOM calls only: message text is never treated as HTML.
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids); return n;
  };

  const icon = (d, cls = '') => {
    const make = (tag, attrs) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
    const s = make('svg', { viewBox: '0 0 24 24', class: cls, 'aria-hidden': 'true' });
    s.append(make('path', { d })); return s;
  };
  const HEART = 'M12 20.3S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.6c0 6.2-8.5 11.1-8.5 11.1Z';
  const hearts = () => el('span', { className: 'pair' }, icon(HEART, 'you'), icon(HEART, 'them'));

  const host = el('div');
  host.style.cssText = 'position:fixed;inset:auto 20px 84px auto;margin:0;padding:0;border:0;background:transparent;overflow:visible;width:auto;height:auto;max-width:none;max-height:none;z-index:2147483647;color-scheme:dark;';
  const canPop = 'popover' in host;
  if (canPop) host.popover = 'manual';
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet];

  const pair = hearts(), pillPair = hearts();
  const who = el('div', { className: 'who' });
  const minBtn = el('button', { className: 'icon', title: 'Hide chat', ariaLabel: 'Hide chat' }, icon('M6 9.5l6 6 6-6'));
  const callBtn = el('button', { className: 'icon', title: 'Video call', ariaLabel: 'Video call' }, icon('M6 6.5h6.500a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3ZM15.500 10.800l5-2.800v8l-5-2.800'));
  const goBtn = el('button', { className: 'icon go', title: 'Start together: 3, 2, 1', ariaLabel: 'Start together with a countdown', textContent: '321' });
  const big = el('div', { className: 'big', hidden: true, role: 'status' });
  const dockBtn = el('button', { className: 'icon' });
  const header = el('header', {}, pair, who, goBtn, callBtn, dockBtn, minBtn);
  const bannerText = el('span');
  const bannerBtn = el('button', { className: 'cta', textContent: 'Go there' });
  const banner = el('div', { className: 'banner', hidden: true, role: 'status' }, bannerText, bannerBtn);
  const log = el('div', { className: 'log', role: 'log' });
  const emojis = el('div', { className: 'emojis' });
  const input = el('input', { placeholder: 'Say something', maxLength: 1000, autocomplete: 'off', ariaLabel: 'Message' });
  const form = el('form', {}, input, el('button', { className: 'send', title: 'Send', ariaLabel: 'Send' }, icon('M12 19V5.500M6 11.500l6-6 6 6')));
  const panel = el('div', { className: 'panel' }, header, el('div', { className: 'plate' }, banner, log, emojis), form);
  const count = el('span', { className: 'count', hidden: true });
  const pill = el('button', { className: 'pill', title: 'Show chat', ariaLabel: 'Show chat' }, pillPair, count);
  const toastText = el('span');
  const toastBtn = el('button', { className: 'cta', textContent: 'Go there' });
  const toast = el('div', { className: 'toast', hidden: true, role: 'status' }, toastText, toastBtn);
  const wrap = el('div', { className: 'wrap' }, panel, toast, pill, big);
  root.append(wrap);

  let port = null, minimised = false, unread = 0, toastTimer = 0, sticky = '', action = 'go', first = true, timer = 0;
  const shown = new Set();
  const post = (m) => { try { port?.postMessage(m); } catch { /* reconnecting */ } };

  function mount() {
    if (!host.isConnected) document.documentElement.append(host);
    raise();
  }
  // The top layer is the only place visible above a full-screen video.
  function raise() {
    if (!canPop) return;
    const focused = root.activeElement;
    try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); } catch { /* page is going away */ }
    focused?.focus();
  }

  function setMin(on) {
    minimised = on; if (on) undock(); wrap.classList.toggle('min', on);
    if (!on) { unread = 0; hideToast(); log.scrollTop = log.scrollHeight; }
    count.hidden = !unread; pill.classList.toggle('new', unread > 0);
    keepOnScreen();
    if (on && sticky) showToast(sticky, bannerBtn.hidden, true);
    if (!on) tryDock();
  }
  function showToast(text, noButton, stay) {
    if (!minimised) return;
    toastText.textContent = text; toastBtn.hidden = noButton; toast.hidden = false;
    clearTimeout(toastTimer);
    if (!stay) toastTimer = setTimeout(() => { hideToast(); if (sticky) showToast(sticky, bannerBtn.hidden, true); }, 6000);
  }
  function hideToast() { clearTimeout(toastTimer); toast.hidden = true; }

  function bannerFor(s) {
    if (Date.now() < refusedUntil) return ['This site won’t make room, so the chat floats here'];
    const name = s.partner?.name ?? 'your partner';
    if (s.goTo) return [`${name} is on “${s.goTo.title || new URL(s.goTo.url).hostname}”`, 'Go there'];
    if (!s.online) return ['Connecting…'];
    if (s.blocked) return ['Press play on the video to catch up'];
    if (!s.partner) return ['Waiting for your partner to join'];
    if (!s.hasVideo) return ['Open a video here to start syncing'];
    if (s.hold?.kind === 'next') return [s.hold.mine ? `Waiting for ${name} to load this one` : 'Loading. You start together'];
    if (s.hold && s.hold.kind !== 'count') {
      const why = s.hold.kind === 'ad' ? 'ad to finish' : 'video to load';
      return [s.hold.mine ? `${name} is waiting for your ${why}` : `Waiting for ${name}’s ${why}. Press play to go on without them.`];
    }
    if (s.mode === 'other' && s.hold?.kind !== 'count') return [`You and ${name} have different videos open`];
    if (s.partner.inCall && !s.inCall) return [`${name} is on a video call`, 'Join'];
    if (s.partner.blocked) return [`${name} needs to press play once`];
    return [''];
  }

  let counted = -1, counter = 0;
  function countdown(hold) {
    if (hold?.kind !== 'count') { if (big.hidden === false) { clearInterval(counter); big.hidden = true; } return; }
    if (hold.rev === counted) return;
    counted = hold.rev;
    const end = Date.now() + hold.left;
    const draw = () => {
      const n = Math.ceil((end - Date.now()) / 1000);
      big.hidden = n < 1;
      if (big.textContent !== String(n)) big.replaceChildren(el('b', { textContent: n })); // a new element replays its animation
      if (n < 1) clearInterval(counter);
    };
    clearInterval(counter); counter = setInterval(draw, 100); draw();
  }

  let last = null;
  function render(m) {
    last = m;
    const { status: s, chat } = m;
    wantDock = s.dock; hasVideo = s.hasVideo; paintDock();
    if (!wantDock && docked) undock();
    countdown(s.hold);
    pair.title = s.direct ? 'Connected directly' : s.partner ? 'Connected through the relay' : '';
    for (const p of [pair, pillPair]) p.classList.toggle('on', !!s.partner);
    who.textContent = s.partner ? `With ${s.partner.name}` : 'bubsparty';
    const [text, go] = bannerFor(s);
    action = go === 'Join' ? 'call' : 'go';
    if (go) bannerBtn.textContent = toastBtn.textContent = go;
    callBtn.classList.toggle('ring', !!s.partner?.inCall && !s.inCall);
    bannerText.textContent = text; bannerBtn.hidden = !go; banner.hidden = !text;
    if (text !== sticky) { sticky = text; if (text) showToast(text, !go, true); else hideToast(); }

    const pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    for (const c of chat) {
      if (shown.has(c.id)) continue;
      shown.add(c.id);
      log.append(el('div', { className: `line ${c.kind}${first ? '' : ' fresh'}`, textContent: c.text }));
      if (minimised && !first && c.kind !== 'me') {
        if (c.kind === 'them') { unread++; count.textContent = unread; count.hidden = false; pill.classList.add('new'); }
        showToast(c.text, true);
      }
    }
    while (log.childElementCount > 200) log.firstElementChild.remove();
    if (pinned || first) log.scrollTop = log.scrollHeight;
    first = false;
  }

  function float(emoji) {
    const n = el('div', { className: 'float', textContent: emoji });
    n.style.right = `${20 + Math.random() * 160}px`;
    wrap.append(n);
    setTimeout(() => n.remove(), 2600);
  }

  for (const e of ['❤️', '😂', '😭', '😱', '😘']) {
    const b = el('button', { type: 'button', textContent: e, ariaLabel: `Send ${e}` });
    b.addEventListener('click', () => { post({ t: 'react', emoji: e }); float(e); });
    emojis.append(b);
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    post({ t: 'chat', text: input.value }); input.value = ''; log.scrollTop = log.scrollHeight;
  });
  // Typing a space in chat must not pause the video.
  for (const n of ['keydown', 'keyup', 'keypress']) host.addEventListener(n, (e) => e.stopPropagation());
  minBtn.addEventListener('click', () => setMin(true));
  for (const b of [bannerBtn, toastBtn]) b.addEventListener('click', () => post({ t: action }));
  goBtn.addEventListener('click', () => post({ t: 'countdown' }));
  callBtn.addEventListener('click', () => post({ t: 'call' }));

  // ---------- dragging ----------
  let drag = null, dragged = false;
  function place(right, bottom) {
    const r = wrap.getBoundingClientRect();
    host.style.right = `${Math.max(8, Math.min(right, innerWidth - r.width - 8))}px`;
    host.style.bottom = `${Math.max(8, Math.min(bottom, innerHeight - r.height - 8))}px`;
  }
  const keepOnScreen = () => !docked && place(parseFloat(host.style.right), parseFloat(host.style.bottom));
  for (const handle of [header, pill]) {
    handle.addEventListener('pointerdown', (e) => {
      if (docked || e.target.closest('.icon')) return;
      dragged = false;
      drag = { x: e.clientX, y: e.clientY, r: parseFloat(host.style.right), b: parseFloat(host.style.bottom) };
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) dragged = true;
      if (dragged) place(drag.r + drag.x - e.clientX, drag.b + drag.y - e.clientY);
    });
    for (const n of ['pointerup', 'pointercancel']) handle.addEventListener(n, () => { drag = null; });
  }
  pill.addEventListener('click', () => { if (!dragged) setMin(false); });

  // ---------- docking beside the movie ----------
  // Two ways to make room. 'narrow' makes the page narrower, which suits most layouts.
  // 'scale' shrinks the page as a picture, for players that are pinned to the whole window.
  // Afterwards we look at the result. If the movie still sits under the chat, we float instead.
  const SIDE = 336;
  let wantDock = true, hasVideo = false, docked = '', busy = false, tries = 0, page = '', gone = 0;
  let refusedUntil = 0, ourResize = false, resizeTimer = 0;
  const room = new CSSStyleSheet();
  const width = () => document.documentElement.clientWidth;

  function movie() {
    let best = null, most = 0;
    for (const n of document.querySelectorAll('video, iframe, disney-web-player')) {
      const r = n.getBoundingClientRect(), a = r.width * r.height;
      if (a > most) { most = a; best = n; }
    }
    return best && best.getBoundingClientRect().width > width() * 0.4 ? best : null;
  }
  const canDock = () => wantDock && hasVideo && !minimised && !document.fullscreenElement && width() >= 900;

  function makeRoom(how) {
    const w = width(), r = (w - SIDE) / w;
    room.replaceSync(how === 'narrow'
      ? `html { width: auto !important; max-width: none !important; min-height: 100vh !important; margin: 0 ${SIDE}px 0 0 !important; position: relative !important; }`
      : how === 'scale'
        ? `html { overflow: hidden !important; background: #000 !important; }
           body { width: ${w}px !important; max-width: none !important; height: 100vh !important; margin: 0 !important; position: relative !important;
             transform-origin: 0 0 !important; transform: translateY(${((1 - r) * innerHeight / 2).toFixed(1)}px) scale(${r.toFixed(5)}) !important; }`
        : '');
    const mine = document.adoptedStyleSheets.includes(room);
    if (how && !mine) document.adoptedStyleSheets = [...document.adoptedStyleSheets, room];
    if (!how && mine) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== room);
    ourResize = true; dispatchEvent(new Event('resize')); ourResize = false; // players that measure themselves
  }
  function fits(before) {
    const m = movie(), edge = width() - SIDE + 4;
    if (!m) return false;
    const r = m.getBoundingClientRect();
    if (r.right > edge || r.left < -4 || r.width * r.height < before * 0.35) return false;
    // Nothing that belongs to the player, such as its controls, may be hidden under the chat.
    for (const y of [0.1, 0.5, 0.97]) {
      const at = r.top + r.height * y;
      for (const n of document.elementsFromPoint(edge + SIDE - 24, Math.min(at, innerHeight - 4))) {
        if (n !== host && n !== document.documentElement && n !== document.body && n.getBoundingClientRect().right > edge) return false;
      }
    }
    return true;
  }
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  async function tryDock(asked = false) {
    if (busy || docked || !canDock()) return;
    const m = movie();
    if (!m) { if (asked) refuse(); return; }
    busy = true; tries++;
    const r = m.getBoundingClientRect(), before = r.width * r.height;
    const scrolls = document.documentElement.scrollHeight > innerHeight * 1.2;
    for (const how of scrolls ? ['narrow'] : ['narrow', 'scale']) {
      setDocked(how); makeRoom(how);
      await pause(450);
      if (docked !== how) { busy = false; return; } // left while we waited
      if (fits(before)) { tries = 0; busy = false; return; }
    }
    undock(); busy = false;
    if (asked) refuse();
  }
  function setDocked(how) {
    docked = how; wrap.classList.toggle('docked', !!how);
    if (how) { spot ??= [host.style.right, host.style.bottom]; host.style.right = host.style.bottom = '0px'; }
    else if (spot) { [host.style.right, host.style.bottom] = spot; spot = null; keepOnScreen(); }
    log.scrollTop = log.scrollHeight;
    paintDock();
  }
  let spot = null; // where the floating panel was
  function undock() { if (docked) { makeRoom(''); setDocked(''); } }
  function refuse() {
    refusedUntil = Date.now() + 5000;
    if (last) render(last);
    setTimeout(() => { if (last) render(last); }, 5100);
  }

  const DOCK = 'M6.500 5h11a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM14.500 5v14';
  const FLOAT = 'M6.500 5h11a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM13 11.500h4.500V16H13Z';
  let drawn = null;
  function paintDock() {
    dockBtn.hidden = !!document.fullscreenElement || width() < 900;
    if (drawn === !!docked) return;
    drawn = !!docked;
    dockBtn.title = dockBtn.ariaLabel = docked ? 'Float over the movie' : 'Dock beside the movie';
    dockBtn.replaceChildren(icon(docked ? FLOAT : DOCK));
  }
  dockBtn.addEventListener('click', () => {
    const on = !docked;
    wantDock = on; post({ t: 'dock', on });
    if (on) tryDock(true); else undock();
  });

  // Sites change pages without reloading, so keep checking that docking still makes sense.
  function watchDock() {
    if (page !== location.href) { page = location.href; tries = 0; }
    if (busy) return;
    if (docked) {
      gone = canDock() && movie() ? 0 : gone + 1;
      if (gone >= 3) { gone = 0; undock(); }
      else if (!document.adoptedStyleSheets.includes(room)) makeRoom(docked); // the page replaced its styles
    } else if (tries < 2) tryDock();
  }
  const onResizeSoon = () => { if (ourResize) return; clearTimeout(resizeTimer); resizeTimer = setTimeout(onResize, 200); };

  // ---------- life cycle ----------
  // Full screen has no room beside the movie, so the chat shrinks to the bubble and comes back after.
  let openBefore = false;
  const onFull = () => {
    mount();
    if (document.fullscreenElement) { openBefore ||= !minimised; setMin(true); }
    else if (openBefore) { openBefore = false; setMin(false); }
    else keepOnScreen();
    paintDock();
  };
  const onResize = () => { tries = 0; if (docked) { undock(); tryDock(); } else keepOnScreen(); };
  function stop() {
    undock(); clearInterval(timer); host.remove(); window.__bubsUi = false;
    document.removeEventListener('fullscreenchange', onFull);
    removeEventListener('resize', onResizeSoon);
  }
  // The font comes as data because many sites block fonts from elsewhere.
  function useFont(data) {
    const f = new FontFace('BubsJakarta', Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { weight: '400 700' });
    f.load().then(() => document.fonts.add(f), () => {});
  }
  function connect() {
    try { port = chrome.runtime.connect({ name: 'ui' }); } catch { return stop(); }
    port.onMessage.addListener((m) => {
      if (m.stop) { port.disconnect(); stop(); }
      else if (m.t === 'ui') render(m);
      else if (m.t === 'font') useFont(m.data);
      else if (m.t === 'react') { float(m.emoji); if (minimised) showToast(m.emoji, true); }
    });
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; port = null; });
  }
  document.addEventListener('fullscreenchange', onFull);
  addEventListener('resize', onResizeSoon);
  timer = setInterval(() => { if (!port) connect(); if (!host.isConnected) mount(); watchDock(); }, 1000);
  mount(); connect();
})();
