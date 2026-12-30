// The chat bubble on top of the page. Runs in the top frame only.
(() => {
  if (window.__bubsUi) return;
  window.__bubsUi = true;

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .wrap { font: 14px/1.45 "Segoe UI", system-ui, sans-serif; color: #fff1e6; width: 300px; position: relative; }
    .wrap.min { width: auto; }
    button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 0; }
    button:focus-visible, input:focus-visible { outline: 2px solid #ffd9b8; outline-offset: 2px; }
    .panel { background: #241a1d; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column;
      height: min(420px, calc(100vh - 40px)); box-shadow: 0 12px 40px rgb(0 0 0 / .45); }
    .min .panel { display: none; }
    header { display: flex; align-items: center; gap: 8px; padding: 10px 8px 10px 14px; background: #33252a; cursor: grab; touch-action: none; user-select: none; }
    header:active { cursor: grabbing; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #8a767b; flex: none; }
    .dot.on { background: #7ddc9b; }
    .who { flex: 1; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .icon { width: 30px; height: 30px; border-radius: 8px; color: #d9c3c0; display: grid; place-items: center; }
    .icon[title="Video call"] { font-size: 17px; }
    .icon.ring { background: #ff6b57; }
    .go { font-weight: 700; font-size: 13px; }
    .big { position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none; font-size: min(38vh, 300px); font-weight: 800; color: #fff1e6; text-shadow: 0 6px 40px rgb(0 0 0 / .7); }
    .big[hidden] { display: none; }
    .icon:hover { background: #4a363c; color: #fff; }
    .banner { padding: 10px 14px; background: #ffd9b8; color: #3a2320; display: flex; gap: 10px; align-items: center; }
    .banner[hidden] { display: none; }
    .banner span { flex: 1; overflow-wrap: anywhere; }
    .banner button { background: #3a2320; color: #fff1e6; border-radius: 8px; padding: 5px 10px; font-weight: 600; flex: none; }
    .banner button[hidden] { display: none; }
    .log { flex: 1; overflow-y: auto; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; scrollbar-width: thin; scrollbar-color: #5a444a transparent; overscroll-behavior: contain; }
    .log > :first-child { margin-top: auto; }
    .line { max-width: 85%; padding: 7px 11px; border-radius: 14px; overflow-wrap: anywhere; white-space: pre-wrap; }
    .them { background: #44323a; align-self: flex-start; border-bottom-left-radius: 4px; }
    .me { background: #ff6b57; color: #2a1214; align-self: flex-end; border-bottom-right-radius: 4px; }
    .note { align-self: center; color: #c3adab; font-size: 12px; padding: 0; text-align: center; }
    .emojis { display: flex; justify-content: space-between; padding: 2px 12px; }
    .emojis button { font-size: 20px; width: 38px; height: 36px; border-radius: 10px; transition: transform .12s; }
    .emojis button:hover { background: #3d2d33; } .emojis button:active { transform: scale(.85); }
    form { padding: 8px 12px 12px; }
    input { width: 100%; font: inherit; color: #fff1e6; background: #3d2d33; border: 0; border-radius: 10px; padding: 9px 12px; }
    input::placeholder { color: #b9a3a2; }
    .pill { display: none; position: relative; width: 48px; height: 48px; border-radius: 50%; background: #241a1d; font-size: 21px; box-shadow: 0 4px 16px rgb(0 0 0 / .4); opacity: .55; transition: opacity .15s; }
    .pill:hover, .pill:focus-visible, .pill.new { opacity: 1; }
    .min .pill { display: grid; place-items: center; margin-left: auto; touch-action: none; }
    .count { position: absolute; top: -3px; right: -3px; min-width: 19px; height: 19px; border-radius: 10px; background: #ff6b57; color: #2a1214; font: 700 11px/19px "Segoe UI", sans-serif; padding: 0 5px; }
    .count[hidden] { display: none; }
    .toast { position: absolute; right: 0; bottom: calc(100% + 8px); width: max-content; max-width: 260px; background: #241a1d; border-radius: 12px; padding: 8px 12px; box-shadow: 0 4px 16px rgb(0 0 0 / .4); overflow-wrap: anywhere; }
    .toast[hidden] { display: none; }
    .toast button { display: block; margin-top: 6px; background: #ff6b57; color: #2a1214; border-radius: 8px; padding: 4px 10px; font-weight: 600; }
    .float { position: absolute; bottom: 60px; font-size: 40px; pointer-events: none; animation: rise 2.4s ease-out forwards; }
    @keyframes rise { 0% { transform: translateY(0) scale(.5); opacity: 0; } 15% { transform: translateY(-20px) scale(1.1); opacity: 1; } 100% { transform: translateY(-240px); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .float { animation: fade 1.6s forwards; } @keyframes fade { to { opacity: 0; } } }
  `;

  // Build with DOM calls only: message text is never treated as HTML.
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids); return n;
  };

  const host = el('div');
  host.style.cssText = 'position:fixed;inset:auto 20px 84px auto;margin:0;padding:0;border:0;background:transparent;overflow:visible;width:auto;height:auto;max-width:none;max-height:none;z-index:2147483647;color-scheme:dark;';
  const canPop = 'popover' in host;
  if (canPop) host.popover = 'manual';
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet];

  const dot = el('i', { className: 'dot' });
  const who = el('div', { className: 'who' });
  const minBtn = el('button', { className: 'icon', title: 'Hide chat', ariaLabel: 'Hide chat', textContent: '–' });
  const callBtn = el('button', { className: 'icon', title: 'Video call', ariaLabel: 'Video call', textContent: '📹' });
  const goBtn = el('button', { className: 'icon go', title: 'Start together: 3, 2, 1', ariaLabel: 'Start together with a countdown', textContent: '321' });
  const big = el('div', { className: 'big', hidden: true, role: 'status' });
  const header = el('header', {}, dot, who, goBtn, callBtn, minBtn);
  const bannerText = el('span');
  const bannerBtn = el('button', { textContent: 'Go there' });
  const banner = el('div', { className: 'banner', hidden: true, role: 'status' }, bannerText, bannerBtn);
  const log = el('div', { className: 'log', role: 'log' });
  const emojis = el('div', { className: 'emojis' });
  const input = el('input', { placeholder: 'Message', maxLength: 1000, autocomplete: 'off', ariaLabel: 'Message' });
  const form = el('form', {}, input);
  const panel = el('div', { className: 'panel' }, header, banner, log, emojis, form);
  const count = el('span', { className: 'count', hidden: true });
  const pill = el('button', { className: 'pill', title: 'Show chat', ariaLabel: 'Show chat' }, '💬', count);
  const toastText = el('span');
  const toastBtn = el('button', { textContent: 'Go there' });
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
    minimised = on; wrap.classList.toggle('min', on);
    if (!on) { unread = 0; hideToast(); log.scrollTop = log.scrollHeight; }
    count.hidden = !unread; pill.classList.toggle('new', unread > 0);
    keepOnScreen();
    if (on && sticky) showToast(sticky, bannerBtn.hidden, true);
  }
  function showToast(text, noButton, stay) {
    if (!minimised) return;
    toastText.textContent = text; toastBtn.hidden = noButton; toast.hidden = false;
    clearTimeout(toastTimer);
    if (!stay) toastTimer = setTimeout(() => { hideToast(); if (sticky) showToast(sticky, bannerBtn.hidden, true); }, 6000);
  }
  function hideToast() { clearTimeout(toastTimer); toast.hidden = true; }

  function bannerFor(s) {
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
      big.hidden = n < 1; big.textContent = n;
      if (n < 1) clearInterval(counter);
    };
    clearInterval(counter); counter = setInterval(draw, 100); draw();
  }

  function render({ status: s, chat }) {
    countdown(s.hold);
    dot.title = s.direct ? 'Connected directly' : s.partner ? 'Connected through the relay' : '';
    dot.classList.toggle('on', !!s.partner);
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
      log.append(el('div', { className: `line ${c.kind}`, textContent: c.text }));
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
  const keepOnScreen = () => place(parseFloat(host.style.right), parseFloat(host.style.bottom));
  for (const handle of [header, pill]) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.icon')) return;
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

  // ---------- life cycle ----------
  const onFull = () => { mount(); if (document.fullscreenElement) setMin(true); else keepOnScreen(); };
  function stop() {
    clearInterval(timer); host.remove(); window.__bubsUi = false;
    document.removeEventListener('fullscreenchange', onFull);
    removeEventListener('resize', keepOnScreen);
  }
  function connect() {
    try { port = chrome.runtime.connect({ name: 'ui' }); } catch { return stop(); }
    port.onMessage.addListener((m) => {
      if (m.stop) { port.disconnect(); stop(); }
      else if (m.t === 'ui') render(m);
      else if (m.t === 'react') { float(m.emoji); if (minimised) showToast(m.emoji, true); }
    });
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; port = null; });
  }
  document.addEventListener('fullscreenchange', onFull);
  addEventListener('resize', keepOnScreen);
  timer = setInterval(() => { if (!port) connect(); if (!host.isConnected) mount(); }, 1000);
  mount(); connect();
})();
