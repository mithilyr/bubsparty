// Pure sync rules. Shared by the background worker, the page script and the tests.
(() => {
  const COUNT_MS = 3000; // length of the 3, 2, 1 countdown
  const EPISODE = 120;   // shorter clips are ads or previews, never a next episode
  const LIVE = -1; // duration value for live streams (Infinity does not survive JSON)

  const TRACKING = /^(utm_.*|trackid|tctx|t|ref|ref_|fbclid|gclid|si|pp)$/i;
  function normUrl(url) {
    try {
      const u = new URL(url);
      for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key);
      u.searchParams.sort();
      return u.origin + u.pathname.replace(/\/$/, '') + u.search;
    } catch { return ''; }
  }

  function isWebUrl(url) {
    try { return /^https?:$/.test(new URL(url).protocol); } catch { return false; }
  }

  const duration = (d) => (Number.isFinite(d) ? d : LIVE);

  function sameLength(a, b) {
    if (a === LIVE || b === LIVE) return a === b;
    return Math.abs(a - b) <= Math.max(10, Math.max(a, b) * 0.02);
  }

  // Do two addresses show the same thing? Sites add language or region folders, so the
  // last part decides. Different sites have different addresses for the same movie.
  function itemKey(url) {
    try { const u = new URL(normUrl(url)); return (u.pathname.split('/').filter(Boolean).pop() ?? '') + u.search; } catch { return ''; }
  }
  const sameItem = (a, b) => normUrl(a) === normUrl(b) || (itemKey(a) !== '' && itemKey(a) === itemKey(b));
  function sameSite(a, b) {
    try { return new URL(a).hostname === new URL(b).hostname; } catch { return false; }
  }

  // A countdown turns into playing by itself, at the same moment on both sides.
  function settle(room, now) {
    if (room?.hold !== 'count' || now < room.at + COUNT_MS) return room;
    return { ...room, paused: false, hold: '', at: room.at + COUNT_MS };
  }

  // Where the video should be right now.
  function expected(room, now) {
    if (room.paused) return room.time;
    return room.time + (Math.max(0, now - room.at) / 1000) * room.rate;
  }

  // How my video relates to the shared state:
  //   sync    same video, follow the room
  //   replace my video is the new thing being watched, so publish it
  //   ad      same page but a shorter clip, so the site is showing an ad
  //   other   a different video from the one my partner is watching
  function relate(room, mine) {
    if (!room) return 'replace';
    const same = sameItem(room.url, mine.url);
    if (same && mine.fresh) return 'replace';                              // next episode, same address
    if (same && mine.item != null && room.item > mine.item) return 'other'; // partner is an episode ahead
    if (sameLength(room.duration, mine.duration) && (same || !sameSite(room.url, mine.url))) return 'sync';
    if (same) return mine.duration > room.duration ? 'replace' : 'ad';
    return mine.pageAt > room.at ? 'replace' : 'other';
  }

  // Higher revision wins. Ties break on id so both sides pick the same winner.
  function newer(a, b) {
    if (!b) return true;
    if (a.rev !== b.rev) return a.rev > b.rev;
    return a.by > b.by;
  }

  function clock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60) % 60);
    const ss = String(s % 60).padStart(2, '0');
    return s >= 3600 ? `${Math.floor(s / 3600)}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
  }

  // Splits a message so that times such as 12:34 or 1:02:03 can be clicked.
  function splitTimes(text) {
    const out = [];
    let from = 0;
    for (const m of text.matchAll(/(?<![\d:.])(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)(?![\d:])/g)) {
      if (m[1] && m[2] > 59) continue;
      if (m.index > from) out.push({ text: text.slice(from, m.index) });
      out.push({ text: m[0], time: (m[1] ?? 0) * 3600 + m[2] * 60 + +m[3] });
      from = m.index + m[0].length;
    }
    if (from < text.length) out.push({ text: text.slice(from) });
    return out;
  }

  // One line for the chat log when someone changes something.
  function describe(prev, next, now) {
    if (!prev) return '';
    if (next.item !== prev.item) return 'moved to another video';
    if (next.hold === 'count' && prev.at !== next.at) return 'started a countdown';
    const live = next.duration === LIVE;
    const jumped = !live && Math.abs(expected(next, now) - expected(prev, now)) > 1.5;
    if (next.hold === 'buffer' && prev.hold !== 'buffer') return 'is buffering';
    if (prev.hold === 'buffer' && !next.hold && jumped) return `jumped to ${clock(next.time)}`;
    if (next.hold || prev.hold) return '';
    if (!sameLength(prev.duration, next.duration)) return 'started a different video';
    if (next.paused !== prev.paused && jumped) return `jumped to ${clock(next.time)} and ${next.paused ? 'paused' : 'pressed play'}`;
    if (next.paused !== prev.paused) {
      return (next.paused ? 'paused' : 'pressed play') + (live ? '' : ` at ${clock(next.time)}`);
    }
    if (next.rate !== prev.rate) return `set speed to ${next.rate}x`;
    return jumped ? `jumped to ${clock(next.time)}` : '';
  }

  // The name of the movie or show, from a browser tab title such as "Watch Dark | Netflix".
  function showTitle(title, url) {
    const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    let sites = [];
    try { sites = new URL(url).hostname.split('.').map(plain).filter((s) => s.length > 2); } catch { /* no address */ }
    const episode = /[\s,:–-]*\b(season \d+|episode \d+|ep\.? ?\d+|s\d{1,2} ?:? ?e\d{1,3})\b.*$/i;
    const parts = String(title).replace(/^\(\d+\)\s*/, '').split(/\s+[|–—·•-]\s+|\s*\|\s*/)
      .filter((s) => s && !sites.includes(plain(s)))
      .map((s) => s.replace(/^\W*(watch|stream)\s+/i, '').replace(episode, '')
        .replace(/\s+(full movie|online free|free online|watch online|online|official (trailer|clip)).*$/i, '').replace(/\s*\((19|20)\d\d\)$/, '').trim());
    return (parts.find(Boolean) ?? '').slice(0, 60);
  }

  // Never trust the shape of what comes over the wire.
  function cleanState(s) {
    if (!s || typeof s !== 'object') return null;
    const num = (v) => typeof v === 'number' && Number.isFinite(v);
    if (![s.time, s.rate, s.duration, s.rev, s.age, s.item].every(num)) return null;
    if (typeof s.by !== 'string' || typeof s.url !== 'string') return null;
    if (s.time < 0 || s.age < 0 || s.rate < 0.1 || s.rate > 16) return null;
    return {
      paused: !!s.paused, hold: ['ad', 'next', 'count', 'buffer'].includes(s.hold) ? s.hold : '', item: s.item,
      time: s.time, rate: s.rate, duration: s.duration, rev: s.rev,
      by: s.by.slice(0, 40), url: s.url.slice(0, 4000), age: s.age,
    };
  }

  // GIFs load straight from KLIPY, so no other address is ever accepted from a partner.
  function cleanGif(g) {
    try {
      const u = new URL(g.url);
      if (u.protocol !== 'https:' || !/(^|\.)klipy\.com$/.test(u.hostname) || g.url.length > 1000) return null;
      const size = (v) => (v > 0 && v < 4000 ? Math.round(v) : 200);
      return { url: u.href, w: size(g.w), h: size(g.h), title: String(g.title || 'GIF').slice(0, 120) };
    } catch { return null; }
  }

  globalThis.BubsCore = { LIVE, COUNT_MS, EPISODE, settle, sameItem, sameSite, normUrl, isWebUrl, duration, sameLength, expected, relate, newer, clock, describe, cleanState, cleanGif, showTitle, splitTimes };
})();
