/* 指の認識(DOMなし)。片側は触れた所が中心になるスティック、反対側はいちばん近いボタン。
   out: steer(x, z) -1〜1 / press(kind) / release(kind) / base(x, y, on) スティックの中心の表示 / knob(dx, dy)
   btns(): [{kind, x, y, r}] 画面上のボタンの中心と半径(px) */
(function (root) {
  'use strict';
  const R = 46, DEAD = 0.16, clamp = (v, a, b) => (v < a ? a : v > b ? b : v); // R=倒しきるまでの長さ(px)
  class Pad {
    constructor(o) { Object.assign(this, { hand: 'R', width: 390, height: 844, scale: 1, btns: () => [] }, o); this.stick = null; this.keys = new Map(); }
    onStick(x) { const k = this.width > this.height ? 0.42 : 0.47; return this.hand === 'L' ? x > this.width * (1 - k) : x < this.width * k; }
    /* いちばん近いボタン。ボタンの外でも、近くなら拾う */
    nearest(x, y) { let b = null, m = 1e9; for (const q of this.btns()) { const d = Math.hypot(x - q.x, y - q.y) - q.r; if (d < m) { m = d; b = q; } } return b && m < 70 * this.scale ? b.kind : null; }
    down(id, x, y) {
      if (this.onStick(x)) { if (this.stick) return; this.stick = { id, x0: x, y0: y }; this.out.base(x, y, true); this.out.steer(0, 0); return; }
      const k = this.nearest(x, y); this.keys.set(id, k); if (k) this.out.press(k);
    }
    move(id, x, y) {
      const s = this.stick;
      if (s && s.id === id) {
        const L = R * this.scale; let dx = x - s.x0, dy = y - s.y0, d = Math.hypot(dx, dy);
        if (d > L * 1.05) { const k = (d - L * 1.05) / d; s.x0 += dx * k; s.y0 += dy * k; dx = x - s.x0; dy = y - s.y0; d = L * 1.05; this.out.base(s.x0, s.y0, true); } // 指についてくるので、切り返しが遅れない
        const m = clamp((d / L - DEAD) / (1 - DEAD), 0, 1), v = d > 0 ? Math.min(1, m * 1.15) / d : 0; this.out.steer(dx * v, dy * v); this.out.knob(dx, dy); return;
      }
      if (!this.keys.has(id)) return; const k = this.nearest(x, y), o = this.keys.get(id); if (k && k !== o && o !== 'special') { this.keys.set(id, k); if (o) this.out.release(o, true); this.out.press(k); } // すべらせて打ち分けを変える
    }
    up(id) {
      if (this.stick && this.stick.id === id) { this.stick = null; this.out.steer(0, 0); this.out.base(0, 0, false); return; }
      const k = this.keys.get(id); this.keys.delete(id); if (k) this.out.release(k);
    }
    reset() { this.stick = null; this.keys.clear(); this.out.steer(0, 0); this.out.base(0, 0, false); }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = Pad; else (root.MOFU = root.MOFU || {}).Pad = Pad;
})(typeof window !== 'undefined' ? window : globalThis);
