/* もふもふオープン: ダブルスの試合エンジン(Sim をもとに4匹に広げたもの)。描画なし。
   番号 0=自分 2=味方(手前) / 1,3=相手(奥)。得点とサーブ順は score.js、立ち位置と打球選びは tactics.js。 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, M = root.MOFU || {};
  const S = node ? require('./sim.js') : M.sim, T = node ? require('./tactics.js') : M.tactics, F = node ? require('./flight.js') : M.flight;
  const Score = node ? require('./score.js').Score : M.Score;
  const { Sim, COURT, clamp, lerp } = S, DT = 1 / 120, LINE = T.C.LINE, SOFT = ['drop', 'dink', 'reset'], CHEST = 0.3;
  const flip = (side, p) => ({ x: side ? -p.x : p.x, z: side ? -p.z : p.z }); // 「自分たちが手前」の座標との行き来
  const LOOK = { drop: 'dink', reset: 'dink', dink: 'dink', deep: 'drive', drive: 'drive', speedup: 'drive', counter: 'drive', smash: 'smash', lob: 'lob', float: 'float' };

  class Duo extends Sim {
    /* o: {target, rally, first, tempo, me, speed0, lv:[,相手1,味方,相手2] (LEVELSの名前), style:[..], manual, drill, rng} */
    constructor(o) {
      super(Object.assign({ mode: 'duo', A: 10 }, o));
      this.lvs = (o.lv || [null, '3.0', '3.5', '3.0']).map(k => (k ? T.LEVELS[k] : null));
      this.a = [0, 1, 2, 3].map(i => Object.assign(this.actor(i % 2, i ? this.lvs[i].spd + 0.35 : clamp(this.me.speed * 0.8, 3.8, 4.8)), { i, lv: this.lvs[i], st: Object.assign({ atk: 1, lob: 0, drive: 0, dink: 0, wild: 0, poach: 0, rush: 1 }, (o.style || [])[i]) }));
      this.sc = new Score({ doubles: true, rally: o.rally, target: o.target || 11, cap: o.cap || 0, first: o.first || 0 }); this.score = this.sc.pts;
      this.log = []; this.pts = []; this.foot = []; this.own = [null, null]; this.arr = 0; this.goal = null; this.serveT = 1.7; this.go = null;
    }
    get tempo() { return this.baseTempo; }
    pair(t) { return [this.a[t], this.a[t + 2]]; }
    mate(a) { return this.a[(a.i + 2) % 4]; }
    /* いま左にいる方・右にいる方(それぞれのチームから見て) */
    lr(t) { const [p, q] = this.pair(t), s = t ? -1 : 1; return p.x * s <= q.x * s ? [p, q] : [q, p]; }
    at(a) { return flip(a.side, a); }
    send(a, p) { const w = flip(a.side, p); a.tx = w.x; a.tz = w.z; }

    /* ---- ラリーの始まり ---- */
    place(a, p) { const w = flip(a.side, p); Object.assign(a, { x: w.x, z: w.z, tx: w.x, tz: w.z, vx: 0, vz: 0, plan: null, swing: null, cool: 0, wait: 0, dive: 0, slow: 0, boost: 0, haltT: -9, hand: 1 }); }
    startRally() {
      const sc = this.sc; this.rally = 0; this.server = sc.team; this.sv = sc.srv; this.rv = sc.recv; this.own = [null, null]; this.go = null; this.cur = []; this.held = 0; this.finger = 0;
      for (const t of [0, 1]) {
        const serving = t === sc.team, key = serving ? sc.srv : sc.recv, id = T.ideal({ phase: serving ? 'serve' : 'receive', sv: { x: sc.isRight(key) ? 1 : -1 } });
        for (const a of this.pair(t)) this.place(a, sc.isRight(a.i) ? id.right : id.left);
        if (t === 0) this.goal = { x: this.a[0].x, z: this.a[0].z, why: id.why, th: 'green' };
      }
      const A = this.a[this.sv], s = A.side ? -1 : 1, b = this.ball = this.newBall();
      b.x = A.x + 0.85 * s; b.z = A.z - 0.45 * s; b.y = 1; b.hitter = A.side; b.by = A.i;
      this.path = null; this.land = null; this.state = 'serve'; this.stateT = 0;
      this.emit('ready', { server: A.side, by: A.i, recv: this.rv, call: sc.call(), sn: sc.sn });
    }
    serve(aim) {
      if (this.state !== 'serve') return;
      const a = this.a[this.sv], s = a.side ? -1 : 1, b = this.ball, box = -Math.sign(a.x) || 1, k = clamp((aim * box + 1) / 2, 0, 1), L = a.lv;
      b.held = false; b.y = 0.72; b.hitter = a.side; b.by = a.i; this.state = 'rally';
      const miss = L && this.rng() < L.serveMiss, short = miss && this.rng() < 0.5;
      this.launch(b, box * lerp(0.6, 2.5, k), -s * (miss ? (short ? 1.7 : 7.2) : this.rnd(5.1, 6.0)), 1.08, true, 0.35);
      this.record(a, 'serve', 'serve', 2, null); this.afterHit(a);
    }
    boxOK(b) { // サーブは対角のコートへ。キッチンの線に触れたら入らない
      if (this.rally !== 1) return true; const a = this.a[this.sv];
      return Math.abs(b.z) > COURT.K + 0.03 && (b.x * -Math.sign(this.sx || a.x)) > -0.02;
    }

    /* ---- 打ったあと: だれが取るか・どこへ動くか ---- */
    /* 自分たちの球が、相手のノーバウンドで触れる範囲を通るときの最高点 */
    arrive(t) {
      const s = t ? -1 : 1, zs = this.pair(t).map(a => a.z * s), far = Math.min(7, Math.max(...zs) + 0.5); let m = 0;
      for (const p of this.path) { if (p.b) break; const z = p.z * s; if (z > 1.3 && z < Math.max(2.6, far)) m = Math.max(m, p.y); }
      return m;
    }
    afterHit(a) {
      const t = 1 - a.side; this.held = 0; this.predict(); this.go = null;
      for (const o of this.pair(t)) {
        const run = Math.hypot(o.vx, o.vz); o.swing = null; o.cool = 0;
        o.wait = o.lv ? (o.lv.react * 0.55 + 0.1 * clamp(run / 3.5, 0, 1)) * this.tempo : this.o.manual ? (0.14 + 0.1 * clamp(run / 3.5, 0, 1) - (this.split ? 0.1 : 0)) * this.tempo : 0.1 * this.tempo;
      }
      this.arr = this.rally <= 2 ? 0.5 : this.arrive(t);
      this.choose(t); this.formRecv(t); this.formHit(a.side);
      const e = this.cur[this.cur.length - 1]; if (e) { e.arr = this.arr; e.land = this.land; e.inn = !!this.land && this.inCourt(this.land.x, this.land.z) && this.land.z * (a.side ? -1 : 1) < 0; if (e.light) e.grade = T.grade(e.light, e.id, this.arr, e.inn); }
    }
    replan() { const t = 1 - this.ball.hitter; this.choose(t); this.formRecv(t); }
    choose(t) {
      const c = this.pair(t), s = t ? -1 : 1, b = this.ball; this.own[t] = null; this.call = null;
      const plans = c.map(o => (this.rally === 1 && o.i !== this.rv ? ((o.plan = null), null) : this.makePlan(o.i)));
      const out = this.land && !this.inCourt(this.land.x, this.land.z) && this.land.z * s > 0;
      let pick = null, mid = false;
      if (plans[0] && plans[1]) {
        const [l, r] = this.lr(t), L = l.x * s, Rr = r.x * s, gap = Rr - L, m = T.middle(b.x * s, { left: L, right: Rr, gap }, true), hit = o => c.indexOf(o), px = plans[hit(l)].x * s;
        mid = Math.abs(px - (L + Rr) / 2) < 0.75; pick = px <= m.line ? l : r; const ot = pick === l ? r : l;
        const P = plans[hit(pick)], Q = plans[hit(ot)], d = (o, p) => Math.hypot(p.x - o.x, p.z - o.z), near = d(pick, P) - d(ot, Q);
        if (near > 1.1 || (P.margin < -0.02 && Q.margin > P.margin + 0.1)) pick = ot;
        else if (ot.st.poach && near > -0.4 && Q.vol && Q.margin > 0.15 && this.rng() < ot.st.poach) pick = ot; // ポーチ
        else if (ot.i === 0 && this.o.manual && near > 0.25) pick = ot; // 自分で動いて近くにいるなら、自分の球
      } else pick = plans[0] ? c[0] : plans[1] ? c[1] : null;
      if (pick && pick.lv && mid && !out && this.rng() < pick.lv.gap * (t ? 1 : 0.4)) { pick = null; this.gapped = true; } else this.gapped = false; // お見合い
      if (pick && pick.lv && out && this.rally > 1 && this.rng() < pick.lv.leaveOut * (Math.hypot(b.vx, b.vz) > 9 ? 1 : 0.7)) { this.emit('leave', { i: pick.i, side: t }); pick = null; }
      if (!pick && !plans[0] && !plans[1] && this.land && !out) { // 届かなくても、近い方が追う
        const n = this.rally === 1 ? this.a[this.rv] : c.slice().sort((p, q) => Math.hypot(p.x - this.land.x, p.z - this.land.z) - Math.hypot(q.x - this.land.x, q.z - this.land.z))[0];
        for (const o of c) if (o !== n) { o.tx = o.x; o.tz = o.z; }
      }
      for (const o of c) if (o !== pick) o.plan = null;
      this.own[t] = pick; if (pick) this.emit('mine', { i: pick.i, side: t, mid, vol: pick.plan.vol });
    }
    formRecv(t) { // 取らない方の動き
      const h = this.own[t], s = t ? -1 : 1; if (!h) return; const o = this.mate(h), p = h.plan, b = this.ball;
      if (this.rally === 1) return;
      const id = T.ideal({ phase: 'theirs', hitX: p.bx * s, hitZ: p.bz * s, hitter: this.lr(t)[0] === h ? 'left' : 'right', lob: b.kind === 'lob' && Math.abs(p.bz) > 4.4, shot: this.rally + 1 });
      const me = this.lr(t)[0] === o ? id.left : id.right, z = this.rally === 2 ? Math.max(me.z, 6.4) : me.z;
      if (!o.i) this.goal = Object.assign({ why: id.why, th: 'green' }, flip(t, { x: me.x, z }));
      if (o.i || !this.o.manual) this.send(o, { x: me.x + this.err(o), z });
    }
    err(o) { return o.lv ? this.rnd(-1, 1) * o.lv.posErr * 0.6 : 0; }
    formHit(t) { // 打った側の動き
      const s = t ? -1 : 1, [l, r] = this.lr(t), n = this.own[1 - t], p = n && n.plan, c = p ? flip(t, p) : this.land ? flip(t, this.land) : { x: 0, z: -4 };
      const time = p ? (p.t - this.t) / this.tempo : 1.2; let id;
      if (this.rally === 1) { const k = T.ideal({ phase: 'serve', sv: { x: this.a[this.sv].x * s } }); id = { left: k.left, right: k.right, why: k.why, th: 'green' }; }
      else id = T.ideal({ phase: 'ours', cx: c.x, cz: c.z, arr: this.arr, t: time, spd: 3.8, left: this.at(l), right: this.at(r), lob: this.ball.kind === 'lob' && this.arr < 0.6 ? 'deep' : null });
      for (const o of [l, r]) {
        const q = o === l ? id.left : id.right, L = o.lv; let z = q.z;
        if (L && this.rally > 1) { // 止まれない・急ぎすぎる・うしろに残るくせ
          if (this.rng() > L.split) z = LINE; if (id.th === 'red' && this.rng() < L.rushBad) z = LINE; if (this.rng() > o.st.rush) z = Math.max(z, this.at(o).z - 0.4);
        }
        if (!o.i) { this.goal = Object.assign({ why: id.why, th: id.th, t: p ? p.t : this.t + 1 }, flip(t, q)); if (this.o.manual) { o.tx = o.x; o.tz = o.z; continue; } }
        this.send(o, { x: q.x + this.err(o), z });
      }
    }
    /* 相手が打つ瞬間の、自分の立ち位置と足 */
    judgeFeet() {
      const a = this.a[0], g = this.goal, v = Math.hypot(a.vx, a.vz), m = this.a[2]; this.split = v < 0.8 && this.t - (a.haltT || -9) < 0.45 * this.tempo;
      if (!g || this.rally < 2) return;
      const f = { n: this.rally, x: a.x, z: a.z, gx: g.x, gz: g.z, v, still: v <= 0.8, split: this.split, score: T.posScore(a, g, v), dz: Math.abs(a.z - m.z), gap: Math.abs(a.x - m.x), th: T.threat(this.arr), from: this.rally <= 2 ? 9 : this.fz0, mine: !!this.cur.find(e => e.n === this.rally && !e.i) };
      this.foot.push(f); this.fz0 = a.z; this.emit('foot', f);
    }

    /* ---- 自分で動く(相手が打つまでの間だけ) ---- */
    get free() { return !!this.o.manual && this.state === 'rally' && (this.ball.hitter === 0 || this.own[0] !== this.a[0]); }
    walk(x, z) { const a = this.a[0]; if (!this.free) return false; if (x !== null) a.tx = clamp(x, -3.4, 3.4); if (z !== null) a.tz = clamp(z, LINE, 8); a.haltT = -9; return true; }
    halt() { const a = this.a[0]; if (!this.free) return false; const v = Math.hypot(a.vx, a.vz), k = v / (2 * this.A * 0.9); a.tx = a.x + a.vx * k; a.tz = Math.max(LINE, a.z + a.vz * k); a.haltT = this.t; return true; }
    swing(kind, aim, when) {
      const a = this.a[0], b = this.ball; // サーブとリターンは、弾む前に打つと反則
      if (this.state === 'rally' && !a.swing && a.cool <= 0 && b.hitter === 1 && this.rally <= 2 && b.bounces === 0 && b.z > 0 && b.y < 2.6 && this.own[0] === a && Math.hypot(b.x - a.x, b.z - a.z) < 1.25) { this.stats.two = (this.stats.two || 0) + 1; this.endRally(1, 'twobounce', 0); return 'kitchen'; }
      return super.swing(kind, aim, when);
    }
    kitchenFault(side) { if (side === 0) this.stats.kitchen++; this.endRally(1 - side, 'kitchen', side); }

    /* ---- 打球 ---- */
    ctx(a) { // tactics.light に渡す場面
      const b = this.ball, s = a.side ? -1 : 1, p = a.plan, f = this.pair(1 - a.side).map(o => flip(a.side, o));
      return { shot: this.rally + 1, x: b.x * s, y: b.y, z: b.z * s, v: Math.hypot(b.vx, b.vy, b.vz), vol: b.bounces === 0, margin: p ? p.margin : 0, foes: f, mate: this.at(this.mate(a)) };
    }
    contact() {
      const b = this.ball, t = 1 - b.hitter, o = this.own[t]; if (!o || !o.plan) return;
      if (o.i) { if (this.t >= o.plan.t) { if (this.o.drill && t === 1) return this.endDrill(); this.hitBot(o); } return; }
      const W = this.me.win * this.window(o.plan.v);
      if (o.swing && this.t >= o.plan.t) return this.hitMe(o.swing);
      if (!o.swing && !(this.finger && this.t - this.finger < 0.35 * this.tempo) && this.t > o.plan.t + S.LATE * this.tempo * W) {
        const old = o.plan; this.predictFrom(); this.makePlan(0); this.emit('missed', { vol: old.vol, again: !!o.plan, out: this.isOut() });
      }
    }
    isOut() { return !!this.land && !this.inCourt(this.land.x, this.land.z); }
    hitMe(sw) {
      const a = this.a[0], b = this.ball, p = a.plan, { kind, aim, q, diff } = sw, c = this.ctx(a), l = T.light(c); this.lastDiff = diff;
      const run = Math.hypot(a.vx, a.vz), rk = this.o.manual ? clamp((run - 0.8) / 3.2, 0, 1) : 0, cz = c.z, PW = this.me.pow, out = this.isOut() && b.bounces === 0;
      const side = (diff > 0 ? -1 : 1) * a.hand, shift = [0.95, 0.4, 0.12, 0][q] * side * this.rnd(0.7, 1.1) * (1 + 0.8 * rk) + rk * this.rnd(-0.4, 0.4);
      let id = T.kindOf(kind, c), x = clamp(aim, -1, 1) * (q === 3 ? 2.75 : 2.5) + shift, depth, Tm, m = 0.12, why = '';
      if (id === 'smash' && !(b.y >= F.smashY(cz, b.x) - 0.12)) id = 'drive';
      if (q === 0) why = diff > 0 ? 'early' : 'late'; else if (c.v > 12.5 && q < 2) why = 'heavy'; else if (p.margin < -0.02 && q < 3 && kind !== 'lob') why = 'stretched';
      this.resetBall(b, 0);
      if (why) { depth = q ? 4 : 3.4; Tm = q ? 1.15 : 1.25; m = 0.35; }
      else if (id === 'deep') { depth = [4.2, 5.0, 5.5, 5.9][q]; Tm = kind === 'lob' ? 1.75 : [1.3, 1.25, 1.2, 1.15][q]; m = 0.3; }
      else if (id === 'drop') { depth = [3.2, 2.0, 1.6, 1.3][q]; Tm = [1.3, 1.24, 1.2, 1.17][q]; m = [0.5, 0.28, 0.17, 0.1][q]; }
      else if (id === 'reset') { depth = [2.8, 1.9, 1.5, 1.2][q]; Tm = [1.0, 0.96, 0.92, 0.88][q]; m = [0.45, 0.25, 0.13, 0.07][q]; }
      else if (id === 'dink') { depth = [2.7, 1.75, 1.35, 1.0][q]; Tm = [1.05, 0.93, 0.86, 0.8][q]; m = [0.42, 0.2, 0.1, 0.05][q]; }
      else if (id === 'lob') { depth = [4.0, 5.2, 5.7, 6.0][q]; Tm = [1.45, 1.6, 1.7, 1.75][q]; m = 0.6; }
      else if (id === 'smash') { depth = [4.4, 4.6, 4.9, 5.2][q]; Tm = (cz + depth) / ([11, 13, 15.5, 18][q] * PW); m = 0.05; b.s = 1; }
      else { // 強打: 打点が低いと、ネットを越えるために山なりになり、相手の胸に届く
        depth = [4.4, 4.8, 5.2, 5.5][q]; const v = Math.min([9.5, 11.5, 13.5, 15][q] * PW, F.vmax(c.y, cz, b.x, 0.06, 6.2) * 0.96), low = clamp((0.85 - c.y) / 0.35, 0, 1);
        Tm = ((cz + depth) / v) * (1 + 0.22 * low); m = [0.3, 0.18, 0.1, 0.06][q] + 0.25 * low; b.s = [1, 2, 3, 4][q]; if (low > 0.6 && q < 3) why = 'low';
      }
      this.launch(b, x, -depth, Tm, true, m); if (this.finger) this.finger = 0;
      this.stats.hits++; if (q === 3) this.stats.perfect++; if (id === 'smash') this.stats.smash++; this.combo = q === 3 ? this.combo + 1 : q === 2 ? this.combo : 0; this.stats.best = Math.max(this.stats.best, this.combo);
      this.record(a, why && why !== 'low' ? 'float' : LOOK[id], id, q, l, { run, out, why, input: kind, margin: p.margin, vol: c.vol, y: c.y, v: c.v }); this.afterHit(a);
    }
    /* 1打の記録と、画面へのお知らせ */
    record(a, kind, id, q, light, more) {
      const b = this.ball, p = a.plan, e = Object.assign({ n: this.rally + 1, i: a.i, side: a.side, id, kind, q, x: b.x, y: b.y, z: b.z, light, pos: this.a.map(o => [o.x, o.z]) }, more);
      if (a.side === 1) this.judgeFeet(); else if (this.rally <= 2) this.fz0 = this.a[0].z;
      if (this.rally === 0) this.sx = a.x;
      b.kind = kind; b.id = id; b.q = q; b.by = a.i; b.hitter = a.side; this.rally++; if (this.rally > this.stats.maxRally) this.stats.maxRally = this.rally;
      this.cur.push(e); a.swing = null; a.cool = 0; if (p && p.margin < -0.02) a.dive = 0.4; a.plan = null; e.dive = !!(p && p.margin < -0.02); e.diff = a.i ? 0 : this.lastDiff;
      this.emit('hit', { side: a.side, by: a.i, kind, id, q, x: b.x, y: b.y, z: b.z, rally: this.rally, vol: e.vol, dive: e.dive, diff: e.diff, why: e.why, e });
    }

    /* ---- 味方と相手 ---- */
    hitBot(a) {
      const b = this.ball, s = a.side ? -1 : 1, L = a.lv, st = a.st, p = a.plan, c = this.ctx(a), l = T.light(c), r = this.rng(), shot = c.shot;
      const easy = c.vol && c.z < 3.2 && c.y > 0.85 ? CHEST : 1, stress = (clamp(1 - p.margin / 0.45, 0, 1) + clamp((c.v - 11) / 8, 0, 0.8)) * easy, hard = 1 + 1.1 * stress; // 速くても、胸の高さに来た球は返しやすい。足元なら難しい
      let id, miss, flt = 0;
      const attack = (pr, hit, soft) => (this.rng() < clamp(pr * st.atk, 0, 0.97) ? hit : soft);
      if (shot === 2) { id = 'deep'; miss = L.retMiss; }
      else if (l.id === 'smash') id = attack(L.atkGreen + 0.08, 'smash', 'drop');
      else if (l.id === 'late') id = r < 0.3 + st.lob ? 'lob' : 'reset';
      else if (c.z > 5.2) { const d = clamp(L.third.drive + st.drive + (l.best[0] === 'drive' ? 0.25 : 0), 0, 0.95), lb = clamp(L.third.lob + st.lob * 0.4, 0, 0.5); id = r < d ? 'drive' : r < d + lb ? 'lob' : 'drop'; }
      else if (l.id === 'counter') id = attack(L.atkGreen, 'counter', 'reset');
      else if (l.id === 'block') id = attack(L.atkRed + 0.1, 'counter', 'reset');
      else if (c.z > 3.1) id = attack(l.color === 'red' ? L.atkRed : l.color === 'yellow' ? L.atkYellow + 0.1 : L.atkGreen, 'drive', 'reset');
      else if (r < st.lob && c.y < 1.1 && c.foes.every(f => -f.z < 3)) id = 'lob';
      else id = attack(l.color === 'red' ? L.atkRed : l.color === 'yellow' ? L.atkYellow : L.atkGreen, 'speedup', 'dink');
      if (id === 'speedup' && c.y > F.smashY(c.z, b.x)) id = 'smash';
      miss = miss || { drop: L.dropMiss, reset: L.resetMiss, dink: L.dinkMiss, lob: 0.06, smash: L.atkMiss * 0.6, drive: L.driveMiss, speedup: L.atkMiss, counter: L.atkMiss }[id];
      flt = { drop: L.dropFloat, reset: L.resetFloat, dink: L.dinkFloat }[id] || 0;
      if ((id === 'drive' || id === 'speedup') && l.color === 'red') miss *= 1.5;
      if (this.rally > 14) miss *= 1 + (this.rally - 14) * 0.05;
      miss = clamp(miss * hard * (a.side ? this.o.foeErr || 1 : 0.8), 0, 0.7); flt = clamp(flt * hard, 0, 0.8);
      const bad = this.rng() < miss, wild = !bad && (id === 'drive' || id === 'speedup') && c.y < 1.1 && this.rng() < st.wild, up = this.rng() < flt;
      const xs = c.foes.map(f => f.x).sort((u, w) => u - w), midX = (xs[0] + xs[1]) / 2, deep = c.foes[-c.foes[0].z >= -c.foes[1].z ? 0 : 1];
      let x, z, Tm, m = 0.1; const cz = c.z, sx = Math.sign(c.x) || 1, jit = this.rnd(-1, 1) * L.posErr;
      this.resetBall(b, a.side);
      if (id === 'deep') { const d = this.rng() < L.retDeep; z = d ? this.rnd(5.1, 6.0) : this.rnd(3.6, 4.9); x = this.rnd(-1.7, 1.7); Tm = this.rnd(1.25, 1.55); m = 0.3; }
      else if (id === 'lob') { x = this.rnd(-1.8, 1.8); z = this.rng() < 0.75 ? this.rnd(5.2, 6.2) : this.rnd(3.8, 4.8); Tm = this.rnd(1.6, 1.85); m = 0.7; }
      else if (SOFT.includes(id)) {
        const k = this.rng(); x = k < L.dir[0] ? -sx * this.rnd(1.1, 2.3) : k < L.dir[0] + L.dir[1] ? this.rnd(-0.6, 0.6) : clamp(c.x, -2.3, 2.3); x += jit * 0.5;
        z = up ? this.rnd(2.7, 3.7) : this.rnd(1.0, 1.9); Tm = id === 'drop' ? this.rnd(1.15, 1.28) : id === 'reset' ? this.rnd(0.9, 1.02) : this.rnd(0.84, 0.95); m = up ? this.rnd(0.45, 0.75) : 0.12; if (up) Tm += 0.12;
      } else {
        const g = xs[1] - xs[0], k = this.rng(); x = k < 0.4 || g > 2.7 ? midX : k < 0.75 ? deep.x + this.rnd(-0.4, 0.4) : (Math.abs(xs[0]) < Math.abs(xs[1]) ? -1 : 1) * this.rnd(2.1, 2.7); x = clamp(x + jit * 0.6, -2.8, 2.8);
        z = id === 'smash' ? this.rnd(4.2, 5.5) : this.rnd(4.2, 5.6); const v = Math.min(L.sp * (id === 'smash' ? 1.2 : id === 'counter' ? 0.95 : 1), F.vmax(c.y, cz, b.x, 0.06, 6.2) * 0.95), low = clamp((0.8 - c.y) / 0.4, 0, 1);
        Tm = Math.max(0.38, (cz + z) / v) * (1 + 0.15 * low); m = 0.06 + 0.18 * low; b.s = id === 'smash' ? 1 : 2.5;
      }
      const w = flip(a.side, { x, z: -z });
      if (bad && this.rng() < (SOFT.includes(id) ? 0.62 : 0.5)) { const tn = Math.max(0.3, cz / 9); this.launch(b, b.x * 0.7, -s * 0.4, tn, false); b.vy = (0.5 - b.y) / tn + 4.9 * tn; } // ネット
      else if (bad || wild) { const wide = !wild && this.rng() < 0.4; this.launch(b, wide ? Math.sign(w.x || 1) * this.rnd(3.35, 3.8) : w.x * 0.8, -s * (wide ? Math.max(z, 2.6) : this.rnd(7.15, 8.3)), wide ? Tm : Math.max(0.55, (cz + 7.6) / (L.sp * 0.95)), true, 0.12); }
      else this.launch(b, w.x, w.z, Tm, true, m);
      this.record(a, up && !bad ? 'pop' : LOOK[id], id, bad ? 0 : 2, l, { bad, up, wild, margin: p.margin, vol: c.vol, y: c.y, v: c.v }); this.afterHit(a);
    }

    /* ---- 得点 ---- */
    endRally(winner, reason, by) {
      if (this.state !== 'rally') return; const b = this.ball, last = this.cur[this.cur.length - 1];
      this.state = 'dead'; this.stateT = 0; for (const a of this.a) { a.plan = null; a.swing = null; a.tx = a.x; a.tz = a.z; }
      if (this.o.drill) return this.emit('drill', this.report(winner, reason));
      const lose = 1 - winner, s = lose ? -1 : 1, [l, r] = this.lr(lose), bx = b.x * s;
      const mid = reason === 'winner' && this.gapped || (reason === 'winner' && bx > l.x * s + 0.35 && bx < r.x * s - 0.35 && Math.abs(b.z) > 1.5);
      const was = { team: this.sc.team, call: this.sc.call(), pts: this.score.slice() }, res = this.sc.win(winner);
      const e = { winner, reason, by, who: reason === 'kitchen' || reason === 'twobounce' ? 0 : b.by, rally: this.rally, hot: this.rally >= 12, pts: 1, mid, res, was, shots: this.cur, last, out: !!(last && last.out), left: reason === 'out' && winner === 0 && !!this.own[0] && !this.own[0].i };
      this.pts.push(e); this.log.push(...this.cur); this.emit('point', e); if (this.sc.over()) this.emit('over', { winner: this.score[0] > this.score[1] ? 0 : 1 });
    }
    over() { return this.sc.over(); }
    matchPoint() { return this.sc.match(); }

    /* ---- ドリル: 決まった配置から1球だけ出す ---- */
    /* d: {me:[x,z], mate:[x,z], foes:[[x,z],[x,z]], from:[x,y,z], to:[x,z], T または v, shot, lob} */
    drill(d) {
      this.place(this.a[0], { x: d.me[0], z: d.me[1] }); this.place(this.a[2], { x: d.mate[0], z: d.mate[1] });
      d.foes.forEach((f, i) => this.place(this.a[i ? 3 : 1], { x: -f[0], z: -f[1] })); this.cur = []; this.own = [null, null]; this.goal = null; this.held = 0; this.finger = 0; this.gapped = false;
      const b = this.ball = this.newBall(), by = this.a[Math.abs(this.a[1].x - d.from[0]) <= Math.abs(this.a[3].x - d.from[0]) ? 1 : 3];
      b.held = false; b.x = d.from[0]; b.y = d.from[1]; b.z = d.from[2]; b.hitter = 1; b.by = by.i; this.rally = d.shot - 1; this.rv = 0; this.sx = b.x; this.state = 'rally'; this.stateT = 0; this.dr = d; this.sv = by.i;
      if (d.shot === 2) this.rally = 1; const Tm = d.T || Math.max(0.35, Math.hypot(d.to[1] - b.z, d.to[0] - b.x) / d.v);
      this.launch(b, d.to[0], d.to[1], Tm, true, d.margin === undefined ? 0.06 : d.margin); b.kind = d.lob ? 'lob' : 'feed'; b.id = 'feed'; b.q = 1;
      this.emit('hit', { side: 1, by: by.i, kind: 'feed', id: 'feed', q: 1, x: b.x, y: b.y, z: b.z, rally: 0 });
      this.predict(); this.a[0].wait = 0.04; this.rv = 0;
      if (this.makePlan(0)) { this.own[0] = this.a[0]; } else this.own[0] = null; this.formRecv(0);
    }
    endDrill() { this.state = 'dead'; this.stateT = 0; const r = this.report(-1, 'done'); for (const a of this.a) { a.plan = null; a.tx = a.x; a.tz = a.z; } this.emit('drill', r); }
    report(winner, reason) {
      const e = this.cur.find(q => q.i === 0), a = this.a[0], m = this.a[2], hit = !!e;
      return { reason, hit, kind: e && (e.kind === 'float' ? 'float' : e.id), id: e && e.id, input: e && e.input, q: e && e.q, why: e && e.why, inn: !!(e && e.inn && reason !== 'net' && reason !== 'out'), land: (e && e.land) || { x: 0, z: 0 }, arr: e ? e.arr : 9, light: e && e.light, x: e ? e.x : 0, y: e && e.y,
        me: { x: a.x, z: a.z, speed: Math.hypot(a.vx, a.vz) }, mate: { x: m.x, z: m.z }, left: !hit && reason === 'out' && winner === 0, out: hit ? !!e.out : this.isOut(), winner };
    }
  }
  const api = { Duo, LOOK, SOFT };
  if (node) module.exports = api; else M.duo = api;
})(typeof window !== 'undefined' ? window : globalThis);
