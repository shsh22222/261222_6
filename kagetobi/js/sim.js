/* カゲトビ: ゲームのルールと物理。描画を持たないので Node でもそのまま動く */
(function (root) {
  'use strict';
  const Y = root.YOI = root.YOI || {};
  const DT = 1 / 120;
  const K = {
    G: 27, GUP: 21, GCUT: 54, RUN: 8.6, ACC: 26, BRK: 38, AIRA: 13, AIRB: 10, JV: 10.6,
    COY: 0.12, BUF: 0.15, FLOW: 9.2, REACH: 1.72, MANTLE: 1.45, HALF: 0.24,
    DRUM0: 11.5, DRUM1: 16, LIFT: 0.66, TEAR: 0.42
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mod1 = v => v - Math.floor(v);

  /* ---- 時間だけで決まる仕掛けの状態 ---- */
  const lionShut = (q, t) => mod1(t / q.T + q.ph) > q.open;
  const ballZ = (q, t) => q.A * Math.sin((t / q.T + q.ph) * Math.PI * 2);
  const fanOn = (q, t) => !q.T || mod1(t / q.T + q.ph) < q.duty;
  const smokeOn = (q, t) => mod1(t / q.T + q.ph) < 0.55;
  const corks = (q, t, out) => { // いま飛んでいるコルク弾の x
    out.length = 0; const life = q.range / q.v, a = t + q.ph * q.T;
    for (let k = Math.floor(a / q.T); k >= 0 && a - k * q.T < life; k--) out.push(q.x - q.v * (a - k * q.T));
    return out;
  };
  /* 巻物すべりの高さ。最後の2割が反り上がる */
  function koiY(q, x) {
    const u = clamp((x - q.x0) / (q.x1 - q.x0), 0, 1), a = Math.min(1, u / 0.8), s = a * a * (3 - 2 * a), l = Math.max(0, (u - 0.8) / 0.2);
    return q.y - q.drop * s + q.lip * l * l;
  }
  const koiSlope = (q, x) => (koiY(q, x + 0.05) - koiY(q, x - 0.05)) / 0.1;

  /* 走査光: 出口側から選手へ向かって床をなめる。休みの間は null */
  const targetY = (q, t) => q.y + (q.A || 0) * Math.sin((t / (q.T || 1) + (q.ph || 0)) * Math.PI * 2);
  const beamX = (q, t) => { const a = mod1(t / q.T + q.ph) * q.T, x = q.x1 - q.v * a; return x > q.x0 - 1 ? x : null; };

  const SOLID = { bridge: 1, plat: 1, poi: 1, drum: 1, yoyo: 1, koi: 1, daruma: 1, mortar: 1 };
  function initDyn(q) {
    switch (q.t) {
      case 'poi': return { c: 0, gone: 0 };
      case 'drum': return { hit: 0 };
      case 'yoyo': return { y: q.y, v: 0 };
      case 'daruma': return { x: q.x0, v: 0, go: 0, end: 0 };
      case 'swing': return { a: q.a0 || 0, w: 0, held: 0 };
      case 'bamboo': return { g: 0, t: 0 };
      case 'mortar': return { used: 0 };
      case 'target': return { hit: 0, t: 0 };
      case 'bridge': return { len: 0, on: 0 };
      case 'star': case 'gate': case 'cp': case 'kite': return { got: 0 };
    }
    return Y.gym ? Y.gym.initX(q) : null;
  }

  class Sim {
    constructor(course, from) {
      this.c = course; this.parts = course.parts; this.t = 0; this.limit = course.limit; this.ev = [];
      this.d = this.parts.map(initDyn); this.over = null; this.outT = 0; this.stars = 0; this.sec = -1; this.cp = null; this.pr = this.pj = false; this.lo = 0; this.pen = 0; this.lap = 0; this.shots = [];
      const s = from || course.start;
      this.p = { x: s.x, y: s.y, vx: 0, vy: 0, mode: 'air', on: -1, grip: 100, buf: 0, coy: 0, varj: 0, stun: 0, inv: 0, no: -1, noT: 0, a: 0, av: 0, ph: 0, i: 0, mt: 0, fx: 0, fy: 0, side: 0, ty: 0, gy: s.y, pf: 0, dist: 0, z: 0, ki: from ? from.ki || 0 : course.ki || 0, sx: s.x, sy: s.y, thr: 0, flow: 0, flowT: 0, hold: 0, landT: 9, held: 0, seen: 0, still: 0, dash: 0, zt: 0, cap: 100, capOn: 0, duck: 0, early: -1, used: (course.stg !== undefined && !course.ki) || (from && from.used) ? 1 : 0, ukeT: -1, off: 0 };
      if (from) { this.cp = { x: from.x, y: from.y, t: from.t || 0, limit: from.limit }; this.t = from.t || 0; this.limit = from.limit || course.limit; this.parts.forEach((q, i) => { if ((q.t === 'star' || q.t === 'cp' || q.t === 'gate') && q.x <= s.x + 0.5) this.d[i].got = 1; }); }
      const n = this.findTop(s.x, s.y + 0.3, s.y - 1); if (n >= 0) { this.p.mode = 'ground'; this.p.on = n; this.p.y = this.p.gy = this.top(n, s.x); } // 足場の上に立って始める
    }
    clone() {
      const o = Object.create(Sim.prototype); Object.assign(o, this); o.p = Object.assign({}, this.p); o.ev = []; o.shots = this.shots.map(q => Object.assign({}, q));
      o.d = this.d.slice(); for (let i = this.lo; i < this.parts.length; i++) { const q = this.parts[i]; if ((q.x0 !== undefined ? q.x0 : q.x) > this.p.x + 60) break; if (o.d[i]) o.d[i] = Object.assign({}, o.d[i]); } return o; // 動くのは近くの仕掛けだけ
    }
    emit(e, a) { this.ev.push({ e, a, x: this.p.x, y: this.p.y }); }
    left() { return Math.max(0, this.limit - this.t - this.pen); }
    time() { return this.t + this.pen; } // 記録 = 実時間 + 反則
    good(v) { const p = this.p; p.flow++; p.flowT = 4; if (this.c.dry) p.grip = Math.min(100, p.grip + 5); this.ki(v); this.emit('flow', p.flow); }
    miss() { this.p.flow = 0; this.p.flowT = 0; }
    ki(v) { const p = this.p, was = p.ki; if (p.used) return; p.ki = Math.min(100, p.ki + v); if (was < 100 && p.ki >= 100) this.emit('kifull'); }

    /* 足場の上面。乗れない位置なら null */
    top(i, x) {
      const q = this.parts[i], d = this.d[i], h = K.HALF;
      switch (q.t) {
        case 'plat': return x >= q.x0 - h && x <= q.x1 + h ? q.y : null;
        case 'bridge': return d.len > 0.02 && x >= q.x0 - h && x <= q.x0 + (q.x1 - q.x0) * d.len + h * 0.5 ? q.y : null;
        case 'poi': return !d.gone && Math.abs(x - q.x) <= q.r + h * 0.6 ? q.y : null;
        case 'drum': return Math.abs(x - q.x) <= q.r + h ? q.y : null;
        case 'yoyo': return Math.abs(x - q.x) <= q.r + h ? d.y : null;
        case 'koi': return x >= q.x0 - 0.01 && x <= q.x1 ? koiY(q, x) : null;
        case 'daruma': return !d.end && Math.abs(x - d.x) <= 1.05 ? q.y : null;
        case 'mortar': return Math.abs(x - q.x) <= q.r + h ? q.y : null;
      }
      return null;
    }

    step(run, jump) {
      const p = this.p; run = !!run; jump = !!jump;
      const je = jump && !this.pj, re = run && !this.pr; this.pj = jump; this.pr = run;
      if (this.over) { this.after(); return; }
      this.t += DT;
      p.buf = je ? K.BUF : p.buf - DT; p.noT -= DT; p.inv -= DT; p.stun -= DT; p.coy -= DT; p.hold -= DT; p.landT += DT; p.dash -= DT; p.off = run ? 0 : p.off + DT; if (p.flowT > 0 && (p.flowT -= DT) <= 0) p.flow = 0; if (p.noT <= 0) p.no = -1;
      if (re) p.ukeT = this.t;
      if (p.stun > 0) { run = false; }
      this.world(); p.thr -= DT; if (this.shots.length) this.fly2();
      const x0 = p.x;
      if (p.mode === 'wall') this.wallrun(run, je); else this[p.mode](run, jump, re, je);
      p.z += ((p.mode === 'wall' ? -1.02 : p.zt) - p.z) * Math.min(1, DT * 16); if (p.duck > 0) p.duck -= DT;
      if (this.over) return;
      this.hazards(run); this.pick(x0);
      if (p.mode === 'ground' && !this.c.dry) { let cap = 100; if (this.c.rest) { if (p.on !== p.capOn) { p.capOn = p.on; p.cap = Math.min(100, p.grip + this.c.rest); } cap = p.cap; } p.grip = Math.max(p.grip, Math.min(cap, p.grip + (p.grip < 60 ? 42 : 18) * DT)); }
      if (p.grip <= 0 && Y.gym.SLIP[p.mode] && !this.parts[p.on].up) {
        p.grip = 0; this.emit('slip', p.mode); if (p.mode === 'swing') this.d[p.on].held = 0; this.fly(p.vx * 0.3, 0, p.on, 3); p.grip = 1;
      }
      if (this.c.sky) { this.top0 = Math.max(this.top0 || 0, p.y); const m = Math.floor((p.y - this.c.tower) / 10); if (m > this.lap) { this.lap = m; const a = Y.gym.lapAdd(m); this.limit = Math.min(this.limit + a, this.t + 30); this.emit('lap', { h: m * 10, a }); } }
      const secs = this.c.secs; while (this.sec + 1 < secs.length && p.x >= secs[this.sec + 1].x) { this.sec++; this.emit('sec', secs[this.sec].key); }
      if (p.y < Math.max(-0.4, p.gy - 10) && p.mode !== 'warp') { if (p.ki >= 100 && !p.used) this.kawarimi(); else return this.end(this.c.theme === 'okujo' || this.c.theme === 'keikoku' ? 'net' : 'fall'); }
      if (this.t + this.pen >= this.limit && !this.over) return this.end('time');
    }
    /* 変わり身: 満タンの「気」と引きかえに、直前の足場へ戻る */
    kawarimi() { const p = this.p; this.emit('kawarimi'); p.ki = 0; p.used = 1; this.miss(); p.mode = 'warp'; p.mt = 0; p.fx = p.x; p.fy = p.y; p.vx = p.vy = 0; p.grip = 100; p.stun = 0; p.z = 0; p.late = 0; }
    warp() { const p = this.p; p.mt += DT; if (p.mt < 0.5) return; for (let i = 0; i < this.parts.length; i++) { const q = this.parts[i], a = q.x0 !== undefined ? q.x0 : q.x; if (a > p.sx && /^(poi|mortar|kite|daruma|log|salmon|pipe|lift)$/.test(q.t)) this.d[i] = initDyn(q); } this.lo = 0; p.x = p.sx; p.y = p.gy = p.sy; const n = this.findTop(p.x, p.y + 0.3, p.y - 0.3); p.on = n; p.mode = n >= 0 ? 'ground' : 'air'; p.inv = 1.2; p.buf = 0; p.vx = p.vy = 0; this.emit('warped'); }
    /* 空中の右 = 手裏剣。まっすぐ前へ飛ぶ */
    throwStar() { const p = this.p; if (p.thr > 0 || (p.vy < 0 && this.findTop(p.x + p.vx * 0.1, p.y, p.y + p.vy * 0.13) >= 0)) return; p.thr = 0.28; this.shots.push({ x: p.x + 0.4, y: p.y + 1.15, l: 0.75 }); this.emit('throw'); }
    fly2() {
      for (const h of this.shots) { h.l -= DT; h.x += 26 * DT; for (let i = this.lo; i < this.parts.length; i++) { const q = this.parts[i]; if ((q.x0 !== undefined ? q.x0 : q.x) > h.x + 2) break; if (q.t !== 'target' || this.d[i].hit) continue; if (Math.abs(q.x - h.x) < 0.4 && Math.abs(targetY(q, this.t) - h.y) < 0.9) { const best = Math.abs(targetY(q, this.t) - h.y) < 0.38; this.d[i].hit = 1; h.l = 0; if (best) this.good(16); else this.ki(8); if (!q.open) this.pen -= 0.5; this.ev.push({ e: 'hit', a: { i, best, open: !!q.open }, x: q.x, y: targetY(q, this.t) }); if (q.open) for (let k = this.lo; k < this.parts.length; k++) if (this.parts[k].t === 'bridge' && this.parts[k].id === q.open) this.d[k].on = 1; break; } } }
      if (this.shots.length) this.shots = this.shots.filter(h => h.l > 0);
    }
    end(why) { const p = this.p; if (why === 'time' && p.mode === 'hop' && Y.gym.HOLD[this.parts[p.to].t]) this.take(p.to); this.over = why; this.outT = 0; this.emit(why === 'clear' ? 'clear' : 'out', why); }
    after() { // 決着のあとも体だけは動かす
      const p = this.p; this.outT += DT;
      if (this.over === 'clear' && p.pressed && p.side) { // 綱の上からボタンを押して、頂上へ乗りうつる
        const g = this.c.goal, u = clamp((this.outT - 0.2) / 0.45, 0, 1); if (p.topX === undefined) { p.topX = p.x; p.topY = p.y; } p.x = p.topX + 1.75 * u; p.y = p.topY + (g.y - p.topY) * u + 2.4 * u * (1 - u); p.vx = p.vy = 0; if (u >= 1) { p.y = g.y; p.mode = 'ground'; }
      } else if (this.over === 'clear') { p.vx *= 0.97; p.x += p.vx * DT; p.vy -= K.G * DT; p.y += p.vy * DT; const g = this.c.goal; if (p.y < g.y) { p.y = Math.min(g.y, Math.max(p.y, p.y + 7 * DT)); p.vy = 0; if (p.y >= g.y - 0.01) p.mode = 'ground'; } } else if (this.over === 'time' && (Y.gym.HOLD[p.mode] || (p.mode === 'btn' && p.side))) this.sag(); else if (this.over === 'time') { if (p.mode !== 'ground') { p.mode = 'air'; p.vy -= K.G * DT; p.y = Math.max(-3, p.y + p.vy * DT); const s = this.findTop(p.x, p.y + 0.4, p.y); if (s >= 0) { p.y = this.top(s, p.x); p.mode = 'ground'; p.vy = 0; p.vx = 0; } } } else { p.vy = Math.max(p.vy - 10 * DT, -5); p.y = Math.max(p.y + p.vy * DT * 0.5, this.over === 'net' ? -99 : -3); p.vx *= 0.96; p.x += p.vx * DT; }
    }

    world() {
      const p = this.p, ps = this.parts, d = this.d;
      while (this.lo < ps.length && (ps[this.lo].x1 !== undefined ? ps[this.lo].x1 : ps[this.lo].x) < p.x - 45) this.lo++;
      for (let i = this.lo; i < ps.length; i++) {
        const q = ps[i], s = d[i]; if ((q.x0 !== undefined ? q.x0 : q.x) > p.x + 45) break; if (!s) continue;
        if (q.t === 'poi') { if (s.c > 0 && !s.gone) { s.c += DT; if (s.c > K.TEAR) { s.gone = 1; this.ev.push({ e: 'tear', a: i, x: q.x, y: q.y }); } } }
        else if (q.t === 'yoyo') { const rest = q.y + Math.sin(this.t * 1.7 + q.x) * 0.12; s.v += (-(s.y - rest) * 34 - s.v * 1.5) * DT; s.y += s.v * DT; }
        else if (q.t === 'bridge') { if (s.on) s.len = Math.min(1, s.len + DT * 26 / (q.x1 - q.x0)); } else if (q.t === 'drum') s.hit = Math.max(0, s.hit - DT);
        else if (q.t === 'swing' && !s.held) { const target = (q.a0 || 0.12) * Math.sin(this.t * Math.sqrt(K.G / q.L) * 0.8 + q.x); s.w += ((target - s.a) * 14 - s.w * 3) * DT; s.a += s.w * DT; }
        else if (q.t === 'lift') this.worldX(q, s); else if (q.t === 'daruma' && s.go && !s.end && !(p.mode === 'ride' && p.on === i)) { s.v *= 1 - 0.6 * DT; s.x = Math.min(q.x1, s.x + s.v * DT); }
      }
    }

    /* ---- 足が地についているとき ---- */
    ground(run, jump) {
      const p = this.p, q = this.parts[p.on], s = this.d[p.on];
      if (q.t === 'koi') return this.toSlide(p.on);
      if (q.t === 'poi' && s.c === 0) s.c = DT;
      const top0 = p.flow > 2 ? K.FLOW : K.RUN; p.vx = run ? Math.min(Math.max(p.vx, 0) + K.ACC * DT, Math.max(top0, p.vx - (p.dash > 0 ? 0 : 10) * DT)) : (p.vx > 0 ? Math.max(0, p.vx - K.BRK * DT) : Math.min(0, p.vx + K.BRK * DT));
      let nx = p.x + (p.vx - (q.belt || 0)) * DT; nx = this.shut(nx); if (p.mode !== 'ground') return; nx = this.wall(nx); if (p.mode !== 'ground') return;
      p.dist += Math.abs(nx - p.x); p.x = nx;
      let top = this.top(p.on, p.x);
      if (top === null) { const n = this.findTop(p.x, p.y + 0.15, p.y - 0.12); if (n >= 0) { p.on = n; top = this.top(n, p.x); this.touch(n, 0); if (p.mode !== 'ground') return; } }
      if (top === null) { p.mode = 'air'; p.coy = K.COY; p.vy = 0; p.varj = 0; return; }
      p.y = top; p.gy = q.t === 'yoyo' ? q.y : top; if (q.t === 'plat') { p.sx = clamp(p.x, q.x0 + 0.6, Math.max(q.x0 + 0.6, q.x1 - 2.4)); p.sy = q.y; }
      this.grab();
      if (p.mode === 'ground' && p.buf > 0) this.jump(q.t === 'yoyo' ? s : null);
    }
    jump(yo) {
      const p = this.p; if (p.buf < K.BUF - 0.02) p.hold = 0.1; if (p.landT < 0.1 && p.vx > 7) p.vx = Math.min(9.8, p.vx + 0.4); p.buf = 0; p.coy = 0; p.mode = 'air'; p.varj = 1; p.vy = K.JV; let good = 0;
      if (yo) { const b = clamp(yo.v, -2, 6); p.vy += b * 0.95; good = b > 2.6 ? 1 : 0; if (good) this.good(12); yo.v -= 3; }
      this.emit(good ? 'yojump' : 'jump', good);
    }
    /* ---- 空中 ---- */
    air(run, jump, re, je) {
      const p = this.p;
      if (p.coy > 0 && p.buf > 0) { this.jump(); }
      if (p.late > 0) { p.late -= DT; if (je) { p.vy = Math.max(p.vy, p.lateV); p.late = 0; p.buf = 0; this.good(12); this.emit(p.lateE, 1); } }
      const press = jump || p.hold > 0, g = p.varj && jump && p.vy < 1.5 && p.vy > -1.5 ? 16 : p.vy > 0 ? (p.varj ? (press ? K.GUP : K.GCUT) : K.GUP) : K.G;
      if (p.stun <= 0) {
        const top0 = p.flow > 2 ? K.FLOW : K.RUN; if (run) { if (p.vx < top0) p.vx = Math.min(top0, p.vx + K.AIRA * DT); else p.vx -= 1.2 * DT; } else if (p.vx > 0 && !p.sail) p.vx = Math.max(0, p.vx - K.AIRB * DT);
      }
      const oy = p.y; p.vy = Math.max(p.vy - g * DT, -22);
      if (je && p.coy <= 0 && p.stun <= 0 && !(p.late > 0)) this.throwStar();
      this.fan();
      let nx = p.x + p.vx * DT; nx = this.shut(nx); p.x = nx; p.y += p.vy * DT;
      if (p.vy <= 0) { const n = this.findTop(p.x, oy + 0.03, p.y); if (n >= 0) { p.y = this.top(n, p.x); return this.land(n); } }
      if (this.ledge()) return;
      if (run && p.stun <= 0 && this.stick()) return;
      this.grab();
    }
    /* ---- 壁走り: 左を押している間だけ張りつく。だんだん下がり、右で蹴る ---- */
    stick() {
      const p = this.p; for (let i = this.lo; i < this.parts.length; i++) {
        const q = this.parts[i]; if ((q.x0 !== undefined ? q.x0 : q.x) > p.x + 2) break; if (q.t !== 'wall' || i === p.no) continue;
        if (p.x > q.x0 - 0.15 && p.x < q.x1 - 0.8 && p.y > q.y0 && p.y + 1 < q.y1 && p.vy < 8) { p.mode = 'wall'; p.on = i; p.vx = Math.max(p.vx, 9.2); p.vy = clamp(p.vy, 1.4, 3); p.mt = 0; p.buf = 0; this.emit('grab', 'wall'); return true; }
      } return false;
    }
    wallrun(run, je) {
      const p = this.p, q = this.parts[p.on]; p.mt += DT; p.vx = Math.max(7.6, p.vx - 1.2 * DT); p.vy -= 7.5 * DT; p.x += p.vx * DT; p.y += p.vy * DT; p.dist += p.vx * DT; p.gy = Math.min(p.gy, Math.max(q.y0, p.y));
      if (p.buf > 0 && p.mt > 0.1) { const good = q.x1 - p.x < 1.9; this.fly(p.vx + (good ? 1 : 0.3), good ? 11.4 : 9.8, p.on, 0.6); p.varj = good ? 0 : 1; if (good) this.good(14); this.emit('kick', good ? 1 : 0); return; }
      if (p.x >= q.x1) { this.fly(p.vx, Math.max(p.vy, 0.8), p.on, 0.6); p.late = 0.12; p.lateV = 11; p.lateE = 'kick'; return; }
      if (p.off > 0.15 || p.y < q.y0 - 0.2) this.fly(p.vx * 0.85, p.vy, p.on, 0.35);
    }
    findTop(x, hi, lo) {
      let best = -1, by = -1e9;
      for (let i = this.lo; i < this.parts.length; i++) {
        const q = this.parts[i]; if ((q.x0 !== undefined ? q.x0 : q.x - 3) > x + 4) { if (q.x0 !== undefined || q.x > x + 8) break; continue; }
        if (!SOLID[q.t]) continue; const y = this.top(i, x); if (y === null) continue;
        const slack = q.t === 'yoyo' ? 0.12 : 0; if (y <= hi + slack && y >= lo - slack && y > by) { by = y; best = i; }
      }
      return best;
    }
    land(n) {
      const p = this.p, v = p.vy; p.sail = 0; p.on = n; p.vy = 0; p.late = 0; p.varj = 0; p.mode = 'ground'; p.landT = 0; let uke = 0; if (v < -14.5 && this.parts[n].t === 'plat') { if (this.t - p.ukeT < 0.14 && p.ukeT > 0.3) { uke = 1; this.good(12); } else p.vx *= 0.7; } this.emit('land', -v); if (uke) this.emit('ukemi'); this.touch(n, v);
    }
    touch(n, v) { // 足場ごとの「乗った瞬間」
      const p = this.p, q = this.parts[n], s = this.d[n];
      if (q.t === 'poi') { if (s.c === 0) s.c = DT; }
      else if (q.t === 'yoyo') s.v += Math.min(0, v) * 0.42 - 1;
      else if (q.t === 'drum') { const big = p.buf > 0; p.buf = 0; s.hit = 0.4; p.mode = 'air'; p.vy = big ? K.DRUM1 : K.DRUM0; p.varj = 0; p.gy = q.y; if (big) this.good(12); this.emit('drum', big ? 1 : 0); if (!big) { p.late = 0.12; p.lateV = K.DRUM1 - 1; p.lateE = 'drum'; } }
      else if (q.t === 'daruma') { p.mode = 'ride'; p.on = n; s.go = 1; s.v = Math.max(s.v, 3.2); p.a = clamp((p.x - s.x) * 0.22, -0.25, 0.25); p.av = clamp((p.vx - 6) * 0.05, -0.3, 0.25); this.emit('ride'); }
      else if (q.t === 'koi') this.toSlide(n);
      else if (q.t === 'mortar') { if (!s.used) { p.mode = 'mortar'; p.on = n; p.ph = 0; p.i = 0; p.vx = 0; p.buf = 0; p.side = 0; this.emit('fuse'); } }
    }
    fly(vx, vy, no, t) { const p = this.p; p.mode = 'air'; p.vx = vx; p.vy = vy; p.varj = 0; p.no = no === undefined ? -1 : no; p.noT = t || 0.5; p.coy = 0; p.late = 0; p.buf = 0; p.zt = 0; p.sail = this.c.stg !== undefined && vx > 2 ? 1 : 0; } // 本戦では、仕掛けから飛び出したあと左をはなしていても失速しない
    /* 段差: 手をかけてよじのぼる */
    ledge() {
      const p = this.p;
      for (let i = this.lo; i < this.parts.length; i++) {
        const q = this.parts[i]; if (q.t !== 'plat') continue; if (q.x0 > p.x + 2) break;
        if (p.x + 0.36 >= q.x0 && p.x < q.x0 + 0.1 && p.y < q.y && p.y > q.y - K.MANTLE && p.vy < 5) { this.mantle(i); return true; }
        if (this.c.stg !== undefined && p.vy >= 5 && p.x + 0.3 >= q.x0 && p.x < q.x0 + 0.1 && p.y < q.y - 0.05 && p.y > q.y - 9) p.x = q.x0 - 0.3; // 跳びあがる途中で段に当たったら、中へ抜けずに手前で止まる
        if (p.x + 0.3 >= q.x0 && p.x < q.x0 && p.y <= q.y - K.MANTLE && p.y > q.y - 9) { p.x = q.x0 - 0.3; p.vx = Math.min(p.vx, 0); }
      }
      return false;
    }
    mantle(i) { const p = this.p, q = this.parts[i]; p.sail = 0; p.mode = 'climb'; p.on = i; p.mt = 0; p.fx = p.x; p.fy = p.y; p.vx = p.vy = 0; this.emit('ledge', q.y - p.y > 0.9 ? 1 : 0); }
    climb() { const p = this.p, q = this.parts[p.on]; p.mt += DT / 0.34; const u = Math.min(1, p.mt), v = Math.min(1, u * 1.6), h = Math.max(0, (u - 0.45) / 0.55); p.y = p.fy + (q.y - p.fy) * v * (2 - v); p.x = p.fx + (q.x0 + 0.35 - p.fx) * h; if (u >= 1) { p.mode = 'ground'; p.y = q.y; p.gy = q.y; p.vx = 3.5; } }
    wall(nx) {
      const p = this.p;
      for (let i = this.lo; i < this.parts.length; i++) {
        const q = this.parts[i]; if (q.t !== 'plat') continue; if (q.x0 > nx + 2) break;
        if (i !== p.on && nx + 0.3 >= q.x0 && p.x < q.x0 && q.y > p.y + 0.1 && q.y < p.y + 9) { if (q.y - p.y <= K.MANTLE) { this.mantle(i); return p.x; } p.vx = 0; return Math.min(nx, q.x0 - 0.3); }
      }
      return nx;
    }
    /* どんでん扉: 閉じている間は通れない */
    shut(nx) {
      const p = this.p;
      for (let i = this.lo; i < this.parts.length; i++) { const q = this.parts[i]; if ((q.x0 !== undefined ? q.x0 : q.x) > nx + 3) break; if (q.t === 'lion' && p.x <= q.x - 0.85 && nx > q.x - 0.85 && lionShut(q, this.t) && p.y < q.y + 5) { p.vx = 0; return q.x - 0.85; } if (q.t === 'lift' && !this.d[i].open && p.mode === 'air' && p.x <= q.x - 0.5 && nx > q.x - 0.62 && p.y < q.y + 4) { p.vx = 0; return q.x - 0.62; } if (q.t === 'lift' && !this.d[i].open && p.mode === 'ground' && p.x <= q.x - 0.5 && nx > q.x - 0.62) { p.vx = 0; this.take(i); return p.x; } if (q.t === 'sori' && p.mode === 'ground' && p.x <= q.x0 && nx > q.x0 && Math.abs(p.y - q.y) < 0.3) { p.x = nx; this.toSori(i); return nx; } if (q.t === 'bridge' && !this.d[i].on && p.x <= q.x0 - 0.35 && nx > q.x0 - 0.35 && p.y > q.y - 1) { p.vx = 0; return q.x0 - 0.35; } }
      return nx;
    }
    fan() {
      const p = this.p;
      for (let i = this.lo; i < this.parts.length; i++) { const q = this.parts[i]; if ((q.x0 !== undefined ? q.x0 : q.x) > p.x + 1) break; if (q.t === 'fan' && p.x > q.x0 && p.x < q.x1 && p.y < q.y1 && p.y > q.y0 && fanOn(q, this.t)) { if (q.up && p.vy < q.up) p.vy += (q.up - p.vy) * 5.5 * DT + K.G * DT * 0.8; if (q.ax) p.vx += q.ax * DT; } }
    }

    /* ---- つかむ ---- */
    grab() {
      const p = this.p, hy = p.y + K.REACH; if (p.stun > 0 || this.grabX()) return;
      for (let i = this.lo; i < this.parts.length; i++) {
        const q = this.parts[i], qx = q.x0 !== undefined ? q.x0 : q.x; if (qx > p.x + 6) break; if (i === p.no) continue;
        if (q.t === 'swing') {
          if (p.mode === 'ground') continue;
          const s = this.d[i], hx = q.x + q.L * Math.sin(s.a), yy = q.y - q.L * Math.cos(s.a), dx = hx - p.x, dy = yy - hy;
          if (Math.abs(dx) < 0.95 && dy < 0.85 && dy > -1.95) { s.w = clamp((p.vx * Math.cos(s.a) + p.vy * Math.sin(s.a) * 0.5) / q.L, -3.4, 3.4); s.held = 1; p.mode = 'swing'; p.on = i; p.grip -= 3; this.emit('grab', 'swing'); return this.hang(q, s); }
        } else if (q.t === 'chime') {
          if (p.mode === 'ground') continue;
          for (let k = 0; k < q.n; k++) { const dx = q.x0 + k * q.gap - p.x, dy = q.y - hy; if (Math.abs(dx) < 0.8 && dy < 0.85 && dy > -1.6) { p.mode = 'chime'; p.on = i; p.i = k; p.ph = 0; p.fx = p.x; p.fy = p.y; p.mt = 0; p.vx = p.vy = 0; p.combo = 0; this.emit('grab', 'chime'); return; } }
        } else if (q.t === 'bamboo') {
          if (Math.abs(p.x - q.x) < 0.5 && p.y >= q.y0 - 0.6 && p.y < q.y1 - 0.4) { p.mode = 'bamboo'; p.on = i; p.x = q.x; p.ty = Math.max(q.y0, p.y); p.side = 0; p.vx = p.vy = 0; this.emit('grab', 'bamboo'); return; }
        } else if (q.t === 'kite') {
          const s = this.d[i]; if (s.got) continue; const dx = q.x0 - p.x, dy = q.y - hy;
          if (Math.abs(dx) < 1.1 && dy < 1.1 && dy > -1.7) { s.got = 1; p.mode = 'kite'; p.on = i; p.vx = 8; p.vy = 1; this.emit('grab', 'kite'); return; }
        }
      }
    }
    hang(q, s) { const p = this.p; const nx = q.x + q.L * Math.sin(s.a), ny = q.y - q.L * Math.cos(s.a) - 1.88; p.vx = q.L * s.w * Math.cos(s.a); p.vy = q.L * s.w * Math.sin(s.a); p.x += (nx - p.x) * 0.25; p.y += (ny - p.y) * 0.25; p.gy = ny; }
    swing(run, jump, re, je) {
      const p = this.p, q = this.parts[p.on], s = this.d[p.on];
      s.w += (-(K.G / q.L) * Math.sin(s.a) - s.w * 0.22) * DT;
      if (run && Math.abs(s.a) < 1.08) s.w += (s.w >= 0 ? 1 : -1) * 2.3 * DT;
      s.a += s.w * DT; if (Math.abs(s.a) > 1.25) { s.a = clamp(s.a, -1.25, 1.25); s.w = 0; }
      this.hang(q, s); p.grip -= 8 * (Math.cos(s.a) + s.w * s.w * q.L / K.G) * DT;
      if (je) p.want = 0.12; else p.want -= DT;
      if (re && Math.abs(s.a) < 0.14 && s.w > 0) { s.w = Math.min(3.4, s.w + 0.35); this.emit('pump'); }
      if (p.want > 0 && !(s.w > 0.4 && s.a > 0 && s.a < 0.32 && p.want > DT * 1.5)) { p.want = 0;
        const good = s.a > 0.32 && s.a < 0.98 && s.w > 0.4, best = good && s.a > 0.52 && s.a < 0.86, vx = q.L * s.w * Math.cos(s.a), vy = q.L * s.w * Math.sin(s.a); s.held = 0;
        this.fly(vx * (best ? 1.16 : good ? 1.12 : 1) + (s.w > 0 ? 1 : 0), Math.max(vy, -2) * 0.85 + 4, p.on, 0.9); if (best) this.good(16); else if (good) this.ki(8); else this.miss(); this.emit('letgo', best ? 2 : good ? 1 : 0);
      }
    }
    chime(run, jump, re, je) {
      const p = this.p, q = this.parts[p.on]; p.ph += DT; p.mt = Math.min(1, p.mt + DT / 0.15); p.grip -= 6.5 * DT;
      const tx = q.x0 + p.i * q.gap, ty = q.y - 1.88, m = p.mt * (2 - p.mt); p.x = p.fx + (tx - p.fx) * m; p.y = p.fy + (ty - p.fy) * m; p.gy = ty; p.vx = 0;
      if (p.ph > q.beat + 0.17) p.ph -= q.beat;
      if (je || re) {
        const e = Math.abs(p.ph - q.beat);
        if (e < 0.15) {
          const best = e < 0.075; p.combo = best ? p.combo + 1 : 0; if (best) { p.grip = Math.min(100, p.grip + 2.5); this.ki(5); }
          this.emit('chime', { i: p.i, best, combo: p.combo }); p.ph -= q.beat; p.i++;
          if (p.i >= q.n) { this.fly(7.4, 6.8, p.on, 1); this.emit('letgo', best ? 1 : 0); return; }
          p.fx = p.x; p.fy = p.y; p.mt = 0;
        } else if (p.ph > 0.12) { p.grip -= 11; p.combo = 0; const w = p.ph < q.beat * 0.5; p.ph = 0; this.miss(); this.emit('clank', w ? 1 : 0); }
      }
    }
    bamboo(run, jump, re, je) {
      const p = this.p, q = this.parts[p.on], s = this.d[p.on]; p.x = q.x; p.grip -= 3.5 * DT;
      const gust = s.t > 0 && s.t < 1, hold = run && jump;
      if (s.t !== 0) { s.t += DT; if (s.t >= 0 && s.t < DT * 1.5) this.emit('gust'); if (s.t >= 1) { s.t = 0; if (p.held) { this.good(12); this.emit('held'); } } }
      if (gust) { if (hold) { p.held = 1; p.grip -= 7 * DT; } else { p.ty -= 4.6 * DT; p.grip -= 24 * DT; p.held = 0; } }
      else {
        const tap = re && je ? 0 : re ? -1 : je ? 1 : 0;
        if (tap) { if (tap !== p.side) { p.ty += K.LIFT; p.side = tap; p.grip -= 0.7; this.emit('climb', tap); } else { p.ty -= 0.3; p.grip -= 4; this.emit('slipstep'); } }
        else if (!hold) p.ty -= 0.35 * DT;
      }
      p.ty = Math.max(q.y0, p.ty); p.y += clamp(p.ty - p.y, -9 * DT, 8 * DT); p.vy = 0; p.gy = p.y;
      const gs = q.gusts || []; if (s.g < gs.length && s.t === 0 && p.y > q.y0 + (q.y1 - q.y0) * gs[s.g]) { s.g++; s.t = -0.75; p.held = 0; this.emit('gustwarn'); }
      if (p.y >= q.y1 - 0.02) { this.fly(5.4, 7.6, p.on, 1); this.emit('top'); }
    }
    kite(run, jump) {
      const p = this.p, q = this.parts[p.on]; p.grip -= 5 * DT;
      p.vy = clamp(p.vy + (jump ? 19 : -15) * DT, -5.6, 5.8);
      if (p.y < q.lo && p.vy < 0) { p.vy += 40 * DT; } if (p.y > q.hi && p.vy > 0) p.vy -= 44 * DT;
      p.x += p.vx * DT; p.y += p.vy * DT; p.gy = Math.min(p.y, q.y1); if (p.x >= q.x1) { this.fly(7.6, 3.5, p.on, 1); this.emit('letgo', 0); }
    }
    ride(run, jump) {
      const p = this.p, q = this.parts[p.on], s = this.d[p.on];
      p.av += (q.k * p.a + (run ? q.c : -q.c) - 1.3 * p.av) * DT; p.a += p.av * DT;
      s.v += (clamp(5.4 + 6 * p.a, 2, 9.5) - s.v) * 3 * DT; s.x += s.v * DT;
      p.vx = s.v; p.x = s.x + Math.sin(p.a) * 1.1; p.y = q.y - (1 - Math.cos(p.a)) * 1.1; p.gy = q.y;
      if (p.buf > 0) { this.fly(s.v + 1.6, K.JV, p.on, 0.4); p.varj = 1; this.emit('jump'); return; }
      if (Math.abs(p.a) > 0.85) { this.fly(s.v * 0.5 + Math.sign(p.a) * 2.5, 2, p.on, 1); this.emit('tumble'); s.v *= 0.6; return; }
      if (s.x >= q.x1) { s.x = q.x1; s.v = 0; s.end = 1; this.fly(7, 7.6, p.on, 1); this.emit('bump'); }
    }
    toSlide(n) { const p = this.p; p.mode = 'slide'; p.on = n; const q = this.parts[n]; p.av = Math.max(5, Math.hypot(p.vx, 0)); p.y = koiY(q, p.x); p.mt = 0; this.emit('slide'); }
    slide(run) {
      const p = this.p, q = this.parts[p.on], m = koiSlope(q, p.x), c = 1 / Math.sqrt(1 + m * m);
      p.av = clamp(p.av + (-K.G * 0.62 * m * c + (run ? 2 : 0) - 0.6) * DT, 4.5, 15); p.vx = p.av * c; p.x += p.vx * DT; p.a = Math.atan(m);
      if (p.buf > 0) {
        const near = q.x1 - p.x; p.y = koiY(q, Math.min(p.x, q.x1)); const good = near < p.av * 0.15;
        this.fly(p.av * c * (good ? 1.06 : 0.92), (good ? 12.4 : 8.6) + Math.max(0, p.av * m * c) * 0.35, p.on, 0.2); if (good) this.good(16); this.emit(good ? 'koijump' : 'jump', good ? 1 : 0); return;
      }
      if (p.x >= q.x1) { p.y = koiY(q, q.x1); const v = p.av; this.fly(v * c, v * m * c * 0.8 + 3.2, p.on, 0.3); p.late = 0.09; p.lateV = 12; p.lateE = 'koijump'; return; }
      p.y = koiY(q, p.x); p.gy = q.y - q.drop;
    }
    mortar(run, jump, re, je) {
      const p = this.p, q = this.parts[p.on], s = this.d[p.on]; p.ph += DT; p.x += (q.x - p.x) * 8 * DT; p.y = q.y; p.gy = q.y;
      const beat = q.fuse / 3; if (p.ph >= beat * (p.i + 1) && p.i < 2) { p.i++; this.emit('tick', p.i); }
      if (je && !p.side) p.side = Math.abs(p.ph - q.fuse) < 0.13 ? 2 : 1; // 早すぎる入力は1回だけの勝負
      if (p.ph >= q.fuse) { const good = p.side === 2; s.used = 1; this.fly(q.vx * (good ? 1.06 : 1), q.vy * (good ? 1.13 : 1), p.on, 9); if (!good && !p.side) { p.late = 0.11; p.lateV = q.vy * 1.12; p.lateE = 'launchUp'; } if (good) this.good(16); this.emit('launch', good ? 1 : 0); }
    }
    bitten() { const p = this.p, q = this.parts[p.on]; p.mt += DT; p.x += (q.x - p.x) * 10 * DT; if (p.mt > 0.95) { p.x = q.x + 0.9; p.mode = 'air'; p.vx = 5; p.vy = 5; p.varj = 0; p.inv = 0.6; this.emit('spit'); } }

    /* ---- ぶつかる仕掛け ---- */
    hazards(run) {
      const p = this.p, tmp = this.tmp || (this.tmp = []);
      for (let i = this.lo; i < this.parts.length; i++) {
        const q = this.parts[i], qx = q.x0 !== undefined ? q.x0 : q.x; if (qx > p.x + 26) break;
        if (q.t === 'lion') { const sh = lionShut(q, this.t); if (sh && Math.abs(p.x - q.x) < 0.84 && p.mode !== 'bitten' && p.inv <= 0 && p.y < q.y + 3.4 && p.y > q.y - 1) { p.mode = 'bitten'; p.on = i; p.mt = 0; p.vx = p.vy = 0; this.emit('bite'); } }
        else if (q.t === 'scan') {
          const bx = beamX(q, this.t); if (bx === null || p.x < q.x0 || p.x > q.x1 || p.y > q.y + 4.5) { if (p.seen === i + 1) p.seen = 0; continue; } // 印は光ごと。となりの光が消してしまわないように
          const d = bx - p.x, still = p.mode === 'ground' && Math.abs(p.vx) < 1; p.still = still ? p.still + DT : 0;
          if (Math.abs(d) < 0.35 && p.seen !== i + 1) { p.seen = i + 1; if (still) { const near = p.still < 0.36; if (near) this.good(14); else this.ki(5); p.dash = 0.42; this.emit('hidden', near ? 1 : 0); } else if (p.inv <= 0) { this.pen += 2; p.stun = 0.5; p.inv = 0.8; this.miss(); if (p.mode === 'ground') p.vx = 0; this.emit('found'); } }
          else if (Math.abs(d) > 1 && p.seen === i + 1) p.seen = 0;
          if (p.dash > 0 && run && still && d < -0.2) { p.vx = 10.4; p.dash = 0.3; this.emit('dash'); }
        }
        else if (p.inv > 0 || p.mode === 'bitten' || p.mode === 'warp') continue;
        else if (q.t === 'kendama') { if (Math.abs(ballZ(q, this.t)) < 1 && Math.abs(p.x - q.x) < 0.8 && p.y < q.y + 1.9 && p.y > q.y - 1.5) this.knock(-6.2, 5.2, 'bonk'); }
        else if (q.t === 'cork') { for (const cx of corks(q, this.t, tmp)) if (Math.abs(cx - p.x) < 0.5 && p.y < q.y + 0.85 && p.y > q.y - 1) { this.knock(-5, 4.2, 'pop'); break; } }
        else if (q.t === 'smoke') { const dx = q.x - p.x, dy = q.y - (p.y + 1), r = q.r + 0.45; if (dx * dx + dy * dy < r * r && smokeOn(q, this.t)) { p.inv = 0.9; p.grip -= 26; p.vy = dy > 0 ? -4.5 : 4.5; this.emit('smoke'); } }
      }
    }
    knock(vx, vy, e) { const p = this.p; if (p.mode === 'mortar' || p.mode === 'climb') return; p.mode = 'air'; p.sail = 0; p.vx = vx; p.vy = vy; p.varj = 0; p.stun = 0.38; p.inv = 1; p.buf = 0; p.coy = 0; p.late = 0; this.miss(); this.emit(e); }
    pick(x0) {
      const p = this.p, cy = p.y + 0.9;
      for (let i = this.lo; i < this.parts.length; i++) {
        const q = this.parts[i], qx = q.x0 !== undefined ? q.x0 : q.x; if (qx > p.x + 6) break; const s = this.d[i];
        if (q.t === 'star') { if (!s.got) { const dx = q.x - p.x, dy = q.y - cy; if (dx * dx + dy * dy < 1.25) { s.got = 1; this.stars++; this.emit('star', i); } } }
        else if (q.t === 'cp') { if (!s.got && p.x >= q.x && p.mode === 'ground') { s.got = 1; this.cp = { x: q.x, y: q.y, t: this.t + this.pen, limit: this.limit, ki: p.ki, used: p.used }; this.emit('cp'); } }
        else if (q.t === 'gate') { if (!s.got && p.x >= q.x) { s.got = 1; this.limit = Math.min(this.t + q.cap, this.limit + q.add); this.emit('gate', q.add); } }
        else if (q.t === 'goal') { if (q.btn) { if (p.mode === 'ground' && p.x >= q.x - 0.95 && Math.abs(p.y - q.y) < 1) return this.toBtn(); } else if (p.x >= q.x - 0.7 && p.y > q.y - 1) return this.end('clear'); }
      }
    }
  }
  Y.sim = { Sim, DT, K, clamp, mod1, lionShut, ballZ, fanOn, smokeOn, corks, koiY, koiSlope, beamX, targetY, initDyn };
  if (typeof module !== 'undefined') module.exports = Y;
})(typeof window !== 'undefined' ? window : globalThis);
