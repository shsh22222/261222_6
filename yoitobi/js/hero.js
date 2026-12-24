/* ヨイトビ: 主人公。手足の「行き先」を決めると関節が追いかける */
(function (root) {
  'use strict';
  const Y = root.YOI, T3 = root.THREE, A = Y.art, { clamp } = Y.sim, { mat, lit, tmat, TX, M, Gp, sph, cap, cyl, box, torus, geo, quad } = A;
  const MASKS = [
    { id: 'kitsune', n: '狐', cost: 0 }, { id: 'neko', n: '猫', cost: 40 }, { id: 'kappa', n: '河童', cost: 90 }, { id: 'fukuro', n: '梟', cost: 150 }, { id: 'oni', n: '鬼', cost: 240 }, { id: 'hoshi', n: '星', cost: -1 }
  ];
  const HAPPI = [
    { id: 'aka', n: '朱', a: '#e23b2e', b: '#fff1d6', cost: 0 }, { id: 'ai', n: '藍', a: '#2458b8', b: '#fff1d6', cost: 30 }, { id: 'waka', n: '若竹', a: '#2f9e5b', b: '#fff6c8', cost: 60 }, { id: 'yama', n: '山吹', a: '#f2a71b', b: '#5a1a2a', cost: 100 }, { id: 'sumire', n: '菫', a: '#7a4fc4', b: '#ffe6f2', cost: 160 }, { id: 'yami', n: '宵闇', a: '#20203c', b: '#ffc247', cost: 260 }
  ];
  function maskMesh(id) {
    const g = Gp(), w = mat('#fffaf0'), r = mat('#e23b2e'), k = lit('#1b1430'), gold = mat('#ffc247');
    const face = (m, sx, sy) => { const f = M(sph(0.3, 18), m, 0, 0, 0, g); f.scale.set(0.45, sy || 1, sx || 1); return f; };
    const eyes = (m, y, z, s) => { for (const q of [-1, 1]) { const e = M(sph(0.05, 8), m, 0.125, y, q * z, g); e.scale.set(0.5, s || 0.6, 1.5); e.rotation.x = q * 0.4; } };
    const cone = (m, x, y, z, rx, h, rr) => { const c = M(geo('mc' + h + rr, () => new T3.ConeGeometry(rr, h, 8)), m, x, y, z, g); c.rotation.x = rx; return c; };
    if (id === 'kitsune') { face(w); const s = M(geo('snout', () => new T3.ConeGeometry(0.13, 0.26, 10)), w, 0.2, -0.08, 0, g); s.rotation.z = -Math.PI / 2; M(sph(0.045, 8), k, 0.33, -0.08, 0, g); for (const q of [-1, 1]) { cone(w, 0, 0.3, q * 0.18, q * 0.25, 0.3, 0.11); cone(r, 0.03, 0.29, q * 0.18, q * 0.25, 0.2, 0.07); const c = M(box(0.02, 0.025, 0.15), r, 0.13, -0.1, q * 0.2, g); c.rotation.x = q * 0.3; } eyes(r, 0.05, 0.12); M(sph(0.04, 8), r, 0.14, 0.17, 0, g); }
    else if (id === 'neko') { face(mat('#ffd9a0')); for (const q of [-1, 1]) { cone(mat('#c96a2e'), 0, 0.27, q * 0.2, q * 0.35, 0.24, 0.13); for (const y of [-0.02, -0.08]) M(box(0.015, 0.015, 0.2), k, 0.14, y - 0.03, q * 0.24, g); } eyes(k, 0.05, 0.12, 1.1); M(sph(0.045, 8), mat('#ff8fa8'), 0.16, -0.05, 0, g); }
    else if (id === 'kappa') { face(mat('#5fc06a')); const b = M(sph(0.12, 12), mat('#ffb52e'), 0.13, -0.08, 0, g); b.scale.set(1, 0.55, 1.1); const d = M(cyl(0.2, 0.2, 0.05, 16), mat('#bfeaff'), 0, 0.3, 0, g); for (let i = 0; i < 9; i++) { const c = cone(mat('#2f6b3a'), Math.cos(i * 0.7) * 0.2, 0.25, Math.sin(i * 0.7) * 0.2, 0, 0.2, 0.05); c.rotation.set(Math.sin(i * 0.7) * 2.4, 0, -Math.cos(i * 0.7) * 2.4); } d.renderOrder = 0; eyes(k, 0.08, 0.13, 1.1); }
    else if (id === 'fukuro') { face(mat('#8a6a4a')); for (const q of [-1, 1]) { const e = M(sph(0.12, 14), mat('#fff3dc'), 0.09, 0.05, q * 0.12, g); e.scale.x = 0.5; M(sph(0.055, 10), k, 0.15, 0.05, q * 0.12, g); cone(mat('#5a4230'), 0, 0.28, q * 0.2, q * 0.6, 0.24, 0.07); } const b = cone(gold, 0.17, -0.07, 0, 0, 0.14, 0.05); b.rotation.set(0, 0, Math.PI); }
    else if (id === 'oni') { face(mat('#3f7fd0')); for (const q of [-1, 1]) { cone(gold, 0.02, 0.33, q * 0.13, q * 0.15, 0.24, 0.06); const f = cone(w, 0.15, -0.12, q * 0.08, 0, 0.1, 0.03); f.rotation.x = 0; const b = M(box(0.04, 0.05, 0.16), k, 0.12, 0.14, q * 0.12, g); b.rotation.x = -q * 0.4; } eyes(gold, 0.05, 0.12, 1); const n = M(sph(0.06, 8), mat('#2a5fa8'), 0.15, -0.02, 0, g); n.scale.z = 1.4; }
    else { face(gold); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 1.5708, c = M(geo('mc0.30.12', () => new T3.ConeGeometry(0.12, 0.3, 8)), gold, 0, Math.sin(a) * 0.32, Math.cos(a) * 0.32, g); c.rotation.x = -(a - 1.5708) + 0; } eyes(k, 0.04, 0.12, 1); A.glow('#ffd36a', 1.5, 0.45, 0, 0, 0, g); }
    return g;
  }
  const V = (x, y, z) => new T3.Vector3(x, y, z), UP = V(0, 1, 0), dir = V(0, 0, 0), qt = new T3.Quaternion();
  function bone(m, a, b, len) { dir.subVectors(b, a); const l = dir.length() || 0.001; m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.copy(qt.setFromUnitVectors(UP, dir.multiplyScalar(1 / l))); m.scale.y = l / len; }

  class Hero {
    constructor(look, ghost) {
      const g = this.root = Gp(), h = HAPPI.find(q => q.id === look.happi) || HAPPI[0]; this.ghost = ghost; this.phase = 0; this.seq = 0; this.spin = 0; this.flap = 0;
      const gm = ghost && new T3.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: 0.3, depthWrite: false }); const m = x => gm || x;
      const skin = m(mat('#f6c79a')), coat = m(tmat(TX.happi(h.a, h.b))), solid = m(mat(h.a)), trim = m(mat(h.b)), leg = m(mat('#fbf6ec')), sole = m(mat('#2a2342')), hair = m(mat('#2b1c2e'));
      this.body = Gp(g); this.chest = Gp(this.body); const t = M(geo('torso', () => new T3.CylinderGeometry(0.19, 0.27, 0.56, 14)), coat, 0, 0.28, 0, this.chest); t.scale.z = 1.12; const sh = M(cap(0.13, 0.3), solid, 0, 0.5, 0, this.chest); sh.rotation.x = Math.PI / 2; const b = M(cyl(0.245, 0.255, 0.09, 14), trim, 0, 0.12, 0, this.chest); b.scale.z = 1.12; const col = M(box(0.05, 0.44, 0.1), trim, 0.215, 0.32, 0, this.chest); col.rotation.z = 0.12;
      if (!ghost) { const cr = M(quad(0.3, 0.3), tmat(TX.crest(h.a, h.b), { transparent: true }), -0.235, 0.36, 0, this.chest); cr.rotation.set(0, -Math.PI / 2, 0); cr.rotation.order = 'YXZ'; }
      this.tail = Gp(this.chest); this.tail.position.set(-0.16, 0.05, 0); const tl = M(box(0.05, 0.3, 0.46), coat, -0.04, -0.14, 0, this.tail); tl.rotation.z = -0.15;
      this.head = Gp(this.body); const hd = M(sph(0.31, 22), skin, 0, 0.26, 0, this.head); hd.scale.set(0.97, 1, 0.97); const hr = M(geo('hair', () => new T3.SphereGeometry(0.335, 20, 14, 0, 7, 0, 1.75)), hair, -0.045, 0.28, 0, this.head); hr.rotation.z = 0.42; const kn = M(sph(0.12, 12), hair, -0.2, 0.62, 0, this.head); kn.scale.y = 1.25; const kt = M(torus(0.075, 0.035), trim, -0.17, 0.53, 0, this.head); kt.rotation.set(1.3, 0.4, 0);
      const band = M(torus(0.318, 0.045), trim, 0, 0.36, 0, this.head); band.rotation.set(Math.PI / 2, 0.12, 0); this.knot = Gp(this.head); this.knot.position.set(-0.31, 0.34, 0); for (const s of [-1, 1]) { const r = M(box(0.34, 0.07, 0.03), trim, -0.17, 0, s * 0.05, this.knot); r.rotation.set(0, s * 0.25, s * 0.12); }
      if (!ghost) { const eye = lit('#2b1c2e'); this.eyes = [-1, 1].map(s => { const e = M(sph(0.045, 10), eye, 0.285, 0.23, s * 0.115, this.head); e.scale.set(0.5, 1.35, 1); return e; }); for (const s of [-1, 1]) { const c = M(sph(0.05, 8), mat('#ff9a8a'), 0.262, 0.14, s * 0.18, this.head); c.scale.set(0.35, 0.6, 1); const bw = M(box(0.03, 0.025, 0.1), eye, 0.29, 0.325, s * 0.115, this.head); bw.rotation.x = -s * 0.18; } this.mouth = M(sph(0.045, 8), mat('#a8322e'), 0.29, 0.1, 0, this.head); this.mouth.scale.set(0.4, 0.5, 1.2); const mk = maskMesh(look.mask || 'kitsune'); mk.position.set(0.02, 0.42, 0.27); mk.rotation.set(-0.5, -1.15, 0.05); mk.scale.setScalar(0.78); this.head.add(mk); }
      this.limb = []; for (const s of [-1, 1]) { this.limb.push({ arm: 1, s, r: V(0, 0.5, s * 0.235), len: 0.31, a: M(cap(0.085, 0.2), solid, 0, 0, 0, this.chest), b: M(cap(0.062, 0.2), skin, 0, 0, 0, this.chest), e: M(sph(0.085, 10), skin, 0, 0, 0, this.chest), t: V(0.2, 0.2, s * 0.3), bend: -1 }); this.limb.push({ arm: 0, s, r: V(0, 0.02, s * 0.115), len: 0.36, a: M(cap(0.1, 0.22), leg, 0, 0, 0, this.body), b: M(cap(0.075, 0.24), leg, 0, 0, 0, this.body), e: M(geo('foot', () => { const q = new T3.CapsuleGeometry(0.075, 0.13, 4, 8); q.rotateZ(Math.PI / 2); q.translate(0.05, 0, 0); return q; }), sole, 0, 0, 0, this.body), t: V(0, -0.6, s * 0.115), bend: 1 }); }
      this.pose = { hip: 0.74, lean: 0, head: 0, T: [V(0.2, 0.2, -0.3), V(0, -0.68, -0.12), V(0.2, 0.2, 0.3), V(0, -0.68, 0.12)] }; this.cur = { hip: 0.74, lean: 0, head: 0 }; this.k = V(0, 0, 0);
      g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    }
    /* mode・速さ・位相から手足の行き先を決める。腕は胸、脚は腰からの相対位置 */
    set(s, dt, t) {
      const P = this.pose, [aL, lL, aR, lR] = P.T; let k = 18, hip = 0.74, lean = 0, head = 0, rot = 0; const S = Math.sin, Cc = Math.cos, m = s.mode; const v = s.vx || 0;
      const legs = (x1, y1, x2, y2) => { lL.set(x1, y1, -0.12); lR.set(x2, y2, 0.12); }, arms = (x1, y1, x2, y2, z) => { aL.set(x1, y1, -(z || 0.3)); aR.set(x2, y2, z || 0.3); };
      if (s.win) { const j = Math.abs(S(t * 6)); hip = 0.74 + j * 0.25; arms(0.05, 1.08, 0.05, 1.08, 0.34 + 0.06 * S(t * 12)); legs(-0.05 - j * 0.1, -0.68 + j * 0.12, 0.08, -0.68 + j * 0.16); lean = -0.08; head = -0.15; }
      else if (s.out) { this.spin += dt * 5; arms(S(t * 21) * 0.4, 0.7, Cc(t * 19) * 0.4, 0.8, 0.45); legs(S(t * 17) * 0.3, -0.5, Cc(t * 15) * 0.3, -0.55); lean = -0.5; k = 26; }
      else if (m === 'ground' || m === 'climbend') {
        const sp = Math.abs(v); this.phase += dt * (3 + sp * 1.55); const p = this.phase, r = clamp(sp / 8.6, 0, 1.15);
        if (sp > 0.5) { const st = 0.2 + r * 0.3; const f = a => [S(a) * st, -0.7 + Math.max(0, Cc(a)) * (0.12 + 0.24 * r)]; const [x1, y1] = f(p), [x2, y2] = f(p + Math.PI); legs(x1, y1, x2, y2); arms(-S(p) * 0.34 * r + 0.08, 0.2 + S(p) * -0.1 * r, S(p) * 0.34 * r + 0.08, 0.2 + S(p) * 0.1 * r, 0.27); hip = 0.72 + Math.abs(Cc(p)) * 0.06 * r; lean = 0.08 + 0.24 * r; head = -0.18 * r; k = 34; if (s.brake) { lean = -0.22; legs(0.34, -0.62, 0.1, -0.7); arms(0.3, 0.55, 0.3, 0.6, 0.4); } }
        else { arms(0.12 + S(t * 3) * 0.02, 0.06, 0.12 - S(t * 3) * 0.02, 0.06, 0.32); legs(-0.05, -0.7, 0.1, -0.7); hip = 0.715 + S(t * 3) * 0.012; lean = 0.05; }
        if (this.squash > 0) { hip -= this.squash * 0.22; lean += this.squash * 0.25; }
      } else if (m === 'air') { const u = clamp((s.vy || 0) / 10, -1, 1); if (s.fly > 0) { this.spin -= dt * 11 * (s.fly > 0.5 ? 1 : 0.6); } if (u > 0) { arms(0.24, 0.62, -0.1, 0.75, 0.32); legs(0.34, -0.42, -0.34, -0.58); lean = 0.22; } else { arms(0.12, 0.72 + S(t * 24) * 0.06, 0.02, 0.76 - S(t * 24) * 0.06, 0.5); legs(0.28, -0.58, -0.06, -0.62); lean = 0.08; } head = -0.1; if (s.stun > 0) { arms(0.4, 0.8, 0.4, 0.7, 0.5); legs(0.5, -0.4, 0.4, -0.5); lean = -0.6; } }
      else if (m === 'swing' || m === 'kite') { arms(0, 1.06, 0, 1.06, 0.2); const l = clamp((s.vx || 0) * 0.05, -0.45, 0.45); rot = m === 'swing' ? (s.a || 0) * 0.85 : 0.18 + (s.vy || 0) * 0.03; legs(-l * 0.7 + 0.08, -0.66, -l * 0.7 - 0.05 + (s.run ? 0.16 : 0), -0.62); if (m === 'kite') legs(-0.28 + S(t * 6) * 0.05, -0.62, -0.38 - S(t * 6) * 0.05, -0.55); hip = 0.84; k = 26; }
      else if (m === 'chime') { const o = s.i % 2 ? 1 : -1, q = s.mt < 1 ? s.mt : 1; const w = S((s.ph || 0) * 9) * 0.26; aL.set(o < 0 ? 0.02 : 0.42 * q + 0.1, o < 0 ? 1.06 : 0.75 + 0.2 * q, -0.1); aR.set(o > 0 ? 0.02 : 0.42 * q + 0.1, o > 0 ? 1.06 : 0.75 + 0.2 * q, 0.1); legs(w * 0.8 - 0.1, -0.64, w * 0.8 + 0.1, -0.58); rot = w * 0.6; hip = 0.84; k = 26; }
      else if (m === 'bamboo') { const o = s.side || 1; hip = 0.72; arms(0.24, o < 0 ? 0.95 : 0.55, 0.24, o > 0 ? 0.95 : 0.55, 0.07); legs(0.24, o > 0 ? -0.2 : -0.5, 0.24, o > 0 ? -0.5 : -0.2); lean = -0.05; if (s.hold) { arms(0.2, 0.62, 0.2, 0.7, 0.05); legs(0.2, -0.3, 0.2, -0.36); lean = 0.22; head = 0.2; } }
      else if (m === 'ride') { this.phase += dt * (4 + v * 1.4); const p = this.phase; rot = -(s.a || 0) * 0.9; legs(S(p) * 0.2, -0.68 + Math.max(0, Cc(p)) * 0.16, -S(p) * 0.2, -0.68 + Math.max(0, -Cc(p)) * 0.16); arms(0.05, 0.45 + S(t * 9) * 0.1 + (s.a || 0) * 0.3, 0.05, 0.45 - S(t * 9) * 0.1 - (s.a || 0) * 0.3, 0.62); hip = 0.72; }
      else if (m === 'slide') { rot = s.a || 0; hip = 0.42; legs(0.5, -0.3, 0.42, -0.24); arms(0.1, 0.95, 0.0, 1.0, 0.4); lean = -0.35; }
      else if (m === 'climb') { const u = clamp(s.mt || 0, 0, 1); arms(0.32, 0.75 - u * 0.75, 0.32, 0.75 - u * 0.75, 0.2); legs(0.1 + u * 0.2, -0.5, -0.1, -0.62); lean = 0.3; hip = 0.7; }
      else if (m === 'mortar') { hip = 0.46 + S(t * 40) * 0.012; arms(-0.3, 0.12, -0.3, 0.12, 0.34); legs(0.1, -0.42, -0.1, -0.42); lean = 0.3; head = -0.35; }
      else if (m === 'bitten') { arms(S(t * 30) * 0.3 + 0.2, 0.25, Cc(t * 28) * 0.3 + 0.2, 0.25, 0.4); legs(S(t * 24) * 0.3, -0.6, Cc(t * 24) * 0.3, -0.6); hip = 0.85; lean = 0.1; }
      this.squash = Math.max(0, (this.squash || 0) - dt * 5);
      if (!(m === 'air' && s.fly > 0) && !s.out) this.spin *= Math.max(0, 1 - dt * 16), this.spin = Math.abs(this.spin) > 7 ? this.spin % (Math.PI * 2) : this.spin;
      const c = this.cur, f = 1 - Math.exp(-k * dt); c.hip += (hip - c.hip) * f; c.lean += (lean - c.lean) * f; c.head += (head - c.head) * f; this.rot = (this.rot || 0) + (rot - (this.rot || 0)) * f;
      const hang = m === 'swing' || m === 'kite' || m === 'chime', piv = hang ? 1.88 : m === 'air' ? 0.95 : 0;
      this.root.position.set(s.x, s.y, s.z || 0); this.body.rotation.z = -c.lean * 0.35 + 0; const a = this.rot + this.spin; this.body.position.set(0, c.hip, 0); if (a) { const dy = c.hip - piv; this.body.position.set(-Math.sin(a) * dy, piv + Math.cos(a) * dy, 0); } this.body.rotation.z = a - c.lean * 0.4;
      this.chest.rotation.z = -c.lean * 0.6; this.head.position.set(Math.sin(c.lean * 0.6) * 0.56, 0.56, 0); this.head.rotation.z = -c.head - c.lean * 0.3; this.flap += dt * (4 + Math.abs(v) * 2.2); this.tail.rotation.z = -clamp(Math.abs(v) * 0.07, 0, 0.7) + S(this.flap) * 0.09; this.knot.rotation.z = -0.5 + clamp(Math.abs(v) * 0.08 + (s.vy || 0) * -0.05, -0.3, 1) + S(this.flap * 1.3) * 0.12;
      if (this.eyes) { const bl = (t % 3.4) < 0.12 || s.stun > 0; for (const e of this.eyes) e.scale.y = bl ? 0.2 : 1.35; const o = s.out || m === 'bitten' || s.win ? 1.6 : m === 'air' ? 1 : 0.5; this.mouth.scale.y = o; }
      this.limb.forEach((l, i) => { l.t.lerp(P.T[i], f); this.ik(l); });
    }
    ik(l) { const R = l.r, d = dir.subVectors(l.t, R); let L = d.length(); const mx = l.len * 2 - 0.004; if (L > mx) { d.multiplyScalar(mx / L); L = mx; } const E = this.k.addVectors(R, d); const h = Math.sqrt(Math.max(0, l.len * l.len - L * L / 4)), nx = -d.y / (L || 1), ny = d.x / (L || 1); const K = V(R.x + d.x / 2 + nx * h * l.bend, R.y + d.y / 2 + ny * h * l.bend, (R.z + E.z) / 2 + (l.arm ? l.s * 0.05 : 0)); const e = E.clone(); bone(l.a, R, K, l.arm ? 0.37 : 0.42); bone(l.b, K, e, l.arm ? 0.324 : 0.39); l.e.position.copy(e); if (!l.arm) { l.e.position.y -= 0.0; l.e.rotation.z = clamp((e.y - R.y + 0.62) * -1.2, -0.9, 0.3); } }
    land(v) { this.squash = clamp(v / 14, 0.2, 1); }
  }
  Y.hero = { Hero, MASKS, HAPPI, maskMesh };
})(window);
