/* もふもふオープン: 試合エンジン
   描画もDOMも使わない。ブラウザでは window.MOFU.sim、Node では require('./sim.js')。
   座標: x=右, y=上, z=手前。プレイヤー(side 0)は z>0、あいて(side 1)は z<0。単位はメートル。 */
(function (root) {
  'use strict';

  const F = typeof module !== 'undefined' && module.exports ? require('./flight.js') : root.MOFU.flight;
  const FT = typeof module !== 'undefined' && module.exports ? require('./foot.js') : root.MOFU.foot, ACC = 14; // 足の加速(m/s2)
  const COURT = { W: 3.05, L: 6.7, K: 2.13, NET: 0.9 };
  const G = 9.8, R = 0.12, DT = 1 / 120;
  const REACH = 0.64; // 体の中心から、横の打点までの距離

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ひっさつショットの性質。def = AIが返せる確率の基本値 */
  const SPECIALS = {
    cannon: { sp: 17.5, def: 0.2 },  // ほっぺキャノン: とにかく速い
    curve: { T: 0.95, def: 0.25 },   // 大きく曲がる
    ice: { T: 0.95, def: 0.4, slow: 3 }, // 足元が凍る
    stop: { sp: 15, def: 0.25 },     // 空中で止まってから飛ぶ
    decoy: { T: 1.0, def: 0.28 },    // にせものが混ざる
    tornado: { T: 0.95, def: 0.28 }, // うずを巻く
    fire: { sp: 18, def: 0.2 },      // 燃える速球
    meteor: { def: 0.25, slow: 0.7 } // 高く上がって急降下
  };

  const stepBall = F.stepBall, isHigh = (y, z, x) => y >= F.smashY(z, x);

  class Sim {
    /* 土台: 球の飛び方・打点さがし・時間の進め方。人数・得点・頭脳は duo.js、プレイヤーの操作は run.js */
    constructor(o) {
      this.o = o; this.mode = o.mode || 'match'; this.rng = o.rng || Math.random;
      this.me = Object.assign({ speed: 5.6, pow: 1, win: 1, gauge: 1 }, o.me);
      this.special = o.special || ['cannon', 'curve']; this.baseTempo = o.tempo || 1; this.target = o.target || 7;
      this.t = 0; this.acc = 0; this.A = o.A || ACC; this.score = [0, 0]; this.events = []; this.a = [];
      this.gauge = [0, 0]; this.server = 0; this.rally = 0; this.lives = 3; this.points = 0; this.combo = 0; this.bowl = null;
      this.stats = { hits: 0, perfect: 0, maxRally: 0, smash: 0, kitchen: 0, two: 0, special: 0, best: 0, chance: 0, dive: 0, run: 0, readBy: 0, trick: 0 };
      this.state = 'idle'; this.stateT = 0; this.serveT = 1.15; this.ball = this.newBall();
    }
    actor(side, speed) {
      const s = side ? -1 : 1;
      return { side, x: 0, z: 6.6 * s, vx: 0, vz: 0, tx: 0, tz: 6.6 * s, speed, plan: null, cool: 0, slow: 0, wait: 0, dive: 0, hand: 1 };
    }
    newBall() {
      return { x: 0, y: 1, z: 6, vx: 0, vy: 0, vz: 0, ax: 0, g2: 0, e: F.E, k: F.K, s: 0, bounces: 0, held: true, hitter: 0, hold: 0, stopAt: 0, special: null, kind: '', q: 1, pw: 0, fakes: null };
    }
    emit(type, d) { this.events.push(Object.assign({ type }, d)); }
    drain() { const e = this.events; this.events = []; return e; }
    rnd(a, b) { return a + (b - a) * this.rng(); }
    get tempo() { return this.baseTempo; }

    launch(b, x, z, T, safe, margin) { return F.launch(b, x, z, T, safe, margin); }
    predict() {
      const b = Object.assign({}, this.ball), out = [];
      let t = this.t; b.hold = 0;
      for (let i = 0; i < 620 && b.bounces < 2; i++) {
        stepBall(b, DT); t += DT;
        if (i % 2) out.push({ t, x: b.x, y: b.y, z: b.z, b: b.bounces, v: Math.hypot(b.vx, b.vz) });
        if (Math.abs(b.z) > 16 || Math.abs(b.x) > 12) break;
      }
      this.path = out;
      const f = out.find(p => p.b > 0);
      this.land = f ? { x: f.x, z: f.z, t: f.t } : null;
      return out;
    }
    inCourt(x, z) { return Math.abs(x) <= COURT.W + 0.02 && Math.abs(z) <= COURT.L + 0.02; }

    /* ---- どこで打つかを決める ---- */
    makePlan(side) {
      const a = this.a[side], s = a.side ? -1 : 1, b = this.ball;
      a.plan = null;
      if (b.hitter === a.side || this.state !== 'rally') return null;
      const must = this.rally <= 2;
      const spd = a.speed * (a.slow > 0 ? 0.45 : 1);
      let best = null;
      for (const p of this.path) {
        const z = p.z * s, dt = p.t - this.t;
        if (z < 0.25 || dt < 0.04) continue;
        let bz, sc;
        if (p.b === 0) {
          if (must || p.y > 2.3 || p.y < 0.3) continue;
          bz = Math.max(z + 0.35, COURT.K + 0.3);
          if (bz - z > 1.0) continue;
          const back = COURT.K + 0.21 - a.z * s; // キッチンの中にいるなら、足が外へ出てからでないとボレーできない
          if (back > 0 && FT.reach(0, back * s, a.vx, a.vz, spd, a.slow > 0 ? 3.5 : this.A) + (a.vz * s > 0.2 ? 0 : a.wait) > dt) continue;
          sc = 1.0 + (p.y > 1.35 ? 0.55 : p.y > 0.85 ? 0.2 : -0.1);
        } else if (p.b === 1) {
          if (p.y > 2.1 || p.y < 0.2) continue;
          bz = z + 0.2; // 弾んだあとは球の真横に立つ。短い球ならキッチンの中へ入ることになる
          sc = 0.72 + Math.min(p.y, 1.6) * 0.42;
        } else continue;
        if (bz > 10.5) continue;
        const hand = p.x >= a.x ? 1 : -1;
        const bx = p.x - hand * REACH;
        const d = Math.hypot(bx - a.x, bz - a.z * s);
        const cut = d > 0.25 ? (d - 0.25) / d : 0;
        const margin = dt - FT.reach((bx - a.x) * cut, (bz * s - a.z) * cut, a.vx, a.vz, spd, a.slow > 0 ? 3.5 : this.A) - a.wait;
        if (margin < -0.26) continue;
        sc += Math.min(margin, 0.5) * 0.9 - (margin < 0 ? 1.2 : 0) - dt * 0.12;
        if (!best || sc > best.sc) best = { sc, t: p.t, x: p.x, y: p.y, z: p.z, bx, bz: bz * s, hand, margin, vol: p.b === 0, high: isHigh(p.y, z, p.x), v: p.v };
      }
      if (best) {
        a.plan = best; a.hand = best.hand; a.tx = best.bx; a.tz = best.bz;
      } else if (this.land) { // 届かないが、あきらめずに追う
        a.tx = clamp(this.land.x, -4.5, 4.5); a.tz = s * clamp(this.land.z * s + 1.2, 0.8, 8.5);
      }
      return a.plan;
    }

    /* ---- 打球 ---- */
    resetBall(b, side) {
      b.hitter = side; b.bounces = 0; b.ax = 0; b.g2 = 0; b.e = F.E; b.k = F.K; b.s = 0; b.special = null; b.pw = 0; b.stopAt = 0; b.hold = 0; b.fakes = null;
      if (b.y < 0.16) b.y = 0.16;
    }
    /* ひっさつショット(大会だけ)。x=ねらう左右 */
    fireSpecial(side, x) {
      const b = this.ball, s = side ? -1 : 1, id = this.special[side], sp = SPECIALS[id]; this.gauge[side] = 0; if (side === 0) this.stats.special++;
      x = clamp(x, -2.7, 2.7); let z = -s * 5.2, T = sp.T || Math.max(0.45, (Math.abs(b.z) + 5.2) / sp.sp);
      if (id === 'curve') b.ax = (x > b.x ? -1 : 1) * 15; if (id === 'ice') z = -s * 4.4;
      if (id === 'meteor') {
        const H = 4.8, g2 = 34; z = -s * 4.6; b.vy = Math.sqrt(2 * G * (H - b.y)); const tt = b.vy / G + Math.sqrt((2 * (H - R)) / g2);
        b.vx = (x - b.x) / tt; b.vz = (z - b.z) / tt; b.g2 = g2; b.e = 0.3;
      } else T = this.launch(b, x, z, T, true, 0.12);
      if (id === 'stop') b.stopAt = 1;
      if (id === 'decoy') { b.fakes = []; for (let i = 0; i < 4; i++) { const f = Object.assign({}, b, { fakes: null }); this.launch(f, this.rnd(-2.8, 2.8), -s * this.rnd(3.4, 6.2), T * this.rnd(0.82, 1.2), true, 0.12); b.fakes.push(f); } }
      b.special = id; b.pw = 1; this.emit('special', { side, id });
    }
    addGauge(side, n) { const g = this.gauge[side]; this.gauge[side] = Math.min(100, g + n); if (g < 100 && this.gauge[side] >= 100) this.emit('gauge', { side }); }
    moveBowl() { this.bowl = { x: this.rnd(-2.2, 2.2), z: -this.rnd(1.6, 5.8), r: 0.85 }; }

    /* ---- 時間を進める ---- */
    step(real) {
      this.acc += real * (this.state === 'rally' ? this.tempo : 1);
      let n = 0;
      while (this.acc >= DT && n++ < 40) { this.acc -= DT; this.tick(); }
    }
    tick() {
      this.t += DT; this.stateT += DT;
      const b = this.ball;
      for (const a of this.a) this.move(a);
      if (this.state === 'serve') { // 球を持って、コールを待つ
        const a = this.a[this.sv], s = a.side ? -1 : 1; b.x = a.x + 0.6 * s; b.z = a.z - 0.35 * s; b.y = 0.6 + Math.abs(Math.sin(this.stateT * 5)) * 0.08;
        if (this.sv !== 0 && this.stateT > this.serveT) this.serve(this.rnd(-0.8, 0.8)); return;
      }
      if (b.held) return;
      if (b.hold > 0) { // 空中で停止中: 予定もずらす
        b.hold -= DT;
        for (const a of this.a) if (a.plan) a.plan.t += DT;
        if (this.land) this.land.t += DT;
        for (const p of this.path) p.t += DT;
        if (b.hold <= 0) this.emit('unstop', {});
        return;
      }
      const pz = b.z, ev = stepBall(b, DT);
      if (b.fakes) for (const f of b.fakes) if (f.bounces < 1) stepBall(f, DT);
      if (b.stopAt && pz * b.z <= 0) { b.stopAt = 0; b.hold = 0.75; this.emit('stop', {}); }
      if (this.state !== 'rally') { if (ev & 1) this.emit('bounce', { x: b.x, z: b.z, dead: true }); return; }

      const hs = b.hitter ? -1 : 1; // 打った側の z の符号
      if (ev & 2) { this.emit('net', { side: b.hitter }); this.predict(); for (const a of this.a) a.plan = null; }
      if (ev & 4) { this.emit('netin', { side: b.hitter }); this.predict(); this.replan(); }
      if (ev & 1) {
        const inn = this.inCourt(b.x, b.z);
        this.emit('bounce', { x: b.x, z: b.z, n: b.bounces, inn });
        if (b.bounces === 1) {
          if (b.fakes) { b.fakes = null; this.emit('reveal', {}); }
          const vic = this.a.filter(o => o.side !== b.hitter).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0], sp = b.special && SPECIALS[b.special]; // 近い方が受ける
          if (b.z * hs > 0) return this.endRally(1 - b.hitter, 'net', b.hitter);
          if (!inn || !this.boxOK(b)) return this.endRally(1 - b.hitter, 'out', b.hitter);
          if (sp && sp.slow) { vic.slow = sp.slow; this.emit('slow', { side: vic.side, id: b.special }); }
          if (this.bowl && b.hitter === 0 && Math.hypot(b.x - this.bowl.x, b.z - this.bowl.z) < this.bowl.r) {
            this.points += 5; this.emit('bowl', { x: this.bowl.x, z: this.bowl.z }); this.moveBowl();
          }
        } else if (b.bounces === 2) return this.endRally(b.hitter, 'winner', b.hitter);
      }
      if (Math.abs(b.z) > 15 || Math.abs(b.x) > 11) return this.endRally(b.bounces ? b.hitter : 1 - b.hitter, b.bounces ? 'winner' : 'out', b.hitter);

      this.contact();
    }
    boxOK() { return true; }
    move(a) {
      if (a.cool > 0) a.cool -= DT;
      if (a.slow > 0) a.slow -= DT;
      if (a.dive > 0) a.dive -= DT;
      if (a.stun > 0) { a.stun -= DT; a.vx *= 0.96; a.vz *= 0.96; }
      else if (a.wait > 0) { a.wait -= DT; a.vx *= 0.93; a.vz *= 0.93; }
      else {
        const sp = a.speed * (a.slow > 0 ? 0.45 : 1) * (a.boost || 1);
        FT.step(a, sp, a.slow > 0 ? 3.5 : a.boost ? 40 : this.A, DT); if (a.side === 0 && a.z < 0.4) a.z = 0.4; if (a.side === 1 && a.z > -0.4) a.z = -0.4; return;
      }
      a.x += a.vx * DT; a.z += a.vz * DT;
      if (a.side === 0 && a.z < 0.4) a.z = 0.4;
      if (a.side === 1 && a.z > -0.4) a.z = -0.4;
    }
  }

  const api = { Sim, COURT, R, SPECIALS, REACH, clamp, lerp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MOFU = root.MOFU || {}).sim = api;
})(typeof window !== 'undefined' ? window : globalThis);
