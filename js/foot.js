/* 足の動き: 加速に上限をつけた移動と、間に合うかの計算。sim.js の move / makePlan の d/spd の置きかえ用。
   靴とコートの摩擦から、本物の加速は 9m/s2 くらいが上限(摩擦係数0.9 × 重力)。 */
(function (root) {
  'use strict';
  /* 今の速度 (vx,vz) から (dx,dz) 先へ着くまでの秒数。V=最高の速さ, A=加速。
     止まっていれば短く、逆へ走っていれば長い = スプリットステップの価値がそのまま出る */
  function reach(dx, dz, vx, vz, V, A) {
    let d = Math.hypot(dx, dz); if (d < 0.02) return 0;
    let v = (vx * dx + vz * dz) / d, t = 0; // 行き先へ向かう速さ
    const side = Math.abs(vx * dz - vz * dx) / d; // 横へ流れている速さも、消すのに時間がかかる
    if (v < 0) { t = -v / A; d += v * v / (2 * A); v = 0; }
    v = Math.min(v, V); t += 0.5 * side / A;
    const du = (V * V - v * v) / (2 * A); // 最高の速さになるまでの距離
    return t + (d <= du ? (Math.sqrt(v * v + 2 * A * d) - v) / A : (V - v) / A + (d - du) / V);
  }
  /* 1こま進める。目標の手前で減速して止まる */
  function step(a, V, A, dt) {
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    const want = d > 0.01 ? Math.min(V, Math.sqrt(2 * A * d) * 0.95, d * 14) / d : 0;
    let ex = dx * want - a.vx, ez = dz * want - a.vz; const e = Math.hypot(ex, ez), m = A * dt;
    if (e > m) { ex *= m / e; ez *= m / e; }
    a.vx += ex; a.vz += ez; a.x += a.vx * dt; a.z += a.vz * dt;
  }
  const api = { reach, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MOFU = root.MOFU || {}).foot = api;
})(typeof window !== 'undefined' ? window : globalThis);
