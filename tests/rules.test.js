/* ルールと試合進行のテスト: node --test tests/rules.test.js tests/duo.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Sim, COURT } = require('../js/sim.js'), D = require('../js/data.js'), { play, rngOf } = require('./bot.js');
const mk = o => new Sim(Object.assign({ rng: rngOf(3), target: 5 }, o));
const go = (s, sec, until) => { const ev = []; for (let i = 0; i < sec * 120; i++) { s.step(1 / 120); ev.push(...s.drain()); if (until && until(s, ev)) break; } return ev; };
const point = ev => ev.find(e => e.type === 'point');

test('サーブは対角のコートに入る', () => {
  for (let k = 0; k < 40; k++) for (const sv of [0, 1]) {
    const s = mk({ rng: rngOf(k) }); s.server = sv; s.score = [k % 2, k % 2]; s.startRally(); const x0 = s.a[sv].x;
    if (sv === 0) s.swing('drive', (k / 20) - 1);
    const b = go(s, 5, (q, ev) => ev.some(e => e.type === 'bounce')).find(e => e.type === 'bounce');
    assert.ok(b.inn && Math.sign(b.x) === -Math.sign(x0) && Math.abs(b.z) > COURT.K && Math.sign(b.z) === (sv ? 1 : -1), JSON.stringify(b));
  }
});
test('打たなければ、2バウンドで失点', () => { const s = mk({ mode: 'lesson' }); s.feed('deep'); const p = point(go(s, 6)); assert.equal(p.winner, 1); assert.equal(p.reason, 'winner'); });
test('キッチンの中でノーバウンドの球を振ると反則', () => {
  for (let k = 0; k < 20; k++) { const s = mk({ mode: 'lesson', rng: rngOf(k) }); s.feed('tempt'); let r = null; go(s, 4, q => { if (q.kitchenVolley(q.a[0])) { r = q.swing('drive', 0); return true; } return q.ball.bounces > 0; }); assert.equal(r, 'kitchen'); assert.equal(s.stats.kitchen, 1); }
});
test('バウンドを待てば反則にならず、スマッシュが打てる', () => {
  for (let k = 0; k < 20; k++) { const s = mk({ mode: 'lesson', rng: rngOf(k) }); s.feed('tempt'); const ev = go(s, 5, q => { const p = q.a[0].plan; if (p && !q.a[0].swing && q.t >= p.t - 0.01) q.swing('drive', 0.2); return q.state === 'dead'; }); const h = ev.find(e => e.type === 'hit' && e.side === 0); assert.equal(h.kind, 'smash'); assert.equal(point(ev).winner, 0); }
});
test('ジャストの打球はかならずコートに入る', () => {
  for (const kind of ['drive', 'dink', 'lob']) for (const f of ['deep', 'low', 'pop']) for (let k = 0; k < 12; k++) {
    const s = mk({ mode: 'lesson', rng: rngOf(k) }); s.feed(f); const ev = go(s, 6, q => { const p = q.a[0].plan; if (p && !q.a[0].swing && q.t >= p.t - 0.01) q.swing(kind, (k - 6) / 6); return q.state === 'dead'; });
    assert.equal(point(ev).winner, 0, `${kind} ${f} ${k} ${JSON.stringify(point(ev))}`);
  }
});
test('何回つづいたラリーでも1点', () => { const s = mk(); s.startRally(); s.state = 'rally'; s.rally = 12; s.endRally(0, 'winner', 0); assert.deepEqual(s.score, [1, 0]); assert.equal(s.gauge[0], 100); });
test('2点差がつくまで続く', () => { const s = mk(); s.score = [5, 4]; assert.equal(s.over(), false); s.score = [6, 4]; assert.equal(s.over(), true); s.score = [12, 11]; assert.equal(s.over(), false); s.score = [4, 3]; assert.equal(s.matchPoint(), 0); });
test('全キャラ × 全カードが、最後まで終わる', () => {
  D.LADDER.forEach((m, i) => Object.values(D.CHARS).forEach((c, j) => { const l = play({ target: m.target, tempo: m.tempo, ai: m.ai, foe: { speed: m.speed }, me: c.me, special: [c.special, D.CHARS[m.foe].special] }, 0.07, 0.6, i * 31 + j); assert.ok(l.over, `${m.foe} ${c.name}`); assert.ok(!Object.values(l.sim.ball).some(v => typeof v === 'number' && isNaN(v))); }));
});
test('むげんラリーは3回ミスで終わる', () => { const l = play({ mode: 'endless', tempo: 0.92, foe: { speed: 7 }, me: D.CHARS.ham.me, ai: { sp: 10.8, dink: 0.4, lob: 0.16, aggro: 0.35, place: 0.55, gauge: 0 } }, 0.08, 0.5, 5); assert.ok(l.over); assert.equal(l.sim.lives, 0); assert.ok(l.sim.points > 5); });
