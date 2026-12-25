/* カゲトビ: 本戦(四ステージ)の仕掛け。sim.js の Sim に動きを足す。描画は持たない */
(function (root) {
  'use strict';
  const Y = root.YOI, { Sim, DT, K, clamp, mod1 } = Y.sim, P = Sim.prototype;
  const HANG = 1.88, SR = 3.6, SA = 1.42, SL = SR * SA, SH = SR * (1 - Math.cos(SA));
  /* 反り壁: 円弧のあと、ほぼ垂直。s は下からの道のり */
  function soriAt(q, s) {
    if (s <= SL) { const a = Math.max(0, s) / SR; return { x: q.x0 + SR * Math.sin(a) + Math.min(0, s), y: q.y + SR * (1 - Math.cos(a)), a }; }
    const e = s - SL; return { x: q.x0 + SR * Math.sin(SA) + e * Math.cos(SA), y: q.y + SH + e * Math.sin(SA), a: SA };
  }
  const soriW = h => SR * Math.sin(SA) + (h - SH) / Math.tan(SA);
  const logY = (q, x) => q.y - q.drop * clamp((x - q.x0) / (q.x1 - q.x0), 0, 1);
  const pipeY = (q, x) => q.y - q.drop * clamp((x - q.x0) / (q.x1 - q.x0), 0, 1);
  /* 体の振り: 0.20 が前へいちばん伸びるところ */
  const SWING = 0.2, swAt = (mt, T) => mod1(mt / T), swErr = u => Math.abs(mod1(u - SWING + 0.5) - 0.5);
  const barY = (q, i) => q.y + i * q.gap; // 懸垂はしごの i 段目
  const initX = q => q.t === 'log' ? { x: q.x0, v: 0, go: 0, k: 0 } : q.t === 'lift' ? { h: 0, top: 0, open: 0 } : q.t === 'pipe' ? { x: q.x0, v: 0 } : q.t === 'sori' ? { n: 0 } : q.t === 'salmon' ? { i: 0 } : null;

  /* つかめる仕掛けがあれば取りつく */
  P.grabX = function () {
    const p = this.p, hy = p.y + K.REACH, air = p.mode === 'air';
    for (let i = this.lo; i < this.parts.length; i++) {
      const q = this.parts[i], x = q.x0 !== undefined ? q.x0 : q.x; if (x > p.x + 6) break; if (i === p.no) continue; const dy = q.y - hy;
      switch (q.t) {
        case 'quad': if (air && p.x > x - 2.6 && p.x < x + 0.5 && p.y > q.y - 1.4) { this.leap(i, x, q.y, 0.34, 0.5); p.ni = 0; p.early = -1; p.zt = 0.75 * (q.first || -1); return true; } break;
        case 'log': if (p.x > x - 0.7 && p.x < x + 0.7 && p.y < q.y + 3.2 && p.y > q.y - 1.5 && !this.d[i].go) return this.take(i); break;
        case 'spider': if (q.up ? p.x > q.x - 0.5 && p.x < q.x + 2.4 && p.y < q.y0 + 3.4 && p.y > q.y0 - 1.5 : air && p.x > x - 0.2 && p.x < q.x1 - 1 && Math.abs(p.y - q.y) < 1.7) return this.take(i); break;
        case 'salmon': if (Math.abs(p.x - x) < 0.5 && p.y < q.y + 0.6 && p.y > q.y - 3.4) return this.take(i); break;
        case 'cliff': case 'fbar': case 'pipe': if (air && p.x > x - 0.85 && p.x < x + 1.1 && dy < 1.2 && dy > -1.6) return this.take(i); break;
        case 'sori': if (air && p.x > x && p.x < q.x1) { const a = Math.asin(Math.min(1, (p.x - x) / SR)), y = q.y + SR * (1 - Math.cos(a)); if (p.y <= y + 0.05) { const v = p.vx; p.x = x; this.toSori(i); p.sl = a * SR; p.av = v * 0.45; p.x = x + SR * Math.sin(a); return true; } } break; // 助走せずに飛びこんだとき
        case 'rope': if (Math.abs(p.x - x) < 0.55 && p.y >= q.y0 - 1 && p.y < q.y1 - 1) return this.take(i); break;
      }
    }
    return false;
  };
  P.take = function (i) {
    const p = this.p, q = this.parts[i], s = this.d[i]; p.on = i; p.mode = q.t; p.vx = p.vy = 0; p.buf = 0; p.mt = 0; p.ph = 0; p.i = 0; p.side = 0; p.combo = 0; p.late = 0; p.varj = 0; p.coy = 0; p.fx = p.x; p.fy = p.y; p.a = 0; p.want = 0; p.off2 = 0; p.pend = 0; p.rest = 0;
    if (q.t === 'spider') { p.tx = q.up ? q.x : Math.max(p.x, q.x0 + 0.2); p.ty = q.up ? Math.max(p.y, q.y0 + 0.3) : clamp(p.y, q.y - 0.5, q.y); }
    else if (q.t === 'cliff') p.tx = Math.max(q.x0 + 0.1, p.x); else if (q.t === 'rope') { p.ty = Math.max(q.y0, p.y); p.ph = 9; p.last = 0; } else if (q.t === 'quad') { p.i = p.ni || 0; p.side = this.quadSide(q, p.i); } else if (q.t === 'fbar') { p.i = p.ni || 0; p.ni = 0; } else if (q.t === 'log') { s.go = 1; s.v = 0; }
    p.ni = 0; this.emit('grab', q.t); return true;
  };
  /* 仕掛けを抜けて飛ぶ。左をはなしていても失速しない */
  P.sail = function (vx, vy, no, t) { this.fly(vx, vy, no, t); this.p.sail = 1; };
  /* 縦の道のつなぎ目: 両壁 ⇔ 綱 */
  P.hopTo = function (id) { const r = this.parts.findIndex(o => o.id === id); this.leap(r, this.parts[r].x, this.parts[r].y0 + 0.2, 0.42, 0.5); };
  /* 天の綱: 10mごとに時計が戻る。高く登るほど、戻る秒は減る */
  const lapAdd = m => Math.max(4, 9 - 0.4 * (m - 1));
  /* 決まった弧で次の手がかりへ飛び移る */
  P.leap = function (i, hx, hy, T, h) { const p = this.p; p.mode = 'hop'; p.to = i; p.fx = p.x; p.fy = p.y; p.hx = hx; p.hy = hy; p.ht = T; p.hh = h; p.mt = 0; p.buf = 0; };
  P.quadSide = (q, i) => (i % 2 ? 1 : -1) * (q.first ? -q.first : 1);
  P.hop = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.to]; p.mt += DT / p.ht; const u = Math.min(1, p.mt), ox = p.x, oy = p.y; p.x = p.fx + (p.hx - p.fx) * u; p.y = p.fy + (p.hy - p.fy) * u + 4 * p.hh * u * (1 - u); p.vx = (p.x - ox) / DT; p.vy = (p.y - oy) / DT; p.gy = Math.min(p.fy, p.hy);
    if (q.t === 'quad' && (1 - u) * p.ht < 0.13) { const s = this.quadSide(q, p.ni); if (this.any ? re || je : s < 0 ? re : je) p.early = (1 - u) * p.ht; }
    if (u >= 1) { const e = p.early, w = p.want2 || 0; this.take(p.to); p.early = e; p.want = w; p.want2 = 0; }
  };

  /* ---- 五段とび: 足をついた側と同じボタンで蹴る ---- */
  P.quad = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.on], s = p.side; p.ph += DT; p.x = q.x0 + p.i * q.gap; p.y = q.y - 1.7 * p.ph * p.ph; p.gy = q.y; p.zt = s * 0.75;
    const hit = this.any ? re || je : s < 0 ? re || (p.i === 0 && run && p.ph > 0.1) : je, bad = !this.any && (s < 0 ? je : re);
    if (bad && !hit) { p.ph += 0.14; p.combo = 0; this.emit('slipstep'); }
    if (hit || p.early >= 0) {
      const e = p.early >= 0 ? p.early : p.ph, best = e < 0.085, c = best ? p.combo2 = (p.combo2 || 0) + 1 : p.combo2 = 0; p.early = -1; if (best) this.good(5); this.emit('kickoff', { best, i: p.i, s });
      if (p.i + 1 >= q.n) { p.zt = 0; this.sail(7.8, 8.2, p.on, 1); } else { const k = p.i + 1; this.leap(p.on, q.x0 + k * q.gap, q.y, 0.42 - 0.02 * Math.min(4, c), 0.95); p.ni = k; p.zt = this.quadSide(q, k) * 0.75; }
    } else if (p.ph > 0.75) { this.emit('slip', 'quad'); this.fly(1.4, -1, p.on, 9); }
  };

  /* ---- 丸太すべり: 段差のところだけ両手でしめる ---- */
  P.log = function (run, jump) {
    const p = this.p, q = this.parts[p.on], s = this.d[p.on], both = run && jump; p.mt += DT; if (p.mt > 0.3) s.v = Math.min(7.4, s.v + (6 - s.v * 0.35) * DT); s.x += s.v * DT;
    const m = Math.min(1, p.mt / 0.2); p.x = p.fx + (s.x - p.fx) * m; p.y = p.fy + (logY(q, s.x) - p.fy) * m; p.vx = s.v; p.gy = p.y; p.a = -(s.x - q.x0) / 0.62; p.held = both ? 1 : 0;
    p.grip = clamp(p.grip + (both ? -20 : this.c.dry ? 0 : 14) * DT, 0, 100);
    const bx = s.k < q.bumps.length ? q.x0 + (q.x1 - q.x0) * q.bumps[s.k] : 1e9, eta = (bx - s.x) / Math.max(2, s.v); if (eta < 0.75 && s.w !== s.k) { s.w = s.k; this.emit('joltwarn'); }
    if (s.x >= bx) { s.k++; if (both) { this.good(6); this.emit('jolt', 1); } else { p.grip -= run || jump ? 38 : 62; this.miss(); this.emit('jolt', 0); } }
    if (s.x >= q.x1) { s.x = q.x1; s.v = 0; this.sail(7.2, 6, p.on, 9); this.emit('letgo', 0); }
  };

  /* ---- 反り壁: 助走の勢いで駆けあがり、止まる寸前に跳んで、ふちをつかむ ---- */
  P.toSori = function (i) { const p = this.p, q = this.parts[i]; p.mode = 'sori'; p.on = i; p.av = p.vx; p.sl = Math.max(0, p.x - q.x0); p.side = 0; p.buf = 0; p.mt = 0; this.emit('sori'); };
  P.sori = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.on], s = this.d[p.on];
    if (p.side) { // 跳んだあと
      p.vy -= K.G * DT; p.y += p.vy * DT; p.mt += DT; const w = soriAt(q, p.sl); p.x += (w.x - 0.25 - p.x) * 6 * DT; p.vx = 1;
      if (p.vy < 3 && p.y + 1.95 >= q.y + q.h) { this.good(16); this.emit('edge'); const n = this.parts.findIndex((o, k) => k > p.on && o.t === 'plat'); p.zt = 0; this.mantle(n); this.ev = this.ev.filter(e => e.e !== 'ledge'); return; }
      if (p.vy < 0 && p.y < w.y) { p.side = 0; p.av = -2.5; s.n++; this.miss(); this.emit('sorimiss', q.y + q.h - p.y - 1.95); }
      return;
    }
    const w = soriAt(q, p.sl); p.av += (-K.G * 0.62 * Math.sin(w.a) + (run && p.av > -0.5 ? 3 : 0)) * DT; p.sl += p.av * DT; const n = soriAt(q, p.sl); p.x = n.x; p.y = n.y; p.a = n.a; p.vx = p.av; p.gy = q.y; p.dist += Math.abs(p.av) * DT;
    if (p.buf > 0 && p.sl > 1 && p.av > -1.6) { p.buf = 0; p.side = 1; p.mt = 0; p.vy = 5 + 0.55 * Math.max(0, p.av); this.emit('jump', 0); return; }
    if (p.sl <= 0 && p.av < 0) { p.mode = 'back'; p.x = q.x0 - 0.05; p.y = q.y; p.a = 0; this.emit('back'); }
  };
  P.back = function () { const p = this.p, q = this.parts[p.on]; p.vx = -7.6; p.x += p.vx * DT; p.y = p.gy = q.y; if (p.x <= q.x0 - 6.2) { p.mode = 'ground'; p.vx = 0; p.on = this.findTop(p.x, p.y + 0.3, p.y - 0.3); p.buf = 0; } };

  /* ---- 懸垂はしご: 右を長押しして満ちたら、はなすと棒ごと一段上へ ---- */
  const CHARGE = 0.34;
  P.salmon = function (run, jump) {
    const p = this.p, q = this.parts[p.on], ty = barY(q, p.i) - HANG; p.x += (q.x - p.x) * 14 * DT; p.gy = Math.min(ty, p.y); p.grip -= 3.2 * DT;
    if (p.want > 0) { p.want -= DT; p.y += (ty - p.y) * 16 * DT; if (p.want <= 0) { p.side = 0; p.ph = 0; if (p.i >= q.n) { p.want = 0; if (q.to) { this.emit('top'); this.hopTo(q.to); } else { this.sail(5.6, 7, p.on, 9); this.emit('letgo', 1); } } } return; } // 棒が掛かるまで
    p.y += (ty + (p.ph > 0 ? Math.min(1, p.ph / CHARGE) * -0.12 : 0) - p.y) * 18 * DT;
    if (jump) { if (p.ph < CHARGE && p.ph + DT >= CHARGE) this.emit('full'); p.ph += DT; if (p.ph > CHARGE + 0.8) p.grip -= 7 * DT; return; } if (p.ph <= 0) return; // 満ちたあとは、いつはなしてもよい
    const e = p.ph - CHARGE; p.ph = 0;
    if (e > -0.06) { const best = e < 0.14; p.i++; this.d[p.on].i = p.i; p.want = best ? 0.22 : 0.28; p.grip -= 1.5; if (best) this.good(6); this.emit('rung', { best, i: p.i }); } else { p.grip -= 2; this.emit('weak'); }
  };

  /* ---- 両壁わたり / 両壁のぼり: どちらかの手足は必ず押しておく ---- */
  P.spider = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.on], hold = run || jump, tap = re && je ? 0 : re ? -1 : je ? 1 : 0; p.grip -= 2.6 * DT; p.ph += DT; p.off2 = hold ? 0 : p.off2 + DT;
    if (tap) {
      if (tap !== p.side) { const k = p.side ? clamp(p.ph / 0.13, 0.35, 1) : 1; p.side = tap; p.ph = 0; p.grip -= 0.5 + (1 - k) * 3; if (q.up) p.ty += 0.29 * k; else { p.tx += 0.62 * k; p.ty = Math.min(q.y, p.ty + 0.16); } this.emit('climb', tap); }
      else { p.ty -= 0.18; p.grip -= 3; this.emit('slipstep'); }
    }
    if (q.up && p.grip <= 0) { p.grip = 34; p.ty -= 1.5; this.emit('slip', 'rope'); }
    if (p.off2 > (p.side ? 0.12 : 0.7)) p.ty -= 3 * DT; // 取りついた直後は、少し待ってくれる
    if (q.up) p.ty = Math.max(q.y0 + 0.2, p.ty);
    p.x += clamp((p.tx - p.x) * 14, -6, 6) * DT; p.y += clamp((p.ty - p.y) * 14, -9, 7) * DT; p.vy = 0; p.gy = q.up ? p.y : q.y;
    if (q.up) { if (p.y >= q.y1 - 0.05) { this.emit('top'); if (q.to) this.hopTo(q.to); else this.sail(5.4, 7.6, p.on, 1); } return; }
    if (p.y < q.y - 1.7) { this.emit('slip', 'spider'); this.fly(1, -1, p.on, 9); return; }
    if (p.x >= q.x1 - 0.3) { this.sail(6.6, 5.5, p.on, 1); this.emit('letgo', 0); }
  };

  /* ---- 重い扉: 右の連打で持ちあげ、上がりきったら左でくぐる ---- */
  P.lift = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.on], s = this.d[p.on]; p.x += (q.x - 0.62 - p.x) * 14 * DT; p.y = p.gy = q.y; p.vx = 0; p.ph = s.h; p.mt += DT;
    if (s.top > 0) { s.top -= DT; s.h = 1; if (run) { s.open = 1; s.top = 0; p.mode = 'ground'; p.on = this.findTop(p.x, p.y + 0.3, p.y - 0.3); p.vx = 5; p.duck = 0.4; p.buf = 0; this.emit('under'); return; } if (s.top <= 0) s.h = 0.6; return; }
    s.h = Math.max(0, s.h - q.dn * DT); if (je) { s.h += q.up; this.emit('heave', s.h); } if (s.h >= 1) { s.h = 1; s.top = 1.2; this.emit('liftup'); }
  };

  /* 体を振って、前へ伸びたところで飛び移る。戻り値 2:会心 1:成功 0:届かない -1:まだ */
  const swOff = (mt, T) => mod1(swAt(mt, T) - SWING + 0.5) - 0.5, swGo = (mt, T) => { const e = swOff(mt, T); return e > -0.17 && e < 0.12; }; // 前への振りの間は成功。光っている間に押せば必ず届く
  P.release = function (T) { const e = swOff(this.p.mt, T); return Math.abs(e) < 0.055 ? 2 : e > -0.2 && e < 0.16 ? 1 : -1; };
  const lateBy = (p, T) => swOff(p.mt, T) > 0 ? 1 : 0;
  const nextHang = (s, i) => { for (let k = i + 1; k < s.parts.length; k++) { const q = s.parts[k]; if (q.t === 'plat') return -1; if (q.t === 'cliff' || q.t === 'fbar' || q.t === 'pipe') return k; } return -1; };
  P.jumpOff = function (r) { // 次のつかみ所か、足場へ
    const p = this.p, k = nextHang(this, p.on); if (r === 2) this.good(12); else if (r === 1) this.ki(5); else this.miss(); this.emit('letgo', r);
    if (k >= 0) { const q = this.parts[k]; p.no = p.on; return this.leap(k, q.x0 + 0.15, q.y - HANG, 0.5, 0.75); } this.sail(6.8, 6.4, p.on, 1);
  };
  /* ---- 指がけ: 左右交互に手を送る。端では体を振って次の棚へ ---- */
  P.cliff = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.on], T = 1.15; p.mt += DT; p.ph += DT; p.grip -= (p.i ? 3 : q.thin ? 7 : 5.4) * DT; p.y += (q.y - HANG - p.y) * 16 * DT; p.gy = q.y - HANG;
    if (p.i === 0) {
      const tap = re && je ? 0 : re ? -1 : je ? 1 : 0; if (tap) { if (tap === p.side) { p.grip -= 4; this.emit('slipstep'); } else if (p.side && p.ph < 0.13) { p.grip -= 5; p.side = tap; p.ph = 0; this.emit('slipstep', 1); } else { p.side = tap; p.ph = 0; p.tx += 0.46; p.grip -= 0.8; this.emit('climb', tap); } }
      p.x += clamp((p.tx - p.x) * 15, -5, 5) * DT; p.a *= 1 - 5 * DT; if (p.x >= q.x1 - 0.3) { p.x = q.x1 - 0.3; p.i = 1; p.mt = T * 0.55; p.ph = 0; p.side = 0; this.emit('ready'); } return; // まず後ろへ振れてから、前へ
    }
    p.a = 0.6 * Math.min(1, p.ph / 0.2) * Math.sin(p.mt / T * Math.PI * 2);
    if (je && p.ph > 0.3) { // 交互押しの勢いで押した分は数えない
      const r = this.release(T); if (r < 0) { p.grip -= 6; this.emit('clank', lateBy(p, T)); } else this.jumpOff(r); }
  };
  /* ---- 飛び棒: 棒ごと前の受けへ飛ばす ---- */
  P.fbar = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.on], T = 1.0; p.mt += DT; p.grip -= 5 * DT; p.x += (q.x0 + p.i * q.gap - p.x) * 16 * DT; p.y += (q.y - HANG - p.y) * 16 * DT; p.gy = q.y - HANG; p.a = 0.62 * Math.min(1, p.mt / 0.3) * Math.sin(p.mt / T * Math.PI * 2); if (p.want > 0) { p.want -= DT; return; }
    if (je) {
      const r = this.release(T); if (r < 0) { p.grip -= 6; this.emit('clank', lateBy(p, T)); return; } if (p.i + 1 >= q.n) return this.jumpOff(r);
      if (r === 2) this.good(8); this.emit('throwbar', r); p.ni = p.i + 1; this.leap(p.on, q.x0 + p.ni * q.gap, q.y - HANG, 0.34, 0.45);
    }
  };
  /* ---- 筒すべり ---- */
  P.pipe = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.on], s = this.d[p.on], T = 1.05; p.grip -= 5.5 * DT; p.ph += DT; p.y += (pipeY(q, s.x) - HANG - p.y) * 18 * DT; p.gy = p.y;
    if (p.i === 0) { s.v += ((run ? 8.2 : 4.6) - s.v) * 1.6 * DT; s.x += s.v * DT; p.x += (s.x - p.x) * 18 * DT; p.vx = s.v; p.a = -0.25 * clamp(s.v / 8, 0, 1) + Math.sin(p.ph * 6) * 0.1; if (s.x >= q.x1) { s.x = q.x1; p.i = 1; p.mt = 0; p.av = s.v; p.vx = 0; this.emit('bump'); } return; }
    p.mt += DT; p.x += (s.x - p.x) * 18 * DT; p.a = 0.75 * Math.sin(p.mt / T * Math.PI * 2);
    if (je) { const r = this.release(T); if (r < 0) { p.grip -= 6; this.emit('clank', lateBy(p, T)); } else { if (r === 2) this.good(16); this.emit('letgo', r); this.sail(7.8, 7.4, p.on, 1); } }
  };
  /* ---- 綱登り: 左右交互。急ぎすぎると手がすべる。両方押すと足でしめて休める ---- */
  P.rope = function (run, jump, re, je) {
    const p = this.p, q = this.parts[p.on]; p.ph += DT; p.mt += DT; p.x += (q.x - p.x) * 12 * DT; const both = run && jump && p.ph > 0.2; p.held = both ? 1 : 0; p.grip = Math.min(100, p.grip + (both ? (this.c.dry ? 0 : 32) : -1.6) * DT); if (both) { p.rest = 1; p.side = 0; } // 休んだあとは、どちらの手からでもよい
    const tap = re && je ? 0 : re ? -1 : je ? 1 : 0;
    if (tap) {
      if (tap !== p.side) { const k = clamp(p.ph / 0.14, 0.25, 1), same = p.last > 0 && Math.abs(p.ph - p.last) < 0.045 && k === 1; p.last = p.ph; p.combo = same ? p.combo + 1 : 0; p.side = tap; p.ph = 0; p.ty += (0.235 + Math.min(0.045, p.combo * 0.0045)) * k * (0.62 + 0.38 * p.grip / 100) + (p.rest ? 0.22 : 0); p.eff = k; p.kick = p.rest; p.rest = 0; p.grip -= same ? 0.55 : 1.1 + (1 - k) * 3; this.emit('climb', tap); }
      else p.pend = 0.1; // 両手で休むつもりの一瞬のずれかもしれないので、少し待ってから判定する
    }
    if (p.pend > 0) { if (run && jump) p.pend = 0; else if ((p.pend -= DT) <= 0) { p.ty -= 0.16; p.grip -= 3; p.combo = 0; this.emit('slipstep'); } }
    if (p.grip <= 0) { p.grip = 26; p.ty -= 1.9; p.combo = 0; this.emit('slip', 'rope'); }
    p.ty = Math.max(q.y0, p.ty); p.y += clamp((p.ty - p.y) * 13, -8, 6) * DT; p.vy = 0; p.gy = p.y;
    if (p.y >= q.y1 - 0.04) { if (q.btn) this.toBtn(); else if (q.to) this.hopTo(q.to); else { this.sail(5, 7.4, p.on, 1); this.emit('top'); } }
  };
  /* ---- 終点の押しボタン: 押した瞬間に時計が止まる ---- */
  P.toBtn = function () { // 塔の頂上では、綱を引く連打の勢いで押してしまわないよう、ごく短い間だけ入力を受けない(残りわずかなら待たせない)
    const p = this.p; p.mode = 'btn'; p.vx = p.vy = 0; p.mt = 0; p.fx = p.x; p.i = this.parts.findIndex(q => q.t === 'goal'); p.side = p.y < this.parts[p.i].y - 0.5 ? 1 : 0; const left = this.left(); p.lock = p.side && left > 0.6 ? 0.05 : 0; if (p.side) p.buf = 0; this.emit('button');
  };
  P.btn = function (run, jump, re, je) { const p = this.p, g = this.parts[p.i]; p.mt += DT; if (!p.side) p.x += (g.x - 0.62 - p.x) * 12 * DT; p.vx = 0; if (p.mt <= p.lock) { p.buf = 0; return; } if (re || je || p.buf > 0) { p.pressed = 1; p.vx = p.side ? 2.2 : 0; this.end('clear'); } };

  /* 時間切れのあと、つかまっていた手をゆっくりゆるめる */
  P.sag = function () { const p = this.p; p.grip = 0; p.ty -= 1.1 * DT; p.y = Math.max((this.parts[p.on].y0 || 0), p.y - 1.1 * DT); p.held = 1; };
  P.worldX = function (q, s) { if (q.t === 'lift' && s.open && this.p.x > q.x + 0.9 && s.h > 0) { s.h = Math.max(0, s.h - 5 * DT); if (s.h === 0) this.ev.push({ e: 'thud', a: 0, x: q.x, y: q.y }); } };
  Y.gym = { lapAdd, soriAt, soriW, logY, pipeY, barY, swAt, swErr, swOff, swGo, SWING, CHARGE, initX, HANG, SLIP: { swing: 1, chime: 1, bamboo: 1, kite: 1, spider: 1, cliff: 1, fbar: 1, pipe: 1, log: 1, salmon: 1 }, HOLD: { rope: 1, spider: 1, cliff: 1, fbar: 1, pipe: 1, salmon: 1 } };
  if (typeof module !== 'undefined') module.exports = Y;
})(typeof window !== 'undefined' ? window : globalThis);
