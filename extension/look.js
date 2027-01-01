// Profile pictures and the short guide. Shared by the chat, the settings page and the background worker.
(() => {
  const c = (cx, cy, r, fill) => ['circle', { cx, cy, r, fill }];
  const o = (cx, cy, rx, ry, fill, turn = 0) => ['ellipse', { cx, cy, rx, ry, fill, transform: `rotate(${turn} ${cx} ${cy})` }];
  const p = (d, fill) => ['path', { d, fill }];
  const l = (d, stroke) => ['path', { d, fill: 'none', stroke, 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }];
  const two = (x, y, r, fill) => [c(20 - x, y, r, fill), c(20 + x, y, r, fill)];
  const DARK = '#3a2a2e', SMILE = 'M17.500 27.500q1.250 1.600 2.500 0q1.250 1.600 2.500 0';

  const FACES = {
    cat: ['#ffcf9e', p('M8.500 9.500 17 14 9 23ZM31.500 9.500 23 14l8 9Z', '#54434a'), o(20, 23.500, 13, 11, '#54434a'), ...two(5.500, 22, 1.700, '#ffe9c9'), p('M18.600 25.200h2.800L20 26.800Z', '#ff9d8c'), l('M17.500 28q1.250 1.300 2.500-.4q1.250 1.700 2.500.4', '#ffe9c9')],
    bear: ['#bcd6b4', ...two(9.500, 13, 4.500, '#a9714f'), ...two(9.500, 13, 2.200, '#e8bf9d'), o(20, 23, 13, 11.500, '#a9714f'), o(20, 27, 5.800, 4.600, '#f1dbc4'), ...two(5.500, 21, 1.600, DARK), o(20, 25, 1.900, 1.300, DARK), l('M20 26.500v1.500', DARK)],
    bunny: ['#ffb9c0', o(14.500, 11, 3.200, 8.500, '#fff8f0', -8), o(25.500, 11, 3.200, 8.500, '#fff8f0', 8), o(14.500, 11.500, 1.400, 5.500, '#ffb9c0', -8), o(25.500, 11.500, 1.400, 5.500, '#ffb9c0', 8), o(20, 25, 12, 10, '#fff8f0'), ...two(5, 24, 1.600, DARK), ...two(8.300, 27.500, 1.800, '#ffc9ce'), l(SMILE, DARK)],
    fox: ['#bcd3ea', p('M7.500 9 18 14 9 24ZM32.500 9 22 14l9 10Z', '#ee8a4d'), p('M7 21q3-9 13-9t13 9q-4 12-13 13Q11 33 7 21Z', '#ee8a4d'), p('M7.300 22q7 .5 12.700 8 5.700-7.500 12.700-8Q29 33 20 34 11 33 7.300 22Z', '#fff4e6'), ...two(5.500, 21.500, 1.600, DARK), o(20, 30.500, 1.900, 1.400, DARK)],
    frog: ['#f6d57a', ...two(7, 14, 5, '#79b877'), o(20, 24, 14, 10.500, '#79b877'), ...two(7, 14, 3, '#fffaf0'), ...two(7, 14.300, 1.600, DARK), l('M13.500 25.500q6.500 5.500 13 0', DARK), ...two(10, 26, 1.700, '#f3a59a')],
    chick: ['#f7a99a', l('M20 13V8.500M20 12l-3.500-2.500M20 12l3.500-2.500', '#e79a2f'), c(20, 24, 12, '#ffdf6e'), ...two(5.500, 22, 1.600, DARK), p('M17 25h6l-3 3.500Z', '#ee8a4d'), ...two(8.500, 26, 1.700, '#ffb86b')],
    penguin: ['#a5d8d8', o(20, 23, 13, 13, '#38425a'), o(15.700, 23.500, 5.800, 7, '#fffaf0'), o(24.300, 23.500, 5.800, 7, '#fffaf0'), o(20, 28.500, 8, 5.500, '#fffaf0'), ...two(4.800, 22.500, 1.600, DARK), p('M17.300 25.500h5.400L20 28.500Z', '#f2a03d')],
    ghost: ['#b5a4e0', p('M9 21a11 11 0 0 1 22 0v12.500q-1.900 2.500-3.700 0t-3.700 0-3.600 0-3.600 0-3.700 0T9 33.500Z', '#fffaf6'), ...two(4.500, 21, 1.800, DARK), ...two(7.800, 25, 1.700, '#ffc9ce'), o(20, 26, 1.600, 2, DARK)],
  };
  const names = Object.keys(FACES);

  function face(name) {
    const make = (tag, attrs) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
    const [bg, ...shapes] = FACES[names.includes(name) ? name : 'bear'];
    const svg = make('svg', { viewBox: '0 0 40 40', class: 'face', 'aria-hidden': 'true' });
    // Presentation set inline, so the chat's icon rules do not outline the drawing.
    svg.style.cssText = `background:${bg};border-radius:50%;stroke:none;stroke-width:0;overflow:hidden`;
    for (const [tag, attrs] of shapes) svg.append(make(tag, attrs));
    return svg;
  }

  const GUIDE = [
    ['Invite your partner', 'Open a movie, press the hearts icon, then WhatsApp or Copy invite. The link takes your partner straight to your movie.'],
    ['Start together', 'Press 321 for a countdown. Both movies start at the same moment.'],
    ['Need a break', 'Press brb next to the reactions. The movie pauses and your partner sees when you are back.'],
    ['Rate the movie', 'Near the end of a movie you each give hearts in secret. Both show once you have both chosen. You can also start it from the hearts menu.'],
    ['Video call', 'Press the camera at the top of the chat. The movie gets quieter while your partner talks.'],
    ['Beside or floating', 'The button next to the camera moves the chat beside the movie or on top of it. Clicking the small floating cameras puts everything back.'],
    ['Hidden chat', 'The floating chat slides away once you had time to read. Touch the right edge of the window to bring it back.'],
    ['Jump to a moment', 'Type a time such as 12:34 in the chat. Clicking it takes both of you there.'],
    ['GIFs', 'Press GIF next to the message box. It looks for the movie you are watching. This needs a free key, once.'],
    ['Go on another day', 'Press the hearts icon in the toolbar, then Resume. Your partner presses Join my partner.'],
  ];
  globalThis.BubsLook = { names, face, GUIDE };
})();
