/* カゲトビ: 選手。手足の「行き先」を決めると関節が追いかける。体は静かに、布だけがよく動く */
(function (root) {
  'use strict';
  const Y = root.YOI, T3 = root.THREE, A = Y.art, { clamp } = Y.sim, { mat, lit, tmat, TX, M, Gp, sph, cap, cyl, box, torus, geo, quad } = A;
  /* 着がえ。マフラーとウェア */
  const SCARF = [
    { id: 'kaki', n: '柿', a: '#f2622b', b: '#f2622b', cost: 0 }, { id: 'ichi', n: '市松', a: '#f2622b', b: '#fff3dc', p: 'ichi', cost: 40 }, { id: 'yama', n: '山吹', a: '#f5b52a', b: '#f5b52a', cost: 70 },
    { id: 'uroko', n: '鱗', a: '#f0506a', b: '#ffe9d8', p: 'uroko', cost: 120 }, { id: 'yuki', n: '雪', a: '#ffffff', b: '#f2622b', p: 'suji', cost: 190 }, { id: 'kin', n: '覇者', a: '#ffcf4a', b: '#17203a', p: 'uroko', cost: -1, how: '五番勝負の総合優勝か、本戦の完全制覇で手に入ります' },
    { id: 'nami', n: '夏の波', a: '#17a8c0', b: '#ffffff', p: 'uroko', cost: -1, how: '夏の大会の完全制覇で手に入ります' }, { id: 'momiji', n: '紅葉', a: '#d8381f', b: '#ffb52a', p: 'ichi', cost: -1, how: '秋の大会の完全制覇で手に入ります' }, { id: 'tsurara', n: 'つらら', a: '#dff4ff', b: '#4a86d0', p: 'suji', cost: -1, how: '冬の大会の完全制覇で手に入ります' },
    { id: 'inazuma', n: '稲妻', a: '#ffe23c', b: '#d81f4a', p: 'uroko', cost: -1, how: '本戦のハードで、どれかひとつの大会を完全制覇すると手に入ります' },
    { id: 'oboro', n: 'おぼろ', a: '#b9c6ff', b: '#1b2654', p: 'suji', cost: -1, ura: 1, how: '裏本戦「おぼろ夜」を突破すると手に入ります' }, { id: 'ama', n: '天', a: '#7fd4ff', b: '#ffffff', p: 'uroko', cost: -1, ura: 1, how: '「天の綱」で100m登ると手に入ります' }
  ];
  const SUIT = [
    { id: 'ai', n: '藍と紙', a: '#3b45b0', b: '#f7f5ea', cost: 0 }, { id: 'matcha', n: '抹茶', a: '#4f7a3a', b: '#f0ecc8', cost: 40 }, { id: 'nezu', n: '鼠', a: '#5a6478', b: '#d8dde6', cost: 80 },
    { id: 'sakura', n: '桜', a: '#d9638f', b: '#fff0f2', cost: 130 }, { id: 'sora', n: '空', a: '#2c8fd0', b: '#fff6d8', cost: 200 }, { id: 'yoru', n: '夜', a: '#17203a', b: '#3b45b0', cost: 280 },
    { id: 'shiki', n: '四季', a: '#e8edf5', b: '#f2622b', cost: -1, how: '春夏秋冬、四つの大会すべての完全制覇で手に入ります' },
    { id: 'shikkoku', n: '漆黒', a: '#101014', b: '#d81f4a', cost: -1, how: '本戦のハードで、四つの大会すべてを完全制覇すると手に入ります' },
    { id: 'kare', n: '枯野', a: '#8a4530', b: '#f4d09a', cost: -1, ura: 1, how: '裏本戦「枯れ手」を突破すると手に入ります' }, { id: 'kage', n: '影', a: '#0c1024', b: '#ffcf4a', cost: -1, ura: 1, how: '裏本戦「影の道」を突破すると手に入ります' }
  ];
  const V = (x, y, z) => new T3.Vector3(x, y, z), UP = V(0, 1, 0), dir = V(0, 0, 0), qt = new T3.Quaternion(), S = Math.sin, C = Math.cos, PI = Math.PI, mix = (a, b, u) => a + (b - a) * u, tK = V(0, 0, 0), tE = V(0, 0, 0), wp = V(0, 0, 0), wq = V(0, 0, 0);
  function bone(m, a, b, len) { dir.subVectors(b, a); const l = dir.length() || 0.001; m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.copy(qt.setFromUnitVectors(UP, dir.multiplyScalar(1 / l))); m.scale.y = l / len; }
  const foot = (o, hip, lean, X, h, z) => { const q = lean * 0.4, y = h + 0.075 - hip; o.set(X * C(q) - y * S(q), X * S(q) + y * C(q), z); };
  const hand = (o, hip, lean, X, h, z) => { const y = h - hip; o.set(X * C(lean) - y * S(lean), X * S(lean) + y * C(lean), z); };

  /* マフラー: 6節の鎖。根元は首に固定、先は風と重さで動く */
  const N = 6;
  class Scarf {
    constructor(m, p, seg, w) { this.seg = seg; this.w = w; this.p = null; this.v = Array.from({ length: N + 1 }, () => V(0, 0, 0)); const g = this.g = new T3.BufferGeometry(), n = (N + 1) * 2; this.a = new Float32Array(n * 3); const uv = [], ix = []; for (let i = 0; i <= N; i++) { uv.push(i / N, 0, i / N, 1); if (i < N) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } g.setAttribute('position', new T3.BufferAttribute(this.a, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); g.setIndex(ix); this.m = M(g, m, 0, 0, 0, p); this.m.frustumCulled = false; }
    step(A0, dt, t, bx, by, floor, still) {
      if (!this.p || this.p[0].distanceTo(A0) > 2.5) { this.p = Array.from({ length: N + 1 }, (_, i) => V(A0.x - 0.1 * i, A0.y - this.seg * i * 0.9, A0.z)); this.v.forEach(v => v.set(0, 0, 0)); }
      const n = 2, h = Math.min(dt, 0.05) / n || 1e-4, e = Math.exp(-4.5 * h), sx = this.p[0].x, sy = this.p[0].y, sz = this.p[0].z;
      for (let q = 1; q <= n; q++) {
        const r = this.p[0]; r.set(sx + (A0.x - sx) * q / n, sy + (A0.y - sy) * q / n, sz + (A0.z - sz) * q / n);
        for (let i = 1; i <= N; i++) {
          const P = this.p[i], v = this.v[i], B = this.p[i - 1], w = (still ? 0 : 1) * Math.min(v.length(), 12), ox = P.x, oy = P.y, oz = P.z;
          v.y += (-9 + w * 1.1 * S(t * 11 - i * 1.2)) * h; v.z += w * 0.8 * C(t * 7.3 - i * 0.9) * h; v.multiplyScalar(e); P.addScaledVector(v, h);
          const dx = P.x - bx, dy = P.y - by, dz = P.z - A0.z, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3; if (L < 0.3) { const k = 0.3 / L; P.set(bx + dx * k, by + dy * k, A0.z + dz * k); } // 胴を突きぬけない
          if (P.y < floor + 0.03) P.y = floor + 0.03; const ex = P.x - B.x, ey = P.y - B.y, ez = P.z - B.z, l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-3, k = this.seg / l; P.set(B.x + ex * k, B.y + ey * k, B.z + ez * k); v.set(clamp((P.x - ox) / h, -25, 25), clamp((P.y - oy) / h, -25, 25), clamp((P.z - oz) / h, -25, 25));
        }
      }
      for (let i = 0; i <= N; i++) { const P = this.p[i], w = this.w * (0.62 + 0.5 * i / N), tw = S(t * 5 - i * 0.7) * 0.35, k = i * 6; this.a[k] = P.x; this.a[k + 1] = P.y + w * (0.5 + tw * 0.3); this.a[k + 2] = P.z + w * 0.5; this.a[k + 3] = P.x; this.a[k + 4] = P.y - w * (0.5 - tw * 0.3); this.a[k + 5] = P.z - w * 0.5; }
      this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals();
    }
  }

  class Hero {
    /* look: {scarf, suit}。shade に色を渡すと、相手の「影」(4回の描画で済む簡略版)になる */
    constructor(look, shade) {
      const g = this.root = Gp(), rig = this.rig = Gp(g); this.shade = shade; this.phase = 0; this.spin = 0; this.airT = 9; this.rollT = 0; this.squash = 0; this.rx = 0; this.winT = 0; this.fr = V(0, 0, 0);
      const sc = SCARF.find(q => q.id === (look && look.scarf)) || SCARF[0], su = SUIT.find(q => q.id === (look && look.suit)) || SUIT[0]; this.body = Gp(rig); this.chest = Gp(this.body); this.head = Gp(this.body); this.limb = [];
      if (shade) {
        const m = new T3.MeshBasicMaterial({ color: shade, transparent: true, opacity: 0.5 }), sm = new T3.MeshBasicMaterial({ color: shade, transparent: true, opacity: 0.85, side: 2 }); this.own = [m, sm]; const sock = p => { const o = new T3.Object3D(); p.add(o); return o; };
        const t = sock(this.chest); t.position.y = 0.28; t.scale.set(0.23, 0.36, 0.26); const hd = sock(this.head); hd.position.y = 0.26; hd.scale.setScalar(0.32); this.sB = [t, hd]; this.sC = [];
        for (const s of [-1, 1]) for (const arm of [1, 0]) { const p = arm ? this.chest : this.body, a = sock(p), b = sock(p), e = sock(p); this.sC.push([a, arm ? 1 : 1.18], [b, arm ? 0.74 : 0.88], [e, 0]); this.limb.push(this.mk(arm, s, a, b, e)); }
        this.iB = new T3.InstancedMesh(sph(1, 14), m, 2); this.iC = new T3.InstancedMesh(geo('ucap', () => new T3.CapsuleGeometry(0.085, 0.2, 3, 8)), m, this.sC.length); for (const i of [this.iB, this.iC]) { i.frustumCulled = false; g.add(i); } this.scarf = new Scarf(sm, g, 0.2, 0.2); this.m4 = new T3.Matrix4(); this.d4 = new T3.Matrix4();
      } else {
        const skin = mat('#f6c79a'), ra = mat(su.a), la = mat(su.b), leg = mat('#17203a'), sole = mat('#f7f5ea'), hair = mat('#1d1a2c'), trim = mat('#17203a'), cloth = tmat(TX.scarf(sc), { side: 2 }), neck = mat(sc.a);
        const t = M(geo('torso', () => new T3.CylinderGeometry(0.2, 0.255, 0.56, 18)), tmat(TX.suit(su.a, su.b)), 0, 0.28, 0, this.chest); t.scale.z = 1.12; for (const [s, m] of [[1, ra], [-1, la]]) M(sph(0.14, 12), m, 0, 0.5, s * 0.17, this.chest); const b = M(cyl(0.25, 0.262, 0.1, 18), trim, 0, 0.09, 0, this.chest); b.scale.z = 1.12;
        const bib = tmat(TX.bib('27'), { transparent: true }), f = M(quad(0.3, 0.3), bib, 0.245, 0.3, 0, this.chest); f.rotation.set(0, PI / 2, 0); const bk = M(quad(0.3, 0.3), bib, -0.245, 0.3, 0, this.chest); bk.rotation.set(0, -PI / 2, 0);
        const nk = M(torus(0.185, 0.085), neck, 0, 0.56, 0, this.chest); nk.rotation.set(PI / 2, 0.15, 0); nk.scale.z = 1.1; const kn = M(sph(0.085, 10), neck, -0.2, 0.55, 0.05, this.chest); kn.scale.set(1, 1, 1.2);
        const hd = M(sph(0.31, 22), skin, 0, 0.26, 0, this.head); hd.scale.set(0.97, 1, 0.97); const mask = M(geo('mask', () => new T3.SphereGeometry(0.325, 22, 10, 0, 6.3, 1.82, 1.1)), neck, 0, 0.26, 0, this.head); mask.rotation.z = -0.1; const hr = M(geo('hair', () => new T3.SphereGeometry(0.338, 20, 14, 0, 7, 0, 1.7)), hair, -0.045, 0.28, 0, this.head); hr.rotation.z = 0.44;
        for (const [x, y, z, r, l] of [[0.16, 0.56, 0.1, -0.9, 0.24], [0.14, 0.58, -0.08, -0.7, 0.26], [0.02, 0.63, 0.02, -0.2, 0.22]]) { const k = M(geo('tuft' + l, () => new T3.ConeGeometry(0.085, l, 6)), hair, x, y, z, this.head); k.rotation.z = r; } this.tail = Gp(this.head); this.tail.position.set(-0.27, 0.5, 0); const tl = M(geo('pony', () => { const c = new T3.ConeGeometry(0.1, 0.42, 8); c.translate(0, 0.21, 0); return c; }), hair, 0, 0, 0, this.tail); tl.rotation.z = 1.5; M(torus(0.07, 0.03), neck, -0.03, 0, 0, this.tail).rotation.y = PI / 2;
        const eye = lit('#17203a'); this.eyes = [-1, 1].map(s => { const e = M(sph(0.05, 10), eye, 0.283, 0.285, s * 0.118, this.head); e.scale.set(0.5, 1.2, 1); const w = M(sph(0.018, 6), lit('#fff'), 0.312, 0.31, s * 0.105, this.head); void w; return e; }); for (const s of [-1, 1]) { const bw = M(box(0.03, 0.035, 0.12), eye, 0.275, 0.395, s * 0.12, this.head); bw.rotation.x = -s * 0.32; }
        for (const s of [-1, 1]) { const am = s > 0 ? ra : la; this.limb.push(this.mk(1, s, M(cap(0.09, 0.2), am, 0, 0, 0, this.chest), M(cap(0.066, 0.2), sole, 0, 0, 0, this.chest), M(sph(0.082, 10), skin, 0, 0, 0, this.chest))); const th = M(cap(0.108, 0.22), leg, 0, 0, 0, this.body), sh = M(cap(0.08, 0.24), leg, 0, 0, 0, this.body); (this.shins = this.shins || []).push(th, sh); this.limb.push(this.mk(0, s, th, sh, M(geo('foot', () => { const q = new T3.CapsuleGeometry(0.076, 0.13, 4, 8); q.rotateZ(PI / 2); q.translate(0.05, 0, 0); return q; }), sole, 0, 0, 0, this.body))); }
        this.scarf = new Scarf(cloth, g, 0.25, 0.24); this.aura = A.glow('#ffd36a', 3.4, 0.5, 0, 0.9, -0.3, rig); this.aura.visible = false;
      }
      this.T = [V(0.34, 0.3, -0.12), V(0, -0.6, -0.12), V(0.2, 0.1, 0.28), V(0, -0.6, 0.12)]; this.cur = { hip: 0.62, lean: 0.2, head: 0 }; g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    }
    mk(arm, s, a, b, e) { return arm ? { arm, s, r: V(0, 0.5, s * 0.235), len: 0.35, a, b, e, t: V(0.2, 0.2, s * 0.3), bend: -1 } : { arm, s, r: V(0, 0.02, s * 0.115), len: 0.36, a, b, e, t: V(0, -0.55, s * 0.115), bend: 1 }; }
    dispose() { if (this.own) this.own.forEach(m => m.dispose()); this.scarf.g.dispose(); if (this.iB) { this.iB.dispose(); this.iC.dispose(); } }
    dark(on) { if (this.shins) this.shins.forEach(m => { m.material = mat(on ? '#6d7aa8' : '#17203a'); }); } // 暗い会場では、脚を明るくする
    land(v) { this.squash = clamp(v / 14, 0.25, 1); }
    roll() { this.rollT = 0.36; this.spin = 0; this.squash = 0; }
    set(s, dt, t) {
      const [aL, lL, aR, lR] = this.T, m = s.mode, v = s.vx || 0, sp = Math.abs(v); let k = 18, kl = 0, hip = 0.74, lean = 0, head = 0, rot = 0, rx = 0, still = false, piv = -1, ox = 0, yaw = 0, roll = 0;
      const legs = (x1, y1, x2, y2) => { lL.set(x1, y1, -0.12); lR.set(x2, y2, 0.12); }, arms = (x1, y1, x2, y2, z) => { aL.set(x1, y1, -(z || 0.3)); aR.set(x2, y2, z || 0.3); }, feet = (x1, h1, x2, h2, z) => { foot(lL, hip, lean, x1, h1, -(z || 0.14)); foot(lR, hip, lean, x2, h2, z || 0.14); };
      const run = wall => { // 足は接地の間だけ床と同じ速さで後ろへ送る(滑らない)
        const r = clamp(sp / 8.6, 0, 1.15), Ls = 0.55 + 1.1 * r, X = 0.2 + 0.16 * r, d = X / Ls, lift = 0.1 + 0.2 * r; this.phase += dt * sp * PI / Ls; const p = this.phase, st = a => { const u = ((a / (2 * PI)) % 1 + 1) % 1; if (u < d) return [X * (1 - 2 * u / d), 0]; const w = (u - d) / (1 - d); return [X * (2 * w * w * (3 - 2 * w) - 1), lift * S(PI * Math.pow(w, 0.75))]; };
        hip = 0.66 - 0.02 * r - 0.03 * r * C(2 * p - 2 * PI * d); lean = 0.12 + 0.3 * r; head = -0.6 * lean; const a = st(p), b = st(p + PI), n = 0.09 * r; feet(a[0], a[1], b[0], b[1], 0.12); aL.set(0.36 + n * C(p), 0.4 + 0.03 * C(p), -0.1); aR.set(0.16 - n * C(p), 0.1 - 0.03 * C(p), 0.27); k = 60; kl = 240; if (wall) { aL.set(-0.12, 0.15, -0.58); aR.set(0.24, 0.42, 0.42); rx = 0.7; }
      };
      const tuck = () => { hip = 0.78; lean = 1.4; head = 0.6; k = 26; arms(0.44, -0.02, 0.44, -0.02, 0.2); lL.set(0.3, -0.2, -0.1); lR.set(0.24, -0.26, 0.1); };
      const hide = () => { hip = 0.4; lean = 0.8; head = -0.5; k = 26; hand(aL, hip, lean, 0.36, 0.08, -0.22); aR.set(0.34, 0.56, 0.12); feet(-0.3, 0, 0.26, 0); still = true; };
      let fly = false; this.airT = m === 'air' ? this.airT + dt : 0; this.winT = s.win ? this.winT + dt : 0; this.rollT -= dt;
      if (s.win && s.push && this.winT < 0.22) { k = 60; if (m === 'btn' && s.side) { ox = -0.22; piv = 0; hip = 0.7; lean = 0.7; head = -0.2; hand(aR, hip, lean, 0.96, 1.14, 0.05); hand(aL, hip, lean, 0.16, 1.5, -0.05); legs(0.2, -0.2, 0.2, -0.36); } else { hip = 0.6; lean = 0.5; head = -0.2; hand(aR, hip, lean, 0.62, 1.18, 0.04); aL.set(-0.1, 0.2, -0.4); feet(-0.28, 0, 0.1, 0); } }
 else if (s.win && s.push) { const j = this.winT > 0.65 ? Math.abs(S(t * 6)) * 0.12 : 0; hip = 0.7 + j; lean = -0.06; head = -0.15; k = 22; yaw = -0.85; arms(0.04, 1.08, 0.04, 1.08, 0.6); feet(0.14, j, -0.14, j, 0.16); }
 else if (s.win) { if (this.winT < 0.3) hide(); else { hip = 0.7 + Math.max(0, S(t * 5)) * 0.02; lean = -0.06; head = -0.12; k = 14; aL.set(0.1, 0.16, -0.3); aR.set(0.16, 1.14, 0.36); feet(0.17, 0, -0.17, 0, 0.2); } }
      else if (s.out) { this.spin += dt * 4; arms(S(t * 21) * 0.4, 0.75, C(t * 19) * 0.4, 0.85, 0.45); legs(S(t * 17) * 0.3, -0.5, C(t * 15) * 0.3, -0.55); lean = -0.5; k = 26; }
      else if (m === 'warp') { tuck(); this.spin -= dt * 20; }
      else if (this.rollT > 0 && m === 'ground') { hip = 0.4; lean = 1.5; head = 0.7; k = 40; arms(0.42, 0.05, 0.42, 0.05, 0.18); lL.set(0.32, -0.16, -0.1); lR.set(0.26, -0.22, 0.1); }
      else if (m === 'ground') {
        if (s.duck > 0) { run(false); hip = 0.44; lean = 1.0; head = -0.7; }
        else if (s.brake) { hip = 0.48; lean = -0.15; head = 0.05; k = 34; aL.set(0.42, 0.4, -0.25); aR.set(-0.12, 0.1, 0.4); feet(-0.12, 0, 0.46, 0); }
        else if (sp > 0.5) run(false);
        else if (s.hide) hide();
        else { hip = 0.62 + S(t * 2.2) * 0.006; lean = 0.2; head = -0.12; aL.set(0.34, 0.3, -0.12); aR.set(0.2, 0.1, 0.28); feet(-0.2, 0, 0.2, 0, 0.16); }
        if (this.squash > 0 && !s.brake) { const q = this.squash; hip -= q * 0.2; lean += q * 0.35; if (sp <= 0.5) feet(-0.2, 0, 0.2, 0, 0.16); }
      } else if (m === 'wall') run(true);
      else if (m === 'air') {
        if (s.fly > 0) { tuck(); fly = true; this.spin -= dt * 14; }
        else { const e = clamp(1 - this.airT / 0.14, 0, 1), d = clamp((-(s.vy || 0) - 1) / 9, 0, 1), q = (a, b, c) => mix(mix(b, c, d), a, e); lean = q(0.3, 0.34, 0.16); head = -0.5 * lean + 0.1 * d; k = 30; aL.set(q(0.34, 0.36, 0.3), q(0.66, 0.34, 0.44), q(-0.18, -0.2, -0.4)); aR.set(q(-0.06, 0.14, -0.1), q(0.12, 0.16, 0.4), q(0.28, 0.3, 0.46)); lL.set(q(0.3, 0.26, 0.24), q(-0.26, -0.3, -0.6), -0.12); lR.set(q(-0.36, -0.06, -0.04), q(-0.62, -0.38, -0.46), 0.12); }
        if (s.stun > 0) { arms(0.4, 0.8, 0.4, 0.7, 0.5); legs(0.5, -0.4, 0.4, -0.5); lean = -0.6; }
      } else if (m === 'swing') { const a = s.a || 0, b = clamp(v * 0.06, -0.5, 0.5), up = Math.max(0, a), lx = 0.06 + a * 0.4 - b * 0.22, ly = -0.64 + 0.22 * up; hip = 0.76; lean = -a * 0.2; head = -0.1 - a * 0.25; rot = a * 0.9; k = 24; arms(0.02, 1.12, 0.02, 1.12, 0.26); legs(lx + 0.03, ly, lx - 0.03, ly - 0.03); }
      else if (m === 'kite') { hip = 0.8; rot = -0.95 + (s.vy || 0) * 0.05; head = 0.75; k = 20; arms(0.05, 1.12, 0.05, 1.12, 0.5); legs(-0.06 + S(t * 6) * 0.04, -0.66, -0.02 - S(t * 6) * 0.04, -0.62); }
      else if (m === 'chime') { const o = s.i % 2 ? 1 : -1, q = s.mt < 1 ? s.mt : 1, w = S((s.ph || 0) * 9) * 0.2; aL.set(o < 0 ? 0.02 : 0.42 * q + 0.1, o < 0 ? 1.1 : 0.78 + 0.2 * q, -0.24); aR.set(o > 0 ? 0.02 : 0.42 * q + 0.1, o > 0 ? 1.1 : 0.78 + 0.2 * q, 0.24); legs(w * 0.8 + 0.02, -0.52, w * 0.8 + 0.14, -0.44); rot = w * 0.6; hip = 0.8; k = 26; }
      else if (m === 'bamboo') { const o = s.side || 1; hip = 0.72; aL.set(0.3, o < 0 ? 0.98 : 0.55, -0.2); aR.set(0.3, o > 0 ? 0.98 : 0.55, 0.2); lL.set(0.26, o > 0 ? -0.2 : -0.5, -0.17); lR.set(0.26, o > 0 ? -0.5 : -0.2, 0.17); lean = -0.05; head = -0.35; if (s.hold) { arms(0.3, 0.62, 0.3, 0.7, 0.16); legs(0.24, -0.3, 0.24, -0.36); lean = 0.22; head = 0.2; } }
      else if (m === 'ride') { this.phase += dt * (4 + v * 1.4); const p = this.phase, a = s.a || 0; rot = -a * 0.9; hip = 0.62; lean = 0.15; feet(S(p) * 0.2, Math.max(0, C(p)) * 0.16, -S(p) * 0.2, Math.max(0, -C(p)) * 0.16, 0.12); arms(0.05, 0.45 + S(t * 9) * 0.08 + a * 0.3, 0.05, 0.45 - S(t * 9) * 0.08 - a * 0.3, 0.62); k = 34; }
      else if (m === 'slide') { rot = s.a || 0; hip = 0.36; lean = -0.12; lL.set(0.56, -0.24, -0.12); lR.set(0.1, -0.24, 0.16); aL.set(0.42, 0.42, -0.34); aR.set(-0.3, 0.1, 0.34); head = -0.05; k = 24; }
      else if (m === 'climb') { const u = clamp(s.mt || 0, 0, 1); arms(0.34, 0.8 - u * 0.8, 0.34, 0.8 - u * 0.8, 0.22); legs(0.1 + u * 0.2, -0.5, -0.1, -0.62); lean = 0.3; hip = 0.7; k = 30; }
      else if (m === 'quad') { const o = s.side || 1; hip = 0.5 - Math.min(0.1, s.ph * 0.4); lean = 0.34; head = -0.2; k = 34; aL.set(0.28, 0.5, -0.5); aR.set(0.28, 0.5, 0.5); feet(o < 0 ? 0.1 : -0.34, o < 0 ? 0 : 0.34, o < 0 ? -0.34 : 0.1, o < 0 ? 0.34 : 0, 0.12); rx = o * 0.24; }
      else if (m === 'hop') { const u = clamp(s.mt || 0, 0, 1), o = s.side || 1; k = 26; if (s.to === 'quad') { const e = u < 0.6; lean = 0.28; hip = 0.74; arms(0.3, 0.62 - u * 0.2, 0.1, 0.5, 0.5); legs(o < 0 === e ? -0.34 : 0.32, o < 0 === e ? -0.6 : -0.3, o < 0 === e ? 0.32 : -0.34, o < 0 === e ? -0.3 : -0.6); } else { hip = 0.78; arms(0.12, 1.12, 0.12, 1.12, s.to === 'cliff' ? 0.24 : 0.4); legs(0.34 - u * 0.5, -0.45, 0.24 - u * 0.4, -0.55); rot = 0.4 * (1 - u); if (s.to === 'cliff') yaw = PI / 2 * clamp(u * 1.6, 0, 1); piv = 1.88; } }
      else if (m === 'log') { const h = s.held; piv = 0.62; ox = -0.86; hip = 0.3; rot = s.a || 0; lean = 0; head = 0.35; k = 40; arms(0.78, h ? 0.34 : 0.62, 0.78, h ? 0.3 : 0.6, h ? 0.18 : 0.34); legs(0.72, h ? -0.02 : -0.3, 0.72, h ? 0.02 : -0.34); if (s.mt < 0.2) { ox *= s.mt / 0.2; } }
      else if (m === 'sori') { if (s.side) { hip = 0.78; lean = 0.05; head = -0.3; k = 34; arms(0.3, 1.1, 0.2, 1.12, 0.2); legs(0.12, -0.52, -0.2, -0.66); } else { run(false); rot = (s.a || 0) * 0.62; if (s.vx < 0) { lean = -0.2; arms(0.3, 0.5, 0.3, 0.5, 0.55); } } }
      else if (m === 'back') { hip = 0.56; lean = 0.5; head = -0.2; k = 26; const q = S(t * 24); feet(0.24 + q * 0.2, Math.max(0, q) * 0.12, -0.1 - q * 0.2, Math.max(0, -q) * 0.12); arms(0.4, 0.3 + q * 0.1, 0.4, 0.3 - q * 0.1, 0.4); }
      else if (m === 'salmon') { const c = clamp((s.ph || 0) / 0.34, 0, 1), j = s.want > 0 && !s.side; hip = 0.8; k = 30; arms(0.04, 1.12 - c * 0.2, 0.04, 1.12 - c * 0.2, 0.46); if (j) { legs(0.3, -0.38, 0.26, -0.42); head = -0.35; } else { legs(-0.12 - c * 0.2, -0.62 + c * 0.1, -0.02 - c * 0.24, -0.66 + c * 0.1); lean = c * 0.12; head = -0.25; } piv = 1.88; if (s.side && s.want > 0) roll = S(t * 34) * 0.12; }
      else if (m === 'spider') { const o = s.side || 0, w = 0.12; hip = 0.7; lean = 0.12; head = s.up ? -0.5 : -0.05; k = 30; aL.set(0.16 + (o < 0 ? w : -w), s.up ? (o < 0 ? 0.92 : 0.6) : 0.62, -0.84); aR.set(0.16 + (o > 0 ? w : -w), s.up ? (o > 0 ? 0.92 : 0.6) : 0.62, 0.84); lL.set(0.02 + (o < 0 ? w : -w), s.up ? (o > 0 ? -0.1 : -0.34) : -0.26, -0.68); lR.set(0.02 + (o > 0 ? w : -w), s.up ? (o < 0 ? -0.1 : -0.34) : -0.26, 0.68); rx = o * 0.05; }
      else if (m === 'lift') { const h = clamp(s.ph || 0, 0, 1); hip = 0.36 + h * 0.4; lean = 0.62 * (1 - h) + 0.05; head = -0.4; k = 26; const y = 0.32 + h * 1.55; hand(aL, hip, lean, 0.42, y, -0.34); hand(aR, hip, lean, 0.42, y, 0.34); feet(-0.2, 0, 0.14, 0, 0.2); }
      else if (m === 'cliff') { const o = s.side || 0; piv = 1.88; hip = 0.8; yaw = PI / 2; k = 28; if (s.i) { roll = s.a || 0; arms(0.28, 1.06, 0.28, 1.06, 0.2); legs(0.1 + (s.a || 0) * 0.2, -0.56, 0.1 - (s.a || 0) * 0.2, -0.62); } else { aL.set(0.3, 1.06, o < 0 ? -0.12 : -0.34); aR.set(0.3, 1.06, o > 0 ? 0.4 : 0.14); legs(0.22, o > 0 ? -0.46 : -0.6, 0.22, o > 0 ? -0.6 : -0.46); roll = o * 0.07; } head = -0.2; }
      else if (m === 'fbar' || (m === 'pipe' && s.i)) { const a = s.a || 0; piv = 1.88; hip = 0.8; rot = a; k = 28; arms(0.03, 1.12, 0.03, 1.12, m === 'pipe' ? 0.1 : 0.4); legs(0.06 + a * 0.45, -0.6 + Math.max(0, a) * 0.2, a * 0.45, -0.64 + Math.max(0, a) * 0.2); head = -0.15; }
      else if (m === 'pipe') { piv = 1.88; hip = 0.8; rot = s.a || 0; k = 24; arms(0.03, 1.12, 0.03, 1.12, 0.1); legs(0.3, -0.42, 0.24, -0.46); head = -0.2; }
      else if (m === 'rope') { const o = s.side || 1; if (o !== this.ro) { this.ro = o; this.ry = s.y; this.rt = 0; } this.rt += dt; const u = clamp(this.rt / 0.11, 0, 1), e = u * u * (3 - 2 * u), q = S(PI * u) * 0.1, w = S(PI * clamp(this.rt / 0.16, 0, 1)), dn = clamp(1.1 - (s.y - this.ry), 0.8, 1.1), hi = mix(0.86, 1.1, e); hip = 0.7; k = 60; ox = -0.22; piv = 0;
 if (s.held) { k = 22; ox = -0.36; hip = 0.68 + S(t * 4) * 0.015; lean = -0.1; head = 0.12; arms(0.38, 0.98, 0.38, 0.88, 0.06); legs(0.32, -0.2, 0.3, -0.26); }
 else { aL.set(0.18 - (o < 0 ? q : 0), o < 0 ? hi : dn, -0.05 - (o < 0 ? q : 0)); aR.set(0.18 - (o > 0 ? q : 0), o > 0 ? hi : dn, 0.05 + (o > 0 ? q : 0)); kl = 26; legs(0.2, o > 0 ? -0.14 : -0.42, 0.2, o > 0 ? -0.42 : -0.14); lean = -0.06 + 0.08 * w; head = -0.5 + 0.15 * w; yaw = o * 0.22; } if ((s.y - (this.ly === undefined ? s.y : this.ly)) / dt < -2.5) { k = 40; arms(0.2, 1.08, 0.2, 0.96, 0.06); legs(S(t * 30) * 0.25, -0.6, -S(t * 30) * 0.25, -0.5); lean = -0.2; head = -0.6; yaw = 0; roll = S(t * 36) * 0.1; } this.ly = s.y; lL.z = -0.08; lR.z = 0.08; }
      else if (m === 'btn') { hip = 0.7; lean = 0.18; head = -0.1; k = 24; if (s.side) { ox = -0.22; piv = 0; aL.set(0.18, 0.8, -0.05); aR.set(0.5, 1.0 + S(t * 9) * 0.05, 0.1); legs(0.2, -0.2, 0.2, -0.36); } else { feet(-0.2, 0, 0.24, 0); aL.set(0.1, 0.2, -0.3); aR.set(0.42, 0.74 + S(t * 9) * 0.05, 0.12); } }
      else if (m === 'mortar') { hip = 0.42 + S(t * 40) * 0.01; lean = 0.6; head = -0.4; aL.set(0.3, 0.2, -0.2); aR.set(0.3, 0.2, 0.2); feet(-0.18, 0, 0.18, 0, 0.13); }
      else if (m === 'bitten') { arms(S(t * 30) * 0.3 + 0.2, 0.3, C(t * 28) * 0.3 + 0.2, 0.3, 0.4); legs(S(t * 24) * 0.3, -0.6, C(t * 24) * 0.3, -0.6); hip = 0.8; lean = 0.1; }
      if (/^(rope|spider|cliff|fbar|pipe|salmon|chime)$/.test(m) && s.grip < 45) { const w = (45 - s.grip) / 45; roll += S(t * 38) * 0.06 * w; head += 0.4 * w; }
      this.squash = Math.max(0, this.squash - dt * 5);
      if (this.rollT > 0 && m === 'ground') this.spin = -2 * PI * (1 - this.rollT / 0.36); else if (!fly && !s.out && m !== 'warp' && this.spin) { const goal = this.spin < 0 ? Math.floor(this.spin / (2 * PI) + 0.001) * 2 * PI : 0; this.spin += clamp(goal - this.spin, -dt * 20, dt * 20); if (Math.abs(goal - this.spin) < 0.01) this.spin = 0; } // 回りきってから立つ
      const c = this.cur, f = 1 - Math.exp(-k * dt), fl = kl ? 1 - Math.exp(-kl * dt) : f, f2 = 1 - Math.exp(-Math.min(k, 30) * dt); c.hip += (hip - c.hip) * f; c.lean += (lean - c.lean) * f2; c.head += (head - c.head) * f2; this.rot = (this.rot || 0) + (rot - (this.rot || 0)) * f2; this.rx += (rx - this.rx) * f2;
      const hang = m === 'swing' || m === 'kite' || m === 'chime'; if (piv < 0) piv = hang ? 1.88 : m === 'air' || m === 'warp' ? 0.95 : this.rollT > 0 ? 0.42 : 0; if (m === 'log') this.rot = rot; // 丸太といっしょに回る
      const dy = c.hip - piv, a = this.rot + this.spin, z = s.z || 0; this.ox = (this.ox || 0) + (ox - (this.ox || 0)) * f2; this.yaw = (this.yaw || 0) + (yaw - (this.yaw || 0)) * f2; this.tilt = (this.tilt || 0) + (roll - (this.tilt || 0)) * f; const qx = this.ox, rl = this.tilt, rp = 1.88;
      const wk = m === 'warp' ? Math.max(0.001, 1 - (s.mt || 0) * 5) : 1; this.rig.scale.setScalar(wk); this.rig.position.set(s.x + S(rl) * rp, s.y + rp - C(rl) * rp, z); this.rig.rotation.set(this.rx, this.yaw, rl, 'ZYX'); this.body.position.set(C(a) * qx - S(a) * dy, piv + S(a) * qx + C(a) * dy, 0); this.body.rotation.z = a - c.lean * 0.4; this.chest.rotation.z = -c.lean * 0.6; const nq = c.lean * 0.6; this.head.position.set(S(nq) * 0.56, C(nq) * 0.56, 0); this.head.rotation.z = -c.head - c.lean * 0.3;
      this.limb.forEach((l, i) => { l.t.lerp(this.T[i], l.arm ? f : fl); this.ik(l, c); });
      if (this.tail) { this.tail.rotation.z = -clamp(sp * 0.05 - (s.vy || 0) * 0.05, -0.5, 0.9) + S(t * 9) * 0.05; const bl = (t % 3.7) < 0.12 || s.stun > 0; for (const e of this.eyes) e.scale.y = bl ? 0.15 : s.hide ? 0.7 : 1.2; }
      /* マフラーの根元(首)と胴の位置を世界座標で */
      if (m === 'warp') this.fr.y -= dt * 3.2; else { this.chest.updateWorldMatrix(true, false); this.fr.copy(wp.set(-0.12, 0.54, 0.02).applyMatrix4(this.chest.matrixWorld)); wq.set(0.02, 0.2, 0).applyMatrix4(this.chest.matrixWorld); }
      this.scarf.step(this.fr, dt, t, wq.x, wq.y, m === 'ground' ? s.y : -99, still);
      if (this.shade) { this.rig.updateMatrixWorld(true); this.sB.forEach((o, i) => this.iB.setMatrixAt(i, o.matrixWorld)); this.sC.forEach(([o, w], i) => { if (w) this.d4.makeScale(w, 1, w); else this.d4.makeScale(1.05, 0.62, 1.05); this.iC.setMatrixAt(i, this.m4.multiplyMatrices(o.matrixWorld, this.d4)); }); this.iB.instanceMatrix.needsUpdate = this.iC.instanceMatrix.needsUpdate = true; }
    }
    ik(l, c) {
      const R = l.r; dir.subVectors(l.t, R); let L = dir.length(); const mx = l.len * 2 - 0.004; if (L > mx) { dir.multiplyScalar(mx / L); L = mx; } tE.addVectors(R, dir); const h = Math.sqrt(Math.max(0, l.len * l.len - L * L / 4)), nx = -dir.y / (L || 1), ny = dir.x / (L || 1); tK.set(R.x + dir.x / 2 + nx * h * l.bend, R.y + dir.y / 2 + ny * h * l.bend, (R.z + tE.z) / 2 + (l.arm ? l.s * 0.06 : 0)); const ex = tE.x, ey = tE.y, ez = tE.z;
      bone(l.a, R, tK, l.arm ? 0.37 : 0.42); bone(l.b, tK, tE, l.arm ? 0.324 : 0.39); l.e.position.set(ex, ey, ez); if (!l.arm) l.e.rotation.z = c.lean * 0.4 - clamp((ey + c.hip - 0.075) * 2, 0, 0.9);
    }
  }
  Y.hero = { Hero, SCARF, SUIT };
})(window);
