/* もふもふオープン: プレイヤーの操作。走る → 間合いに入ってボタンを押すと構える(ためる) → 球が来たら自動で振る。描画なし。
   steer(x,z) スティック / press(kind) / release(kind)。kind = drive・dink(ドロップ)・slice・lob・special */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, M = root.MOFU || {};
  const S = node ? require('./sim.js') : M.sim, T = node ? require('./tactics.js') : M.tactics, F = node ? require('./flight.js') : M.flight, FT = node ? require('./foot.js') : M.foot, { Duo, LOOK, SOFT } = node ? require('./duo.js') : M.duo;
  const { COURT, REACH, clamp, lerp } = S, DT = 1 / 120, K = COURT.K;
  const CHARGE = 0.7, NUDGE = 2.1, SNAP = 1.0, LUNGE = 1.75; // ためが満ちる秒数 / 構えてからの足の速さ / 間合い(m) / 飛びつける距離(m)
  const GAIN = 0.7; // ダブルスの、ひっさつゲージのたまり方
  const high = y => (y > 1.45 ? 0.7 : y > 0.75 ? 0.35 : y < 0.4 ? -0.35 : 0);

  class Run extends Duo {
    constructor(o) {
      super(o); this.st = { x: 0, z: 0 }; this.arm = null; this.zone = null; this.ch = 0; this.planted = false; this.zt = 0; this.toss = -1; this.auto = !!o.auto; this.help = o.assist === undefined ? 1 : o.assist; this.warn = o.warn || 0; // warn=ツーバウンド違反を注意だけで済ませる残り回数
      this.a[0].moved = -9;
      if (this.mode === 'endless') this.moveBowl();
    }
    /* ---- 入力 ---- */
    steer(x, z) { const d = Math.hypot(x, z), k = d > 1 ? 1 / d : 1; this.st.x = x * k; this.st.z = z * k; }
    get idle() { return Math.hypot(this.st.x, this.st.z) < 0.15; }
    press(kind) {
      if (this.state === 'serve' && this.sv === 0 && !this.pts.length && this.stateT < 0.5 && !this.o.drill) return null; // 「試合開始」の連打で、サーブが出ないように
      if (this.state === 'serve') { if (this.sv === 0) { this.toss = Math.max(this.toss, 0); this.arm = null; return 'serve'; } }
      if (kind === 'special' && (this.gauge[0] < 100 || !this.fun)) return null;
      const was = this.arm; this.arm = { kind, at: this.t, held: true }; this.emit('arm', { kind, again: !!was && this.planted }); return 'arm';
    }
    release(kind) {
      if (this.arm && (!kind || this.arm.kind === kind)) this.arm.held = false; // サーブを待つ間に離しても、押しっぱなしにしない
      if (this.state === 'serve') { if (this.toss >= 0) this.fire = true; return; }
      const A = this.arm; if (!A || (kind && A.kind !== kind)) return; A.held = false; const p = this.a[0].plan;
      if (this.t - A.at > 0.3 * this.tempo && this.state === 'rally' && this.ball.hitter === 1 && !(p && p.t - this.t < 0.35 * this.tempo)) { this.arm = null; this.unplant(); this.giveBack(); this.emit('cancel', {}); } // 長く押して早めに離す = 構えをとく
    }
    giveBack() { const o = this.took; this.took = null; if (o && this.own[0] === this.a[0] && this.makePlan(o.i)) { this.own[0] = o; this.formRecv(0); } } // やめたら、味方に返す
    /* ネットインで軌道が変わったら、構えを組みなおす */
    replan() { const on = this.planted, c = this.ch; this.planted = this.lunge = false; super.replan(); if (on) this.ch = c * 0.7; this.zt = 0; }
    unplant() { this.planted = false; this.ch = 0; this.a[0].plan = null; this.lunge = false; }

    /* ---- 足 ---- */
    move(a) {
      if (a.i) return super.move(a);
      for (const k of ['cool', 'slow', 'dive', 'stun', 'burst', 'nv']) if (a[k] > 0) a[k] -= DT;
      const x0 = a.x, z0 = a.z, p = a.plan;
      if (this.state === 'serve' && this.sv === 0) { a.vx = a.vz = 0; return this.serving(a); }
      if (a.dive > 0 || a.stun > 0) { const f = a.dive > 0 ? 0.965 : 0.95; a.vx *= f; a.vz *= f; }
      else if (this.planted && p) { // 構え: 打点へにじり寄る
        const rem = p.t - this.t, dx = p.bx - a.x, dz = p.bz - a.z, d = Math.hypot(dx, dz), v = this.lunge ? d / Math.max(0.02, rem) : Math.min(NUDGE + (rem < 0.25 ? 1.2 : 0), d / Math.max(0.05, Math.min(rem, 0.25)));
        if (d > 0.02) { const k = this.lunge ? 1 : 0.2; a.vx += (dx / d * v - a.vx) * k; a.vz += (dz / d * v - a.vz) * k; } else { a.vx *= 0.7; a.vz *= 0.7; }
        if (!this.lunge && Math.hypot(a.vx, a.vz) < 3.2) this.ch = Math.min(1, this.ch + DT / (CHARGE * this.tempo));
      } else {
        let V = a.speed * (a.slow > 0 ? 0.45 : 1) * (a.burst > 0 ? 1.14 : 1), wx = this.st.x * V, wz = this.st.z * V; const A = a.slow > 0 ? 4 : 24;
        if (this.idle && this.auto && this.state === 'rally') { const q = this.ball.hitter === 1 && this.zone && (!this.own[0] || this.own[0] === a) ? { x: this.zone.bx, z: this.zone.bz } : this.goal; if (q) { a.tx = q.x; a.tz = Math.max(K + 0.2, q.z); FT.step(a, V * 0.9, 14, DT); return this.bound(a, x0, z0); } }
        const ex = wx - a.vx, ez = wz - a.vz, e = Math.hypot(ex, ez), sp = Math.hypot(a.vx, a.vz), brake = a.slow > 0 || a.vx * wx + a.vz * wz > 0.3 * sp * V ? 1 : 1.75, m = A * brake * DT;
        if (sp > 3 && e > sp * 1.25 && !this.skid) { this.skid = true; this.emit('skid', { x: a.x, z: a.z }); } else if (e < 1) this.skid = false;
        const f = e > m ? m / e : 1; a.vx += ex * f; a.vz += ez * f;
      }
      a.x += a.vx * DT; a.z += a.vz * DT; this.bound(a, x0, z0);
    }
    bound(a, x0, z0) {
      a.x = clamp(a.x, -4.7, 4.7); a.z = clamp(a.z, a.nv > 0 ? K + 0.16 : 0.4, 8.7); // ボレーの直後は、線の手前で自動で踏みとどまる
      const v = Math.hypot(a.vx, a.vz); if (v > 2) a.moved = this.t; if (this.state === 'rally') this.stats.run += Math.hypot(a.x - x0, a.z - z0);
    }
    serving(a) {
      if (this.toss < 0 || this.stateT < (this.solo ? 0.5 : 1)) return; this.toss += DT; this.ch = clamp(this.toss / 0.7, 0, 1);
      if ((this.fire && this.toss > 0.08) || this.toss > 1.2) { const c = this.ch, x = this.idle ? 0 : this.st.x; this.toss = -1; this.fire = false; this.ch = 0; this.serve(x, c, this.st.z); void a; }
    }

    /* ---- 打点さがし ---- */
    makePlan(i) { const p = super.makePlan(i); if (i === 0) this.zone = p; return p; }
    scan() { // いちばんよい打点(床のゾーン)。走る向きで変わるので、こまめに見直す
      const a = this.a[0], old = this.zone, keep = a.plan, z = super.makePlan(0); a.plan = keep;
      this.zone = z && old && old.t > this.t + 0.08 && Math.abs(z.t - old.t) > 0.05 && z.sc < old.sc + 0.12 && this.can(old) ? old : z;
    }
    can(p) { const a = this.a[0]; return p.t - this.t - FT.reach(p.bx - a.x, p.bz - a.z, a.vx, a.vz, a.speed, 24) > -0.08; }
    /* いまの場所から、にじり寄って打てる打点 */
    local() {
      const a = this.a[0], must = this.rally <= 2; let best = null;
      for (const p of this.path) {
        const z = p.z, dt = p.t - this.t; if (z < 0.2 || dt < 0.02 || p.b > 1 || p.y > (p.b ? 2.1 : 2.3) || p.y < (p.b ? 0.2 : 0.3)) continue; let bz = z + 0.2;
        if (!p.b) { bz = Math.max(z + 0.35, K + 0.3); if (must || bz - z > 1) continue; }
        const hand = p.x >= a.x ? 1 : -1, bx = p.x - hand * REACH, d = Math.hypot(bx - a.x, bz - a.z); if (d > Math.min(SNAP * this.help, 0.3 + NUDGE * dt)) continue;
        const sc = high(p.y) - d * 0.35 + Math.min(dt / this.tempo, 0.6) * 0.5 - (p.v > 12 ? 0 : dt * 0.1); if (!best || sc > best.sc) best = { sc, t: p.t, x: p.x, y: p.y, z, bx, bz, hand, margin: 0.2, vol: !p.b, high: p.y > 1.45, v: p.v };
      }
      return best;
    }
    /* 自分の打球。打ったら true */
    hero() {
      const a = this.a[0], b = this.ball; if (a.dive > 0 || b.hold > 0) return false; if (this.rally === 1 && this.rv !== 0) { this.zone = null; return false; } // 味方あてのサーブは、味方が受ける
      if (--this.zt <= 0) { this.zt = 5; if (!this.planted) this.scan(); }
      if (!this.arm) return false;
      if (!this.planted && this.early()) return this.foul('twobounce');
      if (!this.planted) {
        const L = this.local(), Z = this.zone, far = Z && Math.hypot(Z.bx - a.x, Z.bz - a.z) > 0.9;
        if (L && (this.idle || L.t - this.t < 0.3 || !far || high(Z.y) + 0.3 <= L.sc + 0.25)) { a.plan = L; a.hand = L.hand; this.planted = true; this.emit('plant', {}); this.take(); }
        else if (!L && this.t - this.foeT > 0.2) { const p = this.reach1(); if (p) { if (!p.b && a.z < K + 0.1) return this.foul('kitchen'); const hand = p.x >= a.x ? 1 : -1; a.hand = hand; a.plan = { t: p.t, x: p.x, y: p.y, z: p.z, bx: p.x - hand * 0.75, bz: Math.max(p.z + 0.1, p.b ? 0.4 : K + 0.2), hand, margin: -0.2, vol: !p.b, v: p.v }; this.planted = this.lunge = true; this.stats.dive++; this.emit('lunge', { x: a.x, z: a.z }); } }
      }
      if (this.planted) this.lurk(a.plan);
      if (this.planted && this.t >= a.plan.t) { this.hitMe(); return true; }
      return false;
    }
    /* 味方の球に自分が入って構えたら、味方はゆずって空いた所をうめる */
    take() { const o = this.own[0]; if (this.solo || this.o.drill || !o || !o.i) return; o.plan = null; this.took = o; this.own[0] = this.a[0]; this.formRecv(0); this.emit('take', {}); }
    /* ツーバウンドルール: サーブとリターンが、弾む前に手の届く所を通ったか。弾む場所より前に立ってボタンを押していると、打ってしまう */
    early() {
      if (this.rally > 2) return false; const a = this.a[0], b = this.ball, L = this.land; if (b.bounces || !L || b.y < 0.25 || b.y > 2.2 || b.z < 0.2) return false;
      return L.z > a.z + 0.3 && Math.hypot(b.x - a.x, b.z - a.z) < 0.95;
    }
    get tooFar() { const a = this.a[0], L = this.land; if (this.state !== 'rally' || this.ball.hitter !== 1 || this.rally > 2 || this.ball.bounces || !L || !this.path || L.z < a.z + 1) return false; const p = this.path.find(q => q.z >= a.z); return !!p && !p.b && p.y < 2.5 && Math.abs(p.x - a.x) < 1.3 && this.ball.z < a.z; } // 前に出すぎ
    /* 反則。球はその場でこぼれる */
    foul(reason) {
      const b = this.ball; this.emit('foul', { reason, x: b.x, y: b.y, z: b.z }); b.vx *= 0.3; b.vz = -3.5; b.vy = 3; this.stats[reason === 'kitchen' ? 'kitchen' : 'two']++;
      if (reason === 'twobounce' && this.warn > 0 && !this.o.drill) { this.warn--; this.arm = null; this.unplant(); this.zone = null; this.state = 'dead'; this.stateT = 0; for (const a of this.a) { a.plan = null; a.tx = a.x; a.tz = a.z; } this.emit('let', { left: this.warn }); return true; } // 注意だけ。同じ点からやり直す
      this.endRally(1, reason, 0); return true;
    }
    /* 飛びつき: これ以上は近づかない、という瞬間の球 */
    reach1() {
      const a = this.a[0]; let best = null, last = null;
      for (const p of this.path) { const dt = p.t - this.t; if (dt < 0.05) continue; if (dt > 0.2) break; if (p.b > 1 || p.y > 1.8 || p.y < 0.13 || p.z < 0.2 || (!p.b && this.rally <= 2)) continue; const d = Math.hypot(p.x - a.x, p.z - a.z); last = p; if (!best || d < best.d) best = { d, p }; }
      return best && best.d < LUNGE && best.p !== last ? best.p : null;
    }
    afterHit(a) { super.afterHit(a); this.took = null; const h = this.a[0]; h.plan = null; this.planted = this.lunge = false; this.zt = 0; if (a.side) { this.foeT = this.t; if (this.arm && !this.arm.held && this.t - this.arm.at > 0.45 * this.tempo) this.arm = null; } }
    judgeFeet() { const a = this.a[0]; super.judgeFeet(); this.split = this.split && this.t - a.moved < 0.7; const f = this.foot[this.foot.length - 1]; if (f && f.n === this.rally) f.split = this.split; if (this.split) a.burst = 0.55; }

    hitMe() {
      const a = this.a[0], b = this.ball, p = a.plan, kind = this.arm.kind, c = this.ctx(a), l = T.light(Object.assign({}, c, { margin: p.margin })), pw = b.pw, out = this.isOut() && b.bounces === 0, dive = this.lunge, PW = this.me.pow;
      const soft = kind === 'dink', ch = dive ? 0 : clamp(this.ch * this.me.win - pw * (soft ? 0.15 : 0.35) * (c.vol ? 1 : 0.6), 0, 1), q = dive ? 0 : ch < 0.25 ? 1 : ch < 0.85 ? 2 : 3, ax = this.idle ? 0 : this.st.x, dz = this.idle ? 0 : this.st.z, cz = c.z, L = lerp;
      let id = T.kindOf(kind, c), why = dive ? 'stretched' : '', depth, Tm, m = 0.12, x, t = Math.max(0.05, ch); if (id === 'smash' && !(b.y >= F.smashY(cz, b.x) - 0.12)) id = 'drive';
      const chance = !dive && ch >= 0.25 && T.BTN[l.best[0]] === kind; if (chance) t = Math.min(1, t + 0.15);
      this.resetBall(b, 0); b.c = ch; x = ax * 2.75 + (1 - t) * this.rnd(-0.35, 0.35);
      const done = (look, name) => {
        this.stats.hits++; if (q === 3) this.stats.perfect++; if (chance) this.stats.chance++; if (name === 'smash') this.stats.smash++; this.combo = q === 3 ? this.combo + 1 : q === 2 ? this.combo : 0; this.stats.best = Math.max(this.stats.best, this.combo); if (dive) a.vz *= 0.25; else this.knock(a, pw * 0.8);
        if (this.mode === 'endless') { this.points += q === 3 ? 2 : 1; this.emit('score', {}); } if (this.fun && kind !== 'special') this.addGauge(0, (5 + 7 * ch + (chance ? 5 : 0) + (this.read < 0 ? 6 : 0)) * this.me.gauge * (this.solo ? 1 : GAIN));
        if (!this.solo && !dive) this.reading(kind, b.tx || 0, chance, name === 'smash');
        const held = this.arm.held, k = this.arm.kind; this.record(a, look, name, q, l, { out, why, input: kind, margin: p.margin, vol: c.vol, y: c.y, v: c.v, c: ch, chance }); a.dive = dive ? 0.42 : 0; a.nv = c.vol ? 0.35 : 0;
        this.arm = held && k !== 'special' ? { kind: k, at: this.t, held: true } : null; this.ch = 0; this.planted = this.lunge = false; this.afterHit(a);
      };
      if (kind === 'special') { this.fireSpecial(0, x); return done('special', 'special'); }
      if (dive) { depth = 4; Tm = 1.35; m = 0.4; x = ax * 2 + this.rnd(-0.3, 0.3); if (kind === 'lob') { depth = 5.2; Tm = 1.7; } }
      else if (id === 'deep') { depth = L(4.9, 5.85, t); Tm = L(1.42, 1.2, t); m = 0.25; b.s = -3.2; }
      else if (id === 'drop') { depth = L(2.8, 1.35, t); Tm = L(1.32, 1.16, t); m = L(0.42, 0.09, t); }
      else if (id === 'reset') { depth = L(2.5, 1.25, t); Tm = L(1.0, 0.88, t); m = L(0.36, 0.07, t); }
      else if (id === 'dink') { depth = L(2.3, 1.1, t); Tm = L(0.98, 0.8, t); m = L(0.32, 0.05, t); }
      else if (id === 'lob') { depth = L(4.5, 6.0, t); Tm = L(1.5, 1.78, t); m = 0.6; }
      else if (id === 'smash') { depth = L(4.3, 4.9, t); Tm = (cz + depth) / (L(12.5, 19.5, t) * PW); m = 0.05; b.s = 1; b.pw = t > 0.8 ? 1 : 0.7; }
      else { // 強打: 低い打点だと、ネットを越えるために山なりになり、相手の胸に届く。構えていなければネットにかかる
        depth = L(4.7, 5.5, t); const low = clamp((0.85 - c.y) / 0.35, 0, 1), v = Math.min(L(9.5, 15.5, t) * PW, F.vmax(c.y, cz, b.x, 0.06, 6.2) * 0.96); if (low > 0.6 && !chance) why = 'low';
        if (low > 0.6 && t < 0.6 && this.rng() < 0.3 * low * (1 - t)) { const tn = Math.max(0.3, cz / 10); this.launch(b, b.x * 0.7, -0.4, tn, false); b.vy = (0.5 - b.y) / tn + 4.9 * tn; return done('drive', id); }
        Tm = ((cz + depth) / v) * (1 + 0.24 * low); m = L(0.26, 0.05, t) + 0.28 * low; b.s = L(1, 4, t); b.pw = low > 0.6 ? 0.2 : ch >= 0.85 ? 0.75 : ch > 0.4 ? 0.4 : 0.15;
      }
      depth = SOFT.includes(id) ? clamp(depth - dz * 0.35, 0.8, 3) : clamp(depth - dz * 0.6, 3.6, 6.25); b.tx = clamp(x, -2.85, 2.85); this.launch(b, b.tx, -depth, Tm, true, m); done(dive ? 'float' : LOOK[id], id);
    }
    /* 相手の読み。同じ球(強・落は方向も同じ)が3回続くと読まれる(read=1)。ネット前のディンクは、つづけて我慢するのが正しいので5回まで。しばらく使っていない打ち方が場面に合うと、うらをかく(read=-1)。スマッシュは読まれない */
    reading(kind, x, chance, smash) {
      this.read = 0; if (this.o.drill || kind === 'special' || this.rally < 2) return; const key = kind === 'lob' || kind === 'slice' ? kind : kind + (x < -0.9 ? 'L' : x > 0.9 ? 'R' : 'C'), H = (this.hist = (this.hist || []).slice(-5)), near = H.slice(-3);
      if (kind === 'dink' ? H.filter(k => k === key).length >= 5 : near.filter(k => k === key).length >= 2) this.read = smash ? 0 : 1; else if (near.length > 1 && chance && !near.some(k => k.startsWith(kind))) this.read = -1;
      H.push(key); if (this.read) { this.stats[this.read > 0 ? 'readBy' : 'trick']++; this.emit('read', { v: this.read }); }
    }
    /* いま打ったら落ちる所(ねらいの印) */
    get mark() { const p = this.a[0].plan, k = this.arm && this.arm.kind; if (!this.planted || !p || !k) return null; const x = this.idle ? 0 : this.st.x, dz = this.idle ? 0 : this.st.z, base = { drive: p.high ? 4.7 : 5.2, dink: 1.5, slice: 5.6, lob: 5.7, special: 5.2 }[k]; return { x: x * 2.75, z: -clamp(base - dz * (k === 'dink' ? 0.35 : 0.6), 0.8, 6.25) }; }

    /* ---- 得点(大会・むげん) ---- */
    startRally() {
      this.toss = -1; this.fire = false; this.arm = null; this.ch = 0; this.planted = this.lunge = false; this.zone = null; if (this.mode === 'endless') this.sc.pts[1] = this.rng() < 0.5 ? 0 : 1; super.startRally(); Object.assign(this.a[0], { nv: 0, moved: -9 });
    }
    drill(d) { this.arm = null; this.ch = 0; this.planted = this.lunge = false; this.zone = null; super.drill(d); this.foeT = this.t; this.a[0].plan = null; Object.assign(this.a[0], { nv: 0, moved: -9 }); }
    endRally(winner, reason, by) {
      if (this.state !== 'rally') return; this.planted = this.lunge = false; this.ch = 0; this.arm = null; this.zone = null;
      if (this.mode === 'endless') { this.state = 'dead'; this.stateT = 0; for (const a of this.a) { a.plan = null; a.tx = a.x; a.tz = a.z; } if (winner === 1) this.lives--; this.emit('point', { winner, reason, by, who: this.ball.by, rally: this.rally, hot: false, pts: 1, shots: this.cur, last: this.cur[this.cur.length - 1] }); if (this.over()) this.emit('over', { winner: 1 }); return; }
      if (this.fun && !this.o.drill) { if (this.rally >= 12) this.addGauge(winner, this.solo ? 100 : 30); this.addGauge(1 - winner, this.solo ? 12 : 12 * GAIN); } super.endRally(winner, reason, by);
    }
    over() { return this.mode === 'endless' ? this.lives <= 0 : super.over(); }
    matchPoint() { return this.mode === 'endless' ? -1 : super.matchPoint(); }
    tick() {
      super.tick(); const w = this.bowl, b = this.ball; if (w && this.state === 'rally' && b.hitter === 0 && b.bounces === 1 && b !== this.bw && Math.hypot(b.x - w.x, b.z - w.z) < w.r) { this.points += 5; this.emit('bowl', { x: w.x, z: w.z }); this.moveBowl(); }
    }
  }
  const api = { Run, CHARGE };
  if (node) module.exports = api; else (root.MOFU = root.MOFU || {}).run = api;
})(typeof window !== 'undefined' ? window : globalThis);
