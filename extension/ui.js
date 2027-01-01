// The chat on top of the page. Runs in the top frame, and in a framed player while it is full screen.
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
    .panel, .cams, .pill, .toast { pointer-events: auto; }

    /* Floating: see-through until you use it, and it slides off to the right when there is nothing to read.
       No blur behind it, because blurring a moving picture costs power all the time. */
    .wrap:not(.docked):not(.min) { display: flex; flex-direction: column; }
    .wrap:not(.docked):not(.min) .cams { order: 1; margin: 8px 0 0; }
    .wrap:not(.docked) .panel { background: rgb(23 16 18 / .68); text-shadow: 0 1px 2px rgb(23 8 10 / .6); transition: transform .5s var(--spring), background-color .35s var(--spring), visibility 0s; }
    .wrap:not(.docked) .plate { background: rgb(33 24 27 / .3); }
    .wrap:not(.docked) .note, .wrap:not(.docked) .meta, .wrap:not(.docked) .icon { color: var(--cream); }
    .wrap:not(.docked) input::placeholder { color: var(--soft); }
    .wrap:not(.docked) .me, .wrap:not(.docked) .cta { text-shadow: none; }
    .wrap:not(.docked) .panel:hover, .wrap:not(.docked) .panel:focus-within { background: rgb(23 16 18 / .9); }
    .wrap.tucked:not(.docked) .panel { transform: translateX(var(--out, 120%)); visibility: hidden; transition: transform .5s var(--spring), visibility 0s .5s; }
    .edge { display: none; position: fixed; top: 0; right: 0; width: 6px; height: 100vh; pointer-events: auto; }
    .wrap:not(.docked):not(.min) .edge { display: block; }
    @keyframes open { from { transform: translateY(14px) scale(.96); opacity: 0; } }
    header { display: flex; align-items: center; gap: 0; padding: 4px 1px 8px 8px; cursor: grab; touch-action: none; user-select: none; }
    header:active { cursor: grabbing; }
    .who { flex: 1; min-width: 0; margin-left: 8px; font-weight: 600; letter-spacing: -.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .icon { flex: none; width: 34px; height: 36px; border-radius: 50%; color: var(--soft); display: grid; place-items: center; }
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
    .wrap.docked { width: 336px; height: 100vh; display: flex; flex-direction: column; background: var(--ink); }
    .docked .panel { flex: 1; min-height: 0; height: auto; padding: 6px 6px 8px; border-radius: 0; box-shadow: inset 1px 0 0 var(--line); animation: dock .5s var(--spring); }
    .docked header { cursor: default; padding: 6px 3px 8px 10px; }
    header .icon:not(.go) { width: 32px; }
    .docked .big { right: 336px; }
    @keyframes dock { from { transform: translateX(100%); } }

    /* Both cameras. In the empty space under the movie if there is any, otherwise with the chat. */
    .cams { display: none; flex: none; width: 100%; height: 94px; margin: 0 0 8px; border: 0; border-radius: 21px; background: var(--ink); box-shadow: var(--lift); }
    .cam .cams { display: block; }
    .cam .panel { height: min(440px, calc(100vh - 142px)); }
    .min .cams { width: 270px; height: 81px; }
    .docked .cams { height: 104px; margin: 0; border-radius: 0; box-shadow: none; }
    .docked.strip .cams { position: fixed; left: 0; bottom: 0; width: var(--stripW); height: var(--stripH); }
    .deck.cam .go, .deck.cam .emojis { display: none; } /* they sit between the cameras instead */

    .plate { flex: 1; min-height: 0; display: flex; flex-direction: column; border-radius: 21px; background: var(--core); box-shadow: inset 0 0 0 1px var(--line), inset 0 1px 0 rgb(255 241 230 / .06); overflow: hidden; }
    .banner { margin: 6px 6px 0; padding: 9px 9px 9px 13px; min-height: 40px; border-radius: 15px; background: rgb(255 217 184 / .11); color: var(--peach); font-size: 13px; font-weight: 500; line-height: 1.4; display: flex; gap: 10px; align-items: center; animation: say .4s var(--spring); }
    .banner span { flex: 1; overflow-wrap: anywhere; }
    .cta { background: var(--peach); color: #3a2320; border-radius: 15px; min-height: 30px; padding: 0 13px; font-size: 13px; font-weight: 600; flex: none; }
    .cta:hover { background: #ffe6cf; }
    .log { flex: 1; overflow-y: auto; padding: 14px 12px 10px; display: flex; flex-direction: column; scrollbar-width: thin; scrollbar-color: #4a393e transparent; overscroll-behavior: contain; }
    .meta + .line { margin-top: 9px; }
    .line.start { margin-top: 14px; }
    .log > :first-child { margin-top: auto; }
    .line { position: relative; flex: none; max-width: 84%; margin-top: 3px; padding: 8px 13px; border-radius: 18px; overflow-wrap: anywhere; white-space: pre-wrap; }
    .fresh { animation: say .4s var(--spring); }
    @keyframes say { from { transform: translateY(8px); opacity: 0; } }
    .them.line { background: var(--raised); align-self: flex-start; margin-left: 34px; max-width: calc(84% - 22px); }
    .them.end { border-bottom-left-radius: 6px; } .me.end { border-bottom-right-radius: 6px; }
    .line .face { position: absolute; left: -34px; bottom: 0; width: 26px; height: 26px; }
    .me { background: var(--coral); color: #2a1214; font-weight: 500; align-self: flex-end; }
    .note { align-self: center; color: #b39e9b; font-size: 12px; margin-top: 14px; padding: 0; text-align: center; }
    .emojis { display: flex; justify-content: space-between; padding: 2px 10px 8px; }
    .emojis button { font-size: 20px; line-height: 1; width: 42px; height: 38px; border-radius: 19px; }
    .emojis button:hover { background: var(--raised); transform: translateY(-2px) scale(1.08); } .emojis button:active { transform: scale(.88); }
    .line.gif, .line.emoji { padding: 0; background: none; line-height: 0; }
    .line.emoji { font-size: 34px; line-height: 1.25; text-shadow: none; }
    .gif img { width: 200px; max-width: 100%; height: auto; border-radius: 18px; background: var(--raised); }
    .gif.them.end img { border-bottom-left-radius: 6px; } .gif.me.end img { border-bottom-right-radius: 6px; }

    .time { font-weight: 600; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
    .note + .note { margin-top: 3px; }
    .meta { flex: none; margin: 4px 5px 0; font-size: 11px; line-height: 1.3; color: var(--soft); font-variant-numeric: tabular-nums; }
    .meta:empty { display: none; } .meta.mine { align-self: flex-end; } .meta.theirs { margin-left: 39px; }
    .typing { display: flex; gap: 4px; padding: 13px 14px; }
    .typing i { width: 6px; height: 6px; border-radius: 50%; background: var(--soft); animation: dot 1.2s infinite var(--spring); }
    .typing i:nth-child(2) { animation-delay: .15s; } .typing i:nth-child(3) { animation-delay: .3s; }
    @keyframes dot { 0%, 60%, 100% { transform: none; opacity: .5; } 30% { transform: translateY(-4px); opacity: 1; } }

    .gifs { display: none; flex: 1; min-height: 0; flex-direction: column; gap: 6px; padding: 7px 7px 0; }
    .picking .gifs { display: flex; } .picking .log, .picking .emojis { display: none !important; }
    .gifs input { height: 38px; padding: 0 14px; border-radius: 15px; flex: none; }
    .from { display: flex; gap: 6px; } .from input { flex: 1; min-width: 0; width: 0; font-size: 13px; }
    .from button { flex: none; height: 38px; padding: 0 13px; border-radius: 15px; font-size: 13px; font-weight: 600; box-shadow: inset 0 0 0 1px var(--line); }
    .from button[aria-pressed="true"] { background: var(--peach); color: #3a2320; text-shadow: none; }
    .grid { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 5px; align-content: start; border-radius: 14px; scrollbar-width: thin; scrollbar-color: #4a393e transparent; overscroll-behavior: contain; }
    .grid .cta { grid-column: 1 / -1; justify-self: center; height: 38px; border-radius: 19px; text-shadow: none; }
    .grid button:not(.cta) { display: block; height: 104px; border-radius: 13px; overflow: hidden; background: var(--raised); }
    .grid img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .grid p { grid-column: 1 / -1; margin: 28px 14px; text-align: center; text-wrap: balance; }
    .by { flex: none; margin: 0 0 7px; font-size: 11px; text-align: center; color: var(--soft); }
    .emojis .brb { width: auto; padding: 0 11px; font-size: 13px; font-weight: 600; box-shadow: inset 0 0 0 1px var(--line); }
    .rate { flex: none; position: relative; margin: 6px 6px 0; padding: 14px 14px 13px; border-radius: 15px; background: var(--raised); text-align: center; animation: say .4s var(--spring); }
    .rate b { display: block; padding: 0 22px; font-weight: 600; text-wrap: balance; } .rate p { margin: 6px 0 0; font-size: 13px; color: var(--soft); }
    .rate .x { position: absolute; top: 6px; right: 6px; width: 28px; height: 28px; } .rate .x svg { width: 14px; height: 14px; }
    .hearts { display: flex; justify-content: center; gap: 2px; margin-top: 8px; }
    .hearts button { width: 42px; height: 38px; display: grid; place-items: center; } .hearts button:hover { transform: translateY(-2px); }
    .hearts svg { width: 26px; height: 26px; stroke: var(--peach); transition: fill .2s var(--spring), stroke .2s var(--spring); } .hearts .on svg, .scores .on { fill: var(--coral); stroke: var(--coral); }
    .scores { display: grid; grid-template-columns: auto auto; justify-content: center; align-items: center; gap: 7px 12px; margin-top: 10px; font-size: 13px; text-align: left; }
    .scores span { display: flex; gap: 3px; } .scores svg { width: 18px; height: 18px; stroke: rgb(255 217 184 / .5); animation: open .5s var(--spring) both; }

    .away { position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none; }
    .docked .away { right: 336px; } .docked.strip.cam .away { bottom: var(--stripH); }
    .away > div { pointer-events: auto; padding: 22px 26px; border-radius: 26px; background: rgb(23 16 18 / .92); box-shadow: var(--lift); text-align: center; animation: open .42s var(--spring); }
    .away .face { display: block; width: 52px; height: 52px; margin: 0 auto 10px; } .away b { display: block; font-size: 17px; font-weight: 600; letter-spacing: -.01em; }
    .away p { margin: 3px 0 0; color: var(--soft); font-variant-numeric: tabular-nums; } .away .row { display: flex; justify-content: center; gap: 8px; margin-top: 15px; }
    .away .cta { min-height: 38px; padding: 0 16px; border-radius: 19px; } .away .cta.quiet, .away .cta.quiet:hover { background: var(--raised); color: var(--cream); }
    .guide { display: none; flex: 1; min-height: 0; flex-direction: column; padding: 0 7px 7px; }
    .tips { flex: 1; min-height: 0; overflow-y: auto; padding: 15px 8px 4px; font-size: 13px; line-height: 1.45; scrollbar-width: thin; scrollbar-color: #4a393e transparent; overscroll-behavior: contain; }
    .helping .guide { display: flex; } .helping .log, .helping .emojis, .helping .gifs { display: none !important; }
    .guide b { display: block; font-weight: 600; } .guide p { margin: 1px 0 12px; color: var(--soft); }
    .guide .cta { margin-top: 7px; min-height: 38px; border-radius: 19px; text-shadow: none; }
    .icon[aria-pressed="true"] { background: var(--peach); color: #3a2320; }
    form { position: relative; margin: 0; padding: 5px 0 0; }
    input { width: 100%; height: 44px; font: inherit; color: var(--cream); background: transparent; border: 0; border-radius: 21px; padding: 0 48px 0 15px; box-shadow: inset 0 0 0 1px var(--line); transition: box-shadow .3s var(--spring); }
    input:focus { outline: 0; box-shadow: inset 0 0 0 1.5px var(--peach); }
    input::placeholder { color: #a08b88; }
    .send { position: absolute; right: 5px; bottom: 5px; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--coral); color: #2a1214; }
    .send svg { width: 17px; height: 17px; stroke-width: 1.8; }
    input:placeholder-shown + .send { opacity: 0; transform: scale(.7); visibility: hidden; }
    .gifbtn { position: absolute; right: 6px; bottom: 6px; height: 32px; padding: 0 11px; border-radius: 16px; font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--soft); box-shadow: inset 0 0 0 1px var(--line); visibility: hidden; opacity: 0; }
    input:placeholder-shown ~ .gifbtn { visibility: visible; opacity: 1; }
    .gifbtn:hover { background: var(--raised); color: var(--cream); } .gifbtn[aria-pressed="true"] { background: var(--peach); color: #3a2320; }

    .pill { display: none; position: relative; width: 50px; height: 50px; border-radius: 50%; background: var(--ink); box-shadow: var(--lift); opacity: .6; }
    .pill .pair { width: 28px; }
    .pill:hover, .pill:focus-visible, .pill.new { opacity: 1; }
    .min .pill { display: grid; place-items: center; margin-left: auto; touch-action: none; animation: open .42s var(--spring); }
    .mute .pill { display: none !important; }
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
  host.style.cssText = 'position:fixed;inset:auto 20px 84px auto;margin:0;padding:0;border:0;background:transparent;overflow:visible;visibility:visible;opacity:1;pointer-events:none;transform:none;width:auto;height:auto;max-width:none;max-height:none;z-index:2147483647;color-scheme:dark;';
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
  const helpBtn = el('button', { className: 'icon', title: 'What you can do', ariaLabel: 'What you can do', ariaPressed: 'false' }, icon('M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM12 11v5M12 7.900v.1'));
  const header = el('header', {}, pair, who, goBtn, callBtn, dockBtn, helpBtn, minBtn);
  const bannerText = el('span');
  const bannerBtn = el('button', { className: 'cta', textContent: 'Go there' });
  const banner = el('div', { className: 'banner', hidden: true, role: 'status' }, bannerText, bannerBtn);
  const log = el('div', { className: 'log', role: 'log' });
  const emojis = el('div', { className: 'emojis' });
  const input = el('input', { placeholder: 'Say something', maxLength: 1000, autocomplete: 'off', ariaLabel: 'Message' });
  const gifBtn = el('button', { type: 'button', className: 'gifbtn', textContent: 'GIF', title: 'Send a GIF', ariaPressed: 'false' });
  const gifSearch = el('input', { placeholder: 'Search KLIPY', maxLength: 60, autocomplete: 'off', ariaLabel: 'Search GIFs' });
  const gifFrom = el('input', { placeholder: 'Movie or show', maxLength: 60, autocomplete: 'off', ariaLabel: 'Movie or show the GIFs are from', title: 'Only GIFs matching this title. Change it if it is wrong.' });
  const gifAll = el('button', { type: 'button', textContent: 'All GIFs', ariaPressed: 'false', title: 'Search without the title' });
  const grid = el('div', { className: 'grid' });
  const gifs = el('div', { className: 'gifs' }, gifSearch, el('div', { className: 'from' }, gifFrom, gifAll), grid, el('p', { className: 'by', textContent: 'Powered by KLIPY' }));
  const form = el('form', {}, input, el('button', { className: 'send', title: 'Send', ariaLabel: 'Send' }, icon('M12 19V5.500M6 11.500l6-6 6 6')), gifBtn);
  const settingsBtn = el('button', { type: 'button', className: 'cta', textContent: 'Settings' });
  const guide = el('div', { className: 'guide' }, el('div', { className: 'tips' }, ...globalThis.BubsLook.GUIDE.flatMap(([title, text]) => [el('b', { textContent: title }), el('p', { textContent: text })])), settingsBtn);
  const plate = el('div', { className: 'plate' }, banner, gifs, guide, log, emojis);
  const panel = el('div', { className: 'panel' }, header, plate, form);
  const count = el('span', { className: 'count', hidden: true });
  const pill = el('button', { className: 'pill', title: 'Show chat', ariaLabel: 'Show chat' }, pillPair, count);
  const toastText = el('span');
  const toastBtn = el('button', { className: 'cta', textContent: 'Go there' });
  const toast = el('div', { className: 'toast', hidden: true, role: 'status' }, toastText, toastBtn);
  const cams = el('iframe', { className: 'cams', title: 'Video call' });
  const edge = el('div', { className: 'edge' });
  const rateBox = el('div', { className: 'rate', hidden: true });
  log.before(rateBox);
  const awayBox = el('div', { className: 'away', hidden: true });
  const wrap = el('div', { className: 'wrap' }, cams, panel, toast, pill, big, awayBox, edge);
  root.append(wrap);

  let port = null, minimised = false, unread = 0, toastTimer = 0, sticky = '', action = 'go', first = true, timer = 0;
  const shown = new Set();
  const post = (m) => { try { port?.postMessage(m); } catch { /* reconnecting */ } };

  // While something is full screen, browsers ignore clicks on everything outside it. So the chat
  // has to live inside whatever is full screen. Returns null when another frame should show it.
  const TOP = window === top;
  const shadow = (n) => { try { return chrome.dom.openOrClosedShadowRoot(n); } catch { return null; } };
  function fullscreen() {
    let f = document.fullscreenElement;
    for (let inner; f && (inner = shadow(f)?.fullscreenElement);) f = inner;
    return f;
  }
  function home() {
    const f = fullscreen();
    if (!f) return TOP ? document.documentElement : null;
    if (f.tagName === 'IFRAME') return null;
    if (f.tagName === 'VIDEO') return document.documentElement; // cannot hold anything: messages show, clicks do not work
    return shadow(f) ?? f;
  }
  function mount() {
    const at = home();
    if (!at) return host.remove();
    if (host.parentNode !== at) at.append(host);
    wrap.classList.toggle('mute', fullscreen()?.tagName === 'VIDEO');
    raise();
  }
  // The top layer is the only place visible above a full-screen video.
  function raise() {
    if (!canPop) return;
    const focused = root.activeElement;
    try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); } catch { /* page is going away */ }
    focused?.focus();
  }

  // ---------- hiding by itself ----------
  // The floating chat leaves once you had time to read, and comes back for a new message or
  // when the mouse touches the right edge of the window.
  let tucked = false, tuckTimer = 0, held = false, lastKey = 0, readUntil = 0;
  const floating = () => !docked && !minimised;
  function tuck(on) {
    clearTimeout(tuckTimer);
    on &&= floating();
    if (on === tucked) return;
    tucked = on;
    if (on) {
      panel.style.setProperty('--out', `${Math.ceil(innerWidth - wrap.getBoundingClientRect().left + 40)}px`);
      root.activeElement?.blur(); pickGifs(false); help(false);
    }
    wrap.classList.toggle('tucked', on);
    if (!on) log.scrollTop = log.scrollHeight;
  }
  function tuckSoon(ms) {
    clearTimeout(tuckTimer);
    if (!floating()) return;
    tuckTimer = setTimeout(() => {
      const now = Date.now();
      if (held || drag || input.value || document.hidden || now < readUntil || now - lastKey < 5000) tuckSoon(1000);
      else tuck(true);
    }, ms);
  }
  function peek(ms) {
    if (!floating()) return;
    readUntil = Math.max(readUntil, Date.now() + ms);
    tuck(false); tuckSoon(ms);
  }
  edge.addEventListener('pointerenter', () => { held = true; tuck(false); });
  edge.addEventListener('pointerleave', () => { held = false; tuckSoon(1800); });
  panel.addEventListener('pointerenter', () => { held = true; });
  panel.addEventListener('pointerleave', () => { held = false; tuckSoon(1500); });
  // A quick flick can jump over the edge, or land on the page's scrollbar.
  const onLeave = (e) => { if (e.clientX > innerWidth - 40 && tucked) peek(1800); };

  // ---------- GIFs ----------
  let asked = 0, gifTimer = 0, haveKey = false, shownFor = null;
  function pickGifs(on) {
    if (on) help(false);
    plate.classList.toggle('picking', on); gifBtn.ariaPressed = String(on);
    if (on) { gifSearch.focus(); findGifs(); }
  }
  function help(on) {
    if (on) pickGifs(false);
    plate.classList.toggle('helping', on); helpBtn.ariaPressed = String(on);
    if (!on) log.scrollTop = log.scrollHeight;
  }
  helpBtn.addEventListener('click', () => help(!plate.classList.contains('helping')));
  settingsBtn.addEventListener('click', () => { help(false); post({ t: 'settings' }); });
  const say = (text) => grid.replaceChildren(el('p', { textContent: text }));
  function findGifs() {
    clearTimeout(gifTimer);
    const all = gifAll.ariaPressed === 'true', from = all ? '' : gifFrom.value.trim();
    if (!haveKey) { shownFor = null; say('GIFs need a free KLIPY key, once.'); const b = el('button', { type: 'button', className: 'cta', textContent: 'Add the key' }); b.addEventListener('click', () => post({ t: 'settings', at: 'gifs' })); grid.append(b); return; }
    if (!all && !from) { shownFor = null; return say('Type the name of the movie or show above.'); }
    const q = `${from} ${gifSearch.value.trim()}`.trim();
    if (q === shownFor) return;
    shownFor = q; say('Searching…');
    post({ t: 'gifs', n: ++asked, q });
  }
  function showGifs(m) {
    if (m.n !== asked) return; // an older search
    if (m.error) { shownFor = null; return say(m.error); }
    if (!m.items.length) return say(gifAll.ariaPressed === 'true' ? 'Nothing found.' : 'No GIFs found for this title. Try “All GIFs”.');
    grid.scrollTop = 0;
    grid.replaceChildren(...m.items.map((g) => {
      const b = el('button', { type: 'button', title: g.send.title }, gifImage(g.small));
      b.addEventListener('click', () => { post({ t: 'gif', gif: g.send }); pickGifs(false); });
      return b;
    }));
  }
  // Not loading: 'lazy', because then the browser applies the site's own rules and may block the picture.
  const gifImage = (g) => {
    const n = el('img', { referrerPolicy: 'no-referrer', decoding: 'async', alt: g.title, width: g.w, height: g.h });
    n.src = g.url; return n;
  };
  const gifSoon = () => { clearTimeout(gifTimer); gifTimer = setTimeout(findGifs, 600); };
  gifBtn.addEventListener('click', () => pickGifs(!plate.classList.contains('picking')));
  gifSearch.addEventListener('input', gifSoon);
  gifFrom.addEventListener('input', gifSoon);
  gifFrom.addEventListener('change', () => post({ t: 'gifTitle', title: gifFrom.value }));
  gifAll.addEventListener('click', () => { gifAll.ariaPressed = String(gifAll.ariaPressed !== 'true'); findGifs(); });
  gifs.addEventListener('keydown', (e) => { if (e.key === 'Enter') findGifs(); else if (e.key === 'Escape') { pickGifs(false); input.focus(); } });

  // ---------- typing and seen ----------
  const typing = el('div', { className: 'line them start end typing', hidden: true, ariaLabel: 'Typing' }, el('i'), el('i'), el('i'));
  let typingTimer = 0, typedAt = 0;
  const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  function showTyping(on) {
    clearTimeout(typingTimer);
    const stay = atEnd();
    typing.hidden = !on;
    if (on) { log.append(typing); typingTimer = setTimeout(() => showTyping(false), 4000); if (stay) log.scrollTop = log.scrollHeight; }
  }
  input.addEventListener('input', () => {
    if (!input.value.trim() || Date.now() - typedAt < 2000) return;
    typedAt = Date.now(); post({ t: 'typing' });
  });
  // A message counts as seen once the chat is on the screen with that message in it.
  let told = '';
  function markSeen() {
    const mid = last?.chat.findLast((c) => c.kind === 'them')?.mid;
    if (!mid || mid === told || document.hidden || minimised || tucked || !host.isConnected || plate.matches('.picking, .helping')) return;
    told = mid; post({ t: 'seen', mid });
  }
  // Messages someone sends in a row form one block. The block has their picture, and the time
  // appears once for everything sent within the same minute.
  const clock = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
  const day = new Intl.DateTimeFormat([], { weekday: 'long', hour: 'numeric', minute: '2-digit' });
  let block = null, mine = null, partnerFace = ''; // block: { kind, line, meta, time, at }
  const words = (b, s) => [s.times ? b.time : '', b === mine && b.id === s.seen ? 'Seen' : ''].filter(Boolean).join(' · ');
  function put(line, c) {
    if (c.kind === 'note') { block = null; log.append(line); return; }
    const time = c.at ? clock.format(c.at) : '', same = block?.kind === c.kind && c.at - block.at < 300000;
    line.classList.add('end');
    if (c.at) line.title = day.format(c.at);
    if (same) block.line.classList.remove('end'); else line.classList.add('start');
    const together = same && block.time === time;
    const meta = together ? block.meta : el('div', { className: `meta ${c.kind === 'me' ? 'mine' : 'theirs'}` });
    if (c.kind === 'them') line.append((same && block.line.querySelector('.face')) || globalThis.BubsLook.face(partnerFace));
    log.append(line, meta);
    block = { kind: c.kind, line, meta, time, at: c.at, id: c.id };
    blocks.add(block); if (together) for (const b of blocks) if (b !== block && b.meta === meta) blocks.delete(b);
    if (c.kind === 'me') mine = block;
  }
  const blocks = new Set();
  function paintMeta(s) {
    for (const b of blocks) {
      if (!b.meta.isConnected) { blocks.delete(b); continue; }
      const text = words(b, s);
      if (b.meta.textContent !== text) b.meta.textContent = text;
    }
    const face = s.partner?.face;
    if (face === undefined || face === partnerFace) return;
    partnerFace = face;
    for (const old of log.querySelectorAll('.face')) old.replaceWith(globalThis.BubsLook.face(face));
  }
  function fill(line, c) {
    if (c.gif) return line.append(gifImage(c.gif));
    if (c.kind === 'note') return line.append(c.text);
    for (const { text, time } of globalThis.BubsCore.splitTimes(c.text)) {
      if (time === undefined) { line.append(text); continue; }
      const b = el('button', { type: 'button', className: 'time', textContent: text, title: 'Jump there, for both of you' });
      b.addEventListener('click', () => { if (time < last.status.length) post({ t: 'jump', time }); });
      line.append(b);
    }
  }

  // ---------- keyboard shortcuts ----------
  function onKey(name) {
    if (!host.isConnected || wrap.classList.contains('mute')) return;
    const picking = plate.classList.contains('picking'), inside = !!root.activeElement;
    if (inside && picking === (name === 'gif')) { // pressed again: close
      if (name === 'gif') { pickGifs(false); input.focus(); } else if (floating()) tuck(true); else input.blur();
      return;
    }
    if (minimised) setMin(false);
    held = false; peek(12000); window.focus();
    if (name === 'gif') pickGifs(true); else { pickGifs(false); help(false); input.focus(); }
  }

  function setMin(on) {
    held = false; if (on) tuck(false);
    minimised = on; if (on) undock(); wrap.classList.toggle('min', on);
    if (!on) { unread = 0; hideToast(); log.scrollTop = log.scrollHeight; }
    count.hidden = !unread; pill.classList.toggle('new', unread > 0);
    keepOnScreen();
    if (on && sticky) showToast(sticky, bannerBtn.hidden, true);
    if (!on) { tryDock(); tuckSoon(6000); }
  }
  function showToast(text, noButton, stay) {
    if (!minimised) return;
    toastText.textContent = text; toastBtn.hidden = noButton; toast.hidden = false;
    clearTimeout(toastTimer);
    if (!stay) toastTimer = setTimeout(() => { hideToast(); if (sticky) showToast(sticky, bannerBtn.hidden, true); }, 6000);
  }
  function hideToast() { clearTimeout(toastTimer); toast.hidden = true; }

  function bannerFor(s) {
    if (Date.now() < refusedUntil) return [refusedText];
    const name = s.partner?.name ?? 'your partner';
    if (s.goTo) return [`${name} is on “${s.goTo.title || new URL(s.goTo.url).hostname}”`, 'Go there'];
    if (!s.online) return ['Connecting…'];
    if (s.blocked) return ['Press play on the video to catch up'];
    if (s.quiet) return ['Click the movie to turn the sound on'];
    if (!s.partner) return ['Waiting for your partner to join', 'Invite'];
    if (!s.hasVideo) return ['Open a video here to start syncing'];
    if (s.hold?.kind === 'next') return [s.hold.mine ? `Waiting for ${name} to load this one` : 'Loading. You start together'];
    if (s.hold && s.hold.kind !== 'count') {
      const ad = s.hold.kind === 'ad';
      return [s.hold.mine ? (ad ? `${name} is waiting for your ad to finish` : `You are buffering. ${name} is waiting`)
        : `${ad ? `Waiting for ${name}’s ad to finish` : `${name} is buffering`}. Press play to go on without them.`];
    }
    if (s.mode === 'other' && s.hold?.kind !== 'count') return [`You and ${name} have different videos open`];
    if (s.partner.inCall && !s.inCall) return [`${name} is on a video call`, 'Join'];
    if (s.partner.blocked) return [`${name} needs to press play once`];
    return [''];
  }

  // ---------- be right back ----------
  let awayKey = '', awayTimes = [];
  const wait = (until) => { const s = Math.ceil((until - Date.now()) / 1000); return s > 0 ? `Back in ${globalThis.BubsCore.clock(s)}` : 'Back any moment'; };
  function tickAway() { for (const [n, until] of awayTimes) n.textContent = wait(until); }
  function showAway(s) {
    // Nothing covers the movie while it plays.
    const on = s.paused && s.hold?.kind !== 'count', mine = on && s.away !== null, theirs = on && s.partner && s.theirAway !== null;
    const key = `${mine}|${theirs}|${s.partner?.name}|${s.partner?.face}`;
    if (key !== awayKey) {
      awayKey = key; awayBox.hidden = !(mine || theirs); awayBox.replaceChildren(); awayTimes = [];
      const card = (title, face, ...more) => { const p = el('p'); awayTimes.push([p, 0]); awayBox.append(el('div', {}, globalThis.BubsLook.face(face), el('b', { textContent: title }), p, ...more)); };
      if (mine) {
        const more = el('button', { type: 'button', className: 'cta quiet', textContent: '+5 min' }), back = el('button', { type: 'button', className: 'cta', textContent: 'I’m back' });
        more.addEventListener('click', () => post({ t: 'later' })); back.addEventListener('click', () => post({ t: 'back' }));
        card(theirs ? 'You are both away' : 'You are away', s.face, el('div', { className: 'row' }, more, back));
      } else if (theirs) card(`${s.partner.name} will be right back`, s.partner.face);
    }
    if (awayTimes.length) { awayTimes[0][1] = Date.now() + (mine ? s.away : s.theirAway); tickAway(); }
  }

  // ---------- rating ----------
  let rateDrawn = '', rateWas = null;
  function showRate(s) {
    const r = s.rate, key = JSON.stringify([r, s.partner?.name]);
    if (key === rateDrawn) return;
    const news = r && (!rateWas || (!rateWas.theirs && r.theirs));
    rateWas = r;
    rateDrawn = key; rateBox.hidden = !r; rateBox.replaceChildren();
    if (!r) return;
    const name = s.partner?.name ?? 'your partner', x = el('button', { type: 'button', className: 'icon x', ariaLabel: 'Close rating' }, icon('M6 6l12 12M18 6L6 18'));
    x.addEventListener('click', () => post({ t: 'rated' }));
    const hearts5 = (n) => Array.from({ length: 5 }, (_, i) => { const h = icon(HEART, i < n ? 'on' : ''); h.style.animationDelay = `${i * 90}ms`; return h; });
    if (r.mine && r.theirs) {
      rateBox.append(el('b', { textContent: r.mine === r.theirs ? 'You agree!' : r.title || 'Your scores' }),
        el('div', { className: 'scores' }, 'You', el('span', { role: 'img', ariaLabel: `${r.mine} of 5` }, ...hearts5(r.mine)), name, el('span', { role: 'img', ariaLabel: `${r.theirs} of 5` }, ...hearts5(r.theirs))), x);
    } else if (r.mine) rateBox.append(el('b', { textContent: `You gave it ${r.mine} of 5` }), el('p', { textContent: `Both scores show when ${name} has chosen` }), x);
    else {
      const row = el('div', { className: 'hearts' }), all = [];
      for (let i = 1; i <= 5; i++) {
        const b = el('button', { type: 'button', ariaLabel: `${i} of 5` }, icon(HEART));
        const fill = (n) => all.forEach((h, k) => h.classList.toggle('on', k < n));
        for (const e of ['pointerenter', 'focus']) b.addEventListener(e, () => fill(i));
        for (const e of ['pointerleave', 'blur']) b.addEventListener(e, () => fill(0));
        b.addEventListener('click', () => post({ t: 'score', n: i }));
        all.push(b); row.append(b);
      }
      rateBox.append(el('b', { textContent: r.title ? `How was ${r.title}?` : 'How was it?' }), row, el('p', { textContent: r.chosen ? `${name} has chosen. Your turn` : 'Secret until you have both chosen' }), x);
    }
    if (news) { peek(10000); if (minimised) showToast(r.theirs && r.mine ? 'Both scores are in' : 'How was it? Open the chat to rate', true); }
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

  function showCams(on) {
    if (on === wrap.classList.contains('cam')) return;
    wrap.classList.toggle('cam', on);
    if (on) cams.src = chrome.runtime.getURL('cams.html'); else cams.removeAttribute('src');
    moveMovie();
    keepOnScreen();
  }

  const EMOJI = /^(?=.*\p{Extended_Pictographic})[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\s]{1,12}$/u; // only emoji: shown large, without a bubble
  let last = null;
  function render(m) {
    last = m;
    const { status: s, chat } = m;
    wantDock = s.dock; hasVideo = s.hasVideo; paintDock();
    if (!wants() && minimised && !wrap.classList.contains('mute')) { setMin(false); tuck(true); } // a floating chat hides at the edge, not in a bubble
    const newKey = s.gifs && !haveKey; haveKey = s.gifs;
    if (root.activeElement !== gifFrom && gifFrom.value !== s.gifTitle) { gifFrom.value = s.gifTitle; if (plate.classList.contains('picking')) gifSoon(); }
    else if (newKey && plate.classList.contains('picking')) findGifs();
    if (!wants() && docked) undock();
    showCams(!!s.cams);
    countdown(s.hold); showAway(s); showRate(s);
    pair.title = s.direct ? 'Connected directly' : s.partner ? 'Connected through the relay' : '';
    for (const p of [pair, pillPair]) p.classList.toggle('on', !!s.partner);
    who.textContent = who.title = s.partner?.name ?? 'bubsparty';
    goBtn.hidden = !s.partner; // nobody to start together with yet
    const [text, go] = bannerFor(s);
    action = { Join: 'call', Invite: 'invite' }[go] ?? 'go';
    if (go) bannerBtn.textContent = toastBtn.textContent = go;
    callBtn.classList.toggle('ring', !!s.partner?.inCall && !s.inCall);
    bannerText.textContent = text; bannerBtn.hidden = !go; banner.hidden = !text;
    if (text !== sticky) { sticky = text; if (text) showToast(text, !go, true); else hideToast(); if (text && s.partner) peek(5000); }

    const pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    for (const c of chat) {
      if (shown.has(c.id)) continue;
      shown.add(c.id);
      const line = el('div', { className: `line ${c.kind}${first ? '' : ' fresh'}${c.gif ? ' gif' : c.kind !== 'note' && EMOJI.test(c.text) ? ' emoji' : ''}` });
      fill(line, c);
      put(line, c);
      if (c.kind === 'them') showTyping(false);
      if (!first && c.show) peek(4000);
      if (!first && c.kind === 'them') peek(Math.min(12000, 5000 + (c.gif ? 2000 : c.text.length * 50)));
      if (minimised && !first && c.kind !== 'me') {
        if (c.kind === 'them') { unread++; count.textContent = unread; count.hidden = false; pill.classList.add('new'); }
        showToast(c.gif ? 'Sent a GIF' : c.text, true);
      }
    }
    while (log.childElementCount > 200) log.firstElementChild.remove();
    paintMeta(s);
    if (!typing.hidden) log.append(typing);
    if (pinned || first) log.scrollTop = log.scrollHeight;
    if (first) tuckSoon(8000);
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
  const brbBtn = el('button', { type: 'button', className: 'brb', textContent: 'brb', title: 'Pause and say you will be right back' });
  brbBtn.addEventListener('click', () => post({ t: 'brb' }));
  emojis.append(brbBtn);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    post({ t: 'chat', text: input.value }); input.value = ''; log.scrollTop = log.scrollHeight;
  });
  // Typing a space in chat must not pause the video.
  // Nor may a click in chat count as a click on the player around it.
  for (const n of ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchend', 'wheel', 'contextmenu']) host.addEventListener(n, (e) => e.stopPropagation());
  root.addEventListener('keydown', () => { lastKey = Date.now(); });
  minBtn.addEventListener('click', () => {
    if (document.fullscreenElement) { fullDock = false; undock(); }
    if (floating()) { held = false; tuck(true); } else setMin(true);
  });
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
  // Two ways to make room. 'scale' shrinks the page as a picture on the left. It sits in the middle,
  // and moves to the top during a call, which leaves a strip below for the cameras. 'narrow' makes the page narrower, for pages that scroll.
  // Afterwards we look at the result. If the movie still sits under the chat, we float instead.
  const SIDE = 336;
  let wantDock = true, fullDock = false, hasVideo = false, docked = '', busy = false, tries = 0, page = '', gone = 0;
  let refusedText = '', refusedUntil = 0, ourResize = false, resizeTimer = 0;
  const room = new CSSStyleSheet();
  const width = () => document.documentElement.clientWidth;

  function movie() {
    let best = null, most = 0;
    const look = (root) => {
      for (const n of root.querySelectorAll('video, iframe, disney-web-player')) {
        const r = n.getBoundingClientRect(), a = r.width * r.height;
        if (a > most) { most = a; best = n; }
      }
    };
    look(document);
    // Some players hide the video inside a custom element. Only search those when nothing else is found.
    const dig = (root, depth) => {
      for (const n of root.querySelectorAll('*')) {
        const inside = n !== host && n.localName.includes('-') && shadow(n);
        if (inside) { look(inside); if (depth) dig(inside, depth - 1); }
      }
    };
    if (!best) dig(document, 3);
    return best && best.getBoundingClientRect().width > width() * 0.4 ? best : null;
  }
  // The saved choice is for the window. In full screen the movie starts alone, and you dock there by pressing the button.
  const wants = () => (document.fullscreenElement ? fullDock : wantDock);
  const canDock = () => wants() && !minimised && width() >= 900
    && (document.fullscreenElement ? !!home() && fullscreen().tagName !== 'VIDEO' : TOP && hasVideo);

  // Full screen: shrink the whole player as a picture. The chat is inside the player but drawn in
  // the browser's top layer, which ignores this, so only the movie and its controls get smaller.
  let shrunk = null;
  const lift = (r) => (wrap.classList.contains('cam') ? 0 : Math.round((innerHeight * (1 - r)) / 2));
  const SLIDE = '.5s cubic-bezier(.32, .72, 0, 1)';
  // A call started or ended: slide the movie to its other place.
  function moveMovie() {
    const slide = !matchMedia('(prefers-reduced-motion: reduce)').matches, r = (width() - SIDE) / width();
    if (docked === 'scale') room.replaceSync(scaled(r, slide));
    else if (docked === 'full' && shrunk) {
      shrunk.f.style.setProperty('transition', slide ? `translate ${SLIDE}` : 'none', 'important');
      shrunk.f.style.setProperty('translate', `0px ${lift(r)}px`, 'important');
    }
  }
  const scaled = (r, slide) => `html { overflow: hidden !important; background: #000 !important; }
           body { width: ${width()}px !important; max-width: none !important; height: 100vh !important; margin: 0 !important; position: relative !important;
             transform-origin: 0 0 !important; transform: translateY(${lift(r)}px) scale(${r.toFixed(5)}) !important; ${slide ? `transition: transform ${SLIDE} !important;` : ''} }`;
  function shrinkPlayer(f) {
    const w = width(), css = { scale: String((w - SIDE) / w), translate: `0px ${lift((w - SIDE) / w)}px`, 'transform-origin': '0 0', transition: 'none' };
    shrunk = { f, old: Object.keys(css).map((k) => [k, f.style.getPropertyValue(k), f.style.getPropertyPriority(k)]) };
    for (const k in css) f.style.setProperty(k, css[k], 'important');
    strip((w - SIDE) / w);
    return f.getBoundingClientRect().right <= w - SIDE + 4;
  }
  // The space left under a movie that shrank to `r` of its size.
  function strip(r) {
    const h = Math.round(innerHeight * (1 - r)), w = width() - SIDE;
    wrap.classList.toggle('strip', h >= 90);
    wrap.classList.toggle('deck', h > 120 && w / h >= 4.8); // same numbers as cams.css
    wrap.style.setProperty('--stripH', `${h}px`); wrap.style.setProperty('--stripW', `${w}px`);
  }
  function growPlayer() {
    for (const [k, v, p] of shrunk?.old ?? []) shrunk.f.style.setProperty(k, v, p);
    shrunk = null;
  }

  function makeRoom(how) {
    if (how === 'full') return;
    growPlayer();
    const w = width(), r = (w - SIDE) / w;
    room.replaceSync(how === 'narrow'
      ? `html { width: auto !important; max-width: none !important; min-height: 100vh !important; margin: 0 ${SIDE}px 0 0 !important; position: relative !important; }`
      : how === 'scale'
        ? scaled(r)
        : '');
    const mine = document.adoptedStyleSheets.includes(room);
    if (how && !mine) document.adoptedStyleSheets = [...document.adoptedStyleSheets, room];
    if (!how && mine) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== room);
    strip(how === 'scale' ? r : 1);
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
      for (const n of document.elementsFromPoint(width() - 24, Math.min(at, innerHeight - 4))) {
        if (n !== host && n !== document.documentElement && n !== document.body && n.getBoundingClientRect().right > edge) return false;
      }
    }
    return true;
  }
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  async function tryDock(asked = false) {
    if (busy || docked || !canDock()) return;
    const f = fullscreen();
    if (f && f !== document.documentElement) {
      setDocked('full');
      if (!shrinkPlayer(f)) { undock(); if (asked) refuse(); }
      return;
    }
    const m = movie();
    if (!m) { if (asked) refuse(); return; }
    busy = true; tries++;
    const r = m.getBoundingClientRect(), before = r.width * r.height;
    const scrolls = !f && document.documentElement.scrollHeight > innerHeight * 1.2;
    for (const how of scrolls ? ['narrow'] : ['scale', 'narrow']) {
      setDocked(how); makeRoom(how);
      await pause(450);
      if (docked !== how) { busy = false; return; } // left while we waited
      if (fits(before)) { tries = 0; busy = false; return; }
    }
    undock(); busy = false;
    if (asked) refuse();
  }
  function setDocked(how) {
    if (how) tuck(false);
    held = false;
    docked = how; wrap.classList.toggle('docked', !!how);
    if (!how) tuckSoon(6000);
    if (how) { spot ??= [host.style.right, host.style.bottom]; host.style.right = host.style.bottom = '0px'; }
    else if (spot) { [host.style.right, host.style.bottom] = spot; spot = null; keepOnScreen(); }
    log.scrollTop = log.scrollHeight;
    paintDock();
  }
  let spot = null; // where the floating panel was
  function undock() { if (docked) { makeRoom(''); setDocked(''); } }
  function refuse(text = 'This site won’t make room, so the chat floats here') {
    refusedText = text;
    refusedUntil = Date.now() + 5000; peek(5000);
    if (last) render(last);
    setTimeout(() => { if (last) render(last); }, 5100);
  }

  const DOCK = 'M6.500 5h11a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM14.500 5v14';
  const FLOAT = 'M6.500 5h11a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM13 11.500h4.500V16H13Z';
  let drawn = null;
  function paintDock() {
    dockBtn.hidden = !(TOP || document.fullscreenElement) || width() < 900;
    if (drawn === !!docked) return;
    drawn = !!docked;
    dockBtn.title = dockBtn.ariaLabel = docked ? 'Float over the movie' : 'Dock beside the movie';
    dockBtn.replaceChildren(icon(docked ? FLOAT : DOCK));
  }
  dockBtn.addEventListener('click', () => setDock(!docked));
  // Clicking the floating cameras puts everything back beside the movie.
  function putBack() {
    if (docked || !host.isConnected || wrap.classList.contains('mute')) return;
    if (width() < 900) return refuse('Make the window wider to put the chat beside the movie');
    if (minimised) setMin(false);
    setDock(true);
  }
  function setDock(on) {
    if (document.fullscreenElement) fullDock = on; else { wantDock = on; post({ t: 'dock', on }); }
    if (on) tryDock(true); else undock();
  }

  // Sites change pages without reloading, so keep checking that docking still makes sense.
  function watchDock() {
    if (page !== location.href) { page = location.href; tries = 0; }
    if (busy) return;
    if (docked) {
      gone = canDock() && (docked === 'full' || movie()) ? 0 : gone + 1;
      if (gone >= 3) { gone = 0; undock(); }
      else if (docked !== 'full' && !document.adoptedStyleSheets.includes(room)) makeRoom(docked); // the page replaced its styles
    } else if (tries < 2) tryDock();
  }
  const onResizeSoon = () => { if (ourResize) return; clearTimeout(resizeTimer); resizeTimer = setTimeout(onResize, 200); };

  // ---------- life cycle ----------
  // Full screen starts with the movie alone and the chat waiting behind the right edge.
  // The chat goes back to how it was afterwards.
  let minBefore = null, low = '';
  const onFull = () => {
    undock(); fullDock = false; tries = 0;
    mount();
    if (document.fullscreenElement) {
      minBefore ??= minimised;
      setMin(fullscreen()?.tagName === 'VIDEO'); // a bare video can only show short messages
      tuck(true);
      low ||= host.style.bottom; host.style.bottom = '110px'; // clear of the player's controls
    } else {
      if (low) { host.style.bottom = low; low = ''; }
      setMin(minBefore ?? minimised); minBefore = null;
    }
    keepOnScreen(); paintDock();
  };
  const onResize = () => { tries = 0; if (docked) { undock(); tryDock(); } else keepOnScreen(); };
  function stop() {
    undock(); clearInterval(timer); host.remove(); window.__bubsUi = false;
    document.removeEventListener('fullscreenchange', onFull);
    removeEventListener('resize', onResizeSoon); document.removeEventListener('mouseleave', onLeave);
    clearTimeout(tuckTimer); clearTimeout(gifTimer);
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
      else if (m.t === 'gifs') showGifs(m);
      else if (m.t === 'typing') showTyping(true);
      else if (m.t === 'key') onKey(m.name);
      else if (m.t === 'place') putBack();
      else if (m.t === 'font') useFont(m.data);
      else if (m.t === 'react') { float(m.emoji); if (minimised) showToast(m.emoji, true); }
    });
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; port = null; });
  }
  document.addEventListener('fullscreenchange', onFull);
  addEventListener('resize', onResizeSoon); document.addEventListener('mouseleave', onLeave);
  timer = setInterval(() => { if (!port) connect(); if (host.parentNode !== home()) mount(); if (TOP || document.fullscreenElement) watchDock(); markSeen(); tickAway(); }, 1000);
  if (document.fullscreenElement) onFull(); else mount();
  connect();
})();
