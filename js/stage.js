/* もふもふオープン: コート、7つのステージ、観客、エフェクト、カメラ */
(function (root) {
  'use strict';
  const M = root.MOFU, T3 = root.THREE, TAU = Math.PI * 2;
  const { toon, solid, ball, SPH, SPM, CYL, tex, canvas, Char } = M.models, SMALL = new T3.SphereGeometry(1, 14, 10); // 小物用の粗い球
  const { COURT } = M.sim;
  const V = (x, y, z) => new T3.Vector3(x, y, z);
  const rand = (a, b) => a + (b - a) * Math.random();
  function seeded(n) { let s = n; return (a, b) => { s = (s * 16807) % 2147483647; return a + ((b - a) * (s % 10000)) / 10000; }; }

  /* ---- コートの絵 ---- */
  function courtTex(st) {
    const P = 116, W = 8.2, H = 15.4, c = canvas(W * P, H * P), g = c.getContext('2d');
    const X = x => (x + W / 2) * P, Y = z => (z + H / 2) * P;
    g.fillStyle = st.out; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(X(-COURT.W) + 8, Y(-COURT.L) + 12, COURT.W * 2 * P, COURT.L * 2 * P);
    g.fillStyle = st.court; g.fillRect(X(-COURT.W), Y(-COURT.L), COURT.W * 2 * P, COURT.L * 2 * P);
    g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 14; i += 2) g.fillRect(X(-COURT.W), Y(-COURT.L + (i * COURT.L) / 7), COURT.W * 2 * P, (COURT.L / 7) * P);
    g.fillStyle = st.kitchen; g.fillRect(X(-COURT.W), Y(-COURT.K), COURT.W * 2 * P, COURT.K * 2 * P);
    const paw = (x, z, r, a) => { g.save(); g.translate(X(x), Y(z)); g.rotate(a); g.fillStyle = 'rgba(255,255,255,.42)'; const e = (px, py, rx, ry) => { g.beginPath(); g.ellipse(px * r, py * r, rx * r, ry * r, 0, 0, TAU); g.fill(); }; e(0, 0.25, 0.62, 0.5); e(-0.72, -0.35, 0.24, 0.32); e(-0.26, -0.72, 0.25, 0.34); e(0.26, -0.72, 0.25, 0.34); e(0.72, -0.35, 0.24, 0.32); g.restore(); };
    for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) paw(i * 1.22, s * (i % 2 ? 0.72 : 1.42), 25, s > 0 ? i * 0.15 : Math.PI + i * 0.15);
    g.strokeStyle = '#fff'; g.lineWidth = 0.085 * P; const L = (a, b, c2, d) => { g.beginPath(); g.moveTo(X(a), Y(b)); g.lineTo(X(c2), Y(d)); g.stroke(); };
    const h = 0.0425; g.strokeRect(X(-COURT.W + h), Y(-COURT.L + h), (COURT.W - h) * 2 * P, (COURT.L - h) * 2 * P);
    for (const s of [-1, 1]) { L(-COURT.W, s * (COURT.K - h), COURT.W, s * (COURT.K - h)); L(0, s * COURT.K, 0, s * COURT.L); }
    const m = new T3.Mesh(new T3.PlaneGeometry(W, H), toon('#ffffff', { map: tex(c) })); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.receiveShadow = true; m.userData.court = true; return m;
  }
  function net() {
    const g = new T3.Group(), c = canvas(512, 80), x = c.getContext('2d');
    x.strokeStyle = 'rgba(60,50,80,.55)'; x.lineWidth = 2; for (let i = 0; i <= 512; i += 11) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 80); x.stroke(); } for (let i = 0; i <= 80; i += 11) { x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
    const w = COURT.W + 0.35;
    const m = new T3.Mesh(new T3.PlaneGeometry(w * 2, COURT.NET - 0.04, 24, 1), new T3.MeshBasicMaterial({ map: tex(c), transparent: true, side: T3.DoubleSide, depthWrite: false })); m.position.y = (COURT.NET - 0.04) / 2; g.add(m); g.mesh = m;
    g.add(solid(new T3.BoxGeometry(w * 2, 0.09, 0.05), '#ffffff', { p: [0, COURT.NET - 0.03, 0], lineColor: '#8890b0' }));
    for (const s of [-1, 1]) { g.add(solid(CYL, '#ff8fb0', { p: [s * w, 0.5, 0], s: [0.07, 1, 0.07] })); g.add(ball('#ffd23e', [s * w, 1.05, 0], 0.12)); }
    return g;
  }

  /* ---- ステージごとの小道具 ---- */
  function cloud(x, y, z, s) { const g = new T3.Group(); const m = toon('#ffffff', { emissive: '#8a94b8', emissiveIntensity: 0.35 }); for (const [a, b, r] of [[0, 0, 1], [-1.05, -0.2, 0.72], [1.1, -0.15, 0.78], [0.45, 0.45, 0.7]]) { const e = new T3.Mesh(SPH, m); e.position.set(a, b, 0); e.scale.set(r, r * 0.8, r * 0.7); g.add(e); } g.position.set(x, y, z); g.scale.setScalar(s); g.userData.drift = 0.12 + Math.random() * 0.2; return g; }
  const tree = (x, z, s, c1, c2) => { const g = new T3.Group(); g.add(solid(CYL, '#a8764a', { p: [0, 0.6, 0], s: [0.2, 1.2, 0.2] })); g.add(ball(c1, [0, 1.8, 0], [1, 0.95, 1])); g.add(ball(c2 || c1, [0.35, 2.4, 0.15], 0.62)); g.position.set(x, 0, z); g.scale.setScalar(s); return g; };
  const PROPS = {
    /* もふもふ道場: 板の間、障子、掛け軸、名札、太鼓、松の盆栽、ざぶとん */
    dojo(g, r) {
      const wood = (() => { const c = canvas(256, 256), x = c.getContext('2d'); x.fillStyle = '#e2b27a'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#d9a66c' : '#e9bd88'; x.fillRect(i * 64, 0, 62, 256); x.fillStyle = 'rgba(120,70,30,.35)'; x.fillRect(i * 64 + 62, 0, 2, 256); x.fillRect(i * 64, (i * 97) % 256, 64, 2); } const t = tex(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(5, 5); return t; })();
      const fl = new T3.Mesh(new T3.CircleGeometry(1, 48), toon('#ffffff', { map: wood })); fl.rotation.x = -Math.PI / 2; fl.scale.set(13, 14.6, 1); fl.position.set(0, 0.004, -1); fl.receiveShadow = true; g.add(fl);
      // 障子(1枚の絵を7枚ならべる)と、上の長押・柱
      const shoji = (() => { const c = canvas(128, 256), x = c.getContext('2d'); x.fillStyle = '#fff8e6'; x.fillRect(0, 0, 128, 256); x.fillStyle = '#a9713f'; for (const i of [0, 40, 80, 120]) x.fillRect(i, 0, 8, 256); for (const j of [0, 48, 96, 144, 192]) x.fillRect(0, j, 128, 7); x.fillRect(0, 206, 128, 50); return tex(c); })();
      const sm = toon('#ffffff', { map: shoji, emissive: '#ffffff', emissiveMap: shoji, emissiveIntensity: 0.28 });
      for (let i = -3; i <= 3; i++) g.add(solid(new T3.BoxGeometry(2.1, 3.9, 0.16), '#a9713f', { mat: sm, p: [i * 2.14, 1.95, -13.4], cast: false }));
      g.add(solid(new T3.BoxGeometry(16, 0.36, 0.4), '#8a5a33', { p: [0, 4.08, -13.3], cast: false }));
      for (const x of [-7.7, 7.7]) g.add(solid(new T3.BoxGeometry(0.5, 5, 0.5), '#8a5a33', { p: [x, 2.5, -13.2], cast: false }));
      // 屋根(横に長い三角柱)
      const rf = solid(new T3.CylinderGeometry(1.5, 1.5, 17.6, 3, 1), '#5a7f8f', { p: [0, 4.95, -13.4], r: [0, 0, Math.PI / 2], s: [0.8, 1, 1.25], cast: false }); g.add(rf);
      // 掛け軸(中央): 肉球ひとつ
      const kj = (() => { const c = canvas(128, 256), x = c.getContext('2d'); x.fillStyle = '#d6457a'; x.fillRect(0, 0, 128, 256); x.fillStyle = '#fffaf0'; x.fillRect(12, 26, 104, 200); x.fillStyle = '#3a2430'; const e = (a, b, w, h) => { x.beginPath(); x.ellipse(a, b, w, h, 0, 0, TAU); x.fill(); }; e(64, 142, 28, 23); e(30, 110, 10, 14); e(51, 94, 11, 15); e(77, 94, 11, 15); e(98, 110, 10, 14); return tex(c); })();
      g.add(solid(new T3.BoxGeometry(1.1, 1.9, 0.06), '#d6457a', { mat: toon('#ffffff', { map: kj }), p: [0, 2.95, -13.2], cast: false })); g.add(solid(CYL, '#8a5a33', { p: [0, 1.98, -13.16], s: [0.08, 1.35, 0.08], r: [0, 0, Math.PI / 2], cast: false }));
      // 太鼓(左)と、ざぶとん+盆栽(右)
      const tk = new T3.Group(); tk.add(solid(CYL, '#e8495f', { p: [0, 1.15, 0], s: [0.86, 1.0, 0.86], r: [Math.PI / 2, 0, 0] })); for (const z of [0.52, -0.52]) tk.add(solid(CYL, '#fff3d8', { p: [0, 1.15, z], s: [0.78, 0.08, 0.78], r: [Math.PI / 2, 0, 0], lineColor: '#8a5a33' })); for (const s of [-1, 1]) tk.add(solid(new T3.BoxGeometry(0.16, 0.9, 0.9), '#8a5a33', { p: [s * 0.7, 0.4, 0], r: [0, 0, s * 0.35] })); tk.position.set(-4.75, 0, -7.95); tk.rotation.y = 0.5; tk.scale.setScalar(0.85); g.add(tk); g.userData.taiko = tk;
      for (const [x, z, s] of [[7.1, -10.6, 1.15], [-8.6, -3, 1.2], [8.6, -3, 1.2]]) { const b = new T3.Group(); b.add(solid(new T3.BoxGeometry(1.3, 0.42, 0.9), '#6f8fa8', { p: [0, 0.21, 0] })); b.add(solid(CYL, '#8a5a33', { p: [0.08, 0.85, 0], s: [0.11, 0.95, 0.11], r: [0, 0, -0.25] })); for (const [a, y, q] of [[0.25, 1.4, 0.62], [-0.42, 1.12, 0.46], [0.75, 1.02, 0.42]]) b.add(ball('#5da65a', [a, y, 0], [q, q * 0.55, q * 0.85])); b.position.set(x, 0, z); b.scale.setScalar(s); g.add(b); }
      // なかまの名札(かべの木札): 合格した数だけ裏返す。g.userData.fuda[i].rotation.x=0 が表
      g.userData.fuda = []; for (let i = 0; i < 8; i++) { const f = solid(new T3.BoxGeometry(0.36, 0.86, 0.07), '#f3d9a4', { p: [(i < 4 ? -2.75 : -0.85) + i * 0.52, 3.4, -13.22], cast: false, lineColor: '#a9713f' }); g.add(f); g.userData.fuda.push(f); }
    },
    meadow(g, r) {
      for (const [x, z, s] of [[-7.6, -10.5, 1.25], [-4.6, -13.6, 1.1], [7.4, -11, 1.35], [4.9, -13.8, 1.15], [0.6, -14.4, 1], [-10, -4, 1.3], [10, -5, 1.4], [-10.5, 4, 1.2], [10.6, 3, 1.2], [-2.2, -14.6, 0.85]]) g.add(tree(x, z, s, r(0, 1) > 0.5 ? '#5fbf5c' : '#79cf5f', '#96de72'));
      const cols = ['#ff8fb0', '#ffffff', '#ffd23e', '#b88cf0']; for (let i = 0; i < 46; i++) { const a = r(0, TAU), d = r(8.6, 13.6); const f = ball(cols[i % 4], [Math.cos(a) * d * 0.85, 0.12, Math.sin(a) * d - 1], [0.16, 0.12, 0.16], { cast: false }); f.add(ball('#ffb52e', [0, 0.7, 0], [0.45, 0.5, 0.45], { line: false, cast: false })); g.add(f); }
      for (let i = 0; i < 4; i++) g.add(cloud(-12 + i * 8, 2.6 + (i % 2) * 1.6, -24 - i * 2, 1.5));
    },
    ice(g, r) {
      for (const [x, z, s] of [[-6.6, -13, 1.6], [6.4, -13.4, 1.9], [9.6, -6, 1.7], [-10, -5, 1.8], [1.6, -14.6, 1.1], [-10.4, 5, 1.5], [10.4, 5, 1.4]]) { const m = solid(new T3.ConeGeometry(1, 2.2, 5), '#8fd6f7', { p: [x, s * 0.9, z], s: [s, s, s * 0.8], r: [0, r(0, 3), 0] }); m.add(solid(new T3.ConeGeometry(0.52, 1.12, 5), '#ffffff', { p: [0, 0.56, 0], line: false })); g.add(m); }
      const ig = new T3.Group(); ig.add(solid(new T3.SphereGeometry(1.5, 24, 12, 0, TAU, 0, Math.PI / 2), '#ffffff', { lineColor: '#7ab8e0' })); ig.add(solid(CYL, '#d8f0ff', { p: [0, 0.35, 1.2], s: [0.62, 1.1, 0.62], r: [Math.PI / 2, 0, 0], lineColor: '#7ab8e0' })); ig.add(ball('#3b5a94', [0, 0.32, 1.72], [0.45, 0.45, 0.05], { line: false })); ig.position.set(-2.6, 0, -13.8); g.add(ig);
      for (let i = 0; i < 22; i++) { const a = r(0, TAU), d = r(8.8, 13.5); g.add(ball('#ffffff', [Math.cos(a) * d * 0.85, 0, Math.sin(a) * d - 1], [r(0.3, 0.8), r(0.12, 0.3), r(0.3, 0.7)], { cast: false, lineColor: '#9cd0ee' })); }
      for (let i = 0; i < 3; i++) g.add(cloud(-10 + i * 10, 3 + (i % 2), -25, 1.4));
    },
    pond(g, r) {
      for (let i = 0; i < 20; i++) { const a = r(0, TAU), d = r(8.6, 13.4), s = r(0.5, 1.05), l = solid(new T3.CylinderGeometry(1, 1, 0.08, 22, 1, false, 0.3, TAU - 0.5), '#7fd06a', { p: [Math.cos(a) * d * 0.85, 0.06, Math.sin(a) * d - 1], s: [s, 1, s], r: [0, r(0, 6), 0], cast: false }); g.add(l); if (i % 3 === 0) for (let k = 0; k < 6; k++) { const b = (k / 6) * TAU; l.add(ball('#ffc2dc', [Math.cos(b) * 0.24, 0.2, Math.sin(b) * 0.24], [0.17, 0.2, 0.17], { cast: false })); } }
      for (const [x, z, s, c] of [[-6.4, -12.8, 1.5, '#ff7f8f'], [6.6, -13, 1.75, '#ffb347'], [-2.6, -14.4, 1, '#ffb347'], [3, -14.6, 1.15, '#ff7f8f'], [10, -5, 1.6, '#ff7f8f'], [-10, -4, 1.6, '#b08cf0'], [10.2, 5, 1.4, '#b08cf0'], [-10.4, 5, 1.3, '#ffb347']]) { const m = new T3.Group(); m.add(solid(CYL, '#fff3dc', { p: [0, 0.6, 0], s: [0.26, 1.2, 0.26] })); m.add(solid(new T3.SphereGeometry(1, 24, 12, 0, TAU, 0, Math.PI / 2), c, { p: [0, 1.1, 0], s: [1, 0.85, 1] })); for (const [a, y] of [[0.4, 0.55], [1.7, 0.4], [2.6, 0.62]]) m.add(ball('#ffffff', [Math.cos(a) * 0.78, 1.1 + y, Math.sin(a) * 0.78], [0.17, 0.13, 0.17], { line: false })); m.position.set(x, 0, z); m.scale.setScalar(s); g.add(m); }
    },
    roof(g, r) {
      const moon = new T3.Mesh(new T3.CircleGeometry(4.3, 48), new T3.MeshBasicMaterial({ color: '#ffeeb0' })); moon.position.set(3.4, 1.6, -30); g.add(moon); for (const [x, y, s] of [[-1.4, 1.2, 0.8], [1.5, 0.2, 0.5], [0.3, -1.4, 0.6]]) { const c = new T3.Mesh(new T3.CircleGeometry(s, 24), new T3.MeshBasicMaterial({ color: '#f7dc8c' })); c.position.set(3.4 + x, 1.6 + y, -29.9); g.add(c); }
      const win = (() => { const c = canvas(128, 256), x = c.getContext('2d'); x.fillStyle = '#4b4585'; x.fillRect(0, 0, 128, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { x.fillStyle = (i * 5 + j * 3) % 4 ? '#ffd97a' : '#6a62ac'; x.fillRect(12 + i * 29, 14 + j * 34, 18, 21); } return tex(c); })();
      for (let i = 0; i < 13; i++) { const a = Math.PI * (1.0 + (i / 12) * 1.0), h = r(2.2, 4.4), m = solid(new T3.BoxGeometry(2.6, h, 2), '#4b4585', { mat: toon('#ffffff', { map: win, emissive: '#ffffff', emissiveMap: win, emissiveIntensity: 0.55 }), lineColor: '#4b4585', p: [Math.cos(a) * 12.4, h / 2 - 0.6, Math.sin(a) * 13.6 - 1], cast: false }); m.rotation.y = -a - Math.PI / 2; g.add(m); }
      for (const [x, z] of [[-6.4, -10.6], [6.8, -10.4]]) { g.add(solid(new T3.BoxGeometry(1.1, 1.7, 1.1), '#d9705f', { p: [x, 0.85, z] })); g.add(solid(new T3.BoxGeometry(1.35, 0.26, 1.35), '#ffd9a8', { p: [x, 1.75, z] })); }
    },
    bamboo(g, r) {
      const geo = new T3.CylinderGeometry(0.16, 0.18, 1, 10), N = 74, seg = 6, im = new T3.InstancedMesh(geo, toon('#8fcf5f'), N * seg), jn = new T3.InstancedMesh(new T3.CylinderGeometry(0.2, 0.2, 0.09, 10), toon('#c9eb9a'), N * seg), lf = new T3.InstancedMesh(new T3.SphereGeometry(1, 8, 5), toon('#6fba52'), N * 4), m4 = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler();
      let li = 0; for (let i = 0; i < N; i++) { const a = r(0, TAU), d = r(10.6, 14.2), x = Math.cos(a) * d * 0.88, z = Math.sin(a) * d - 1, tl = r(-0.06, 0.06); if (z > 7) { m4.makeScale(0, 0, 0); for (let j = 0; j < seg; j++) { im.setMatrixAt(i * seg + j, m4); jn.setMatrixAt(i * seg + j, m4); } for (let j = 0; j < 4; j++) lf.setMatrixAt(li++, m4); continue; } for (let j = 0; j < seg; j++) { m4.makeTranslation(x + tl * j, 0.5 + j, z); im.setMatrixAt(i * seg + j, m4); m4.makeTranslation(x + tl * j, 1 + j, z); jn.setMatrixAt(i * seg + j, m4); } for (let j = 0; j < 4; j++) { e.set(0, r(0, 6), r(-0.5, 0.5)); m4.compose(V(x + r(-0.7, 0.7), r(2.4, 5.6), z + 0.3), q.setFromEuler(e), V(0.5, 0.11, 0.17)); lf.setMatrixAt(li++, m4); } }
      g.add(im, jn, lf);
      for (const x of [-5.6, 5.6]) { const t = new T3.Group(); t.add(solid(CYL, '#b9bcc9', { p: [0, 0.5, 0], s: [0.24, 1, 0.24] })); t.add(solid(new T3.BoxGeometry(0.8, 0.55, 0.8), '#ffe9a8', { p: [0, 1.25, 0], mat: toon('#ffe9a8', { emissive: '#ffb84a', emissiveIntensity: 0.4 }), lineColor: '#8a8da0' })); t.add(solid(new T3.ConeGeometry(0.85, 0.5, 4), '#a4a8b8', { p: [0, 1.75, 0], r: [0, Math.PI / 4, 0] })); t.position.set(x, 0, -9.7); g.add(t); }
    },
    festival(g, r) {
      const stripe = (() => { const c = canvas(128, 32), x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#ff4f63'; x.fillRect(i * 16, 0, 16, 32); } return tex(c); })();
      for (const [x, z, ry] of [[-6.8, -12, 0.35], [-2.5, -13.9, 0.1], [2.5, -13.9, -0.1], [6.8, -12, -0.35], [-10, -5, 1.1], [10, -5, -1.1]]) { const t = new T3.Group(); t.add(solid(new T3.BoxGeometry(3, 1.1, 1.4), '#ffe2b8', { p: [0, 0.55, 0] })); for (const s of [-1, 1]) t.add(solid(CYL, '#c98a5a', { p: [s * 1.35, 1.4, 0.55], s: [0.07, 1.8, 0.07] })); t.add(solid(new T3.BoxGeometry(3.4, 0.16, 1.9), '#ff4f63', { mat: toon('#ffffff', { map: stripe }), p: [0, 2.35, 0.2], r: [0.22, 0, 0], lineColor: '#ff4f63' })); t.position.set(x, 0, z); t.rotation.y = ry; g.add(t); }
      const lm = new T3.MeshBasicMaterial({ color: '#ffcf6b' }); for (let i = 0; i < 17; i++) { const x = -8 + i, y = 3.3 - Math.cos(((i % 8) / 8) * TAU) * -0.28; g.add(solid(SPH, '#ff8a4a', { mat: i % 2 ? lm : new T3.MeshBasicMaterial({ color: '#ff7a6b' }), p: [x, y, -10.9], s: [0.27, 0.33, 0.27], cast: false })); } g.add(solid(CYL, '#5a3a5a', { p: [0, 3.65, -10.9], s: [0.02, 17, 0.02], r: [0, 0, Math.PI / 2], line: false, cast: false }));
    },
    sky(g, r) {
      const tower = (x, z, h, s, c) => { const t = new T3.Group(); t.add(solid(CYL, '#fff6fb', { p: [0, h / 2, 0], s: [0.85, h, 0.85], lineColor: '#c9a0c8' })); t.add(solid(new T3.ConeGeometry(1.15, 1.6, 24), c, { p: [0, h + 0.75, 0] })); t.add(ball('#ffd23e', [0, h + 1.6, 0], 0.17)); t.add(ball('#b98ad8', [0, h * 0.68, 0.8], [0.23, 0.36, 0.1], { line: false })); t.position.set(x, 0, z); t.scale.setScalar(s); g.add(t); };
      tower(-6.4, -12.6, 2.6, 1.1, '#ff8fb8'); tower(6.4, -12.6, 2.6, 1.1, '#8fb4ff'); tower(-3.4, -14, 3, 1, '#b99cff'); tower(3.4, -14, 3, 1, '#ffc46b'); g.add(solid(new T3.BoxGeometry(7.4, 2.1, 0.8), '#fff6fb', { p: [0, 1.05, -14], lineColor: '#c9a0c8' }));
      ['#ff8fa8', '#ffc46b', '#fff08a', '#9be59a', '#8fc8ff', '#c4a4ff'].forEach((c, i) => { const m = new T3.Mesh(new T3.TorusGeometry(10 - i * 0.5, 0.26, 8, 60, Math.PI), new T3.MeshBasicMaterial({ color: c })); m.position.set(0, -4.6, -26); g.add(m); });
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, c = cloud(Math.cos(a) * 12.8, -0.35, Math.sin(a) * 14.2 - 1, r(1.0, 1.7)); c.userData.drift = 0; g.add(c); }
    }
  };

  /* ---- 観客のひよこ ---- */
  class Crowd {
    constructor(g, st) {
      this.seat = [];
      const box = (x, y, z, w, h, d, c, ry) => { const m = solid(new T3.BoxGeometry(w, h, d), c, { p: [x, y, z], cast: false }); m.receiveShadow = true; if (ry) m.rotation.y = ry; g.add(m); };
      for (let k = 0; k < 3; k++) { const z = -9.3 - k * 0.92, h = 0.4 + k * 0.5; box(-0.95, h / 2, z, 7.3, h, 0.92, k % 2 ? st.stand2 : st.stand); for (let i = 0; i < 8; i++) this.seat.push([-0.95 + (i - 3.5) * 0.88 + (k % 2) * 0.24 - 0.12, h, z, 0]); }
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const x = s * (5.7 + k * 0.95), h = 0.4 + k * 0.5; box(x, h / 2, -0.8, 0.95, h, 12, k % 2 ? st.stand2 : st.stand); for (let i = 0; i < 13; i++) this.seat.push([x, h, -6.4 + i * 0.93 + (k % 2) * 0.3, -s * Math.PI / 2]); }
      const n = (this.n = this.seat.length), eye = new T3.SphereGeometry(1, 8, 6), low = new T3.SphereGeometry(1, 16, 12);
      const mk = (geo, mat, c) => { const m = new T3.InstancedMesh(geo, mat, c); m.frustumCulled = false; g.add(m); return m; };
      this.bodyM = mk(low, toon('#ffffff'), n); this.beakM = mk(new T3.ConeGeometry(1, 1.6, 8), toon('#ff9a3c'), n); this.eyeM = mk(eye, new T3.MeshBasicMaterial({ color: '#3a2430' }), n * 2); this.lineM = mk(low, new T3.MeshBasicMaterial({ color: '#b5832a', side: T3.BackSide }), n);
      const c = new T3.Color(), cols = [st.chick, '#fff3b0', '#ffd23e', '#ffffff', '#ffc9dc']; for (let i = 0; i < n; i++) this.bodyM.setColorAt(i, c.set(cols[(i * 7) % 10 > 6 ? (i * 7) % 5 : i % 3]));
      this.cheer = 0; this.ph = this.seat.map(() => Math.random() * 6); this.m = new T3.Matrix4(); this.p = new T3.Matrix4(); this.l = new T3.Matrix4();
    }
    update(t, dt, heat, look) {
      this.cheer = Math.max(0, this.cheer - dt * 0.55);
      const e = Math.min(1, heat + this.cheer), { m, p, l } = this;
      this.seat.forEach((s, i) => {
        const j = Math.abs(Math.sin(t * (3 + e * 6) + this.ph[i])), y = j * (0.05 + e * 0.5), sq = 1 + (j - 0.5) * (0.06 + e * 0.16), r = 0.36;
        const a = s[3] ? s[3] + (look ? Math.max(-0.7, Math.min(0.7, (look.z - s[2]) * 0.07 * -Math.sign(s[3]))) : 0) : look ? Math.max(-0.5, Math.min(0.5, (look.x - s[0]) * 0.06)) : 0;
        p.makeRotationY(a).setPosition(s[0], s[1] + r * 0.88 * sq + y, s[2]);
        const put = (mesh, k, x, yy, z, sx, sy, sz, rx) => { l.makeRotationX(rx || 0); l.scale(tmpS.set(sx, sy, sz)).setPosition(x, yy, z); m.multiplyMatrices(p, l); mesh.setMatrixAt(k, m); };
        put(this.bodyM, i, 0, 0, 0, r / Math.sqrt(sq), r * 0.92 * sq, r / Math.sqrt(sq)); put(this.lineM, i, 0, 0, 0, r * 1.075, r * 0.99 * sq, r * 1.075);
        put(this.beakM, i, 0, -0.01, r * 1.02, 0.085, 0.12, 0.06, Math.PI / 2); put(this.eyeM, i * 2, -0.12, 0.08, r * 0.9, 0.036, 0.048, 0.03); put(this.eyeM, i * 2 + 1, 0.12, 0.08, r * 0.9, 0.036, 0.048, 0.03);
      });
      for (const q of [this.bodyM, this.beakM, this.eyeM, this.lineM]) q.instanceMatrix.needsUpdate = true;
    }
  }
  const tmpS = V(1, 1, 1);

  /* ---- 粒子 ---- */
  const SPRITE = {
    star(g) { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 13 : 29; g[i ? 'lineTo' : 'moveTo'](32 + Math.cos(a) * r, 33 + Math.sin(a) * r); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); g.fill(); },
    puff(g) { g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 27, 0, TAU); g.fill(); },
    heart(g) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 56); g.bezierCurveTo(-6, 28, 12, 2, 32, 20); g.bezierCurveTo(52, 2, 70, 28, 32, 56); g.fill(); },
    petal(g) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 32, 14, 27, 0.4, 0, TAU); g.fill(); },
    ring(g) { g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(32, 32, 27, 0, TAU); g.stroke(); }
  };
  class Particles {
    constructor(scene) {
      this.kinds = {};
      for (const k in SPRITE) { const c = canvas(64, 64); SPRITE[k](c.getContext('2d')); const n = k === 'ring' ? 14 : 110; const m = new T3.InstancedMesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, alphaTest: 0.02 }), n); m.frustumCulled = false; m.renderOrder = 5; m.setColorAt(0, new T3.Color('#fff')); m.visible = false; const z0 = new T3.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) m.setMatrixAt(i, z0); scene.add(m); this.kinds[k] = { m, n, i: 0, p: Array.from({ length: n }, () => ({ life: 0 })) }; }
      this.q = new T3.Quaternion(); this.q2 = new T3.Quaternion(); this.m4 = new T3.Matrix4(); this.z = V(0, 0, 1); this.c = new T3.Color(); this.pos = V(0, 0, 0); this.sc = V(0, 0, 0);
    }
    add(kind, o) { const K = this.kinds[kind], p = K.p[K.i]; K.m.setColorAt(K.i, this.c.set((o && o.color) || '#ffffff')); K.m.instanceColor.needsUpdate = true; K.live = K.m.visible = true; K.i = (K.i + 1) % K.n; Object.assign(p, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, size: 0.3, grow: 0, life: 0.6, max: o.life || 0.6, rot: rand(0, 6), vr: rand(-6, 6), color: '#ffffff', flat: false }, o); }
    burst(kind, x, y, z, n, o) { o = o || {}; for (let i = 0; i < n; i++) { const a = rand(0, TAU), u = rand(-0.3, 1), s = rand(0.5, 1) * (o.speed || 4), h = Math.sqrt(1 - Math.min(1, u * u)); this.add(kind, { x, y, z, vx: Math.cos(a) * h * s, vy: u * s + (o.up || 0), vz: Math.sin(a) * h * s, g: o.g === undefined ? 6 : o.g, drag: o.drag || 1.5, size: rand(0.6, 1.2) * (o.size || 0.28), life: rand(0.6, 1) * (o.life || 0.7), max: o.life || 0.7, color: Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : o.color || '#ffffff' }); } }
    update(dt, cam) {
      for (const k in this.kinds) { const K = this.kinds[k]; if (!K.live) continue; let n = 0; K.p.forEach((p, i) => {
        if (p.life <= 0 && !p.on) return; p.on = p.life > 0; n++; // 消えた粒は、最後に1回だけ大きさ0を書く
        if (p.life > 0) { p.life -= dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; p.size += p.grow * dt; if (p.y < 0.05 && p.g > 0) { p.y = 0.05; p.vy *= -0.4; } }
        const f = p.life > 0 ? (p.grow ? 1 : Math.min(1, (p.life / p.max) * 2.4)) : 0;
        if (p.flat) this.q.setFromAxisAngle(this.pos.set(1, 0, 0), -Math.PI / 2); else this.q.copy(cam.quaternion).multiply(this.q2.setFromAxisAngle(this.z, p.rot));
        if (k === 'ring' && p.life > 0 && p.life / p.max < 0.12) this.sc.setScalar(0); else this.sc.setScalar(p.size * f || 0);
        this.m4.compose(this.pos.set(p.x || 0, p.y || 0, p.z || 0), this.q, this.sc); K.m.setMatrixAt(i, this.m4);
      }); K.m.instanceMatrix.needsUpdate = true; if (!n) K.live = K.m.visible = false; }
    }
  }

  /* ---- ワールド ---- */
  const BALL = 0.15, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  class World {
    constructor(cv) {
      const r = (this.r = new T3.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }));
      r.shadowMap.enabled = true; r.shadowMap.type = T3.PCFSoftShadowMap; r.outputColorSpace = T3.SRGBColorSpace;
      this.scene = new T3.Scene(); this.cam = new T3.PerspectiveCamera(36, 1, 0.5, 120);
      this.hemi = new T3.HemisphereLight('#ffffff', '#e6ddff', 1.8); this.sun = new T3.DirectionalLight('#ffffff', 2); this.sun.position.set(5, 13, 6); this.sun.castShadow = true;
      const sc = this.sun.shadow.camera; sc.left = -8; sc.right = 8; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 34; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -0.0015; this.sun.shadow.normalBias = 0.03;
      this.scene.add(this.hemi, this.sun);
      this.net = net(); this.scene.add(this.net);
      this.fx = new Particles(this.scene); this.stages = {}; this.t = 0; this.heat = 0;
      this.makeBall(); this.makeGuides();
      this.camPos = V(0, 14, 20); this.camLook = V(0, 0.4, 0); this.shake = 0; this.fov = 36; this.mode = 'play'; this.punch = 0; this.follow = 0; this.low = 0;
      this.resize();
    }
    resize() {
      const w = innerWidth, h = innerHeight; this.aspect = w / h;
      this.r.setPixelRatio(Math.min(root.devicePixelRatio || 1, [2, 1.5, 1][this.low])); this.r.setSize(w, h, false);
      this.cam.aspect = this.aspect; this.cam.updateProjectionMatrix();
      this.fit();
    }
    /* 得点表とボタンの間の空いた所に、コート全体がいちばん大きく収まるカメラを決める */
    fit() {
      const w = innerWidth, h = innerHeight, tall = w / h < 0.85, u = Math.max(0.84, Math.min(1.35, Math.min(w, h) / 390)), c = new T3.PerspectiveCamera(36, w / h, 0.5, 120);
      const top = tall ? 1 - (2 * 128 * Math.min(u, 1.1)) / h : 0.7, safe = parseFloat(getComputedStyle(document.getElementById('hud')).getPropertyValue('padding-bottom')) || 0, bot = tall ? -1 + (2 * (196 * u + safe)) / h : -0.82, wd = tall ? 0.985 : 0.98; let best = null;
      for (let pitch = tall ? 0.72 : 0.56; pitch <= (tall ? 0.98 : 0.66); pitch += 0.04) for (let lo = 9, hi = 46, i = 0; i < 16; i++) {
        const d = (lo + hi) / 2; let a = -8, b = 8, near, far, side; for (let j = 0; j < 14; j++) { const oz = (a + b) / 2; c.position.set(0, Math.sin(pitch) * d, Math.cos(pitch) * d + oz); c.lookAt(0, 0, oz); c.updateMatrixWorld(); near = V(3.2, 0, 7.05).project(c); far = V(0, 0.9, -6.9).project(c).y; side = near.x; if (near.y + far > top + bot) b = oz; else a = oz; }
        const ok = near.y >= bot && far <= top && side <= wd; if (ok) { hi = d; const s = { pitch, d, oz: a }; if (!best || d < best.d - 0.25) best = s; } else lo = d;
      }
      this.view = best || { pitch: 0.8, d: 30, oz: 1 };
    }
    setLow(n) { const sh = n < 2, was = this.low < 2; this.low = n; if (sh !== was) { this.r.shadowMap.enabled = this.sun.castShadow = sh; this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } this.resize(); }
    setStage(id) {
      const inKame = (m, r) => { for (; m; m = m.parent) if (m === r) return true; return false; };
      if (this.stageId === id) return; this.stageId = id;
      if (this.stage) this.stage.g.visible = false;
      const st = M.data.STAGES[id];
      if (!this.stages[id]) {
        const g = new T3.Group(); this.scene.add(g); g.add(courtTex(st));
        const isl = solid(new T3.CylinderGeometry(1, 0.93, 1.6, 64), st.ground, { p: [0, -0.8, -1], s: [13.2, 1, 14.8], cast: false }); isl.receiveShadow = true; g.add(isl);
        const apron = new T3.Mesh(new T3.PlaneGeometry(10.4, 17.4), toon(st.out)); apron.rotation.x = -Math.PI / 2; apron.position.y = 0.006; apron.receiveShadow = true; g.add(apron);
        PROPS[id](g, seeded(id.length * 991 + 7)); g.updateMatrixWorld(true); g.traverse(m => { if (m.geometry === SPH || m.geometry === SPM) { const s = m.getWorldScale(tmpS); if (Math.max(s.x, s.y, s.z) < 0.5) m.geometry = SMALL; } });
        const crowd = new Crowd(g, st), kame = new Char('kame'); g.add(kame.root); g.add(solid(CYL, '#ffffff', { p: [3.62, 0.45, -8.9], s: [0.8, 0.9, 0.8], lineColor: '#b0a0c8' })); g.add(solid(CYL, '#ff5d73', { p: [3.62, 0.62, -8.9], s: [0.82, 0.14, 0.82], line: false }));
        let fx = null; if (st.fx === 'rain') { const n = 90; fx = new T3.InstancedMesh(new T3.PlaneGeometry(0.025, 0.7), new T3.MeshBasicMaterial({ color: '#d8f4ff', transparent: true, opacity: 0.5 }), n); fx.frustumCulled = false; fx.d = Array.from({ length: n }, () => [rand(-7, 7), rand(0, 9), rand(-13, 9)]); g.add(fx); }
        const bg = canvas(8, 256), b = bg.getContext('2d'), gr = b.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, st.sky[0]); gr.addColorStop(0.42, st.sky[1]); gr.addColorStop(1, st.sky[1]); b.fillStyle = gr; b.fillRect(0, 0, 8, 256);
        this.stages[id] = { g, crowd, kame, fx, st, bg: tex(bg) };
      }
      this.recent = [id].concat((this.recent || []).filter(k => k !== id)); this.recent.splice(3).forEach(k => { const o = this.stages[k]; if (!o) return; this.scene.remove(o.g); o.g.traverse(m => { if (m.material && m.material.map && !m.material.isShaderMaterial && o.g !== m && !inKame(m, o.kame.root)) { m.material.map.dispose(); m.material.dispose(); } if (m.geometry && m.geometry !== SPH && m.geometry !== CYL && m.geometry !== SPM && m.geometry !== SMALL) m.geometry.dispose(); }); o.bg.dispose(); delete this.stages[k]; });
      const S = (this.stage = this.stages[id]); S.g.visible = true; this.scene.background = S.bg;
      this.hemi.color.set(st.light); this.hemi.groundColor.set(st.night ? '#8f8ae0' : '#ffe9f4'); this.hemi.intensity = st.amb * 1.6; this.sun.color.set(st.light); this.sun.intensity = st.sun * 1.15;
    }
    makeBall() {
      const c = canvas(256, 128), g = c.getContext('2d'); g.fillStyle = '#f6ff4d'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#8a9a1c'; for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(i * 32 + (j % 2) * 16 + 8, 18 + j * 31, 6.5, 6.5, 0, 0, TAU); g.fill(); }
      const mat = new T3.MeshToonMaterial({ map: tex(c), gradientMap: toon('#fff').gradientMap, emissive: '#c8d020', emissiveIntensity: 0.35 }), mk = () => { const b = solid(SPH, '#c8b400', { mat, s: [BALL, BALL, BALL] }); this.scene.add(b); return b; };
      this.ball = mk(); this.ballX = new T3.Mesh(SPH, new T3.MeshBasicMaterial({ color: '#f6ff4d', transparent: true, opacity: 0.8, depthFunc: T3.GreaterDepth, depthWrite: false })); this.ballX.renderOrder = 6; this.ball.add(this.ballX); this.fakes = [0, 1, 2, 3].map(mk); this.fakes.forEach(f => (f.visible = false));
      const dot = canvas(64, 64), d = dot.getContext('2d'); d.fillStyle = '#fff'; d.beginPath(); d.arc(32, 32, 30, 0, TAU); d.fill(); const dt = tex(dot);
      this.blob = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicMaterial({ map: dt, color: '#1a1030', transparent: true, opacity: 0.4, depthWrite: false })); this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.03; this.scene.add(this.blob);
      this.trailN = 26; this.trail = new T3.InstancedMesh(new T3.SphereGeometry(1, 10, 8), new T3.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), this.trailN); this.trail.frustumCulled = false; this.trail.setColorAt(0, new T3.Color('#fff')); this.scene.add(this.trail); this.tp = []; this.trailColor = '#ffffff'; this.trailW = 1;
    }
    makeGuides() {
      const flat = (geo, color, op, y) => { const m = new T3.Mesh(geo, new T3.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.visible = false; m.renderOrder = 1; this.scene.add(m); return m; };
      this.land = flat(new T3.RingGeometry(0.2, 0.3, 32), '#ffffff', 0.85, 0.034); this.land.add(new T3.Mesh(new T3.CircleGeometry(0.1, 20), this.land.material));
      this.iceSpot = flat(new T3.CircleGeometry(1.7, 40), '#c8f4ff', 0.75, 0.028);
      const bc = canvas(256, 256), g = bc.getContext('2d'); ['#ff5d8a', '#ffffff', '#ffd23e'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(128, 128, [124, 88, 50][i], 0, TAU); g.fill(); });
      this.bowl = flat(new T3.PlaneGeometry(1.9, 1.9), '#ffffff', 0.95, 0.03); this.bowl.material.map = tex(bc);
      /* 打点ゾーン: 色と一文字で、合うボタンを教える */
      this.zoneT = {}; const zoneT = (k, c, t, ink) => { const cv = canvas(256, 256), g = cv.getContext('2d'); g.translate(128, 128); const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); }; disc(126, '#ffffff'); disc(112, c); disc(84, 'rgba(255,255,255,.28)'); disc(76, c); g.fillStyle = ink || '#fff'; g.font = '400 92px "Mochiy Pop One",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (t) g.fillText(t, 0, 8); this.zoneT[k] = tex(cv); };
      this.letters = () => { const old = Object.values(this.zoneT); for (const k in M.data.KEYS) { const q = M.data.KEYS[k]; zoneT(k, q.c, q.k, q.ink); } zoneT('none', '#8a7f9c', ''); zoneT('go', '#ffc21a', ''); zoneT('out', '#3a2430', '×'); if (this.zone) this.zone.material.map = this.zoneT.none; old.forEach(t => t.dispose()); }; this.letters(); // 字がおくれて届いたら、もう一度かく
      this.zone = flat(new T3.PlaneGeometry(1.5, 1.5), '#ffffff', 0.9, 0.04); this.zone.material.map = this.zoneT.none; this.zone.renderOrder = 2;
      this.aura = flat(new T3.RingGeometry(0.52, 0.66, 40, 1, Math.PI / 2, TAU), '#ffffff', 0.95, 0.05); this.aura.renderOrder = 3; this.auraBg = flat(new T3.CircleGeometry(0.62, 32), '#ffffff', 0.3, 0.045); this.auraBg.renderOrder = 3;
      const ac = canvas(128, 128), h = ac.getContext('2d'); h.translate(64, 64); for (const [w, c] of [[17, '#3a2430'], [9, '#fff']]) { h.strokeStyle = c; h.lineWidth = w; h.beginPath(); h.arc(0, 0, 42, 0, TAU); h.stroke(); for (let i = 0; i < 4; i++) { h.rotate(Math.PI / 2); h.beginPath(); h.moveTo(0, 26); h.lineTo(0, 54); h.stroke(); } }
      this.aim = flat(new T3.PlaneGeometry(1.15, 1.15), '#ffffff', 1, 0.05); this.aim.material.map = tex(ac); this.aim.renderOrder = 3;
      this.nvz = flat(new T3.PlaneGeometry(6.1, 2.13), '#ff2d55', 0.4, 0.026); this.nvz.position.z = 1.065;
    }
    makeMe() { const c = canvas(256, 256), g = c.getContext('2d'); g.translate(128, 128); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(0, 0, 104, 0, TAU); g.fill(); g.lineWidth = 16; g.strokeStyle = '#ffffff'; g.stroke(); const m = new T3.Mesh(new T3.PlaneGeometry(1.7, 1.7), new T3.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, opacity: 0.85 })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; this.scene.add(m); return m; }
    /* 画面座標(CSSピクセル) */
    project(x, y, z) { const v = V(x, y, z).project(this.cam); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }
    drawBall(b, dt, show, k) { // k: まだ計算していない端数の時間。その分だけ先へずらして描く
      const vx = k && !b.held && !(b.hold > 0) ? b.vx * k : 0, vy = vx || k && !b.held && !(b.hold > 0) ? b.vy * k : 0, vz = k && !b.held && !(b.hold > 0) ? b.vz * k : 0;
      this.ball.visible = show; this.blob.visible = show;
      this.fakes.forEach((f, i) => { const q = show && b.fakes && b.fakes[i]; f.visible = !!q && q.bounces < 1; if (f.visible) f.position.set(q.x, q.y, q.z); });
      if (show) {
        let ox = 0, oy = 0;
        if (b.special === 'tornado' && b.bounces === 0) { const k = Math.min(1, Math.abs(b.z) / 4) * 0.55, a = this.t * 17; ox = Math.cos(a) * k; oy = Math.sin(a) * k; }
        this.ball.position.set(b.x + vx + ox, Math.max(0.12, b.y + vy + oy), b.z + vz); const s = b.special === 'meteor' ? 0.42 : b.special === 'cannon' ? 0.24 : BALL; this.ball.scale.setScalar(s);
        this.ball.rotation.x += b.vz * dt * 2; this.ball.rotation.y += 3 * dt;
        this.blob.position.x = b.x + vx; this.blob.position.z = b.z + vz; this.blob.scale.setScalar(Math.max(0.26, 0.5 - b.y * 0.05) * (s / BALL) * 0.9);
        this.tp.unshift({ x: this.ball.position.x, y: this.ball.position.y, z: this.ball.position.z, c: this.trailColor, w: this.trailW }); if (this.tp.length > this.trailN) this.tp.pop();
      } else this.tp.length = 0;
      const m = this.fx.m4, c = this.fx.c; for (let i = 0; i < this.trailN; i++) { const p = this.tp[i]; if (p && i) { const s = 0.15 * (1 - i / this.trailN) * (this.ball.scale.x / BALL) * (p.w || 1); m.makeScale(s, s, s).setPosition(p.x, p.y, p.z); this.trail.setColorAt(i, c.set(p.c === 'rainbow' ? `hsl(${(this.t * 500 + i * 22) % 360},95%,65%)` : p.c)); } else m.makeScale(0, 0, 0); this.trail.setMatrixAt(i, m); } this.trail.instanceMatrix.needsUpdate = true; this.trail.instanceColor.needsUpdate = true;
    }
    bounceFx(x, z, big, color) { this.fx.add('ring', { x, y: 0.04, z, size: 0.25, grow: big ? 7 : 3.2, life: 0.32, max: 0.32, flat: true, vr: 0, color: color || '#ffffff' }); this.fx.burst('puff', x, 0.1, z, big ? 12 : 4, { size: big ? 0.4 : 0.2, speed: big ? 4 : 1.6, g: 1, life: 0.4 }); }
    camera(dt, px, foc) {
      const c = this.cam, P = this.camPos, L = this.camLook; let tp, tl, fov = 36, k = 1 - Math.pow(0.02, dt);
      if (this.mode === 'focus' && foc) { const a = foc.a || 0, d = (foc.d || 7.5) * Math.max(1, 0.62 / this.aspect); tp = V(foc.x + Math.sin(a) * d, foc.y + (foc.h === undefined ? 1.6 : foc.h), foc.z + Math.cos(a) * d); tl = V(foc.x, foc.y + (foc.ly || 0), foc.z); k = foc.snap ? 1 : 1 - Math.pow(0.0025, dt); foc.snap = false; }
      else { const q = this.view; this.follow += (clamp(px, -3.6, 3.6) * 0.2 + Math.sign(px) * clamp(Math.abs(px) - 2.6, 0, 1.6) * 0.85 - this.follow) * (1 - Math.pow(0.03, dt)); tp = V(this.follow, Math.sin(q.pitch) * q.d, Math.cos(q.pitch) * q.d + q.oz); tl = V(this.follow * 0.9, 0, q.oz); if (this.mode === 'snap') { k = 1; this.mode = 'play'; } }
      P.lerp(tp, k); L.lerp(tl, k); this.punch *= Math.pow(0.004, dt); this.shake *= Math.pow(0.0025, dt);
      const s = M.calm ? 0 : this.shake; c.position.copy(P).add(tmpS.set(rand(-s, s), rand(-s, s), 0)); c.fov = fov - (M.calm ? 0 : this.punch); c.lookAt(L); c.updateProjectionMatrix(); c.updateMatrixWorld();
    }
    setWide(v) { this.wide = !!v; }
    /* 画面の点(CSSピクセル)が床のどこか */
    floorAt(px, py) { const v = V((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position), k = -this.cam.position.y / v.y; return k > 0 ? { x: this.cam.position.x + v.x * k, z: this.cam.position.z + v.z * k } : null; }
    render(dt, look) {
      this.t += dt; const S = this.stage; if (S) {
        S.crowd.update(this.t, dt, this.heat, look); S.kame.update({ x: 3.62, z: -8.9, vx: 0, vz: 0, face: -0.25, hand: 1, soon: 9 }, dt); S.kame.root.position.y = 0.92;
        S.g.children.forEach(o => { if (o.userData.drift) { o.position.x += o.userData.drift * dt; if (o.position.x > 17) o.position.x = -17; } });
        if (S.fx) { S.fx.d.forEach((d, i) => { d[1] -= 11 * dt; if (d[1] < 0) d[1] = 9; this.fx.m4.makeTranslation(d[0], d[1], d[2]); S.fx.setMatrixAt(i, this.fx.m4); }); S.fx.instanceMatrix.needsUpdate = true; }
        const f = S.st.fx; if (!M.calm && Math.random() < dt * 2.4) { if (f === 'leaf') this.fx.add('petal', { x: rand(-6, 6), y: rand(4, 6), z: rand(-10, 4), vx: 0.7, vy: -0.7, size: 0.24, life: 5, max: 5, color: '#9fdc6a', vr: 1.5 }); if (f === 'spark' || f === 'star') this.fx.add('star', { x: rand(-7, 7), y: rand(1, 5), z: rand(-15, -7), size: 0.16, life: 1.2, max: 1.2, color: f === 'star' ? '#fff2b0' : '#ffb6e0', vr: 1 }); if (f === 'firework' && Math.random() < 0.34) this.fx.burst('star', rand(-7, 7), rand(3.4, 5.4), -20, 24, { size: 0.42, speed: 4.4, g: 1.5, life: 1.2, color: ['#ff6b8a', '#ffe14a', '#7fe0ff'][(Math.random() * 3) | 0] }); }
      }
      this.fx.update(dt, this.cam); this.r.render(this.scene, this.cam);
    }
  }
  /* キャラクターの顔写真(HUDやカード用) */
  function portraits() {
    const N = 256, r = new T3.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(N, N, false); r.outputColorSpace = T3.SRGBColorSpace;
    const s = new T3.Scene(); s.add(new T3.HemisphereLight('#ffffff', '#ffe9f4', 1.9)); const l = new T3.DirectionalLight('#fff6e0', 2); l.position.set(3, 6, 5); s.add(l);
    const c = new T3.PerspectiveCamera(24, 1, 0.1, 50), out = {};
    for (const id of Object.keys(M.data.CHARS).concat('inko', 'kame')) { const ch = new Char(id); s.add(ch.root); out[id] = {}; for (const ex of ['normal', 'happy', 'sad', 'star']) { ch.feel(ex, 9); for (let i = 0; i < 20; i++) ch.update({ x: 0, z: 0, vx: 0, vz: 0, face: 0.18, hand: 1, soon: 9 }, 1 / 60); const tall = id === 'usa' ? 0.24 : 0, near = id === 'kame' ? 1.9 : 0; c.position.set(0, 1.35 + tall - near * 0.1, 6.1 + tall * 4 - near); c.lookAt(0, 0.98 + tall - near * 0.1, 0); r.render(s, c); out[id][ex] = r.domElement.toDataURL(); } s.remove(ch.root); ch.dispose(); }
    const pads = {}; for (const p of M.data.PADDLES) { const g = M.models.paddle(p.id); g.scale.setScalar(2.1); g.rotation.set(0.1, 0.4, -0.45); g.position.set(-0.32, 0.12, 0); s.add(g); c.position.set(0, 0.9, 5); c.lookAt(0, 0.86, 0); r.render(s, c); pads[p.id] = r.domElement.toDataURL(); s.remove(g); }
    r.dispose(); r.forceContextLoss(); return { faces: out, pads };
  }
  M.stage = { World, portraits, rand };
})(window);
