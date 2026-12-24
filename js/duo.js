/* もふもふオープン: 試合の進行と、味方・相手の頭脳(Sim に人数と得点を足したもの)。描画なし。
   番号 0=自分 2=味方(手前) / 1,3=相手(奥)。シングルス(solo)は 0 と 1 だけ。
   得点とサーブ順は score.js、立ち位置と打球選びは tactics.js、シングルスの相手は solo.js、プレイヤーの操作は run.js。 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, M = root.MOFU || {};
  const S = node ? require('./sim.js') : M.sim, T = node ? require('./tactics.js') : M.tactics, F = node ? require('./flight.js') : M.flight, Solo = node ? require('./solo.js') : M.solo;
  const Score = node ? require('./score.js').Score : M.Score;
  const { Sim, COURT, clamp, lerp } = S, DT = 1 / 120, LINE = T.C.LINE, SOFT = ['drop', 'dink', 'reset'], CHEST = 0.3;
  const flip = (side, p) => ({ x: side ? -p.x : p.x, z: side ? -p.z : p.z }); // 「自分たちが手前」の座標との行き来
  const LOOK = { drop: 'dink', reset: 'dink', dink: 'dink', deep: 'slice', drive: 'drive', speedup: 'drive', counter: 'drive', smash: 'smash', lob: 'lob', float: 'float' };

  class Duo extends Sim {
    /* o: {target, rally, first, tempo, me, lv:[,相手1,味方,相手2] (LEVELSの名前), style:[..], solo:{相手の強さ ai, speed}, drill, fun:ひっさつあり, foeG:相手のゲージのたまりやすさ, rng} */
    constructor(o) {
      super(Object.assign({ mode: 'duo', A: 11 }, o)); this.solo = !!o.solo; this.fun = this.solo || !!o.fun; if (this.solo) this.ai = Object.assign({}, Solo.AI, o.solo.ai);
      this.lvs = (o.lv || [null, '3.0', '3.5', '3.0']).map(k => (k ? T.LEVELS[k] : null));
      this.a = (this.solo ? [0, 1] : [0, 1, 2, 3]).map(i => { const L = this.solo ? null : this.lvs[i], v = i ? (this.solo ? o.solo.speed || 5 : L.spd + 0.35) : this.me.speed * (this.solo ? 1 : 0.9); return Object.assign(this.actor(i % 2, v), { i, lv: L, st: Object.assign({ atk: 1, lob: 0, drive: 0, dink: 0, wild: 0, poach: 0, rush: 1 }, (o.style || [])[i], i === 2 && o.skill) }); }); if (this.a[2] && this.a[2].st.run) this.a[2].speed += this.a[2].st.run; // skill=味方のとくぎ(data.js)
      this.sc = new Score({ doubles: !this.solo, rally: this.solo || o.rally, target: o.target || 11, cap: o.cap || 0, first: o.first || 0 }); this.score = this.sc.pts;
      this.log = []; this.pts = []; this.foot = []; this.cur = []; this.own = [null, null]; this.arr = 0; this.goal = null; this.serveT = this.solo ? 1.3 : 1.7; this.go = null;
    }
    get tempo() { return this.baseTempo * (this.mode === 'endless' ? 1 + Math.min(this.points || 0, 200) * 0.0085 : this.solo ? 1 + Math.min(this.rally, 40) * 0.004 : 1); }
    pair(t) { return this.solo ? [this.a[t]] : [this.a[t], this.a[t + 2]]; }
    mate(a) { return this.solo ? null : this.a[(a.i + 2) % 4]; }
    /* いま左にいる方・右にいる方(それぞれのチームから見て) */
    lr(t) { if (this.solo) return [this.a[t], this.a[t]]; const [p, q] = this.pair(t), s = t ? -1 : 1; return p.x * s <= q.x * s ? [p, q] : [q, p]; }
    at(a) { return flip(a.side, a); }
    send(a, p) { const w = flip(a.side, p); a.tx = w.x; a.tz = w.z; }

    /* ---- ラリーの始まり ---- */
    place(a, p) { const w = flip(a.side, p); Object.assign(a, { x: w.x, z: w.z, tx: w.x, tz: w.z, vx: 0, vz: 0, plan: null, cool: 0, wait: 0, dive: 0, slow: 0, boost: 0, stun: 0, burst: 0, hand: 1 }); }
    startRally() {
      const sc = this.sc; this.rally = 0; this.server = sc.team; this.sv = sc.srv; this.rv = sc.recv; this.own = [null, null]; this.go = null; this.cur = [];
      for (const t of [0, 1]) {
        const serving = t === sc.team, key = serving ? sc.srv : sc.recv, id = T.ideal({ phase: serving ? 'serve' : 'receive', sv: { x: sc.isRight(key) ? 1 : -1 } }); this.server = sc.team;
        for (const a of this.pair(t)) this.place(a, this.solo ? { x: sc.isRight(key) ? 1.4 : -1.4, z: serving ? 6.95 : 7.0 } : sc.isRight(a.i) ? id.right : id.left);
        if (t === 0) this.goal = { x: this.a[0].x, z: this.a[0].z, why: id.why, th: 'green' };
      }
      const A = this.a[this.sv], s = A.side ? -1 : 1, b = this.ball = this.newBall();
      b.x = A.x + 0.6 * s; b.z = A.z - 0.35 * s; b.y = 0.7; b.hitter = A.side; b.by = A.i;
      this.path = null; this.land = null; this.state = 'serve'; this.stateT = 0;
      this.emit('ready', { server: A.side, by: A.i, recv: this.rv, call: sc.call(), sn: sc.sn });
    }
    /* pw=サーブの強さ 0〜1(自分だけ)。深さ dz: -1=深い 1=浅い */
    serve(aim, pw, dz) {
      if (this.state !== 'serve') return; pw = pw === undefined ? 0.6 : pw;
      const a = this.a[this.sv], s = a.side ? -1 : 1, b = this.ball, box = -Math.sign(a.x) || 1, k = clamp((aim * box + 1) / 2, 0, 1), L = a.lv, mr = L ? L.serveMiss : a.side ? this.ai.err * 0.3 : 0;
      b.held = false; b.y = 0.72; b.hitter = a.side; b.by = a.i; this.state = 'rally';
      const miss = this.rng() < mr, short = miss && this.rng() < 0.5, z = miss ? (short ? 1.7 : 7.2) : a.i ? this.rnd(5.1, 6.0) : clamp(lerp(4.6, 5.9, pw) - (dz || 0) * 0.4, 3.2, 6.2);
      this.launch(b, box * lerp(0.6, 2.6, k), -s * z, a.i ? 1.08 : lerp(1.25, 0.98, pw), true, 0.35);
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
      const t = 1 - a.side; this.predict(); this.go = null; if (a.i) this.read = 0; const eye = this.read > 0 ? 0.35 : this.read < 0 ? 1.7 : 1; // 読まれていると、相手の一歩目が速い
      for (const o of this.pair(t)) { const run = Math.hypot(o.vx, o.vz); if (o.i) o.wait = (o.lv ? o.lv.react * 0.55 * (t ? eye : 1) : this.ai.react) * this.tempo + 0.1 * clamp(run / 3.5, 0, 1) * this.tempo; }
      this.arr = this.rally <= 2 ? 0.5 : this.arrive(t);
      this.choose(t); this.formRecv(t); this.formHit(a.side);
      const e = this.cur[this.cur.length - 1]; if (e) { e.arr = this.arr; e.land = this.land; e.inn = !!this.land && this.inCourt(this.land.x, this.land.z) && this.land.z * (a.side ? -1 : 1) < 0; if (e.light) e.grade = T.grade(e.light, e.id, this.arr, e.inn); }
    }
    replan() { const t = 1 - this.ball.hitter; this.choose(t); this.formRecv(t); }
    choose(t) {
      if (this.solo) { const o = this.a[t]; this.own[t] = o; this.makePlan(o.i); if (t) Solo.decide(this); return; }
      const c = this.pair(t), s = t ? -1 : 1, b = this.ball; this.own[t] = null; this.call = null;
      if (t && this.mode === 'lesson') { for (const o of c) { o.plan = null; o.tx = o.x; o.tz = o.z; } return; } // 練習では、打った球が落ちるのを見せる
      const plans = c.map(o => (this.rally === 1 && o.i !== this.rv ? ((o.plan = null), null) : this.makePlan(o.i)));
      const out = this.land && !this.inCourt(this.land.x, this.land.z) && this.land.z * s > 0;
      let pick = null, mid = false;
      if (plans[0] && plans[1]) {
        const [l, r] = this.lr(t), L = l.x * s, Rr = r.x * s, gap = Rr - L, m = T.middle(b.x * s, { left: L, right: Rr, gap }, true), hit = o => c.indexOf(o), px = plans[hit(l)].x * s;
        mid = Math.abs(px - (L + Rr) / 2) < 0.75; pick = px <= m.line ? l : r; const ot = pick === l ? r : l;
        const P = plans[hit(pick)], Q = plans[hit(ot)], d = (o, p) => Math.hypot(p.x - o.x, p.z - o.z), near = d(pick, P) - d(ot, Q);
        if (near > 1.1 || (P.margin < -0.02 && Q.margin > P.margin + 0.1)) pick = ot;
        else if (t && this.fly && this.a[this.fly.i] === ot && Q.vol && Q.margin > 0) pick = ot; // 飛び出しが当たった
        else if (ot.st.poach && near > -0.4 && Q.vol && Q.margin > 0.15 && this.rng() < ot.st.poach) pick = ot; // ポーチ
        else if (!t && b.kind === 'lob' && c[1].st.back && plans[1].margin > 0.1) pick = c[1]; // とくぎ: ロブは味方がとる
        else if (ot.i === 0 && near > 0.25) pick = ot; // 近くにいるなら、自分の球
      } else pick = plans[0] ? c[0] : plans[1] ? c[1] : null;
      if (pick && pick.lv && mid && !out && this.rng() < pick.lv.gap * (t ? 1 : 0.4)) { pick = null; this.gapped = true; } else this.gapped = false; // お見合い
      if (pick && pick.lv && out && this.rally > 1 && this.rng() < pick.lv.leaveOut * (Math.hypot(b.vx, b.vz) > 9 ? 1 : 0.7)) { this.emit('leave', { i: pick.i, side: t }); pick = null; }
      if (!pick && !plans[0] && !plans[1] && this.land && !out) { // 届かなくても、近い方が追う
        const n = this.rally === 1 ? this.a[this.rv] : c.slice().sort((p, q) => Math.hypot(p.x - this.land.x, p.z - this.land.z) - Math.hypot(q.x - this.land.x, q.z - this.land.z))[0];
        for (const o of c) if (o !== n) { o.tx = o.x; o.tz = o.z; }
      }
      if (b.special && pick && pick.lv && this.rng() > clamp((t ? 0.1 : 0.35) + pick.lv.leaveOut * 0.35 + S.SPECIALS[b.special].def, 0, 0.9)) pick = null; // ひっさつは、追いかけても取れないことがある
      if (b.id === 'smash' && b.kind === 'smash' && pick && pick.lv && pick.plan && !out) { // スマッシュ: 走らされた分だけ取れなくなる。味方(前)の頭ごしや、2人の間は取りにくい
        const far = Math.hypot(pick.plan.bx - pick.x, pick.plan.bz - pick.z), full = clamp((b.pw - 0.7) / 0.3, 0, 1); if (this.rng() > clamp(pick.lv.dig - 0.17 * far - 0.15 * full, 0.08, 0.9)) { pick = null; this.beaten = true; } }
      if (t && this.fly && pick && this.land && this.rally > 3 && b.id !== 'dink' && this.land.x * this.fly.home > 1.1 && this.rng() < 0.65) { this.emit('behind', { i: this.fly.i }); pick = null; } // 飛び出した逆を抜いた
      if (pick && t && !out && b.by === 2 && ['smash', 'speedup', 'counter'].includes(b.id) && this.rng() < (this.a[2].st.finish || 0)) { pick.wait = 0.45; pick = null; } // とくぎ: 決め役
      for (const o of c) if (o !== pick) o.plan = null;
      this.own[t] = pick; if (pick) this.emit('mine', { i: pick.i, side: t, mid, vol: pick.plan.vol });
    }
    formRecv(t) { // 取らない方の動き
      const h = this.own[t], s = t ? -1 : 1; if (!h || this.solo) return; const o = this.mate(h), p = h.plan, b = this.ball;
      if (this.rally === 1) return;
      const id = T.ideal({ phase: 'theirs', hitX: p.bx * s, hitZ: p.bz * s, hitter: this.lr(t)[0] === h ? 'left' : 'right', lob: b.kind === 'lob' && Math.abs(p.bz) > 4.4, shot: this.rally + 1 });
      if (t && this.fly && this.a[this.fly.i] === h && p.vol) { this.send(o, { x: this.fly.home * s * 1.6, z: Math.max(LINE + 0.6, this.at(o).z) }); return; }
      const me = this.lr(t)[0] === o ? id.left : id.right, z = this.rally === 2 ? Math.max(me.z, 6.4) : me.z;
      if (!o.i) this.goal = Object.assign({ why: id.why, th: 'green' }, flip(t, { x: me.x, z }));
      this.send(o, { x: me.x + this.err(o), z });
    }
    err(o) { return o.lv ? this.rnd(-1, 1) * o.lv.posErr * 0.6 : 0; }
    formHit(t) { // 打った側の動き
      if (this.solo) return Solo.form(this, t);
      const s = t ? -1 : 1, [l, r] = this.lr(t), n = this.own[1 - t], p = n && n.plan, c = p ? flip(t, p) : this.land ? flip(t, this.land) : { x: 0, z: -4 };
      const time = p ? (p.t - this.t) / this.tempo : 1.2; let id;
      if (this.rally === 1) { const k = T.ideal({ phase: 'serve', sv: { x: this.a[this.sv].x * s } }); id = { left: k.left, right: k.right, why: k.why, th: 'green' }; }
      else id = T.ideal({ phase: 'ours', cx: c.x, cz: c.z, arr: this.arr, t: time, spd: 3.8, left: this.at(l), right: this.at(r), lob: this.ball.kind === 'lob' && this.arr < 0.6 ? 'deep' : null });
      for (const o of [l, r]) {
        const q = o === l ? id.left : id.right, L = o.lv; let z = q.z;
        if (L && this.rally > 1) { // 止まれない・急ぎすぎる・うしろに残るくせ
          if (this.rng() > L.split) z = LINE; if (id.th === 'red' && this.rng() < L.rushBad) z = LINE; if (this.rng() > o.st.rush) z = Math.max(z, this.at(o).z - 0.4);
        }
        if (!o.i) { this.goal = Object.assign({ why: id.why, th: id.th, t: p ? p.t : this.t + 1 }, flip(t, q)); }
        this.send(o, { x: q.x + this.err(o), z });
      }
    }
    /* 相手が打つ瞬間の、自分の立ち位置と足 */
    judgeFeet() {
      const a = this.a[0], g = this.goal, v = Math.hypot(a.vx, a.vz), m = this.a[2]; this.split = v < 0.9 && this.rally >= 2;
      if (!g || this.rally < 2) return;
      const f = { n: this.rally, x: a.x, z: a.z, gx: g.x, gz: g.z, v, still: v <= 0.8, split: this.split, score: T.posScore(a, g, v), dz: m ? Math.abs(a.z - m.z) : 0, gap: m ? Math.abs(a.x - m.x) : 0, th: T.threat(this.arr), from: this.rally <= 2 ? 9 : this.fz0, mine: !!this.cur.find(e => e.n === this.rally && !e.i) };
      this.foot.push(f); this.fz0 = a.z; this.emit('foot', f);
    }

    /* ---- 打球 ---- */
    ctx(a) { // tactics.light に渡す場面
      const b = this.ball, s = a.side ? -1 : 1, p = a.plan, f = this.pair(1 - a.side).map(o => flip(a.side, o));
      return { solo: this.solo, shot: this.rally + 1, x: b.x * s, y: b.y, z: b.z * s, v: Math.hypot(b.vx, b.vy, b.vz), vol: b.bounces === 0, margin: p ? p.margin : 0, foes: f, mate: this.solo ? null : this.at(this.mate(a)) };
    }
    get fly() { return this.lurkN === this.rally - 1 ? this.out : null; } // いまの球を打つ直前に飛び出した相手
    lurk(p) { // p=自分の打点の予定。打つ0.45秒前に1回だけ決める
      if (this.solo || this.rally < 3 || this.lurkN === this.rally || p.t - this.t > 0.45 * this.tempo) return; this.lurkN = this.rally; this.out = null;
      for (const a of this.pair(1)) { const q = this.mate(a); if (!a.st.poach || -a.z > 3.3 || -q.z > 4.5 || this.rng() > a.st.poach) continue; this.out = { i: a.i, home: Math.sign(a.x - q.x) || 1 }; a.tx = a.x - this.out.home * 1.5; a.tz = -LINE; this.emit('poach', { i: a.i, home: this.out.home }); return; }
    }
    contact() {
      const t = 1 - this.ball.hitter, o = this.own[t]; if (t === 0 && this.hero()) return;
      if (o && o.i && o.plan && this.t >= o.plan.t) { if (this.o.drill && t === 1) return this.endDrill(); this.hitBot(o); }
    }
    hero() { return false; } // 自分の打球は run.js
    isOut() { return !!this.land && !this.inCourt(this.land.x, this.land.z); }
    /* 1打の記録と、画面へのお知らせ */
    record(a, kind, id, q, light, more) {
      const b = this.ball, p = a.plan, e = Object.assign({ n: this.rally + 1, i: a.i, side: a.side, id, kind, q, x: b.x, y: b.y, z: b.z, light, pos: this.a.map(o => [o.x, o.z]) }, more);
      if (a.side === 1) this.judgeFeet(); else if (this.rally <= 2) this.fz0 = this.a[0].z;
      if (this.rally === 0) this.sx = a.x;
      b.kind = kind; b.id = id; b.q = q; b.by = a.i; b.hitter = a.side; this.rally++; if (this.rally > this.stats.maxRally) this.stats.maxRally = this.rally;
      this.cur.push(e); a.cool = 0; if (p && p.margin < -0.02) a.dive = 0.4; a.plan = null; e.dive = !!(p && p.margin < -0.02);
      this.emit('hit', { side: a.side, by: a.i, kind, id, q, x: b.x, y: b.y, z: b.z, rally: this.rally, vol: e.vol, dive: e.dive, why: e.why, pw: b.pw, c: e.c, chance: e.chance, e });
    }

    /* 重い球を受けると、うしろへ押される */
    knock(a, pw) { if (pw > 0.6) { a.vz += (a.side ? -1 : 1) * 3.4 * pw; a.stun = 0.3; this.emit('knock', { i: a.i, x: a.x, z: a.z }); } }

    /* ---- 味方と相手 ---- */
    hitBot(a) {
      if (this.solo) return Solo.hit(this, a);
      if (this.ball.bounces === 0) { const k = a.side ? -1 : 1; a.z = k * Math.max(a.z * k, COURT.K + 0.21); }
      const b = this.ball, s = a.side ? -1 : 1, L = a.lv, st = a.st, p = a.plan, c = this.ctx(a), l = T.light(c), r = this.rng(), shot = c.shot;
      if (this.fun && a.side) this.addGauge(1, 5 * (this.o.foeG || 1));
      if (this.fun && a.i === 1 && this.gauge[1] >= 100 && this.rally > 3 && p.margin > 0 && !this.o.drill) { const pwr = b.pw; this.resetBall(b, 1); this.fireSpecial(1, this.a[this.rng() < 0.7 ? 0 : 2].x + this.rnd(-1.3, 1.3)); this.knock(a, pwr); this.record(a, 'special', 'special', 2, l, { margin: p.margin, vol: c.vol, y: c.y, v: c.v }); return this.afterHit(a); } // 相手の1人目だけが使う
      const pw = b.pw, easy = c.vol && c.z < 3.2 && c.y > 0.85 ? CHEST : 1, stress = (clamp(1 - p.margin / 0.45, 0, 1) + clamp((c.v - 11) / 8, 0, 0.8) + 0.3 * pw) * easy, rd = a.side && b.by === 0 ? this.read : 0, hard = (1 + 1.1 * stress) * (rd > 0 ? 0.45 : rd < 0 ? 1.5 : 1); // 速くても、胸の高さに来た球は返しやすい。足元なら難しい
      let id, miss, flt = 0;
      const attack = (pr, hit, soft) => (this.rng() < clamp(pr * st.atk + (rd > 0 ? 0.35 : 0), 0, 0.97) ? hit : soft);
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
      miss = clamp(miss * hard * (a.side ? this.o.foeErr || 1 : 0.62), 0, 0.7); flt = clamp(flt * hard, 0, 0.8); if (st.calm && SOFT.includes(id)) { miss *= 0.35; flt *= 0.25; } if (st.cheer && this.fun) this.addGauge(0, st.cheer); // とくぎ: 落ち着き / 応援
      const bad = this.rng() < miss, wild = !bad && (id === 'drive' || id === 'speedup') && c.y < 1.1 && this.rng() < st.wild, up = this.rng() < flt;
      const xs = c.foes.map(f => f.x).sort((u, w) => u - w), midX = (xs[0] + xs[1]) / 2, deep = c.foes[-c.foes[0].z >= -c.foes[1].z ? 0 : 1];
      let x, z, Tm, m = 0.1; const cz = c.z, sx = Math.sign(c.x) || 1, jit = this.rnd(-1, 1) * L.posErr;
      const bz = c.foes.map(f => -f.z), D1 = Math.max(...bz), hunt = id === 'smash' && D1 > 3.6;
      this.resetBall(b, a.side);
      if (hunt) { // うしろに人がいるときの決め球: 2人から遠い所へ角度をつける
        let bs = -1; for (let k = 0; k < 4 + L.dig * 20; k++) { const X = this.rnd(-2.75, 2.75), Z = this.rnd(3.2, 6.3), g = Math.min(...c.foes.map(f => Math.hypot(f.x - X, (-f.z - Z - 0.5) * 1.15))); if (g > bs) { bs = g; x = X; z = Z; } }
        const v = Math.min(L.sp * 1.4, F.vmax(c.y, cz, b.x, 0.06, z) * 0.97); Tm = Math.max(0.34, Math.hypot(cz + z, x - b.x) / v); m = 0.06; b.s = 1; b.e = 0.42; }
      else if (id === 'deep') { const d = this.rng() < L.retDeep; z = d ? this.rnd(5.1, 6.0) : this.rnd(3.6, 4.9); x = this.rnd(-1.7, 1.7); Tm = this.rnd(1.25, 1.55); m = 0.3; }
      else if (id === 'lob') { x = this.rnd(-1.8, 1.8); z = this.rng() < 0.75 ? this.rnd(5.2, 6.2) : this.rnd(3.8, 4.8); Tm = this.rnd(1.6, 1.85); m = 0.7; }
      else if (SOFT.includes(id)) {
        const k = this.rng(); x = k < L.dir[0] ? -sx * this.rnd(1.1, 2.3) : k < L.dir[0] + L.dir[1] ? this.rnd(-0.6, 0.6) : clamp(c.x, -2.3, 2.3); x += jit * 0.5;
        z = up ? this.rnd(2.7, 3.7) : this.rnd(1.0, 1.9); Tm = id === 'drop' ? this.rnd(1.15, 1.28) : id === 'reset' ? this.rnd(0.9, 1.02) : this.rnd(0.84, 0.95); m = up ? this.rnd(0.45, 0.75) : 0.12; if (up) Tm += 0.12;
      } else {
        const g = xs[1] - xs[0], k = this.rng(); x = k < 0.4 || g > 2.7 ? midX : k < 0.75 ? deep.x + this.rnd(-0.4, 0.4) : (Math.abs(xs[0]) < Math.abs(xs[1]) ? -1 : 1) * this.rnd(2.1, 2.7); x = clamp(x + jit * 0.6, -2.8, 2.8);
        z = id === 'smash' ? this.rnd(4.2, 5.5) : this.rnd(4.2, 5.6); const v = Math.min(L.sp * (id === 'smash' ? 1.2 : id === 'counter' ? 0.95 : 1), F.vmax(c.y, cz, b.x, 0.06, 6.2) * 0.95), low = clamp((0.8 - c.y) / 0.4, 0, 1);
        Tm = Math.max(0.38, (cz + z) / v) * (1 + 0.15 * low); m = 0.06 + 0.18 * low; b.s = id === 'smash' ? 1 : 2.5;
      }
      const w = flip(a.side, { x, z: -z }), loose = bad && shot > 2 && this.rng() < (a.side ? this.o.loose || 0.55 : 0.35); // 打ちそこねの多くは、ネットやアウトではなく「浮いた球」= 次の人の決めどころになる
      if (loose) { const f = c.foes[a.side && this.rng() < 0.65 ? 0 : this.rng() < 0.5 ? 0 : 1], q = flip(a.side, { x: clamp(f.x + this.rnd(-1, 1), -2.5, 2.5), z: -this.rnd(2.9, 4.4) }); id = 'float'; this.launch(b, q.x, q.z, this.rnd(1.2, 1.4), true, 0.55); }
      else if (bad && this.rng() < (SOFT.includes(id) ? 0.62 : 0.5)) { const tn = Math.max(0.3, cz / 9); this.launch(b, b.x * 0.7, -s * 0.4, tn, false); b.vy = (0.5 - b.y) / tn + 4.9 * tn; } // ネット
      else if (bad || wild) { const wide = !wild && this.rng() < 0.4; this.launch(b, wide ? Math.sign(w.x || 1) * this.rnd(3.35, 3.8) : w.x * 0.8, -s * (wide ? Math.max(z, 2.6) : this.rnd(7.15, 8.3)), wide ? Tm : Math.max(0.55, (cz + 7.6) / (L.sp * 0.95)), true, 0.12); }
      else this.launch(b, w.x, w.z, Tm, true, m);
      b.pw = id === 'smash' ? (st.heavy ? 1 : 0.8) : id === 'drive' || id === 'speedup' ? 0.4 : 0; this.knock(a, pw);
      this.record(a, up && !bad ? 'pop' : LOOK[id], id, bad ? 0 : 2, l, { bad, up, wild, margin: p.margin, vol: c.vol, y: c.y, v: c.v }); this.afterHit(a);
    }

    /* ---- 得点 ---- */
    endRally(winner, reason, by) {
      if (this.state !== 'rally') return; const b = this.ball, last = this.cur[this.cur.length - 1];
      this.state = 'dead'; this.stateT = 0; for (const a of this.a) { a.plan = null; a.tx = a.x; a.tz = a.z; }
      if (this.o.drill) return this.emit('drill', this.report(winner, reason));
      const lose = 1 - winner, hot = this.rally >= 12, s = lose ? -1 : 1, [l, r] = this.lr(lose), bx = b.x * s;
      const mid = this.solo ? false : reason === 'winner' && this.gapped || (reason === 'winner' && bx > l.x * s + 0.35 && bx < r.x * s - 0.35 && Math.abs(b.z) > 1.5);
      const was = { team: this.sc.team, call: this.sc.call(), pts: this.score.slice() }, res = this.sc.win(winner);
      const e = { winner, reason, by, who: reason === 'kitchen' || reason === 'twobounce' ? 0 : b.by, rally: this.rally, hot, pts: 1, mid, res, was, shots: this.cur, last, out: !!(last && last.out), left: reason === 'out' && winner === 0 && !!this.own[0] && !this.own[0].i };
      this.pts.push(e); this.log.push(...this.cur); this.emit('point', e); if (this.sc.over()) this.emit('over', { winner: this.score[0] > this.score[1] ? 0 : 1 });
    }
    over() { return this.sc.over(); }
    matchPoint() { return this.sc.match(); }

    /* ---- ドリル: 決まった配置から1球だけ出す ---- */
    /* d: {me:[x,z], mate:[x,z], foes:[[x,z],[x,z]], from:[x,y,z], to:[x,z], T または v, shot, lob} */
    drill(d) {
      this.place(this.a[0], { x: d.me[0], z: d.me[1] }); if (!this.solo) this.place(this.a[2], { x: d.mate[0], z: d.mate[1] });
      if (this.solo) d.foes = d.foes.slice(0, 1);
      d.foes.forEach((f, i) => this.place(this.a[i ? 3 : 1], { x: -f[0], z: -f[1] })); this.cur = []; this.own = [null, null]; this.goal = null; this.gapped = false;
      const b = this.ball = this.newBall(), by = this.a[this.solo || Math.abs(this.a[1].x - d.from[0]) <= Math.abs(this.a[3].x - d.from[0]) ? 1 : 3];
      b.held = false; b.x = d.from[0]; b.y = d.from[1]; b.z = d.from[2]; b.hitter = 1; b.by = by.i; this.rally = d.shot - 1; this.rv = 0; this.sx = b.x; this.state = 'rally'; this.stateT = 0; this.dr = d; this.sv = by.i;
      if (d.shot === 2) this.rally = 1; const Tm = d.T || Math.max(0.35, Math.hypot(d.to[1] - b.z, d.to[0] - b.x) / d.v);
      this.launch(b, d.to[0], d.to[1], Tm, true, d.margin === undefined ? 0.06 : d.margin); b.kind = d.lob ? 'lob' : 'feed'; b.id = 'feed'; b.q = 1;
      this.emit('hit', { side: 1, by: by.i, kind: 'feed', id: 'feed', q: 1, x: b.x, y: b.y, z: b.z, rally: 0 });
      this.predict(); this.rv = 0;
      if (this.makePlan(0)) { this.own[0] = this.a[0]; } else this.own[0] = null; this.formRecv(0);
    }
    endDrill() { this.state = 'dead'; this.stateT = 0; const r = this.report(-1, 'done'); for (const a of this.a) { a.plan = null; a.tx = a.x; a.tz = a.z; } this.emit('drill', r); }
    report(winner, reason) {
      const e = this.cur.find(q => q.i === 0), a = this.a[0], m = this.a[2] || a, hit = !!e;
      return { reason, hit, kind: e && (e.kind === 'float' ? 'float' : e.id), id: e && e.id, input: e && e.input, q: e && e.q, why: e && e.why, c: e ? e.c : 0, chance: !!(e && e.chance), inn: !!(e && e.inn && reason !== 'net' && reason !== 'out'), land: (e && e.land) || { x: 0, z: 0 }, arr: e ? e.arr : 9, light: e && e.light, pos: e && e.pos, x: e ? e.x : 0, y: e && e.y,
        me: { x: a.x, z: a.z, speed: Math.hypot(a.vx, a.vz) }, mate: { x: m.x, z: m.z }, left: !hit && reason === 'out' && winner === 0, out: hit ? !!e.out : this.isOut(), winner };
    }
  }
  const api = { Duo, LOOK, SOFT };
  if (node) module.exports = api; else M.duo = api;
})(typeof window !== 'undefined' ? window : globalThis);
