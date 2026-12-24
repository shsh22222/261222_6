/* ダブルスと道場のルール検証: node --test tests/duo.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Score } = require('../js/score.js'), { Run } = require('../js/run.js'), { COURT } = require('../js/sim.js'), { play, rngOf } = require('./bot.js');
const { SHOTS, MOVES, standScene, STAND_N } = require('../js/drills.js'), { QUIZ, WORDS, CATS } = require('../js/quiz.js'), coach = require('../js/coach.js');
const sig = s => [s.pts.join('-'), s.srv, s.sn].join(' ');

test('0-0-2で始まり、最初のサーブ側は1人だけで交代する', () => {
  const s = new Score({ doubles: true, first: 0, target: 11 }); assert.equal(sig(s), '0-0 0 2');
  assert.ok(s.win(1).sideout); assert.equal(sig(s), '0-0 1 1');
  assert.ok(s.win(0).second); assert.equal(sig(s), '0-0 3 2'); assert.ok(s.win(0).sideout); assert.equal(s.team, 0); assert.equal(s.sn, 1);
});
test('得点はサーブ側だけ。得点すると左右が入れかわり、同じ人が続けてサーブする', () => {
  const s = new Score({ doubles: true, first: 0, target: 11 }), a = s.srv; assert.ok(s.isRight(a));
  assert.equal(s.win(0).point, 0); assert.equal(s.srv, a); assert.ok(!s.isRight(a)); assert.equal(s.win(0).point, 0); assert.ok(s.isRight(a));
  assert.equal(s.win(1).point, -1); assert.deepEqual(s.pts, [2, 0]);
});
test('2点差がつくまで終わらない', () => {
  const s = new Score({ doubles: true, first: 0, target: 5 }); s.pts = [4, 4]; s.win(0); assert.ok(!s.over() && s.pts[0] === 5);
  s.win(0); assert.deepEqual(s.pts, [6, 4]); assert.ok(s.over());
});
test('試合の中でも、全員が得点どおりの側に立ち、サイドアウト後は右から始まり、対角の人が受ける', () => {
  let n = 0; for (const rally of [false, true]) for (let k = 0; k < 4; k++) play({ target: 5, rally, lv: [null, '3.5', '3.5', '3.5'], first: k % 2 }, '中級', 40 + k, (e, s) => {
    if (e.type !== 'ready') return; n++; const sv = s.a[e.by], rc = s.a[e.recv], f = sv.side ? -1 : 1; assert.equal(sv.side, e.server); assert.notEqual(sv.side, rc.side);
    for (const t of [0, 1]) assert.equal(s.a[s.sc.even[t]].x * (t ? -1 : 1) > 0, s.score[t] % 2 === 0, `最初に右だった人は、偶数で右 ${e.call}`);
    if (!rally && s.sc.sn === 1 && !s.pts.some(p => p.was.team === sv.side && p === s.pts[s.pts.length - 1])) assert.ok(sv.x * f > 0, `サイドアウト後は右から ${e.call}`);
    if (rally) assert.equal(sv.x * f > 0, s.score[sv.side] % 2 === 0, `ラリー制は点の偶数で右 ${e.call}`); assert.ok(sv.x * rc.x < 0, '受ける人は対角');
    if (!rally) assert.match(e.call, /^\d+-\d+-[12]$/); });
  assert.ok(n > 40);
});
test('ツーバウンド: 2打目と3打目は、必ず1回はずんだ球を打つ', () => {
  let n = 0; for (let k = 0; k < 6; k++) { const { sim } = play({ target: 5, lv: [null, '4.0', '4.0', '4.0'] }, '上級', 70 + k); for (const e of sim.log) if ((e.n === 2 || e.n === 3) && !['serve', 'feed'].includes(e.kind)) { n++; assert.ok(!e.vol, `${e.n}打目がボレー`); } } assert.ok(n > 40);
});
test('ボレーのとき、足はキッチンの外にある', () => {
  let n = 0; for (let k = 0; k < 6; k++) play({ target: 5, lv: [null, '4.0', '4.0', '4.0'] }, '上級', 90 + k, (e, s) => { if (e.type === 'hit' && e.e && e.e.vol) { n++; assert.ok(Math.abs(s.a[e.by].z) >= COURT.K + 0.2, `z=${s.a[e.by].z}`); } }); assert.ok(n > 20);
});
test('どの組み合わせでも最後まで終わり、数字がこわれない', () => {
  for (const lv of ['3.0', '3.5', '4.0', '4.5']) for (const auto of [false, true]) for (let k = 0; k < 3; k++) { const r = play({ target: 5, auto, rally: k === 2, lv: [null, lv, lv, lv] }, '中級', 11 + k); assert.ok(r.over, `${lv} ${auto} ${k}`); for (const a of r.sim.a) assert.ok(Number.isFinite(a.x + a.z)); }
});
test('ショット練習は10種×3段階すべてで、1球ごとに結果が返る', () => {
  const r0 = rngOf(5), r = (a, b) => a + (b - a) * r0();
  for (const d of SHOTS) for (const lv of [1, 2, 3]) { const s = new Run({ drill: true, target: 99, lv: [null, '3.5', '3.5', '3.5'], rng: r0 }); for (let k = 0; k < 6; k++) { s.drill(d.make(lv, k % 2 ? 1 : -1, r)); let rep = null; for (let i = 0; i < 1200 && !rep; i++) { s.step(1 / 120); for (const e of s.drain()) if (e.type === 'drill') rep = e; } assert.ok(rep, `${d.id} ${lv}`); assert.equal(typeof !!d.ok(rep, lv, false), 'boolean'); } }
});
test('立つ場所の正解は、すべて自分のコートの中でキッチンの外', () => {
  const r0 = rngOf(9), r = (a, b) => a + (b - a) * r0(); for (let k = 0; k < STAND_N * 6; k++) { const p = standScene(k % STAND_N, k % 2 ? 1 : -1, r); assert.ok(p.spot.z >= COURT.K && p.spot.z < 7.6 && Math.abs(p.spot.x) < 3.05, JSON.stringify(p.spot)); assert.ok(p.why.length > 5); }
});
test('問題と用語の形がそろっている', () => {
  assert.equal(QUIZ.length, 30); assert.equal(new Set(QUIZ.map(q => q.id)).size, 30); for (const q of QUIZ) { assert.ok(q.choices.length >= 2 && q.a >= 0 && q.a < q.choices.length, q.id); assert.ok(q.why.length > 10 && q.clip && q.clip.me, q.id); }
  for (const w of WORDS) assert.ok(CATS[w[0]], w[1]); for (const m of coach.METRICS) assert.ok(SHOTS.concat(MOVES).some(d => d.id === m.drill), m.drill);
});
test('講評は、0回のときに「0回だけ」と言わない', () => {
  for (let k = 0; k < 8; k++) { const { sim } = play({ target: 7, lv: [null, '3.5', '3.5', '3.5'] }, ['上級', '中級', '初心者', '強打だけ'][k % 4], 200 + k), rep = coach.report(sim, {}, true); if (rep.few) continue; assert.ok(!/(^|\D)0回/.test(rep.good.text + (rep.fix ? rep.fix.text : '')), rep.good.text); assert.ok(!/\{|undefined|NaN/.test(rep.good.text + (rep.fix ? rep.fix.text : ''))); }
});
test('シングルスの1点ごとの説明は、起きたことと合っている', () => {
  const seen = new Set(); for (let k = 0; k < 6; k++) play(require('../js/data.js').soloOpts(3 + (k % 3), 0, 0, {}), ['初心者', '強打だけ', '上級'][k % 3], 300 + k, e => { if (e.type !== 'point') return; const r = coach.solo(e, '', []); if (!r) return; seen.add(r.id); assert.equal(r.id[0], e.winner ? 'S' : 'V', `${r.id} ${e.winner}`); assert.ok(!/undefined|NaN/.test(r.text)); });
  assert.ok(seen.size >= 5, [...seen].join()); assert.equal(new Set(coach.SOLO.map(q => q[0])).size, coach.SOLO.length);
});
test('画面の言葉に、なくなった操作(タップ・フリック・輪・ジャスト)が残っていない', () => {
  const fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '../js'); for (const f of fs.readdirSync(dir)) { const s = fs.readFileSync(path.join(dir, f), 'utf8').replace(/パドルタップ/g, ''), m = s.match(/.{0,20}(フリック|タップ|ジャスト|輪が重な|青い輪|輪っか).{0,20}/); assert.ok(!m, `${f}: ${m && m[0]}`); }
});
