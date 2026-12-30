// Some players break or mislead if you use the plain <video> element, so ask the site's
// own player. Runs in the page's world, only on the sites listed in background.js.
// Player lookups learned from KoalaSync (MIT, github.com/Shik3i/KoalaSync).
(() => {
  if (window.__bubsSite) return;
  window.__bubsSite = true;

  const players = {
    netflix() {
      const api = window.netflix.appContext.state.playerApp.getAPI().videoPlayer;
      const ids = api.getAllPlayerSessionIds();
      const id = ids.find((s) => /watch/i.test(String(s))) ?? ids[0]; // others are previews
      return api.getVideoPlayerBySessionId(id);
    },
    disney: () => document.querySelector('disney-web-player').mediaPlayer,
  };
  const site = /(^|\.)netflix\.com$/.test(location.hostname) ? 'netflix' : 'disney';

  document.addEventListener('bubs-cmd', (e) => {
    try {
      const { action, time } = JSON.parse(e.detail);
      const p = players[site]();
      if (action === 'seek' && Number.isFinite(time)) p.seek(Math.round(time * 1000));
      else if (site === 'netflix' && action === 'play') p.play();
      else if (site === 'netflix' && action === 'pause') p.pause();
    } catch (err) { console.warn('bubsparty: site player not available', err); }
  });

  // On Disney+ the video element's clock is not the position in the movie.
  if (site === 'disney') {
    setInterval(() => {
      try {
        const { playheadPositionMs: pos, programDurationMs: dur } = players.disney().timeline.info;
        if (Number.isFinite(pos) && dur > 0) document.dispatchEvent(new CustomEvent('bubs-time', { detail: `${pos / 1000}|${dur / 1000}` }));
      } catch { /* no movie open */ }
    }, 250);
  }
})();
