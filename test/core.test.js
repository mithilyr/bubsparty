// node --test test/core.test.js
const test = require('node:test');
const assert = require('node:assert');
require('../extension/core.js');
require('../extension/link.js');
const C = globalThis.BubsCore, L = globalThis.BubsLink;
const room = (o) => ({ paused: false, hold: '', time: 100, rate: 1, duration: 3600, rev: 3, item: 0, by: 'a', url: 'https://x.com/watch/1', at: 1000, ...o });

test('expected position moves only while playing', () => {
  assert.equal(C.expected(room(), 11000), 110);
  assert.equal(C.expected(room({ rate: 2 }), 11000), 120);
  assert.equal(C.expected(room({ paused: true }), 11000), 100);
});
test('relate: sync, ad, next episode, different video', () => {
  const mine = (o) => ({ duration: 3600, url: 'https://x.com/watch/1', pageAt: 0, ...o });
  assert.equal(C.relate(null, mine()), 'replace');
  assert.equal(C.relate(room(), mine()), 'sync');
  assert.equal(C.relate(room(), mine({ duration: 30 })), 'ad');
  assert.equal(C.relate(room({ duration: 30 }), mine()), 'replace');
  assert.equal(C.relate(room(), mine({ duration: 1500, url: 'https://x.com/watch/2', pageAt: 5000 })), 'replace');
  assert.equal(C.relate(room(), mine({ duration: 1500, url: 'https://x.com/watch/2' })), 'other');
  assert.equal(C.relate(room({ duration: C.LIVE }), mine({ duration: C.duration(Infinity) })), 'sync');
});
test('next episodes: equal lengths, same address, partner ahead', () => {
  const mine = (o) => ({ duration: 3600, url: 'https://x.com/watch/1', pageAt: 0, item: 0, fresh: false, ...o });
  assert.equal(C.relate(room({ url: 'https://x.com/watch/2' }), mine()), 'other');   // same length is not the same episode
  assert.equal(C.relate(room({ url: 'https://y.com/z' }), mine()), 'sync');          // same movie on another site
  assert.equal(C.relate(room(), mine({ fresh: true })), 'replace');
  assert.equal(C.relate(room({ item: 1 }), mine()), 'other');
  assert.ok(C.sameItem('https://x.com/en-gb/play/abc', 'https://x.com/play/abc'));
  assert.ok(!C.sameItem('https://x.com/watch?v=a', 'https://x.com/watch?v=b'));
});
test('a countdown turns into playing at the same moment', () => {
  const r = room({ paused: true, hold: 'count' });
  assert.equal(C.settle(r, 3999), r);
  assert.equal(C.expected(C.settle(r, 4000), 5000), 101);
});
test('both sides choose the same winner', () => {
  const a = room({ by: 'a' }), b = room({ by: 'b' });
  assert.equal(C.newer(a, b), !C.newer(b, a));
  assert.ok(C.newer(room({ rev: 4 }), b));
});
test('tracking parameters do not make a page different', () => {
  assert.equal(C.normUrl('https://n.com/watch/8?trackId=1#x'), C.normUrl('https://n.com/watch/8'));
  assert.notEqual(C.normUrl('https://y.com/watch?v=a'), C.normUrl('https://y.com/watch?v=b'));
});
test('bad messages are refused', () => {
  for (const s of [null, 1, {}, { ...room(), age: NaN }, { ...room(), age: 0, rate: 0 }, { ...room(), age: 0, time: '5' }]) assert.equal(C.cleanState(s), null);
  assert.ok(C.cleanState({ ...room(), age: 5 }));
  assert.equal(C.isWebUrl('javascript:alert(1)'), false);
});
test('codes survive sloppy pasting, wrong ones are refused', () => {
  const c = L.newCode();
  assert.equal(L.parseCode(' ' + c.toLowerCase().replace(/-/g, ' ') + '\n'), c);
  assert.equal(L.parseCode(c.slice(1)), null);
});
test('only the same code can read a message', async () => {
  const a = await L.deriveRoom(L.newCode()), b = await L.deriveRoom(L.newCode());
  const box = await L.seal(a.key, { hi: 1 });
  assert.deepEqual(await L.open(a.key, box), { hi: 1 });
  await assert.rejects(L.open(b.key, box));
  assert.notEqual(a.topic, b.topic);
});
test('parser copes with split and merged packets', () => {
  const one = L.publishPacket('t', new Uint8Array(300).fill(7));
  const two = new Uint8Array([...one, ...one]);
  for (const size of [1, 7, 299, 5000]) {
    const got = [];
    const feed = L.makeParser((t, b) => got.push([t, b.length]));
    for (let i = 0; i < two.length; i += size) feed(two.slice(i, i + size));
    assert.deepEqual(got, [[3, 303], [3, 303]]);
  }
});
test('two links talk through the real relays', { timeout: 30000 }, async () => {
  const code = L.newCode();
  const got = [];
  let wake; const arrived = new Promise((r) => (wake = r));
  const mk = (onMessage) => new Promise((res) => {
    const l = new L.Link({ code, onMessage, onStatus: () => l.conns.every((c) => c.ready) && res(l) }); l.start();
  });
  const [a, b] = await Promise.all([mk(() => got.push('echo')), mk((m) => { got.push(m.text); wake(); })]);
  const t = Date.now();
  await a.send({ text: 'hi' });
  await arrived; console.log('delivery', Date.now() - t, 'ms');
  await new Promise((r) => setTimeout(r, 2000));
  assert.deepEqual(got, ['hi']); // once, though two relays carried it
  a.close(); b.close();
});
test('movie title from the tab title', () => {
  const t = (s, u) => C.showTitle(s, u);
  assert.equal(t('Watch Dark | Netflix Official Site', 'https://www.netflix.com/title/1'), 'Dark');
  assert.equal(t('Netflix', 'https://www.netflix.com/watch/1'), '');
  assert.equal(t('(3) Big Buck Bunny - YouTube', 'https://www.youtube.com/watch?v=1'), 'Big Buck Bunny');
  assert.equal(t('The Office Season 2 Episode 3 - Peacock', 'https://www.peacocktv.com/x'), 'The Office');
  assert.equal(t('Dark S1 E2 | Site', 'https://site.com/x'), 'Dark');
  assert.equal(t('Blade Runner 2049 (2017)', 'https://site.com/x'), 'Blade Runner 2049');
  assert.equal(t('Spider-Man: No Way Home', 'https://site.com/x'), 'Spider-Man: No Way Home');
});
test('only KLIPY GIFs are accepted', () => {
  assert.equal(C.cleanGif({ url: 'https://static.klipy.com/a.webp', w: 10, h: 20 }).h, 20);
  for (const url of ['http://static.klipy.com/a', 'https://evilklipy.com/a', 'https://klipy.com.evil.com/a', 'javascript:1', undefined]) assert.equal(C.cleanGif({ url }), null);
});
test('times in a message become links', () => {
  const t = (s) => C.splitTimes(s).filter((p) => p.time !== undefined).map((p) => p.time);
  assert.deepEqual(t('look at 12:34 and 1:02:03!'), [754, 3723]);
  assert.deepEqual(t('5:75 1:99:00 12:345 a1.2:30'), []);
  assert.equal(C.splitTimes('see 0:05 ok').map((p) => p.text).join(''), 'see 0:05 ok');
});
test('invite link', () => {
  require('../extension/invite.js');
  const I = globalThis.BubsInvite, code = L.newCode();
  assert.deepEqual(I.read(I.link(code)), { code, page: '' });
  assert.deepEqual(I.read(I.link(code).toLowerCase()), { code, page: '' });
  for (const page of ['https://www.youtube.com/watch?v=abc&t=5s', 'https://www.netflix.com/watch/81234567', 'https://site.tv/#/show/3', 'https://site.tv/a?b=1#c&d']) {
    assert.ok(I.link(code, page).startsWith(page));
    assert.deepEqual(I.read(I.link(code, page)), { code, page });
    assert.ok(I.text(code, page).includes(I.link(code, page)));
  }
  for (const bad of ['https://evil.com/#pair=' + code, 'javascript:alert(1)#bubsparty=' + code, 'https://a.tv/#bubsparty=short', 'https://a.tv/', '']) assert.equal(I.read(bad), null);
  assert.equal(I.site('https://www.youtube.com/watch?v=abc'), 'youtube.com');
});

test('skips and buffering are mentioned', () => {
  const C = globalThis.BubsCore, now = 1e6, base = { paused: false, hold: '', time: 100, rate: 1, duration: 3600, item: 0, rev: 1, at: now };
  const say = (a, b) => C.describe({ ...base, ...a }, { ...base, ...b }, now);
  assert.equal(say({}, { time: 750 }), 'jumped to 12:30');
  assert.equal(say({ paused: true }, { paused: true, time: 750 }), 'jumped to 12:30');
  assert.equal(say({}, { time: 750, paused: true }), 'jumped to 12:30 and paused');
  assert.equal(say({}, { paused: true }), 'paused at 1:40');
  assert.equal(say({}, { paused: true, hold: 'buffer' }), 'is buffering');
  assert.equal(say({ paused: true, hold: 'buffer' }, {}), '');
  assert.equal(say({ paused: true, hold: 'buffer' }, { time: 750 }), 'jumped to 12:30');
});
