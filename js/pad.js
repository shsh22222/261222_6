/* 操作の認識(DOMなし)。
   phase() : 'hit'(自分の打球を待つ) / 'move'(自分の球ではない間。自分で動く操作のときだけ) / 'serve'
   out: shot(kind, aim, onset, redo) / hold() 押しはじめ / drag(dx, dy) / stop() 離した / slowTap() / touch(onset|0)
   時刻は ev.timeStamp (ms)、座標は CSS px */
(function (root) {
  'use strict';
  const K = { TAP: 14, TAP_MS: 350, SHOT: 22, SPEED: 250, SPEED_HELD: 400, HELD_MS: 350, REST: 100, REST_MS: 60, SEG_MS: 140, REFINE: 100, WINDUP: 44, WINDUP_MS: 180, UNSURE: 44, DEAD: 8, FULL: 42, DRAG: 10, STEP: 24, STEP_V: 450, STEP_MS: 220, LATCH: 100 };
  const DEG = 180 / Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  class Pad {
    constructor(o) { Object.assign(this, { hand: 'R', bias: 0, width: 390 }, o); this.p = new Map(); this.owner = null; this.foeHit = -1e9; }
    /* 相手が打った瞬間に呼ぶ。指を置いたままでも、いったん止めれば打球に使える */
    phaseChanged(t) { this.foeHit = t; for (const g of this.p.values()) { g.ph = 'latch'; } }
    down(id, x, y, t) { const g = { id, x0: x, y0: y, t0: t, ph: this.phase(), pts: [{ x, y, t }], seg: { x, y, t }, fired: 0, dir: 0, mv: false }; this.p.set(id, g); if (g.ph === 'move') { this.owner = id; this.out.hold(); } else this.out.touch(t); }
    move(id, x, y, t) {
      const g = this.p.get(id); if (!g || (this.owner !== null && this.owner !== id)) return;
      const l = g.pts[g.pts.length - 1], dt = t - l.t; if (dt <= 0) { l.x = x; l.y = y; } else { g.pts.push({ x, y, t }); if (g.pts.length > 12) g.pts.shift(); }
      const v = dt > 0 ? (Math.hypot(x - l.x, y - l.y) / dt) * 1000 : 999, cx = l.x - g.seg.x, cy = l.y - g.seg.y, back = (x - l.x) * cx + (y - l.y) * cy < 0;
      if (g.ph === 'move') { const dx = x - g.x0, dy = y - g.y0; if (g.mv || Math.hypot(dx, dy) >= K.DRAG) { g.mv = true; this.owner = id; this.out.drag(dx, dy); } return; }
      if (g.ph === 'latch') { // 移動の続きは打球にしない。60ms止めるか、離せば打てる
        if (v >= K.REST) g.still = 0; else if (!g.still) g.still = l.t;
        if (g.still && t - g.still >= K.REST_MS) { g.ph = 'hit'; g.held = true; g.seg = { x, y, t }; g.fired = 0; this.out.touch(t); } return; }
      // 止まった・折り返した所を、払いはじめとみなす
      if (v < K.REST) { if (!g.fired || t - g.fired > 120) { g.seg = { x, y, t }; g.fired = 0; } }
      else if (back) {
        const len = Math.hypot(cx, cy);
        g.wind = g.fired && len < K.WINDUP && t - g.fired < K.WINDUP_MS; // 短く引いてすぐ逆へ = 振りかぶり
        g.seg = { x: l.x, y: l.y, t: l.t }; g.fired = 0;
      } else if (!g.fired && l.t - g.seg.t > K.SEG_MS) g.seg = g.pts.find(p => t - p.t <= K.SEG_MS) || l;
      const dx = x - g.seg.x, dy = y - g.seg.y, d = Math.hypot(dx, dy), el = Math.max(8, t - g.seg.t);
      const dir = Math.atan2(dx, -dy);
      if (g.shot && !g.fired && !g.wind && Math.cos(dir - g.dir) < -0.5) return; // 払った指を元へ戻す動き。離すまで打球にしない
      if (!g.fired) { if (d < K.SHOT || (d / el) * 1000 < (t - g.t0 > K.HELD_MS ? K.SPEED_HELD : K.SPEED)) return; }
      else if (t - g.fired > K.REFINE) return;
      const s = this.classify(dx, dy, d); if (!s) return;
      const redo = !!g.wind; this.owner = id; g.dir = dir; if (!g.fired) g.fired = t; g.shot = true;
      this.out.shot(s.kind, s.aim, g.seg.t, redo); g.wind = false;
    }
    classify(dx, dy, d, force) {
      const a = Math.atan2(dx, -dy) * DEG - this.bias, A = Math.abs(a); // 0=まっすぐ上, ±180=まっすぐ下
      if (A > 80 && A < 115 && d < K.UNSURE && !force) return null; // 真横は、もう少し動くまで決めない
      const lob = A >= 97.5, off = lob ? 180 - A : A, aim = Math.sign(a) * clamp((off - K.DEAD) / (K.FULL - K.DEAD), 0, 1);
      return { kind: lob ? 'lob' : 'drive', aim: aim || 0 };
    }
    up(id, x, y, t, cancel) {
      const g = this.p.get(id); if (!g) return; this.p.delete(id); if (this.owner === id) this.owner = null; if (cancel && g.ph === 'move') this.out.stop();
      if (!cancel) {
        const dx = x - g.x0, dy = y - g.y0, d = Math.hypot(dx, dy), ms = t - g.t0;
        if (g.ph === 'move') { this.out.stop(); }
        else if (!g.shot && g.ph !== 'latch' && !g.held) {
          if (d < K.TAP) { if (ms <= K.TAP_MS) this.out.shot('dink', this.tapAim(g.x0), g.t0, false); else this.out.slowTap(); }
          else if (ms <= K.TAP_MS + 100) { const s = this.classify(dx, dy, d, true); this.out.shot(s.kind, s.aim, g.t0, false); } // ゆっくり短い払いも、払いとして拾う
        }
      }
      if (![...this.p.values()].some(q => q.ph !== 'move')) this.out.touch(0);
    }
    /* タップの左右。親指が楽に届く範囲の中心を0とする */
    tapAim(x) { const c = { R: 0.62, L: 0.38, B: 0.5 }[this.hand], a = (x / this.width - c) / 0.24; return clamp(Math.abs(a) < 0.15 ? 0 : a, -1, 1); }
  }
  Pad.K = K; if (typeof module !== 'undefined') module.exports = Pad; else (root.MOFU = root.MOFU || {}).Pad = Pad;
})(typeof window !== 'undefined' ? window : globalThis);
