/* もふもふオープン: シングルスの相手の頭脳と、立ち位置。duo.js から呼ばれる。描画なし */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, M = root.MOFU || {};
  const S = node ? require('./sim.js') : M.sim, T = node ? require('./tactics.js') : M.tactics, F = node ? require('./flight.js') : M.flight;
  const { COURT, SPECIALS, REACH, clamp } = S, LINE = T.C.LINE;
  /* react=一歩目の遅れ err=ミス pop=浮かせる aggro=高い球をたたく place=空いた側をねらう def=飛びつき sp=球の速さ judge=見送り */
  const AI = { react: 0.25, err: 0.06, pop: 0.1, aggro: 0.6, place: 0.5, def: 0.3, sp: 11, dink: 0.5, lob: 0.12, judge: 0.7, spDef: 1, gauge: 1, rush: 0.7, counter: 0.3, wild: 0 };

  /* 打ったあと、どこへ戻るか */
  function form(sim, t) {
    const s = t ? -1 : 1, a = sim.a[t], o = sim.a[1 - t], p = o.plan, cx = (p ? p.x : sim.land ? sim.land.x : 0) * s, cz = Math.abs(p ? p.z : sim.land ? sim.land.z : 6), z0 = a.z * s, lob = sim.ball.kind === 'lob' && cz > 4.6;
    const th = lob ? 'green' : T.threat(sim.arr), time = p ? (p.t - sim.t) / sim.tempo : 1.2, press = sim.rally > 2 && sim.arr < 2.2 && (!p || p.margin < 0.1 || sim.ball.pw > 0.6); let up = (th === 'green' && (cz > 3.4 || z0 < 4)) || press, why;
    if (t) { up = sim.mode !== 'endless' && sim.mode !== 'lesson' && (up || a.go) && sim.rng() < sim.ai.rush; if (sim.ball.id === 'deep' && sim.rally === 2) up = sim.rng() < sim.ai.rush; a.go = up; }
    if (sim.rally === 1) { up = false; why = '3球目は、弾ませて打つ。まだ下がって待つ'; } else why = press ? '相手を押しこんだ。前へ出て決める' : up ? (lob ? 'ロブが抜けた。前へ出る' : '低くて打たれにくい球。前へ出る') : th === 'red' ? '浮いた。下がって守る' : '真ん中へ戻る';
    const z = up ? Math.max(LINE + 0.1, z0 - Math.max(0, time - 0.15) * 4.2) : 6.5, q = T.cover(cx, cz, z);
    if (!t) sim.goal = Object.assign({ why, th: press ? 'green' : th, press, t: p ? p.t : sim.t + 1, cx, cz: -cz }, q); sim.send(a, q);
  }

  /* 球が来たとき: 見送るか、飛びつくか */
  function decide(sim) {
    const a = sim.a[1], b = sim.ball, ai = sim.ai, out = sim.land && !sim.inCourt(sim.land.x, sim.land.z);
    if (sim.mode === 'lesson') { a.plan = null; a.tx = a.x; a.tz = a.z; return; }
    if (sim.mode === 'endless') return force(sim);
    if (out && a.plan && a.plan.vol && sim.rng() < ai.judge) { a.plan = null; a.tx = a.x; a.tz = a.z; return; }
    if (!out && (!a.plan || a.plan.margin < -0.02)) { const d = b.special ? SPECIALS[b.special].def * ai.spDef : ai.def * (b.pw > 0.9 ? 0.7 : 1); if (sim.rng() < d) dive(sim); else if (b.pw > 0.5) a.plan = null; }
    else if (b.special && a.plan && sim.rng() > clamp(0.35 + SPECIALS[b.special].def * ai.spDef, 0, 0.95)) a.plan = null;
  }
  /* いちばん間に合いそうな所へ飛びつく */
  function dive(sim) {
    const a = sim.a[1]; let best = null;
    for (const p of sim.path) {
      const z = -p.z, dt = p.t - sim.t; if (z < 1.4 || z > 8.5 || dt < 0.2 || p.y < 0.25 || p.y > 2 || (p.b === 0 && z < COURT.K - 0.5)) continue;
      const hand = p.x >= a.x ? 1 : -1, bx = p.x - hand * REACH, bz = Math.max(z + 0.3, p.b === 0 ? COURT.K + 0.2 : 0), need = Math.hypot(bx - a.x, bz + a.z) / dt;
      if (!best || need < best.need) best = { need, t: p.t, x: p.x, y: p.y, z: p.z, bx, bz: -bz, hand, margin: -0.1, vol: p.b === 0, v: p.v };
    }
    if (!best || best.need > 11) return false;
    a.plan = best; a.hand = best.hand; a.tx = best.bx; a.tz = best.bz; a.wait = 0; a.boost = Math.max(1, (best.need * 1.35) / a.speed); return true;
  }
  function force(sim) { // むげんラリー: かならず届く
    const c = sim.path.filter(p => p.b === 1 && p.y > 0.3), a = sim.a[1], p = c[Math.floor(c.length * 0.4)]; if (!p) return;
    const hand = p.x >= a.x ? 1 : -1; a.plan = { t: p.t, x: p.x, y: p.y, z: p.z, bx: p.x - hand * REACH, bz: p.z - 0.35, hand, margin: 0.2, vol: false, v: p.v }; a.hand = hand; a.tx = a.plan.bx; a.tz = a.plan.bz; a.wait = 0;
    a.boost = Math.max(1, (Math.hypot(a.tx - a.x, a.tz - a.z) * 1.7) / Math.max(0.2, p.t - sim.t) / a.speed);
  }

  /* 相手の1打 */
  function hit(sim, a) {
    const b = sim.ball, ai = sim.ai, p = a.plan, me = sim.a[0], c = sim.ctx(a), l = T.light(c), cz = c.z, y = c.y, near = cz < 3.4, r = () => sim.rng(), rnd = (u, v) => sim.rnd(u, v), pw = b.pw, was = { kind: b.kind, c: b.c || 0 };
    a.boost = 0; sim.resetBall(b, 1); const F0 = sim.mode === 'endless';
    const stress = clamp(1 - p.margin / 0.42, 0, 1) + 0.45 * pw + clamp((c.v - 11) / 9, 0, 0.6), tired = 1 + Math.max(0, sim.rally - 10) * 0.05;
    let miss = F0 ? 0 : clamp((ai.err * 0.6 + (0.05 + ai.err) * 1.3 * stress) * tired, 0, 0.6), pop = F0 ? 0 : clamp((ai.pop * 0.7 + (0.09 + ai.pop) * 1.5 * stress + (was.kind === 'dink' && was.c > 0.8 && y < 0.6 ? 0.1 + ai.pop : 0)) * tired, 0, 0.85);
    if (p.margin < -0.02) { pop = Math.max(pop, 0.75); }
    const out = (k, id, o) => { b.pw = o || 0; sim.knock(a, pw); sim.record(a, k, id, 2, l, { margin: p.margin, vol: c.vol, y, v: c.v }); sim.afterHit(a); };
    if (sim.gauge[1] >= 100 && sim.mode === 'match' && sim.rally > 3 && r() < 0.6 && p.margin > 0) { sim.fireSpecial(1, -Math.sign(me.x || 1) * rnd(0.8, 2.4)); return out('special', 'special', 1); }
    sim.addGauge(1, 6 * ai.gauge);
    if (r() < miss) {
      if (r() < 0.5) { const tn = Math.max(0.3, cz / 9); sim.launch(b, b.x * 0.6, 0.4, tn, false); b.vy = (0.45 - b.y) / tn + 4.9 * tn; return out('drive', 'drive'); }
      const wide = r() < 0.4; sim.launch(b, wide ? Math.sign(b.x || 1) * rnd(3.4, 3.9) : rnd(-2, 2), wide ? 5 : rnd(7.2, 8.2), (cz + 7) / ai.sp, true); return out('drive', 'drive');
    }
    if (r() < pop) { sim.launch(b, rnd(-1.9, 1.9), rnd(2.9, 4.5), rnd(1.3, 1.5), true, 0.5); return out('pop', 'float'); } // 浮いた球 = こちらのチャンス
    /* 空いた側: 自分が寄っている方と逆。走っている最中なら、その逆 */
    const lean = me.x + me.vx * 0.35, away = Math.abs(lean) < 0.25 ? (r() < 0.5 ? 1 : -1) : -Math.sign(lean), wide = F0 ? 1.1 + Math.min(1.2, sim.rally * 0.05) : 1.3 + ai.place * 1.3, spot = r() < ai.place + (F0 ? 0.3 : 0) ? away * rnd(wide * 0.7, wide) : rnd(-1.5, 1.5);
    if (sim.rally === 1) { b.s = -2; sim.launch(b, spot * 0.8, rnd(4.6, 5.9), rnd(1.25, 1.45), true, 0.3); return out('slice', 'deep'); }
    if (y >= F.smashY(cz, b.x) && cz < 5.2 && r() < ai.aggro) { const v = Math.min(16, ai.sp * 1.22), d = rnd(4.2, 5.4); b.s = 1; sim.launch(b, spot, d, Math.max(0.45, (cz + d) / v), true, 0.06); return out('smash', 'smash', 0.8); }
    const up = me.z < 3.4, lob = up ? ai.lob * 1.4 : ai.lob * 0.25, soft = me.z > 5 ? ai.dink * 0.55 : ai.dink * (near ? 0.9 : 0.5);
    if (r() < lob) { sim.launch(b, spot * 0.8, rnd(5.2, 6.1), rnd(1.6, 1.8), true, 0.6); return out('lob', 'lob'); }
    if (y < 1.05 && r() < soft && (near || r() < 0.6)) { sim.launch(b, spot, rnd(0.95, 1.7), near ? rnd(0.88, 1.02) : rnd(1.12, 1.28), true, 0.15); return out('dink', near ? 'dink' : 'drop'); }
    if (y < 0.95 && r() < ai.wild) { const d = rnd(7.4, 9); b.s = 2; sim.launch(b, spot * 0.8, d, (cz + d) / (ai.sp * 1.12), true, 0.27); return out('drive', 'drive', 0.4); }
    if (!near && y < 0.7 && r() < 0.45) { b.s = -3; sim.launch(b, spot, rnd(4.8, 6), rnd(1.25, 1.4), true, 0.25); return out('slice', 'deep'); }
    const d = rnd(4.4, 5.9), low = clamp((0.85 - y) / 0.4, 0, 1); b.s = 2.5; sim.launch(b, spot, d, Math.max(0.5, (cz + d) / ai.sp) * (1 + 0.15 * low), true, 0.08 + 0.15 * low); out('drive', near ? 'speedup' : 'drive', 0.4);
  }
  const api = { AI, form, decide, dive, hit };
  if (node) module.exports = api; else (root.MOFU = root.MOFU || {}).solo = api;
})(typeof window !== 'undefined' ? window : globalThis);
