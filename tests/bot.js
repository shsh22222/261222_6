/* 人間のかわりに遊ぶボット。スティックとボタンだけを使う。
   lag=反応の遅れ(秒) sigma=立つ場所のずれ(m) smart=打ち分けのうまさ0〜1(0なら強打だけ) aim=ねらいのうまさ early=早めに押すか */
'use strict';
const { Run } = require('../js/run.js'), T = require('../js/tactics.js');
function rngOf(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const LEVEL = { 上級: { lag: 0.2, sigma: 0.2, smart: 0.95, aim: 0.85 }, 中級: { lag: 0.3, sigma: 0.35, smart: 0.75, aim: 0.55 }, 初心者: { lag: 0.45, sigma: 0.55, smart: 0.4, aim: 0.25 }, 強打だけ: { lag: 0.3, sigma: 0.35, smart: 0, aim: 0.55 } };
class Bot {
  constructor(sim, lv, rng) { Object.assign(this, { s: sim, rng, seen: null, t0: 0, dx: 0, dz: 0, kind: null }, lv); }
  think() {
    const s = this.s, a = s.a[0], r = this.rng, go = (x, z) => { const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); if (d < 0.25) s.steer(0, 0); else { const k = Math.min(1, d / 0.8) / d; s.steer(dx * k, dz * k); } };
    if (s.state === 'serve') { if (s.sv === 0 && s.stateT > 1.1 && s.toss < 0) { s.steer(r() * 2 - 1, 0); s.press('drive'); this.rel = s.t + 0.5; } if (s.toss >= 0 && s.t > this.rel) s.release('drive'); this.seen = null; return; }
    if (s.state !== 'rally') return s.steer(0, 0);
    if (s.ball.hitter === 0) { this.seen = null; const g = s.goal; if (g && r() < 0.98) go(g.x + this.dx * 0.5, Math.max(2.45, g.z)); return; }
    if (this.seen !== s.rally) { this.seen = s.rally; this.t0 = s.t + (this.lag + r() * 0.12) * s.tempo; const n = () => (r() + r() + r() - 1.5) * 1.15 * this.sigma; this.dx = n(); this.dz = n(); this.kind = null; this.ax = (r() * 2 - 1) * 0.8; this.leave = s.isOut() && r() < 0.35 + 0.55 * this.smart; }
    if (s.t < this.t0) return; const z = s.zone;
    if (this.leave && s.ball.bounces === 0) { if (s.arm) { s.arm = null; s.unplant(); } return s.steer(0, 0); }
    if (s.own[0] && s.own[0] !== a) { const g = s.goal; if (g) go(g.x, Math.max(2.45, g.z)); return; }
    if (s.planted) { s.steer(this.ax, 0); return; }
    if (z) {
      go(z.bx + this.dx, z.bz + this.dz);
      if (Math.hypot(z.bx - a.x, z.bz - a.z) < 1.3) { const l = T.light(Object.assign(s.ctx(a), { x: z.x, y: z.y, z: z.z, v: z.v, vol: z.vol, margin: 0.2 })), good = s.want || T.BTN[l.best[0]]; if (!this.kind) { this.kind = r() < this.smart ? good : 'drive'; if (r() < this.aim) this.ax = Math.max(-0.95, Math.min(0.95, l.aim.x / 2.6 + (r() - 0.5) * 0.3)); if (s.gauge[0] >= 100 && s.solo) this.kind = 'special'; }
        if (!s.arm) { s.press(this.kind); s.arm.held = false; } }
    } else { const L = s.path && s.path.find(p => p.t > s.t + 0.25 && p.b <= 1); if (L) go(L.x, L.z + 0.3); if (!s.arm) { s.press('lob'); s.arm.held = false; } }
  }
}
/* 1試合を最後まで進める。hook は毎こま呼ばれる */
function play(opts, lv, seed, each, limit) {
  const rng = rngOf(seed * 7 + 3), sim = new Run(Object.assign({ rng }, opts)), bot = new Bot(sim, typeof lv === 'string' ? LEVEL[lv] : lv, rngOf(seed + 999)); let t = 0, over = false; const ev = {};
  sim.startRally();
  while (t < (limit || 1500) && !over) {
    bot.think(); sim.step(1 / 60); t += 1 / 60;
    for (const e of sim.drain()) { ev[e.type] = (ev[e.type] || 0) + 1; if (each) each(e, sim); if (e.type === 'over') over = true; }
    if (!over && sim.state === 'dead' && sim.stateT > 1.2) sim.startRally();
  }
  return { sim, t, over, ev };
}
module.exports = { Bot, LEVEL, play, rngOf };
