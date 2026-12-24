/* 走る・構える・打ち分ける・ルールのテスト: node --test tests/*.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { COURT } = require('../js/sim.js'), { Run } = require('../js/run.js'), T = require('../js/tactics.js'), D = require('../js/data.js'), Pad = require('../js/pad.js'), { play, rngOf } = require('./bot.js');
const mk = o => new Run(Object.assign({ rng: rngOf(3), mode: 'match', target: 5, solo: { ai: {}, speed: 5 } }, o));
const one = (d, o) => { const s = mk(Object.assign({ mode: 'lesson', drill: true }, o)); s.drill(Object.assign({ me: [0, 5.5], foes: [[0, -6]], shot: 5, from: [0, 0.9, -6], to: [0, 5], T: 1.5, margin: 0.4 }, d)); return s; };
const go = (s, sec, each) => { const ev = []; for (let i = 0; i < sec * 120; i++) { if (each && each(s, i)) break; s.step(1 / 120); ev.push(...s.drain()); if (ev.some(e => e.type === 'drill' || e.type === 'point')) break; } return ev; };
const my = ev => ev.find(e => e.type === 'hit' && e.by === 0), res = ev => ev.find(e => e.type === 'drill');
/* 打点ゾーンへ走る */
const chase = s => { const a = s.a[0], z = s.zone; if (!z || s.planted) return s.steer(0, 0); const x = z.bx - a.x, y = z.bz - a.z, d = Math.hypot(x, y); d < 0.2 ? s.steer(0, 0) : s.steer(x / d, y / d); };

test('スティックで、コートのどこへでも走れる', () => {
  const s = one({ to: [0, 6], T: 2.4 }); const a = s.a[0]; s.steer(-1, 0); go(s, 0.6); assert.ok(a.x < -1.8, `左へ ${a.x}`); s.steer(0, -1); go(s, 0.6); assert.ok(a.z < 3.8, `前へ ${a.z}`);
  s.steer(1, 1); assert.ok(Math.hypot(s.st.x, s.st.z) <= 1.0001, 'ななめでも速さは同じ');
});
test('早く構えるほど、力がたまって速い球になる', () => {
  const f = at => { const s = one({}); let on = false; const ev = go(s, 7, q => { chase(q); if (!on && q.t >= at) { on = true; q.press('drive'); } }); return my(ev); }, a = f(0.05), b = f(1.15); // b は球が来る直前
  assert.ok(a.c >= 0.85 && a.q === 3, `早い ${a.c}`); assert.ok(b && b.c < a.c - 0.3, `遅い ${b && b.c}`); assert.ok(a.pw > b.pw);
});
test('ボタンを押さなければ打たない。長い球は、見送れば相手のアウト', () => {
  const s = one({ to: [0, 7.6], T: 1.3 }), ev = go(s, 7); assert.ok(!my(ev)); const r = res(ev); assert.equal(r.reason, 'out'); assert.ok(r.left);
});
test('構えても、長押しして早めに離せば取り消せる', () => {
  const s = one({ to: [0, 7.4], T: 1.6 }); let k = 0; const ev = go(s, 7, q => { if (k === 0) { q.press('drive'); k = 1; } if (k === 1 && q.t > 0.5) { q.release('drive'); k = 2; } }); assert.ok(ev.some(e => e.type === 'cancel')); assert.ok(!my(ev)); assert.equal(res(ev).reason, 'out');
});
test('遠い球には飛びつく。飛びついた球は浮く', () => {
  let n = 0; for (let k = 0; k < 30; k++) { const s = one({ me: [-1.2, 5.6], to: [1.9 + k * 0.03, 5], T: 1.2 }, { rng: rngOf(k) }); s.press('drive'); const ev = go(s, 7, q => q.steer(q.planted ? 0 : 0.3, 0)), h = my(ev); if (h && h.why === 'stretched') { n++; assert.equal(h.kind, 'float'); assert.ok(h.dive); } } assert.ok(n >= 5, `飛びつき ${n}`);
});
test('4つのボタンで、球筋がはっきり変わる', () => {
  const f = kind => { const s = one({ margin: 0.12, T: 1.25 }); s.press(kind); const ev = go(s, 7, chase), r = res(ev); assert.ok(r.inn, kind); return { r, s, h: my(ev) }; }, A = f('drive'), B = f('dink'), C = f('slice'), L = f('lob');
  assert.ok(['drive', 'smash'].includes(A.r.id)); assert.ok(['drop', 'reset', 'dink'].includes(B.r.id)); assert.equal(C.r.id, 'deep'); assert.equal(L.r.id, 'lob');
  assert.ok(-B.r.land.z <= COURT.K + 0.2, `ドロップはキッチンへ ${B.r.land.z}`); assert.ok(-C.r.land.z > 5, 'スライスは深い'); assert.ok(-L.r.land.z > 5, 'ロブは深い'); assert.ok(L.r.arr > 2.2 && B.r.arr < 1, `高さ ${L.r.arr} ${B.r.arr}`);
});
test('高い球へ走って赤いボタンなら、スマッシュになる', () => {
  for (let k = 0; k < 10; k++) { const s = one({ foes: [[0, -5]], from: [0, 0.8, -4.6], to: [(k - 5) * 0.25, 3.9], T: 1.9, margin: 0.8 }, { rng: rngOf(k) }); s.press('drive'); const ev = go(s, 7, chase), r = res(ev); assert.equal(r.id, 'smash', `${k} ${r.id}`); assert.ok(r.inn); }
});
test('満タンまでためた球は、かならずコートに入る', () => {
  for (const kind of ['drive', 'dink', 'slice', 'lob']) for (let k = 0; k < 15; k++) for (const d of [{}, { to: [1.2, 1.5], from: [0, 0.6, -2.2], T: 1.5, me: [0.6, 3], shot: 7 }]) {
    const s = one(d, { rng: rngOf(k) }); s.press(kind); const ax = (k - 7) / 7, ev = go(s, 7, q => (q.planted ? q.steer(ax, 0) : chase(q))), h = my(ev), r = res(ev); if (h && h.q === 3) assert.ok(r.inn, `${kind} ${k} ${JSON.stringify(r.land)} ${r.reason}`);
  }
});
test('スティックの向きへ打ち分けられる', () => {
  for (const kind of ['drive', 'dink', 'slice', 'lob']) { const f = x => { const s = one({}); s.press(kind); return res(go(s, 7, q => (q.planted ? q.steer(x, 0) : chase(q)))).land.x; }; assert.ok(f(-1) < -1.5 && f(1) > 1.5, kind); }
});
test('キッチンの中でノーバウンドの球に手を出すと反則。弾むのを待てば打てる', () => {
  const s = one({ me: [0.3, 1.2], shot: 7, from: [0, 1, -2.3], to: [0.4, 3.6], T: 0.7, margin: 0.3 }); s.press('drive'); const ev = go(s, 3, q => q.steer(0, -0.2)); assert.equal(res(ev).reason, 'kitchen');
  const q = one({ me: [0, 2.6], shot: 7, from: [0, 0.6, -2.2], to: [0.4, 1.2], T: 1.1, margin: 0.3 }); q.press('dink'); const r = res(go(q, 7, chase)); assert.ok(r.hit && r.inn, r.reason);
});
const early = (shot, o) => one({ me: [0.3, 3.4], foes: [[0, -6.5]], shot, from: [0, 0.9, -6.2], to: [0.3, 5.6], T: 1.1, margin: 0.3 }, o);
test('ツーバウンドルール: サーブとリターンを、弾む前に打つと反則。4球目からは打てる', () => {
  for (const shot of [2, 3]) { const s = early(shot); s.press('drive'); assert.ok(s.tooFar, '前に出すぎの合図'); const r = res(go(s, 7)); assert.equal(r.reason, 'twobounce', `${shot}球目`); assert.equal(s.stats.two, 1); }
  const s = early(4); s.press('drive'); const ev = go(s, 7); assert.ok(my(ev) && my(ev).vol, '4球目はボレーできる'); assert.notEqual(res(ev).reason, 'twobounce');
});
test('弾む所の後ろにいれば、早く押しておいても反則にならず、弾んでから打つ', () => {
  for (const shot of [2, 3]) for (const kind of ['drive', 'dink', 'slice', 'lob']) for (let k = 0; k < 12; k++) { const s = one({ me: [1.4, 7], shot, from: [-1.2, 0.8, -6.6], to: [0.4 + k * 0.18, 4 + k * 0.17], T: 1.3, margin: 0.3 }, { rng: rngOf(k) }); s.press(kind); const ev = go(s, 7, chase), r = res(ev); assert.notEqual(r.reason, 'twobounce', `${shot} ${kind} ${k}`); assert.ok(my(ev) && !my(ev).vol, `${shot} ${kind} ${k}`); }
});
test('前に出すぎても、ボタンを押さなければ反則にならない', () => { const ev = go(early(3), 7); assert.ok(!ev.some(e => e.type === 'foul')); assert.equal(res(ev).reason, 'winner'); });
test('ツーバウンド違反は、はじめの数回は注意だけでやり直し。そのあとは相手の得点になる', () => {
  const s = mk({ warn: 2, first: 1 }); for (let n = 0; n < 3; n++) { s.startRally(); Object.assign(s, { state: 'rally', rally: 1 }); s.ball.hitter = 1; const before = s.score.slice(); s.foul('twobounce'); const ev = s.drain(); assert.equal(ev.some(e => e.type === 'let'), n < 2, `${n + 1}回目`); assert.equal(s.score[1], before[1] + (n < 2 ? 0 : 1)); assert.equal(s.state, 'dead'); }
});
test('ダブルスで味方あてのサーブは、自分には打てない', () => {
  let n = 0; for (let k = 0; k < 16; k++) { const s = new Run({ rng: rngOf(k), target: 7, first: 1, lv: [null, '4.0', '4.0', '4.0'] }); s.sc.pts[1] = k % 2; s.startRally(); if (s.rv === 0) s.rv = 2; if (s.sv % 2 !== 1) continue; let hit = null; for (let i = 0; i < 900 && !hit; i++) { if (s.state === 'rally' && s.ball.hitter === 1 && s.rally === 1) { s.a[0].x = s.land ? s.land.x : 0; s.a[0].z = 6; if (!s.arm) s.press('drive'); } s.step(1 / 120); hit = s.drain().find(e => e.type === 'hit' && e.side === 0) || (s.state === 'dead' && { by: -1 }); } n++; assert.notEqual(hit.by, 0); } assert.ok(n > 8);
});
test('強い球は相手を後ろへ押す', () => {
  const s = mk({ solo: { ai: { err: 0, pop: 0, def: 0 }, speed: 9 } }); let z0 = null, z1 = null, n = 0; s.a[1].plan = null; s.a[1].z = -5; s.a[1].vz = 0; s.knock(s.a[1], 0.8); for (const e of s.drain()) if (e.type === 'knock') n++; z0 = s.a[1].z; s.state = 'rally'; for (let i = 0; i < 24; i++) s.move(s.a[1]); z1 = s.a[1].z; assert.equal(n, 1); assert.ok(z1 < z0 - 0.2, `${z0} → ${z1}`);
});
test('サーブは、押した長さで深さが変わり、対角のコートに入る', () => {
  for (let k = 0; k < 24; k++) { const s = mk({ rng: rngOf(k), first: 0 }); s.startRally(); const x0 = s.a[0].x, out = []; let on = 0; for (const hold of [0.12, 0.75]) { s.startRally(); on = 0; let b = null; for (let i = 0; i < 900 && !b; i++) { if (!on && s.stateT > 0.7) { s.press('drive'); on = s.t; } if (on && s.t - on > hold) s.release('drive'); s.steer(k / 12 - 1, 0); s.step(1 / 120); b = s.drain().find(e => e.type === 'bounce'); } assert.ok(b && b.inn && Math.sign(b.x) === -Math.sign(x0) && b.z < -COURT.K, JSON.stringify(b)); out.push(-b.z); } assert.ok(out[1] > out[0] + 0.5, `長押しは深い ${out}`); }
});
test('何回つづいたラリーでも1点。2点差がつくまで続く', () => {
  const s = mk(); s.startRally(); s.state = 'rally'; s.rally = 12; s.endRally(0, 'winner', 0); assert.deepEqual(s.score, [1, 0]); assert.equal(s.gauge[0], 100);
  s.score[0] = 5; s.score[1] = 4; assert.equal(s.over(), false); s.score[0] = 6; assert.equal(s.over(), true); s.score[0] = 4; s.score[1] = 3; assert.equal(s.matchPoint(), 0);
});
test('全キャラ × 全カードが、最後まで終わる', () => {
  D.LADDER.forEach((m, i) => Object.values(D.CHARS).forEach((c, j) => { const l = play(D.soloOpts(i, j % 2, 0, { me: c.me, special: [c.special, D.CHARS[m.foe].special], first: j % 2 }), '中級', i * 31 + j); assert.ok(l.over, `${m.foe} ${c.name}`); for (const a of l.sim.a) assert.ok(Number.isFinite(a.x + a.z)); }));
});
test('むげんラリーは3回ミスで終わる', () => { const l = play({ mode: 'endless', tempo: 0.92, first: 1, solo: { speed: 7, ai: { sp: 11, dink: 0.4, lob: 0.12, aggro: 0.3, place: 0.55, gauge: 0 } }, me: D.CHARS.ham.me }, '初心者', 5); assert.ok(l.over); assert.equal(l.sim.lives, 0); assert.ok(l.sim.points > 0); });
test('指の認識: 片側はスティック、反対側はいちばん近いボタン。同時に使える', () => {
  const log = [], out = { steer: (x, z) => (log.st = [x, z]), press: k => log.push('+' + k), release: (k, sl) => log.push((sl ? '~' : '-') + k), base() {}, knob() {} }, B = [{ kind: 'drive', x: 330, y: 770, r: 49 }, { kind: 'dink', x: 232, y: 790, r: 40 }], p = new Pad({ width: 390, height: 844, btns: () => B, out });
  p.down(1, 90, 740); p.move(1, 90, 680); assert.ok(log.st[1] < -0.99 && Math.abs(log.st[0]) < 0.01); p.down(2, 335, 772); p.move(2, 236, 788); p.up(2); assert.deepEqual([...log], ['+drive', '~drive', '+dink', '-dink']);
  p.move(1, 90, 745); assert.ok(log.st[1] > 0, '土台がついてくるので、少し戻すだけで切り返せる'); p.up(1); assert.deepEqual(log.st, [0, 0]); p.down(3, 300, 300); assert.equal(log.length, 4, 'ボタンから遠い所は反応しない');
  const q = new Pad({ width: 390, height: 844, hand: 'L', btns: () => [{ kind: 'drive', x: 60, y: 770, r: 49 }], out }); q.down(1, 300, 740); q.move(1, 380, 740); assert.ok(log.st[0] > 0.99);
});
test('どの打球にも、対応するボタンがある', () => { for (const k of ['smash', 'drive', 'speedup', 'counter', 'drop', 'dink', 'reset', 'deep', 'lob']) assert.ok(D.KEYS[T.BTN[k]], k); });
