/* 自動探索: 各コースが「落ちずに・時間内に」クリアできることを、本物の物理で確かめる。
   node kagetobi/tests/solve.js [ステージ番号 | endless シード | parts 0〜3] */
const path = require('path'); require(path.join(__dirname, '../js/sim.js')); require(path.join(__dirname, '../js/course.js'));
const { Sim } = globalThis.YOI.sim, C = globalThis.YOI.course;
const ACT = [[1, 0], [1, 1], [0, 0], [0, 1]], HOLD = 6; // 0.05秒ごとに入力を選ぶ
function score(s) { const p = s.p; let v = p.x; if (p.mode === 'bamboo') v += (p.y - s.parts[p.on].y0) * 0.6; if (p.mode === 'swing') v += Math.abs(s.d[p.on].w) * 0.8; v += p.grip * 0.012 - (p.mode === 'ride' ? 40 * Math.max(0, Math.abs(p.a + p.av / Math.sqrt(s.parts[p.on].k)) - 0.8 * s.parts[p.on].c / s.parts[p.on].k) : 0) + (p.y < p.gy - 1 ? -20 : 0) + (p.mode === 'mortar' ? 8 : 0) - s.pen * 6 + s.d.reduce((a, d, i) => a + (d && d.hit === 1 && s.parts[i].open ? 6 : 0), 0) + (s.shots.length ? 0.8 : 0); return v; }
/* start から until を越えるまで(null なら終点まで)を探す */
function search(start, until, W, max) {
  let beam = [{ s: start }], stat = { x: 0 };
  for (let n = 0; n < 20 * max; n++) {
    const next = [];
    for (const b of beam) for (const a of ACT) {
      const s = b.s.clone(); for (let k = 0; k < HOLD && !s.over; k++) s.step(a[0], a[1]);
      if (s.over === 'clear' || (until !== null && !s.over && s.p.x > until && s.p.mode === 'ground')) { const ch = []; let q = { a, b }; while (q) { ch.push(q.a); q = q.b.from; } return { ok: true, sim: s, inputs: ch.reverse() }; }
      if (!s.over) next.push({ s, sc: score(s), from: { a, b } });
    }
    if (!next.length) break; next.sort((p, q) => q.sc - p.sc);
    const seen = new Set(), out = [], cnt = {}; // 似た状態は1つにまとめ、動作と場所ごとに枠を分けて多様さを保つ
    for (const q of next) {
      const p = q.s.p, m = p.mode, bin = m + Math.round(p.x) + '_' + Math.round(p.y), k = [m, Math.round(p.x * 3), Math.round(p.y * 2.5), Math.round(p.vy * 0.7), Math.round(p.vx * 0.7), Math.round(p.ph * 8), +q.s.pj, +q.s.pr, Math.round(p.a * 6), Math.round(p.av * 3), p.side, q.s.shots.length].join();
      if (seen.has(k) || (cnt[m] || 0) >= W * 0.5 || (cnt[bin] || 0) >= W * 0.12) continue; seen.add(k); cnt[m] = (cnt[m] || 0) + 1; cnt[bin] = (cnt[bin] || 0) + 1; out.push(q); if (out.length >= W) break;
    }
    beam = out; const t = beam[0].s; if (t.p.x > stat.x) stat = { x: t.p.x, sec: t.sec, mode: t.p.mode };
  }
  return { ok: false, stat };
}
/* 中継点(または関所)ごとに区切って解き、同じ状態のままつなげる。結果は1本の有効なプレイになる */
function solve(course, opt) {
  opt = opt || {}; let s = new Sim(course), inputs = []; const marks = course.parts.filter(q => q.t === 'cp' || q.t === 'gate').map(q => q.x + 0.5).filter(x => x < (opt.until || Infinity)); marks.push(opt.until || null);
  for (const m of marks) { let r; for (const W of [140, 320]) { r = search(s, m, W, 45); if (r.ok) break; } if (!r.ok) return r; s = r.sim; inputs = inputs.concat(r.inputs); }
  return { ok: true, t: s.time(), stars: s.stars, inputs, sim: s };
}
module.exports = { solve };
if (require.main === module) {
  const a = process.argv[2]; let bad = 0;
  const list = a === 'endless' ? [C.endless(+(process.argv[3] || 1), 12)] : a === 'parts' ? Object.keys(C.SEG).filter((_, i) => i % 4 === +(process.argv[3] || 0)).flatMap(k => [0, 0.5, 1].map((f, i) => C.sample(k, f, i + 3))) : a ? [C.stage(+a - 1)] : C.STAGES.map((_, i) => C.stage(i));
  for (const c of list) {
    const t0 = Date.now(), r = solve(c, c.endless ? { until: c.end - 6 } : {});
    if (!r.ok) bad++; console.log(c.id, c.seed || c.name, r.ok ? 'クリア ' + r.t.toFixed(2) + '秒 / 制限 ' + c.limit : '到達できず x=' + r.stat.x.toFixed(1) + '/' + c.end.toFixed(0) + ' 区間=' + (c.secs[r.stat.sec] || {}).key + ' ' + r.stat.mode, (Date.now() - t0) + 'ms');
  }
  process.exit(bad ? 1 : 0);
}
