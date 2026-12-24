/* もふもふオープン: コートの上に出す「学びの印」。足あと・すき間・点線の軌道・文字札・小道具 */
(function (root) {
  'use strict';
  const M = root.MOFU, T3 = root.THREE, TAU = Math.PI * 2, { tex, canvas, solid, SPH, CYL } = M.models;
  const mat = (color, op, o) => new T3.MeshBasicMaterial(Object.assign({ color, transparent: true, opacity: op, depthWrite: false }, o));
  /* 立ち位置: 足あと2つと点線の輪 */
  let spotT; function spot(color) {
    if (!spotT) {
      const c = canvas(256, 256), g = c.getContext('2d'); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 13; g.lineCap = 'round'; g.setLineDash([30, 27]); g.beginPath(); g.arc(0, 0, 112, 0, TAU); g.stroke();
      const e = (x, y, a, b, r) => { g.beginPath(); g.ellipse(x, y, a, b, r || 0, 0, TAU); g.fill(); };
      for (const s of [-1, 1]) { e(s * 36, 16, 25, 38, s * 0.12); for (const k of [-1, 0, 1]) e(s * 36 + k * 19, -34 - (k ? 0 : 7), 8.5, 11); } spotT = tex(c);
    }
    const m = new T3.Mesh(new T3.PlaneGeometry(1.5, 1.5), mat(color || '#ffffff', 0.95, { map: spotT })); m.rotation.x = -Math.PI / 2; m.position.y = 0.036; m.renderOrder = 2; return m;
  }
  /* ペアの間のすき間。しま模様の帯 */
  let stripeT; function gap() {
    if (!stripeT) { const c = canvas(64, 64), g = c.getContext('2d'); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 20; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 64 - 80, 80); g.lineTo(i * 64 + 16, -16); g.stroke(); } stripeT = tex(c); stripeT.wrapS = stripeT.wrapT = T3.RepeatWrapping; }
    const geo = new T3.BufferGeometry(); geo.setAttribute('position', new T3.Float32BufferAttribute(new Float32Array(12), 3)); geo.setAttribute('uv', new T3.Float32BufferAttribute(new Float32Array(8), 2)); geo.setIndex([0, 1, 2, 2, 1, 3]);
    const m = new T3.Mesh(geo, mat('#ff5d8a', 0.6, { map: stripeT, side: T3.DoubleSide })); m.position.y = 0.032; m.renderOrder = 1; m.frustumCulled = false;
    m.put = (x0, x1, z0, z1) => { const p = geo.attributes.position, u = geo.attributes.uv; [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(([x, z], i) => { p.setXYZ(i, x, 0, z); u.setXY(i, x / 0.7, z / 0.7); }); p.needsUpdate = u.needsUpdate = true; };
    return m;
  }
  /* 点線の軌道 */
  class Path {
    constructor(scene, n) { this.n = n; this.m = new T3.InstancedMesh(new T3.SphereGeometry(1, 8, 6), new T3.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }), n); this.m.frustumCulled = false; this.m.renderOrder = 3; this.m.setColorAt(0, new T3.Color('#fff')); scene.add(this.m); this.a = new T3.Matrix4(); this.c = new T3.Color(); this.set([]); }
    set(pts, color) { for (let i = 0; i < this.n; i++) { const p = pts[i], s = p ? 0.055 : 0; this.a.makeScale(s, s, s); if (p) this.a.setPosition(p[0], p[1], p[2]); this.m.setMatrixAt(i, this.a); this.m.setColorAt(i, this.c.set(color || '#ffffff')); } this.m.instanceMatrix.needsUpdate = this.m.instanceColor.needsUpdate = true; }
  }
  /* 着地の跡: 黄色い丸と黒いふち */
  function mark() { const c = canvas(64, 64), g = c.getContext('2d'); g.fillStyle = '#3a2430'; g.beginPath(); g.arc(32, 32, 31, 0, TAU); g.fill(); g.fillStyle = '#f6ff4d'; g.beginPath(); g.arc(32, 32, 24, 0, TAU); g.fill(); const m = new T3.Mesh(new T3.PlaneGeometry(1, 1), mat('#ffffff', 1, { map: tex(c) })); m.rotation.x = -Math.PI / 2; m.position.y = 0.05; m.renderOrder = 4; return m; }
  /* 線を光らせる板 */
  function bar(w, d, color) { const m = new T3.Mesh(new T3.PlaneGeometry(w, d), mat(color || '#ffe14a', 0.9)); m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.renderOrder = 1; return m; }
  function prop(kind) {
    if (kind === 'paddle') return M.models.paddle('std');
    const g = new T3.Group(); g.add(solid(SPH, '#ff5d8a', { s: [0.3, 0.24, 0.3] }), solid(CYL, '#d6336c', { p: [0, 0, 0.16], s: [0.24, 0.04, 0.3] })); return g;
  }
  M.guide = { spot, gap, Path, mark, bar, prop };
})(window);
