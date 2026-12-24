/* ダブルスを自動で打つボット。smart=1 なら色どおりに選び、0 なら強打だけ */
'use strict';
const { Duo } = require('../js/duo.js'), T = require('../js/tactics.js'), { rngOf } = require('./bot.js');
function playDuo(o, sigma, smart, seed, each) {
  const r = rngOf(seed + 1), gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()), s = new Duo(Object.assign({ rng: rngOf(seed * 7 + 3) }, o)); let t = 0, key = null, at = 0, over = false, rest = 0; s.startRally();
  while (t < 1500 && !over) {
    s.step(1 / 60); t += 1 / 60; for (const e of s.drain()) { if (each) each(e, s); if (e.type === 'over') over = true; }
    if (s.state === 'serve' && s.sv === 0 && s.stateT > 0.8) s.swing('drive', r() * 2 - 1);
    if (s.state === 'dead') { rest += 1 / 60; if (rest > 1 && !over) { rest = 0; s.startRally(); } }
    const a = s.a[0], p = a.plan;
    if (s.state === 'rally' && p && !a.swing && s.ball.hitter === 1) {
      if (key !== p.t) { key = p.t; at = p.t + gauss() * sigma * s.tempo; }
      if (s.t >= at && a.cool <= 0) {
        if (s.isOut() && s.ball.bounces === 0 && r() < smart * 0.9) continue;
        const c = Object.assign(s.ctx(a), { y: p.y, z: p.z, x: p.x, vol: p.vol }), l = T.light(c); let k = 'drive';
        if (r() < smart) k = l.id === 'return' ? 'lob' : ['dink', 'drop', 'reset'].includes(l.best[0]) ? 'dink' : 'drive';
        s.swing(k, k === 'dink' ? clampAim(l.aim ? l.aim.x / 2.6 : 0) : (r() * 1.2 - 0.6)); key = null;
      }
    }
  }
  return { sim: s, t, over };
}
const clampAim = v => Math.max(-1, Math.min(1, v));
module.exports = { playDuo };
/* 本番(main.js の doubles)と同じ強さで、方針ごとの勝率を見る */
if (require.main === module) {
  const N = +process.argv[2] || 12, only = process.argv[3], TEMPO = { '3.0': 0.86, '3.5': 0.93, '4.0': 1, '4.5': 1.06 }, ERR = { '3.0': 1, '3.5': 0.85, '4.0': 0.78, '4.5': 0.7 };
  const NATURE = [{ rush: 0.35, atk: 0.85 }, { atk: 0.75 }, { lob: 0.22 }, { atk: 1.25 }, { drive: 0.45, atk: 1.3, wild: 0.12 }, { poach: 0.5, atk: 1.05 }, { atk: 1.05, poach: 0.15 }];
  for (const lv of only ? [only] : Object.keys(TEMPO)) {
    let out = lv;
    for (const [name, sigma, smart] of [['正しい上級', 0.055, 1], ['正しい中級', 0.085, 0.85], ['強打だけ中級', 0.085, 0], ['初心者', 0.12, 0.5]]) {
      let w = 0, t = 0, shots = 0, pts = 0;
      for (let k = 0; k < N; k++) { const g = playDuo({ target: 7, first: k % 2, tempo: TEMPO[lv], foeErr: ERR[lv], lv: [null, lv, lv, lv], style: [{}, NATURE[k % 7], NATURE[1], NATURE[(k * 3 + 2) % 7]] }, sigma, smart, k + 1); if (g.sim.score[0] > g.sim.score[1]) w++; t += g.t; for (const p of g.sim.pts) { shots += p.rally; pts++; } }
      out += ` | ${name} ${Math.round(w / N * 100)}% ${(shots / pts).toFixed(1)}打 ${Math.round(t / N)}秒`;
    }
    console.log(out);
  }
}
