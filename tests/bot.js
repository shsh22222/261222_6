/* 人間のかわりに打つボット。sigma=タイミングのばらつき(秒), smart=打ち分けのうまさ(0〜1) */
'use strict';
const { Sim, clamp } = require('../js/sim.js');
function rngOf(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) * Math.cos(6.2832 * r()); }
class Bot {
  constructor(sim, sigma, smart, rng) { Object.assign(this, { sim, sigma, smart, rng, plan: null }); }
  think() {
    const s = this.sim, me = s.a[0], p = me.plan;
    if (s.state === 'serve' && s.sv === 0 && s.stateT > 0.5) return s.swing('drive', this.rng() * 2 - 1);
    if (!p || me.swing || s.state !== 'rally') { this.plan = null; return; }
    if (this.plan !== p) { this.plan = p; this.err = gauss(this.rng) * this.sigma + (this.rng() < 0.06 ? 0.2 : 0); // たまに気が抜ける
      this.lead = Math.max(0, 0.27 - (p.t - s.t) / s.tempo) * 0.6; }
    if ((p.t - s.t) / s.tempo > -this.err - this.lead) return;
    let kind = 'drive', aim = (this.rng() * 2 - 1) * 0.9;
    if (this.rng() < this.smart) {
      const near = s.ball.z < 3.4, y = p.y;
      if (y > 1.25) kind = 'drive'; else if (near && y < 0.75) kind = 'dink'; else if (s.rally === 2) kind = 'dink'; else kind = this.rng() < 0.12 ? 'lob' : 'drive';
      aim = -Math.sign(s.a[1].x || 1) * (0.4 + this.rng() * 0.5);
      s.arm();
    } else if (this.rng() < 0.2) kind = 'dink';
    if (s.gauge[0] >= 100 && this.rng() < 0.3) s.arm();
    s.swing(kind, aim);
  }
}
/* 1試合を最後まで進める。hook は毎フレーム呼ばれる */
function play(opts, sigma, smart, seed, hook, limit) {
  const rng = rngOf(seed), sim = new Sim(Object.assign({ rng }, opts)), bot = new Bot(sim, sigma, smart, rngOf(seed + 999));
  const log = { events: {}, reasons: {}, rallies: [], time: 0, fail: null };
  sim.startRally();
  const dt = 1 / 60;
  for (let i = 0; i < 60 * (limit || 1500); i++) {
    bot.think(); sim.step(dt); log.time += dt;
    let over = false;
    for (const e of sim.drain()) {
      log.events[e.type] = (log.events[e.type] || 0) + 1;
      if (e.type === 'point') { const k = (e.winner ? 'foe:' : 'me:') + e.reason; log.reasons[k] = (log.reasons[k] || 0) + 1; log.rallies.push(e.rally); }
      if (e.type === 'over') over = true;
    }
    if (hook) hook(sim);
    if (over) { log.over = true; break; }
    if (sim.state === 'dead' && sim.stateT > 1.6) sim.startRally();
  }
  log.sim = sim; return log;
}
module.exports = { Bot, play, rngOf };
