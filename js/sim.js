/* もふもふオープン: 試合エンジン
   描画もDOMも使わない。ブラウザでは window.MOFU.sim、Node では require('./sim.js')。
   座標: x=右, y=上, z=手前。プレイヤー(side 0)は z>0、あいて(side 1)は z<0。単位はメートル。 */
(function (root) {
  'use strict';

  const F = typeof module !== 'undefined' && module.exports ? require('./flight.js') : root.MOFU.flight;
  const FT = typeof module !== 'undefined' && module.exports ? require('./foot.js') : root.MOFU.foot, ACC = 14; // 足の加速(m/s2)
  const COURT = { W: 3.05, L: 6.7, K: 2.13, NET: 0.9 };
  const G = 9.8, R = 0.12, DT = 1 / 120;
  const EARLY = 0.24, LATE = 0.15, HOLD = 0.09; // 入力の受付幅(実時間・秒)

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
    /* o: {mode, target, me:{speed,pow,win}, foe:{speed}, ai:{...}, tempo, special:[me,foe], rng, assist} */
    constructor(o) {
      this.o = o;
      this.mode = o.mode || 'match';
      this.rng = o.rng || Math.random;
      this.ai = Object.assign({ react: 0.2, err: 0.05, pop: 0.1, aggro: 0.6, place: 0.5, def: 0.25, sp: 10, dink: 0.6, lob: 0.12, judge: 0.7, spDef: 1, gauge: 1, rush: 0.8, counter: 0, wild: 0 }, o.ai);
      this.me = Object.assign({ speed: 5.6, pow: 1, win: 1, gauge: 1 }, o.me);
      this.special = o.special || ['cannon', 'curve'];
      this.baseTempo = o.tempo || 1;
      this.target = o.target || 7;
      this.t = 0; this.acc = 0; this.A = o.A || ACC;
      this.score = [0, 0];
      this.events = [];
      this.a = [this.actor(0, this.me.speed), this.actor(1, (o.foe && o.foe.speed) || 5)];
      this.gauge = [o.gauge0 || 0, 0];
      this.armed = [false, false];
      this.server = 0;
      this.lives = 3; this.points = 0; this.combo = 0; this.bowl = null;
      this.stats = { hits: 0, perfect: 0, maxRally: 0, smash: 0, face: 0, kitchen: 0, special: 0, best: 0 };
      this.state = 'idle'; this.stateT = 0; this.serveT = 1.15;
      this.ball = this.newBall();
      if (this.mode === 'endless') this.moveBowl();
    }
    actor(side, speed) {
      const s = side ? -1 : 1;
      return { side, x: 0, z: 6.6 * s, vx: 0, vz: 0, tx: 0, tz: 6.6 * s, speed, plan: null, swing: null, cool: 0, slow: 0, wait: 0, dive: 0, hand: 1 };
    }
    newBall() {
      return { x: 0, y: 1, z: 6, vx: 0, vy: 0, vz: 0, ax: 0, g2: 0, e: F.E, k: F.K, s: 0, bounces: 0, held: true, hitter: 0, hold: 0, stopAt: 0, special: null, kind: '', q: 1, fakes: null };
    }
    emit(type, d) { this.events.push(Object.assign({ type }, d)); }
    drain() { const e = this.events; this.events = []; return e; }
    rnd(a, b) { return a + (b - a) * this.rng(); }
    get tempo() { return this.baseTempo * (1 + Math.min(this.rally, this.mode === 'endless' ? 60 : 24) * (this.mode === 'endless' ? 0.009 : 0.007)); }

    /* ---- 進行 ---- */
    startRally() {
      const sv = this.mode === 'match' ? this.server : 1;
      this.rally = 0;
      const even = this.mode === 'match' ? this.score[sv] % 2 === 0 : this.rng() < 0.5;
      const s = sv ? -1 : 1, right = s; // 自分から見た右: side0 は +x, side1 は -x
      const x = (even ? right : -right) * 1.3;
      const A = this.a[sv], B = this.a[1 - sv];
      A.x = A.tx = x; A.z = A.tz = 6.95 * s;
      B.x = B.tx = -x * 1.05; B.z = B.tz = -7.0 * s;
      for (const a of this.a) { a.plan = null; a.swing = null; a.vx = a.vz = 0; a.slow = 0; a.cool = 0; a.wait = 0; a.dive = 0; a.boost = 0; }
      const b = this.ball = this.newBall();
      b.x = x + 0.85 * s; b.y = 1; b.z = 6.5 * s; b.hitter = sv;
      this.sv = sv; this.path = null;
      this.state = 'serve'; this.stateT = 0;
      this.emit('ready', { server: sv });
    }
    serve(aim) {
      if (this.state !== 'serve') return;
      const sv = this.sv, s = sv ? -1 : 1, b = this.ball;
      const boxSign = -Math.sign(this.a[sv].x) || 1;
      const inner = 0.55, outer = 2.6;
      const k = clamp((aim * boxSign + 1) / 2, 0, 1);
      const x = boxSign * lerp(inner, outer, k);
      b.held = false; b.y = 0.72; b.hitter = sv;
      this.launch(b, x, -s * this.rnd(5.2, 5.9), 1.02, true);
      b.kind = 'serve'; b.q = 2;
      this.state = 'rally'; this.rally = 1;
      this.emit('hit', { side: sv, kind: 'serve', q: 2, x: b.x, y: b.y, z: b.z, rally: 1 });
      this.afterHit(sv);
      this.a[sv].tz = 6.9 * s; this.a[sv].tx = 0;
    }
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
      const must = this.rally <= 2 || (this.mode === 'endless' && side === 1);
      const spd = a.speed * (a.slow > 0 ? 0.45 : 1);
      let best = null;
      for (const p of this.path) {
        const z = p.z * s, dt = p.t - this.t;
        if (z < 0.25 || dt < 0.04) continue;
        let bz, sc;
        if (p.b === 0) {
          if (must || p.y > 2.3 || p.y < 0.3) continue;
          bz = Math.max(z + 0.45, COURT.K + 0.34);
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
        const bx = p.x - hand * 0.9;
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

    /* ---- プレイヤーの入力 ----
       kind: 'drive' | 'dink' | 'lob', aim: -1..1, when: 判定に使う時刻(省略時は今) */
    swing(kind, aim, when) {
      if (this.state === 'serve') { if (this.sv === 0) this.serve(aim); return 'serve'; }
      if (this.state !== 'rally') return null;
      const a = this.a[0], b = this.ball;
      if (b.hitter === 0 || a.cool > 0) return null;
      if (a.swing) { a.swing.kind = kind; a.swing.aim = aim; return 'refine'; }
      const p = a.plan;
      const now = when === undefined ? this.t : when;
      const diff = p ? ((p.t0 || p.t) - now) / this.tempo : 9; // t0 = 指を待つ前の、本来の打点の時刻
      // 速い球ほど、ぴったり合わせられる時間が短くなる
      const W = this.me.win * (p ? this.window(p.v) : 1);
      if (diff > EARLY * W) {
        if (this.kitchenVolley(a)) { this.kitchenFault(0); return 'kitchen'; }
        if (diff < 0.55) { a.cool = 0.16; this.emit('whiff', { side: 0, early: true }); return 'whiff'; }
        return null;
      }
      const ad = Math.abs(diff + 0.005);
      const q = ad < 0.055 * W ? 3 : ad < 0.105 * W ? 2 : ad < 0.17 * W ? 1 : 0;
      a.swing = { kind, aim, q, diff, at: this.t };
      return ['bad', 'ok', 'great', 'perfect'][q];
    }
    window(v) { return clamp(1.22 - Math.max(0, v - 4.6) * 0.052, 0.55, 1.22); }
    /* キッチンの中に立って、ノーバウンドの球を振ってしまったか */
    kitchenVolley(a) {
      const b = this.ball, s = a.side ? -1 : 1;
      return this.rally > 2 && b.bounces === 0 && Math.abs(a.z) < COURT.K + 0.28 && b.z * s > 0 &&
        b.y < 2.6 && Math.hypot(b.x - a.x, b.z - a.z) < 1.55; // パドルが届く距離
    }
    kitchenFault(side) {
      if (side === 0) this.stats.kitchen++;
      this.endRally(1 - side, 'kitchen', side);
    }
    /* 指が触れた/離れた。打点で指が触れていれば、球は最大 HOLD 秒だけ待つ(タップと払いを見分ける時間) */
    touch(on) { this.finger = on ? this.t : 0; }
    waitFinger(me) {
      const T = this.tempo, p = me.plan;
      if (this.ball.hitter !== 1 || !p || this.t < p.t || this.held < 0) return false;
      const w = me.swing ? this.finger && this.t < me.swing.at + 0.05 * T : this.finger && this.t - this.finger < 0.35 * T;
      if (w && this.held < HOLD * T) { this.held += DT; return true; }
      if (this.held > 0) { const h = this.held; this.held = -1; if (!me.swing) { p.t0 = p.t; p.t += h; if (this.land) this.land.t += h; for (const q of this.path) q.t += h; } }
      return false;
    }
    /* じぶんで動く。z は 2.3(キッチンの手前)〜8。自分の打球を待つ間は受け付けない */
    walk(x, z) { const a = this.a[0]; if (!this.o.manual || this.state !== 'rally' || this.ball.hitter !== 0) return false; if (x !== null) a.tx = clamp(x, -2.8, 2.8); a.tz = clamp(z, 2.3, 8); return true; }
    halt() { const a = this.a[0]; if (!this.o.manual || this.ball.hitter !== 0) return false; a.tx = a.x + a.vx * 0.05; a.tz = a.z + a.vz * 0.05; a.haltT = this.t; return true; }
    arm() {
      if (this.gauge[0] >= 100 && !this.armed[0]) { this.armed[0] = true; this.emit('armed', { side: 0 }); return true; }
      return false;
    }

    /* ---- 打球 ---- */
    hitMe(sw) {
      const a = this.a[0], b = this.ball, p = a.plan;
      const { kind, aim, q, diff } = sw; this.lastDiff = diff;
      const cz = b.z, near = cz < 3.3, low = b.y < 0.72 && near;
      const high = isHigh(b.y, cz, b.x); // 深い位置で弾んだ球は、高くてもスマッシュにならない
      const heavy = b.heavy, PW = this.me.pow;
      const side = (diff > 0 ? -1 : 1) * a.hand;
      const shift = [0.95, 0.4, 0.12, 0][q] * side * this.rnd(0.7, 1.1);
      this.resetBall(b, 0);
      if (this.armed[0]) return this.fireSpecial(0, clamp(aim, -1, 1) * 2.5, q);
      let x = clamp(aim, -1, 1) * (q === 3 ? 2.8 : 2.55) + shift, depth, T, k = kind, margin = 0.12;
      const dist = d => cz + d;
      const stretched = p && p.margin < 0;
      let why = q === 0 ? (diff > 0 ? 'early' : 'late') : heavy && q < 2 ? 'heavy' : stretched && q < 3 && kind !== 'lob' ? 'stretched' : ''; if (why) k = 'float';
      if (k === 'drive') {
        if (high) { k = 'smash'; depth = [4.4, 4.6, 4.9, 5.2][q]; T = dist(depth) / ([11, 13, 15.5, 18][q] * PW * (cz > 4.4 ? 0.82 : 1)); margin = 0.05; b.s = 1; }
        else if (low && q < 3) { k = 'float'; why = 'low'; }
        else { depth = [4.6, 5.0, 5.4, 5.8][q]; T = dist(depth) / ([9.5, 11.5, 13, 14.5][q] * PW); margin = [0.4, 0.2, 0.12, 0.06][q]; b.s = [1, 2, 3, 4][q]; const under = clamp((0.85 - b.y) / 0.35, 0, 1); T *= 1 + 0.28 * under; margin += 0.3 * under; }
      }
      if (k === 'dink') {
        depth = [2.7, 1.75, 1.35, 1.0][q]; margin = [0.42, 0.2, 0.1, 0.05][q];
        T = near ? [1.05, 0.93, 0.86, 0.8][q] : [1.3, 1.18, 1.1, 1.04][q];
      }
      if (k === 'lob') { depth = [4.0, 5.2, 5.7, 6.1][q]; T = [1.4, 1.55, 1.62, 1.66][q]; }
      if (k === 'float') { depth = q ? 4 : 3.3; T = q ? 1.1 : 1.2; }
      this.launch(b, x, -depth, T, true, margin);
      this.why = why; this.commit(0, k, q);
    }
    resetBall(b, side) {
      b.hitter = side; b.bounces = 0; b.ax = 0; b.g2 = 0; b.e = F.E; b.k = F.K; b.s = 0; b.special = null; b.heavy = false; b.stopAt = 0; b.hold = 0; b.fakes = null;
      if (b.y < 0.16) b.y = 0.16;
    }
    fireSpecial(side, x, q) {
      const b = this.ball, s = side ? -1 : 1, id = this.special[side], sp = SPECIALS[id];
      this.armed[side] = false; this.gauge[side] = 0;
      if (side === 0) this.stats.special++;
      x = clamp(x, -2.7, 2.7);
      let z = -s * 5.2, T = sp.T || Math.max(0.45, (Math.abs(b.z) + 5.2) / sp.sp);
      if (id === 'curve') { b.ax = (x > b.x ? -1 : 1) * 15; }
      if (id === 'ice') z = -s * 4.4;
      if (id === 'meteor') {
        const H = 4.8, g2 = 34; z = -s * 4.6;
        b.vy = Math.sqrt(2 * G * (H - b.y));
        const tt = b.vy / G + Math.sqrt((2 * (H - R)) / g2);
        b.vx = (x - b.x) / tt; b.vz = (z - b.z) / tt; b.g2 = g2; b.e = 0.3;
      } else T = this.launch(b, x, z, T, true, 0.12);
      if (id === 'stop') b.stopAt = 1;
      if (id === 'decoy') {
        b.fakes = [];
        for (let i = 0; i < 4; i++) {
          const f = Object.assign({}, b, { fakes: null });
          this.launch(f, this.rnd(-2.8, 2.8), -s * this.rnd(3.4, 6.2), T * this.rnd(0.82, 1.2), true, 0.12);
          b.fakes.push(f);
        }
      }
      b.special = id; b.heavy = true;
      this.emit('special', { side, id });
      this.commit(side, 'special', q);
    }
    commit(side, kind, q) {
      const b = this.ball, a = this.a[side];
      a.boost = 0;
      b.kind = kind; b.q = q; this.rally++;
      if (side === 1 && kind === 'smash') b.heavy = true;
      if (this.rally > this.stats.maxRally) this.stats.maxRally = this.rally;
      if (side === 0) {
        this.stats.hits++;
        if (q === 3) this.stats.perfect++;
        if (kind === 'smash') this.stats.smash++;
        this.combo = q === 3 ? this.combo + 1 : q === 2 ? this.combo : 0;
        this.stats.best = Math.max(this.stats.best, this.combo);
        if (this.mode === 'endless') { this.points += q === 3 ? 2 : 1; this.emit('score', { n: q === 3 ? 2 : 1 }); }
      }
      if (this.mode === 'endless' && side === 0 && kind === 'special') { this.points += 5; this.emit('score', { n: 5 }); }
      if (kind !== 'special') this.addGauge(side, side === 0 ? (q === 3 ? 13 : q === 2 ? 8 : 5) * this.me.gauge : 5.5 * this.ai.gauge);
      a.swing = null; a.cool = 0;
      this.emit('hit', { side, kind, q, x: b.x, y: b.y, z: b.z, rally: this.rally, vol: !!(a.plan && a.plan.vol), dive: !!(a.plan && a.plan.margin < 0), diff: side ? 0 : this.lastDiff, why: side ? '' : this.why, low: b.y < 0.72 });
      if (a.plan && a.plan.margin < 0) a.dive = 0.4;
      a.plan = null;
      // 打ったあとの戻り位置
      a.tx = clamp(b.x * 0.35, -1.2, 1.2);
      const netZ = COURT.K + 0.32;
      if (side === 0 && this.o.manual) { a.tx = a.x; a.tz = a.z; } // じぶんで動く: 打った場所にとどまる
      else if (side === 0) a.tz = kind === 'float' ? 5.2 : this.rally === 1 ? 6.9 : netZ;
      else if (this.mode !== 'lesson') a.tz = -(this.mode !== 'match' ? 6.6 : kind === 'pop' ? 5.0 : this.rng() < this.ai.rush ? netZ : 5.6);
      this.afterHit(side);
    }
    addGauge(side, n) {
      if (this.mode === 'lesson') return;
      const g = this.gauge[side];
      this.gauge[side] = Math.min(100, g + n);
      if (g < 100 && this.gauge[side] >= 100) this.emit('gauge', { side });
    }
    afterHit(side) {
      this.held = 0;
      this.predict();
      const o = this.a[1 - side];
      o.swing = null; o.cool = 0;
      o.wait = side === 0 ? Math.max(0.12, this.ai.react) * this.tempo : 0.04;
      if (side === 1 && this.o.manual && this.rally > 1) { // あいてが打った瞬間に走っていたら、一歩目が遅れる
        const run = Math.hypot(o.vx, o.vz) > 0.8; o.wait = run ? 0.18 * this.tempo : 0; this.emit('foot', { z: o.z, x: o.x, run, split: !run && this.t - (o.haltT || -9) < 0.45 * this.tempo });
      }
      this.makePlan(1 - side);
      if (side === 0) this.decideAI();
    }

    /* ---- あいて ---- */
    decideAI() {
      const a = this.a[1], p = a.plan, b = this.ball, ai = this.ai;
      this.fate = null;
      const out = this.land && !this.inCourt(this.land.x, this.land.z);
      if (this.mode === 'lesson') { a.plan = null; a.tx = a.x; a.tz = a.z; return; }
      if (this.mode === 'endless') { this.fate = 'hit'; if (p) p.margin = Math.max(p.margin, 0.1); else this.forcePlan(); return; }
      const hard = b.kind === 'smash' || b.kind === 'special';
      if (hard && !out) { // 速い球は、読みが当たれば飛びついて返す
        const def = b.kind === 'smash' ? ai.def * [1.35, 1.15, 0.95, 0.72][b.q] : SPECIALS[b.special].def * ai.spDef * [0.95, 1, 1, 0.85][b.q];
        if (this.rng() < def && this.superPlan()) { this.fate = this.rng() < 0.3 + (ai.pop / 0.16) * 0.4 ? 'pop' : 'hit'; return; }
      }
      if (!p) return;
      if (out && this.rng() < ai.judge) { a.plan = null; a.tx = a.x; a.tz = a.z; return; } // 見送り
      const stress = clamp(1 - p.margin / 0.55, 0, 1);
      const tired = 1 + Math.max(0, this.rally - 8) * 0.06;
      const wide = Math.abs(p.x) > 2 ? 1 : 0;
      let miss, pop = ai.pop, close = Math.hypot(p.x - a.x, p.z - a.z) < 1.5;
      if (hard) miss = 1;
      else if (b.kind === 'drive') { miss = ai.err * 1.2 + 0.1 * stress + [0, 0, 0.03, 0.08][b.q]; pop += (0.05 + 0.16 * stress + [0, 0, 0.05, 0.1][b.q]) * (p.vol ? 1 - 0.85 * ai.counter : 1); }
      else if (b.kind === 'dink') { miss = ai.err * 0.7 + 0.08 * stress; pop += 0.1 * stress + [0, 0, 0.09, 0.2][b.q] + wide * 0.07; if (b.q === 0) pop *= 0.3; }
      else if (b.kind === 'lob') { miss = ai.err + 0.12 * stress + (b.q === 3 ? 0.08 : 0); pop += 0.15 * stress; if (p.high) pop *= 0.3; }
      else { miss = ai.err * 0.4; pop *= 0.3; }
      const soft = ai.pop / 0.16; // 強いあいてほど、崩れても浮かせない
      pop = Math.max(ai.pop, pop * lerp(soft, 1, 0.25)) * tired; miss *= tired;
      if (p.margin < 0) { miss = Math.max(miss, 0.15 + soft * 0.35); pop = Math.max(pop, 0.35 + soft * 0.5); }
      // ネットより高く届いた球は、たたき返される
      if (!hard && b.kind !== 'lob' && b.kind !== 'serve' && p.vol && p.y > 0.88 && p.margin > 0 && this.rng() < ai.counter * clamp((p.y - 0.8) / 0.2, 0, 1) * [1, 1, 0.95, 0.8][b.q]) { this.fate = 'counter'; return; }
      if (this.rng() < miss) {
        if ((b.kind === 'smash' || b.kind === 'special' || b.kind === 'drive') && close && p.vol && this.rng() < 0.3) {
          this.fate = 'face'; a.tx = p.x; a.tz = p.z - 0.12; // 顔で受けにいく
        } else if (b.kind === 'smash' || b.kind === 'special' || stress > 0.8) this.fate = 'whiff';
        else if (p.vol && Math.abs(p.bz) < COURT.K + 0.7 && this.rng() < 0.08) this.fate = 'kitchen'; // ボレーの勢いで入ってしまう
        else this.fate = this.rng() < 0.55 ? 'net' : 'out';
      } else this.fate = this.rng() < pop ? 'pop' : 'hit';
    }
    superPlan() { // スーパーレシーブ: いちばん間に合いそうな所へ飛びつく
      const a = this.a[1];
      let best = null;
      for (const p of this.path) {
        const z = -p.z, dt = p.t - this.t;
        if (z < 1.4 || z > 8.5 || dt < 0.2 || p.y < 0.25 || p.y > 2 || (p.b === 0 && z < COURT.K - 0.5)) continue;
        const hand = p.x >= a.x ? 1 : -1, bx = p.x - hand * 0.95, bz = Math.max(z + 0.3, p.b === 0 ? COURT.K + 0.1 : 0);
        const need = Math.hypot(bx - a.x, bz + a.z) / dt;
        if (!best || need < best.need) best = { need, t: p.t, x: p.x, y: p.y, z: p.z, bx, bz: -bz, hand, margin: -0.1, vol: p.b === 0, v: p.v };
      }
      if (!best || best.need > 17) return false;
      a.plan = best; a.hand = best.hand; a.tx = best.bx; a.tz = best.bz; a.wait = 0; a.boost = Math.max(1, (best.need * 1.35) / a.speed);
      this.emit('super', { side: 1 });
      return true;
    }
    forcePlan() { // むげんラリー: かならず届く
      const c = this.path.filter(p => p.b === 1 && p.y > 0.3), a = this.a[1];
      const p = c[Math.floor(c.length * 0.4)];
      if (!p) return;
      const hand = p.x >= a.x ? 1 : -1;
      a.plan = { t: p.t, x: p.x, y: p.y, z: p.z, bx: p.x - hand * 0.9, bz: p.z - 0.45, hand, margin: 0.1, vol: false, v: p.v };
      a.tx = a.plan.bx; a.tz = a.plan.bz; a.rushTo = 1.8;
    }
    hitAI() {
      const a = this.a[1], b = this.ball, ai = this.ai, p = a.plan, me = this.a[0];
      const fate = this.fate; this.fate = null;
      const cz = -b.z, near = cz < 3.4, y = b.y, was = { kind: b.kind, q: b.q };
      if (fate === 'whiff') { a.plan = null; a.dive = p.margin < 0.1 ? 0.45 : 0; this.emit('whiff', { side: 1 }); return; }
      if (fate === 'face') {
        a.plan = null; if (b.hitter === 0) this.stats.face++;
        b.vz *= -0.25; b.vx *= 0.3; b.vy = 3.2; b.ax = 0; b.g2 = 0;
        this.emit('face', { side: 1, x: b.x, y: b.y, z: b.z });
        this.endRally(0, 'face', 1); return;
      }
      if (fate === 'kitchen') { this.kitchenFault(1); return; }
      this.resetBall(b, 1);
      const sp = ai.sp;
      if (fate === 'net') { this.launch(b, b.x * 0.5, 0, cz / 10, false); b.vy = (0.45 - b.y) / (cz / 10) + 0.5 * G * (cz / 10); return this.commit(1, 'drive', 1); }
      if (fate === 'out') {
        const wide = this.rng() < 0.4;
        this.launch(b, wide ? Math.sign(b.x || 1) * this.rnd(3.5, 4) : this.rnd(-2, 2), wide ? 5 : this.rnd(7.3, 8.2), (cz + 7) / (sp * 1.05), true); return this.commit(1, 'drive', 1);
      }
      if (this.gauge[1] >= 100 && this.mode === 'match' && this.rally > 3 && this.rng() < 0.6) {
        return this.fireSpecial(1, this.rnd(-2.3, 2.3), 2);
      }
      const away = -Math.sign(me.x || this.rnd(-1, 1));
      const spot = this.rng() < ai.place ? away * this.rnd(1.3, 2.2 + ai.place * 0.75) : this.rnd(-1.6, 1.6);
      if (fate === 'pop') { // チャンスボール。ときどきキッチンに落ちる「誘い球」
        const tempt = this.rng() < 0.28;
        this.launch(b, this.rnd(-1.9, 1.9), tempt ? this.rnd(0.7, 1.1) : this.rnd(3.0, 4.3), this.rnd(1.25, 1.42), true);
        return this.commit(1, 'pop', 0);
      }
      if (fate === 'counter') {
        const v = 12.5 + 3.5 * ai.counter, d = this.rnd(3.8, 5.0), wide = away * this.rnd(1.6, 2.6);
        this.launch(b, this.rng() < 0.75 ? wide : spot, d, Math.max(0.42, (cz + d) / v), true, 0.04);
        return this.commit(1, 'smash', 2);
      }
      const r = this.rng();
      if (isHigh(y, cz, b.x) && r < ai.aggro) {
        const v = Math.min(16, sp * 1.2), d = this.rnd(4.2, 5.4);
        this.launch(b, spot, d, Math.max(0.42, (cz + d) / v), true, 0.06);
        return this.commit(1, 'smash', 2);
      }
      const sweet = [1.3, 1.15, 0.8, 0.35][was.q] * (was.kind === 'dink' ? 1 : 0.8), lobW = (me.z < 3.2 ? ai.lob : ai.lob * 0.35) * sweet; // 甘い球ほど、ロブを上げられやすい
      if (this.rng() < lobW && this.rally > 2) {
        this.launch(b, spot * 0.8, this.rnd(5, 6), this.rnd(1.5, 1.65), true); return this.commit(1, 'lob', 2);
      }
      if ((near && y < 0.95 && this.rng() < ai.dink) || (!near && this.rally === 2 && this.rng() < ai.dink)) {
        this.launch(b, spot, this.rnd(0.9, 1.75), near ? this.rnd(0.84, 1) : this.rnd(1.1, 1.25), true, 0.16);
        return this.commit(1, 'dink', 2);
      }
      if (y < 0.95 && this.rally > 2 && this.rng() < ai.wild) { // 低い球の強打が長くなる。見送ればこちらの得点
        const d = this.rnd(7.4, 9); this.launch(b, spot * 0.8, d, (cz + d) / (sp * 1.12), true, 0.27); return this.commit(1, 'drive', 1);
      }
      const d = this.rnd(4.4, 5.9);
      b.s = 2.5; this.launch(b, spot, d, (cz + d) / sp, true, 0.08); // ネットすれすれ。遅いほど山なりになり、たたかれやすい
      this.commit(1, 'drive', 2);
    }

    /* ---- 得点 ---- */
    endRally(winner, reason, by) {
      if (this.state !== 'rally') return;
      this.state = 'dead'; this.stateT = 0;
      for (const a of this.a) { a.plan = null; a.swing = null; a.tx = a.x; a.tz = a.z; }
      const hot = this.rally >= 12, pts = 1;
      if (this.mode === 'match') {
        this.score[winner] = Math.min(this.score[winner] + pts, 99); if (hot) this.addGauge(winner, 100);
        this.server = winner;
        this.addGauge(1 - winner, 12);
      } else if (this.mode === 'endless' && winner === 1) this.lives--;
      this.emit('point', { winner, reason, by, pts, rally: this.rally, hot });
      if (this.over()) this.emit('over', { winner: this.mode === 'match' ? winner : 1 });
    }
    over() {
      if (this.mode === 'endless') return this.lives <= 0;
      if (this.mode !== 'match') return false;
      const [p, q] = this.score, m = Math.max(p, q);
      return m >= this.target && Math.abs(p - q) >= 2;
    }
    matchPoint() { // だれのマッチポイントか。-1 ならなし
      for (const i of [0, 1]) {
        const s = this.score[i] + 1, o = this.score[1 - i];
        if (this.mode === 'match' && s >= this.target && s - o >= 2) return i;
      }
      return -1;
    }
    moveBowl() { this.bowl = { x: this.rnd(-2.2, 2.2), z: -this.rnd(1.6, 5.8), r: 0.85 }; }

    /* ---- れんしゅう用の球出し ---- */
    feed(kind) {
      const b = this.ball = this.newBall(), me = this.a[0];
      this.state = 'rally'; this.rally = 5; b.held = false; b.hitter = 1;
      const near = kind !== 'deep' && kind !== 'lobme';
      b.x = 0; b.y = 1; b.z = near ? -2.6 : -6.2;
      me.x = me.tx = 0; me.z = me.tz = near ? COURT.K + 0.3 : 6.6;
      const co = this.a[1]; co.x = co.tx = -0.85; co.z = co.tz = b.z - 0.45;
      for (const a of this.a) { a.plan = null; a.swing = null; a.cool = 0; a.slow = 0; }
      const x = this.rnd(-0.9, 0.9);
      if (kind === 'deep') this.launch(b, x, 4.9, 1.2, true);
      if (kind === 'low') this.launch(b, x, 1.5, 1.0, true);
      if (kind === 'pop') this.launch(b, x, 3.7, 1.42, true);
      if (kind === 'tempt') this.launch(b, x * 0.6, 0.8, 1.42, true);
      b.kind = 'feed'; b.q = 1;
      this.emit('hit', { side: 1, kind: 'feed', q: 1, x: b.x, y: b.y, z: b.z, rally: 0 });
      this.afterHit(1);
    }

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
      if (this.state === 'serve') {
        const a = this.a[this.sv], s = a.side ? -1 : 1;
        b.x = a.x + 0.85 * s; b.z = a.z - 0.45 * s; b.y = 0.66 + Math.abs(Math.sin(this.stateT * 5)) * 0.08;
        if (this.sv !== 0 && this.stateT > this.serveT) this.serve(this.rnd(-0.8, 0.8));
        return;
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
      if (this.waitFinger(this.a[0])) return;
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
          const vic = this.a[1 - b.hitter], sp = b.special && SPECIALS[b.special];
          if (b.z * hs > 0) return this.endRally(1 - b.hitter, 'net', b.hitter);
          if (!inn || !this.boxOK(b)) return this.endRally(1 - b.hitter, 'out', b.hitter);
          if (sp && sp.slow) { vic.slow = sp.slow; this.emit('slow', { side: vic.side, id: b.special }); }
          if (this.bowl && b.hitter === 0 && Math.hypot(b.x - this.bowl.x, b.z - this.bowl.z) < this.bowl.r) {
            this.points += 5; this.emit('bowl', { x: this.bowl.x, z: this.bowl.z }); this.moveBowl();
          }
          if (this.mode === 'lesson' && b.hitter === 0) return this.endRally(0, 'lesson', 0);
        } else if (b.bounces === 2) return this.endRally(b.hitter, 'winner', b.hitter);
      }
      if (Math.abs(b.z) > 15 || Math.abs(b.x) > 11) return this.endRally(b.bounces ? b.hitter : 1 - b.hitter, b.bounces ? 'winner' : 'out', b.hitter);

      this.contact();
    }
    replan() { this.makePlan(1 - this.ball.hitter); if (this.ball.hitter === 0) this.decideAI(); }
    boxOK() { return true; }
    /* プレイヤーの打球・タイミング切れ・あいての打球 */
    contact() {
      const b = this.ball;
      const me = this.a[0];
      if (b.hitter === 1) {
        if (me.swing && me.plan && this.t >= me.plan.t) { this.hitMe(me.swing); return; }
        if (me.plan && !me.swing && !(this.finger && this.t - this.finger < 0.35 * this.tempo) && this.t > me.plan.t + LATE * this.tempo * this.me.win * this.window(me.plan.v)) {
          const old = me.plan;
          this.predictFrom(); this.makePlan(0);
          this.emit('missed', { vol: old.vol, again: !!me.plan, out: !!(this.land && old.vol && !this.inCourt(this.land.x, this.land.z)) });
        }
      } else {
        const ai = this.a[1];
        if (ai.plan && this.t >= ai.plan.t) this.hitAI();
      }
    }
    predictFrom() { this.path = this.path.filter(p => p.t > this.t + 0.05); }
    move(a) {
      if (a.cool > 0) a.cool -= DT;
      if (a.slow > 0) a.slow -= DT;
      if (a.dive > 0) a.dive -= DT;
      if (a.wait > 0) { a.wait -= DT; a.vx *= 0.93; a.vz *= 0.93; }
      else {
        const sp = a.speed * (a.slow > 0 ? 0.45 : 1) * (a.rushTo && this.mode === 'endless' ? a.rushTo : 1) * (a.boost || 1);
        FT.step(a, sp, a.slow > 0 ? 3.5 : a.boost ? 40 : this.A, DT); if (a.side === 0 && a.z < 0.4) a.z = 0.4; if (a.side === 1 && a.z > -0.4) a.z = -0.4; return;
      }
      a.x += a.vx * DT; a.z += a.vz * DT;
      if (a.side === 0 && a.z < 0.4) a.z = 0.4;
      if (a.side === 1 && a.z > -0.4) a.z = -0.4;
    }
  }

  const api = { Sim, COURT, R, SPECIALS, EARLY, LATE, clamp, lerp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MOFU = root.MOFU || {}).sim = api;
})(typeof window !== 'undefined' ? window : globalThis);
