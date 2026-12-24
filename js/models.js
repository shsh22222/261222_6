/* もふもふオープン: キャラクターとパドルの3Dモデル(すべてコードで生成) */
(function (root) {
  'use strict';
  const M = (root.MOFU = root.MOFU || {});
  const T3 = root.THREE;
  const V = (x, y, z) => new T3.Vector3(x, y, z);
  const TAU = Math.PI * 2;

  /* ---- 素材 ---- */
  const ramp = new T3.DataTexture(new Uint8Array([150, 205, 246, 255]), 4, 1, T3.RedFormat);
  ramp.minFilter = ramp.magFilter = T3.LinearFilter; ramp.needsUpdate = true;
  const cache = {};
  function toon(color, o) {
    if (o && o.map) return new T3.MeshToonMaterial(Object.assign({ color, gradientMap: ramp }, o)); // 絵つきは使い回さない(キーを作るのにPNG化が走り、捨てられなくなる)
    const key = color + JSON.stringify(o || {});
    return cache[key] || (cache[key] = new T3.MeshToonMaterial(Object.assign({ color, gradientMap: ramp }, o)));
  }
  function outlineMat(color, w) {
    const key = 'ol' + color + w;
    if (cache[key]) return cache[key];
    const c = new T3.Color(color).multiplyScalar(0.42);
    return (cache[key] = new T3.ShaderMaterial({
      uniforms: { c: { value: c }, w: { value: w || 0.0019 } }, side: T3.BackSide,
      vertexShader: 'uniform float w; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal); p.xyz += n * w * -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c,1.0);\n#include <colorspace_fragment>\n }'
    }));
  }
  /* 影と輪郭線つきのメッシュ */
  function solid(geo, color, o) {
    o = o || {};
    const m = new T3.Mesh(geo, o.mat || toon(color));
    m.castShadow = o.cast !== false;
    if (o.line !== false) { const l = new T3.Mesh(geo, outlineMat(o.lineColor || color)); l.renderOrder = -1; m.add(l); }
    if (o.p) m.position.set(...o.p);
    if (o.s) m.scale.set(...o.s);
    if (o.r) m.rotation.set(...o.r);
    return m;
  }
  const SPH = new T3.SphereGeometry(1, 28, 20), SPM = new T3.SphereGeometry(1, 16, 12); // SPM=小さい部品用
  const CYL = new T3.CylinderGeometry(1, 1, 1, 14);
  const ball = (color, p, s, o) => solid(Math.max(...[].concat(s)) < 0.2 ? SPM : SPH, color, Object.assign({ p, s: Array.isArray(s) ? s : [s, s, s] }, o));

  /* ---- おもち型ボディ ---- */
  function profile(d) {
    return y => {
      const t = Math.min(1, Math.max(0, y / d.h)), s = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 2.7)), 1 / 2.7);
      return (d.wb + (d.wt - d.wb) * t * t * (3 - 2 * t)) * s;
    };
  }
  function bodyGeo(d) {
    const R = profile(d), pts = [], N = 40;
    for (let i = 0; i <= N; i++) { const y = d.h * (0.5 - 0.5 * Math.cos((Math.PI * i) / N)); pts.push(new T3.Vector2(Math.max(0.0001, R(y)), y)); }
    const g = new T3.LatheGeometry(pts, 56, -Math.PI, TAU);
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / d.h);
    // 継ぎ目の法線をそろえる
    const n = g.attributes.normal, rows = pts.length;
    for (let j = 0; j < rows; j++) { const a = j, b = 56 * rows + j; const x = (n.getX(a) + n.getX(b)) / 2, y = (n.getY(a) + n.getY(b)) / 2, z = (n.getZ(a) + n.getZ(b)) / 2; n.setXYZ(a, x, y, z); n.setXYZ(b, x, y, z); }
    return g;
  }
  const FACE_A = 1.05; // 顔デカールの左右の角度(ラジアン)
  function faceGeo(d) {
    const R = profile(d), NX = 22, NY = 16, pos = [], uv = [], nor = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const y = d.f0 + ((d.f1 - d.f0) * j) / NY, a = -FACE_A + (2 * FACE_A * i) / NX, r = R(y) + 0.006;
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push(i / NX, j / NY); nor.push(Math.sin(a), 0, Math.cos(a));
      if (i < NX && j < NY) { const k = j * (NX + 1) + i; idx.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1); }
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return g;
  }
  function tex(cv) { const t = new T3.CanvasTexture(cv); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; return t; }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* 体の模様。at(角度(度), 高さ0〜1) でキャンバス座標にする。0度が正面 */
  function skin(d, paint) {
    const c = canvas(1024, 512), g = c.getContext('2d');
    g.fillStyle = d.color; g.fillRect(0, 0, 1024, 512);
    const at = (a, y) => [512 + (a / 360) * 1024, 512 - y * 512];
    const el = (a, y, ra, ry, color, rot) => { g.fillStyle = color; g.beginPath(); const p = at(a, y); g.ellipse(p[0], p[1], (ra / 360) * 1024, ry * 512, rot || 0, 0, TAU); g.fill(); };
    const poly = (list, color) => { g.fillStyle = color; g.beginPath(); list.forEach((q, i) => { const p = at(q[0], q[1]); i ? g.lineTo(...p) : g.moveTo(...p); }); g.closePath(); g.fill(); };
    if (paint) paint({ g, at, el, poly });
    return tex(c);
  }

  /* ---- キャラクターの設計図 ---- */
  const DEF = {
    ham: { h: 1.22, wb: 0.62, wt: 0.53, f0: 0.42, f1: 1.06, color: '#f4ab62', limb: '#f4ab62', foot: '#ffb9c0', eye: 0.3, ey: 0.45, mouth: 'ham', nose: '#e8798a',
      paint: ({ el, poly, g }) => { el(0, 0.2, 52, 0.33, '#fff6e6'); el(-24, 0.47, 25, 0.16, '#fff6e6'); el(24, 0.47, 25, 0.16, '#fff6e6'); el(180, 0.62, 15, 0.42, '#c97a3c'); poly([[-7, 1], [7, 1], [2.5, 0.66], [-2.5, 0.66]], '#c97a3c'); } },
    usa: { h: 1.2, wb: 0.54, wt: 0.47, f0: 0.4, f1: 1.04, color: '#fffafc', limb: '#fffafc', foot: '#fffafc', eye: 0.29, ey: 0.46, mouth: 'usa', nose: '#ff7fa8', line: '#c98ba4',
      paint: ({ el }) => { el(0, 0.18, 40, 0.26, '#ffe6ef'); } },
    pen: { h: 1.3, wb: 0.6, wt: 0.47, f0: 0.5, f1: 1.14, color: '#4a73cf', limb: '#4a73cf', foot: '#ffa836', eye: 0.27, ey: 0.46, mouth: 'beak',
      paint: ({ el }) => { el(0, 0.3, 58, 0.38, '#ffffff'); el(-21, 0.62, 23, 0.17, '#ffffff'); el(21, 0.62, 23, 0.17, '#ffffff'); } },
    kero: { h: 1.02, wb: 0.64, wt: 0.58, f0: 0.3, f1: 0.98, color: '#7ed063', limb: '#7ed063', foot: '#7ed063', eye: 0, ey: 0.55, mouth: 'frog',
      paint: ({ el }) => { el(0, 0.2, 55, 0.34, '#f4ffd9'); el(150, 0.6, 9, 0.08, '#5cae48'); el(195, 0.74, 7, 0.06, '#5cae48'); el(-150, 0.45, 8, 0.07, '#5cae48'); el(180, 0.4, 6, 0.05, '#5cae48'); } },
    neko: { h: 1.22, wb: 0.56, wt: 0.5, f0: 0.42, f1: 1.06, color: '#9aa0bd', limb: '#9aa0bd', foot: '#ffffff', eye: 0.31, ey: 0.46, mouth: 'cat', nose: '#ff8fa3',
      paint: ({ el, poly }) => { const k = '#6d7396'; el(0, 0.2, 46, 0.33, '#ffffff'); el(0, 0.48, 24, 0.11, '#ffffff'); for (const a of [-11, 0, 11]) poly([[a - 3.4, 1], [a + 3.4, 1], [a + 1, 0.76], [a - 1, 0.76]], k); for (const y of [0.3, 0.48, 0.66]) for (const s of [-1, 1]) poly([[180 * s - s * 0, y + 0.05], [180 * s, y - 0.05], [s * 112, y - 0.01], [s * 112, y + 0.015]], k); } },
    pan: { h: 1.28, wb: 0.68, wt: 0.58, f0: 0.46, f1: 1.12, color: '#fffdf8', limb: '#3d4052', foot: '#3d4052', eye: 0.3, ey: 0.47, mouth: 'bear', nose: '#2d2f3d', line: '#8d90a5', white: true,
      paint: ({ el, g }) => { el(-20, 0.63, 10.5, 0.105, '#3d4052', 0.5); el(20, 0.63, 10.5, 0.105, '#3d4052', -0.5); g.fillStyle = '#3d4052'; g.fillRect(0, 512 - 0.47 * 512, 1024, 0.17 * 512); el(0, 0.385, 46, 0.12, '#fffdf8'); } },
    shiba: { h: 1.24, wb: 0.59, wt: 0.52, f0: 0.42, f1: 1.08, color: '#eb9a4b', limb: '#eb9a4b', foot: '#ffffff', eye: 0.3, ey: 0.5, mouth: 'dog', nose: '#33262a',
      paint: ({ el }) => { el(0, 0.2, 50, 0.32, '#fff8ea'); el(-25, 0.45, 23, 0.15, '#fff8ea'); el(25, 0.45, 23, 0.15, '#fff8ea'); el(0, 0.47, 17, 0.11, '#fff8ea'); el(-17, 0.79, 6, 0.035, '#fff8ea'); el(17, 0.79, 6, 0.035, '#fff8ea'); } },
    hiyo: { h: 1.24, wb: 0.68, wt: 0.6, f0: 0.48, f1: 1.12, color: '#ffd94a', limb: '#ffd94a', foot: '#ff9a3c', eye: 0.34, ey: 0.5, mouth: 'beak',
      paint: ({ el }) => { el(0, 0.16, 46, 0.24, '#fff0a8'); } },
    inko: { h: 1.2, wb: 0.5, wt: 0.47, f0: 0.46, f1: 1.1, color: '#7ed957', limb: '#58b94a', foot: '#ffa8b8', eye: 0.31, ey: 0.5, mouth: 'beak',
      paint: ({ el, poly }) => { poly([[-180, 0.62], [180, 0.62], [180, 1], [-180, 1]], '#ffe45c'); el(0, 0.6, 62, 0.13, '#ffe45c'); for (const y of [0.7, 0.79, 0.88]) for (let a = 80; a < 280; a += 20) el(a, y, 6, 0.018, '#4a4a3a'); el(-14, 0.46, 3.4, 0.03, '#4a6fe0'); el(14, 0.46, 3.4, 0.03, '#4a6fe0'); } },
    kame: { h: 1.0, wb: 0.5, wt: 0.44, f0: 0.34, f1: 0.88, color: '#9fd98a', limb: '#9fd98a', foot: '#9fd98a', eye: 0.28, ey: 0.5, mouth: 'dot',
      paint: ({ el }) => { el(0, 0.2, 48, 0.3, '#fff3cf'); } }
  };

  /* ---- 顔 ---- */
  function drawFace(id, ex) {
    const d = DEF[id], W = 420, H = 270, Z = 1.32, c = canvas(W * 1.6, H * 1.6), g = c.getContext('2d');
    const cx = W / 2, ink = '#3a2430', ey = H * (1 - d.ey), dx = (d.eye * W * 0.66) / Z;
    g.scale(1.6, 1.6); // 目・鼻・口を少し大きめに描く
    { const oy = d.mouth === 'frog' ? H * 0.42 : ey + 14; g.translate(cx, oy); g.scale(Z, Z); g.translate(-cx, -oy); }
    g.lineCap = g.lineJoin = 'round';
    const eyeY = d.mouth === 'frog' ? H * 0.3 : ey;
    // ほっぺ
    g.fillStyle = id === 'kero' ? 'rgba(255,150,150,.75)' : 'rgba(255,120,140,.55)';
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * (Math.max(dx, 62) + 27), eyeY + 34, 21, 13.5, 0, 0, TAU); g.fill(); }
    const L = (w, pts, col) => { g.strokeStyle = col || ink; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => (i ? (p.length > 2 ? g.quadraticCurveTo(...p) : g.lineTo(...p)) : g.moveTo(...p))); g.stroke(); };
    if (dx) for (const s of [-1, 1]) {
      const x = cx + s * dx, y = eyeY;
      if (ex === 'happy') L(9, [[x - 19, y + 8], [x, y - 24, x + 19, y + 8]]);
      else if (ex === 'blink') L(8, [[x - 17, y + 2], [x, y + 12, x + 17, y + 2]]);
      else if (ex === 'hit') L(9, [[x - s * 17, y - 16], [x + s * -(-13), y], [x - s * 17, y + 16]].map(p => [p[0], p[1]]));
      else if (ex === 'star') {
        g.fillStyle = '#ffe14a'; g.strokeStyle = ink; g.lineWidth = 6; g.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 13 : 29; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
        g.closePath(); g.stroke(); g.fill();
      } else {
        const big = ex === 'wow' ? 1.22 : 1;
        if (d.white) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 20 * big, 24 * big, 0, 0, TAU); g.fill(); }
        g.fillStyle = ink; g.beginPath(); g.ellipse(x, y, 16.5 * big, 21.5 * big, 0, 0, TAU); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x - 5, y - 8, 6.5 * big, 7.5 * big, 0, 0, TAU); g.fill();
        g.beginPath(); g.arc(x + 6, y + 9, 3.4, 0, TAU); g.fill();
        if (ex === 'focus') L(8, [[x - s * 17, y - 28], [x + s * 15, y - 37]].map((p, i) => [p[0], p[1]]));
        if (ex === 'sad') { L(7, [[x - s * 15, y - 37], [x + s * 15, y - 28]]); g.fillStyle = '#7cc8ff'; g.beginPath(); g.ellipse(x + s * 10, y + 34, 8, 12, 0, 0, TAU); g.fill(); }
      }
    }
    // 口まわり
    const my = eyeY + 27, open = ex === 'happy' || ex === 'star', m = d.mouth;
    const smile = (y, w, h) => {
      const shape = () => { g.beginPath(); g.moveTo(cx - w, y); g.quadraticCurveTo(cx, y - 5, cx + w, y); g.quadraticCurveTo(cx + w * 0.8, y + h, cx, y + h); g.quadraticCurveTo(cx - w * 0.8, y + h, cx - w, y); };
      shape(); g.fillStyle = '#b8344e'; g.fill(); g.save(); g.clip(); g.fillStyle = '#ff8fa3'; g.beginPath(); g.ellipse(cx, y + h, w * 0.7, h * 0.5, 0, 0, TAU); g.fill(); g.restore();
      shape(); g.strokeStyle = ink; g.lineWidth = 5; g.stroke();
    };
    const o = (y, r) => { g.fillStyle = '#b8344e'; g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); g.ellipse(cx, y, r, r * 1.2, 0, 0, TAU); g.fill(); g.stroke(); };
    if (m === 'frog') {
      const y = H * 0.44;
      if (open) smile(y, 62, 48); else if (ex === 'wow') o(y + 16, 17); else if (ex === 'sad' || ex === 'hit') L(8, [[cx - 40, y + 22], [cx, y - 8, cx + 40, y + 22]]);
      else L(8, [[cx - 68, y - 4], [cx, y + 42, cx + 68, y - 4]]);
    } else if (m !== 'beak') {
      const ny = my - 8;
      if (d.nose) { g.fillStyle = d.nose; const r = m === 'dog' || m === 'bear' ? 14 : 9; g.beginPath(); g.ellipse(cx, ny, r * 1.25, r * 0.85, 0, 0, TAU); g.fill(); if (r > 10) { g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(cx - 5, ny - 4, 4, 2.6, 0, 0, TAU); g.fill(); } }
      const y = ny + (m === 'dog' || m === 'bear' ? 12 : 8);
      if (open) smile(y + 2, 24, 30);
      else if (ex === 'wow') o(y + 15, 11);
      else if (ex === 'sad' || ex === 'hit') L(6, [[cx - 16, y + 18], [cx - 8, y + 6, cx, y + 13], [cx + 8, y + 20, cx + 16, y + 10]]);
      else {
        if (m === 'ham' || m === 'usa') { g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.rect(cx - 8, y + 9, 16, 14); g.fill(); g.stroke(); L(3, [[cx, y + 10], [cx, y + 22]]); }
        L(6, [[cx - 24, y + 4], [cx - 12, y + 20, cx, y + 5], [cx + 12, y + 20, cx + 24, y + 4]]);
      }
      if (m === 'cat') for (const s of [-1, 1]) { L(4, [[cx + s * 104, eyeY + 20], [cx + s * 142, eyeY + 13]]); L(4, [[cx + s * 104, eyeY + 34], [cx + s * 142, eyeY + 37]]); }
    }
    return tex(c);
  }

  /* ---- パドル(持ち手の先が原点、+Y へ伸びる) ---- */
  function shapeGeo(draw, depth) { const s = new T3.Shape(); draw(s); const g = new T3.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 18 }); g.translate(0, 0, -depth / 2); return g; }
  function paddle(id) {
    const g = new T3.Group(), p = M.data.PADDLES.find(q => q.id === id) || M.data.PADDLES[0];
    const handle = c => g.add(solid(CYL, c, { p: [0, 0.06, 0], s: [0.045, 0.3, 0.045] }));
    const Y = 0.44;
    if (id === 'paw') {
      handle('#ffffff'); g.add(solid(SPH, '#ffffff', { p: [0, Y, 0], s: [0.27, 0.27, 0.06] }));
      for (const z of [0.05, -0.05]) { g.add(ball('#ff8fb0', [0, Y - 0.07, z], [0.12, 0.09, 0.03], { line: false })); for (const [x, y] of [[-0.15, 0.06], [-0.055, 0.14], [0.055, 0.14], [0.15, 0.06]]) g.add(ball('#ff8fb0', [x, Y + y, z], [0.043, 0.053, 0.03], { line: false })); }
    } else if (id === 'flower') {
      handle('#69c25a'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.add(solid(SPH, '#ffffff', { p: [Math.cos(a) * 0.18, Y + Math.sin(a) * 0.18, 0], s: [0.12, 0.12, 0.045], lineColor: '#ff9ec4' })); }
      g.add(ball('#ffcf3a', [0, Y, 0], [0.13, 0.13, 0.08]));
    } else if (id === 'fan') {
      handle('#e8c48a'); g.add(solid(CYL, '#5ec8f2', { p: [0, Y, 0], s: [0.29, 0.03, 0.27], r: [Math.PI / 2, 0, 0] }));
      for (const z of [0.02, -0.02]) { g.add(ball('#ffffff', [0, Y - 0.02, z], [0.15, 0.15, 0.012], { line: false })); g.add(ball('#ff5d73', [0, Y - 0.02, z * 1.5], [0.08, 0.08, 0.012], { line: false })); }
    } else if (id === 'pan') {
      handle('#8a5a3a'); g.add(solid(CYL, '#4a4d5c', { p: [0, Y, 0], s: [0.27, 0.07, 0.27], r: [Math.PI / 2, 0, 0] }));
      g.add(solid(CYL, '#6b7086', { p: [0, Y, 0.012], s: [0.225, 0.062, 0.225], r: [Math.PI / 2, 0, 0], line: false }));
    } else if (id === 'piano') {
      handle('#33333f'); g.add(solid(new T3.BoxGeometry(0.46, 0.5, 0.05), '#ffffff', { p: [0, Y, 0], lineColor: '#777788' }));
      for (const z of [0.026, -0.026]) for (let i = 0; i < 5; i++) { if (i < 4) g.add(solid(new T3.BoxGeometry(0.055, 0.29, 0.014), '#33333f', { p: [-0.138 + i * 0.092, Y + 0.1, z], line: false })); }
    } else if (id === 'star') {
      handle('#ff9ec4'); g.add(solid(shapeGeo(s => { for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.16 : 0.31; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); }, 0.05), '#ffd23e', { p: [0, Y, 0] }));
    } else {
      handle('#ffffff');
      const rr = (w, h, r) => s => { s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); };
      g.add(solid(shapeGeo(rr(0.2, 0.25, 0.1), 0.03), p.color, { p: [0, Y, 0] }));
      g.add(solid(shapeGeo(rr(0.13, 0.17, 0.07), 0.045), '#ffffff', { p: [0, Y, 0], line: false }));
    }
    return g;
  }

  /* ---- キャラクター ---- */
  // 模様・表情・体の形は、種類ごとに一度だけ作って使い回す
  const KEEP = {}; const keep = (k, make) => KEEP[k] || (KEEP[k] = make());
  const shared = new Set([SPH, SPM, CYL]); const keepGeo = (k, make) => keep(k, () => { const g = make(); shared.add(g); return g; });
  const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0), bx = V(0, 0, 0), by = V(0, 0, 0), bz = V(0, 0, 0), mat4 = new T3.Matrix4();
  const ARC = (() => { const N = 28, A = 2.7, p = [], x = []; for (let i = 0; i <= N; i++) { const f = i / N, a = f * A, w = 0.05 + 0.5 * f * f, R = 1.28; for (const r of [R - w, R]) p.push(Math.cos(a) * r, Math.sin(a) * r, 0); if (i < N) x.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setIndex(x); shared.add(g); return g; })();
  class Char {
    constructor(id, o) {
      o = o || {};
      const d = (this.d = DEF[id]); this.id = id; this.scale = (o.big || 1) * 1.28;
      this.root = new T3.Group(); this.root.scale.setScalar(this.scale);
      this.body = new T3.Group(); this.root.add(this.body);
      const bm = solid(keepGeo('b' + id, () => bodyGeo(d)), d.color, { mat: keep('m' + id, () => new T3.MeshToonMaterial({ map: skin(d, d.paint), gradientMap: ramp })), lineColor: d.line || d.color });
      this.body.add(bm);
      this.face = new T3.Mesh(keepGeo('f' + id, () => faceGeo(d)), new T3.MeshBasicMaterial({ transparent: true, depthWrite: false })); this.face.renderOrder = 2;
      this.body.add(this.face);
      this.ears = []; this.extra = {}; this.parts(id, d);
      const lc = d.line || d.limb;
      this.feet = [-1, 1].map(s => { const f = ball(d.foot, [s * 0.24, 0.07, 0.06], [0.17, 0.1, 0.22], { lineColor: d.line || d.foot }); this.root.add(f); return f; });
      this.arms = [-1, 1].map(() => { const a = solid(CYL, d.limb, { lineColor: lc }), h = ball(d.limb, [0, 0, 0], 0.115, { lineColor: lc }); this.root.add(a, h); return { a, h, p: V(0, 0, 0) }; });
      this.paddle = null; if (o.paddle) this.setPaddle(o.paddle);
      this.hand = 1; this.phase = Math.random() * 6; this.t = Math.random() * 9; this.blink = 2; this.sq = 0; this.sqv = 0; this.swingT = -1; this.yaw = 0; this.lean = 0; this.tilt = 0; this.mood = null; this.moodT = 0; this.base = 'normal';
      this.arc = new T3.Mesh(ARC, new T3.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: T3.DoubleSide })); this.arc.renderOrder = 7; this.arc.visible = false; this.root.add(this.arc);
      this.pose = null; this.poseT = 0; this.cheek = 0; this.y = 0; this.earV = 0; this.earA = 0; this.spin = 0;
      this.arms[0].p.set(-0.6, 0.5, 0.3); this.arms[1].p.set(0.6, 0.5, 0.3);
      this.express('normal'); this.root.traverse(o => { o.castShadow = false; }); bm.castShadow = true; if (this.paddle && this.paddle.children[1]) this.paddle.children[1].castShadow = true; // 影は胴とパドルだけ(4匹でも軽く)
    }
    dispose() { this.root.traverse(o => { if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose(); }); this.face.material.dispose(); }
    setPaddle(id) { if (this.paddle) this.root.remove(this.paddle); this.paddle = paddle(id); this.root.add(this.paddle); }
    parts(id, d) {
      const B = this.body, R = profile(d), top = d.h, add = m => { B.add(m); return m; };
      const ear = m => { const p = new T3.Group(); p.position.copy(m.position); m.position.set(0, 0, 0); p.rotation.copy(m.rotation); m.rotation.set(0, 0, 0); p.add(m); B.add(p); this.ears.push({ g: p, z: p.rotation.z, x: p.rotation.x }); return p; };
      const lc = d.line || d.color;
      if (id === 'ham') {
        for (const s of [-1, 1]) { const e = ear(ball(d.color, [s * 0.35, top - 0.06, -0.02], [0.17, 0.18, 0.07])); e.add(ball('#ffb9c0', [0, -0.01, 0.045], [0.105, 0.115, 0.045], { line: false })); }
        this.cheeks = [-1, 1].map(s => add(ball('#fff6e6', [s * 0.36, 0.55, 0.34], [0.14, 0.13, 0.12], { line: false })));
        add(ball('#ffb9c0', [0, 0.26, -0.62], 0.09));
        const band = add(solid(new T3.TorusGeometry(R(0.98) + 0.005, 0.045, 10, 44), '#ff4f63', { p: [0, 0.98, 0], r: [Math.PI / 2, 0, 0] })); band.scale.z = 1.4;
        for (const s of [-1, 1]) add(ball('#ff4f63', [s * 0.11, 0.9, -R(0.98) - 0.08], [0.12, 0.05, 0.03], { r: [0, 0, s * -0.7] }));
      } else if (id === 'usa') {
        for (const s of [-1, 1]) { const m = solid(new T3.CapsuleGeometry(0.115, 0.44, 8, 18), d.color, { p: [s * 0.2, top - 0.1, 0], r: [0, 0, s * -0.16], lineColor: lc }); const e = ear(m); m.position.y = 0.34; m.scale.z = 0.6; const n = solid(new T3.CapsuleGeometry(0.06, 0.36, 6, 14), '#ffb3cd', { p: [0, 0.34, 0.045], line: false }); n.scale.z = 0.6; e.add(n); }
        add(ball('#ffffff', [0, 0.3, -0.56], 0.17, { lineColor: lc }));
        for (const s of [-1, 1]) add(solid(new T3.ConeGeometry(0.1, 0.2, 14), '#ff6fa0', { p: [0.3 + s * 0.1, top - 0.1, 0.18], r: [0, 0, s * 1.5] })); add(ball('#ff6fa0', [0.3, top - 0.1, 0.19], 0.055));
      } else if (id === 'pen') {
        for (const [x, r] of [[-0.05, 0.5], [0.03, 0], [0.09, -0.5]]) ear(ball(d.color, [x, top + 0.02, 0], [0.04, 0.13, 0.04], { r: [0, 0, r] }));
        this.beak(d, '#ffa836', 0.1);
        add(ball(d.color, [0, 0.14, -0.58], [0.13, 0.07, 0.16], { r: [0.5, 0, 0] }));
        const sc = add(solid(new T3.TorusGeometry(R(0.52) + 0.005, 0.07, 10, 40), '#ff5d73', { p: [0, 0.5, 0], r: [Math.PI / 2, 0, 0] })); sc.scale.z = 1.15;
        add(solid(new T3.CapsuleGeometry(0.075, 0.2, 6, 12), '#ff5d73', { p: [0.3, 0.36, -R(0.52) + 0.02], r: [-0.12, 0, 0.12] }));
      } else if (id === 'kero') {
        this.frogEyes = [-1, 1].map(s => {
          const e = ear(ball(d.color, [s * 0.3, top + 0.0, 0.1], 0.22)); e.add(ball('#ffffff', [0, 0.02, 0.07], [0.17, 0.17, 0.165], { line: false }));
          const p = ball('#3a2430', [s * -0.02, 0.02, 0.19], [0.085, 0.105, 0.06], { line: false }); p.add(ball('#ffffff', [-0.35, 0.4, 0.75], [0.36, 0.36, 0.3], { line: false, mat: new T3.MeshBasicMaterial({ color: '#fff' }) })); e.add(p);
          const c = solid(new T3.TorusGeometry(0.1, 0.02, 6, 16, Math.PI), '#3a2430', { p: [0, -0.02, 0.235], line: false }); e.add(c); c.visible = false; return { p, c };
        });
        add(solid(new T3.SphereGeometry(0.2, 18, 10, 0, TAU, 0, Math.PI / 2), '#4fae7c', { p: [0, top - 0.02, -0.12], s: [1.3, 0.35, 1.3] }));
      } else if (id === 'neko') {
        for (const s of [-1, 1]) { const m = solid(new T3.ConeGeometry(0.17, 0.32, 20), d.color, { p: [s * 0.29, top - 0.02, 0], r: [0, 0, s * -0.24] }); const e = ear(m); m.scale.z = 0.55; m.position.y = 0.06; const n = solid(new T3.ConeGeometry(0.1, 0.2, 16), '#ffb3c4', { p: [0, 0.04, 0.05], line: false }); n.scale.z = 0.5; e.add(n); }
        this.tail = new T3.Group(); this.tail.position.set(0, 0.2, -0.5); B.add(this.tail); let par = this.tail; this.tailSeg = [];
        for (let i = 0; i < 7; i++) { const g = new T3.Group(); g.position.y = i ? 0.12 : 0; g.add(ball(i > 4 ? '#ffffff' : i % 2 ? '#6d7396' : d.color, [0, 0.05, 0], [0.085, 0.1, 0.085])); par.add(g); par = g; this.tailSeg.push(g); }
        const co = add(solid(new T3.TorusGeometry(R(0.5) + 0.0, 0.04, 8, 40), '#ff5d73', { p: [0, 0.5, 0], r: [Math.PI / 2, 0, 0] })); add(ball('#ffd23e', [0, 0.45, R(0.5) + 0.05], 0.085)); co.scale.z = 1.2;
      } else if (id === 'pan') {
        for (const s of [-1, 1]) ear(ball('#3d4052', [s * 0.4, top - 0.05, -0.02], [0.17, 0.17, 0.12]));
        add(ball('#fffdf8', [0, 0.24, -0.68], 0.12, { lineColor: lc }));
        const st = add(solid(CYL, '#8ccf5a', { p: [-0.44, top - 0.2, 0.22], s: [0.018, 0.3, 0.018], r: [0.2, 0, 0.7] })); st.add(ball('#8ccf5a', [2, 0.45, 0], [6, 0.12, 3], { line: false }));
      } else if (id === 'shiba') {
        for (const s of [-1, 1]) { const m = solid(new T3.ConeGeometry(0.17, 0.3, 18), d.color, { p: [s * 0.31, top - 0.03, 0], r: [0, 0, s * -0.2] }); const e = ear(m); m.scale.z = 0.5; m.position.y = 0.06; const n = solid(new T3.ConeGeometry(0.1, 0.19, 16), '#fff1dc', { p: [0, 0.04, 0.05], line: false }); n.scale.z = 0.5; e.add(n); }
        this.wag = new T3.Group(); this.wag.position.set(0, 0.34, -0.56); B.add(this.wag);
        const tl = solid(new T3.TorusGeometry(0.15, 0.09, 12, 24, 4.6), d.color, { p: [0, 0.12, -0.02], r: [0, Math.PI / 2, 0] }); this.wag.add(tl); this.wag.add(ball('#fff8ea', [0, 0.13, 0.1], 0.1));
        const bn = add(solid(new T3.TorusGeometry(R(0.46) + 0.005, 0.075, 10, 40), '#3f9d5a', { p: [0, 0.44, 0], r: [Math.PI / 2, 0, 0] })); bn.scale.z = 1.1; add(ball('#3f9d5a', [0, 0.42, -R(0.46) - 0.06], [0.16, 0.07, 0.06]));
      } else if (id === 'hiyo') {
        for (const [x, r] of [[-0.07, 0.55], [0.07, -0.55]]) ear(ball(d.color, [x, top + 0.02, 0.02], [0.045, 0.12, 0.045], { r: [0, 0, r] }));
        this.beak(d, '#ff9a3c', 0.115);
        const cr = new T3.Group(); cr.position.set(0, top + 0.02, -0.02); B.add(cr); this.crown = cr;
        const sh = new T3.CylinderGeometry(0.25, 0.22, 0.13, 24, 1, true); cr.add(solid(sh, '#ffb400', { mat: toon('#ffc21f', { side: T3.DoubleSide }) }));
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; cr.add(solid(new T3.ConeGeometry(0.075, 0.16, 10), '#ffc21f', { p: [Math.cos(a) * 0.22, 0.13, Math.sin(a) * 0.22] })); cr.add(ball(i % 2 ? '#ff5d8a' : '#58c8f2', [Math.cos(a) * 0.24, 0.23, Math.sin(a) * 0.24], 0.04)); }
        const cape = add(solid(new T3.CylinderGeometry(R(0.4) + 0.03, 0.98, 0.44, 30, 1, true, Math.PI * 0.58, Math.PI * 0.84), '#e8415a', { p: [0, 0.26, -0.02], mat: toon('#e8415a', { side: T3.DoubleSide }), line: false })); this.cape = cape;
        add(solid(new T3.TorusGeometry(R(0.42) + 0.0, 0.07, 10, 44), '#ffffff', { p: [0, 0.44, 0], r: [Math.PI / 2, 0, 0], lineColor: '#c9a0b0' }));
      } else if (id === 'inko') {
        for (const [x, r] of [[-0.05, 0.5], [0.05, -0.5]]) ear(ball('#ffe45c', [x, top + 0.02, 0], [0.045, 0.12, 0.045], { r: [0, 0, r] }));
        this.beak(d, '#ffb13c', 0.095);
      } else if (id === 'kame') {
        add(ball('#5a9e6b', [0, 0.45, -0.22], [0.58, 0.5, 0.42])); for (const [x, y] of [[0, 0.62], [-0.26, 0.4], [0.26, 0.4], [0, 0.25]]) add(ball('#8ccf8f', [x, y, -0.55], [0.13, 0.12, 0.09], { line: false }));
        add(solid(CYL, '#33415c', { p: [0, top - 0.01, 0], s: [0.3, 0.12, 0.3] })); add(ball('#33415c', [0, top - 0.07, 0.24], [0.28, 0.03, 0.18]));
      }
    }
    beak(d, color, s) {
      const y = d.f0 + (d.f1 - d.f0) * d.ey - 0.085, R = profile(d)(y);
      this.bk = [ball(color, [0, y, R + 0.03], [s * 1.15, s * 0.52, s * 1.05]), ball(color, [0, y - s * 0.35, R + 0.005], [s * 0.9, s * 0.42, s * 0.8])];
      this.bk.forEach(m => this.body.add(m)); this.bkY = y - s * 0.35;
    }
    express(e) {
      if (this.ex === e) return; this.ex = e;
      this.face.material.map = keep('t' + this.id + e, () => drawFace(this.id, e)); this.face.material.needsUpdate = true;
      if (this.frogEyes) { const shut = e === 'happy' || e === 'blink' || e === 'hit'; this.frogEyes.forEach(f => { f.p.visible = !shut; f.c.visible = shut; f.c.rotation.z = e === 'happy' ? 0 : Math.PI; f.p.scale.setScalar(1).set(e === 'wow' ? 0.07 : 0.085, e === 'wow' ? 0.08 : 0.105, 0.06); }); }
      if (this.bk) this.bk[1].position.y = this.bkY - (e === 'happy' || e === 'star' ? 0.05 : e === 'wow' ? 0.07 : 0);
    }
    feel(e, t) { this.mood = e; this.moodT = t || 1; this.express(e); }
    play(pose, t) { this.pose = pose; this.poseT = 0; this.poseD = t || 1e9; }
    squash(v) { this.sqv += v; }
    /* 打った瞬間。w=球のワールド座標 */
    hit(w, high, pow, col) { this.pow = !!pow; this.arcC = col || '#ffffff'; this.root.updateMatrixWorld(); this.contact = this.root.worldToLocal(w.clone()); this.swingT = 0; this.high = high; this.squash(high ? 5 : 3); this.cheek = 0; }

    /* s: {x,z,vx,vz,face(向き),hand,soon(打つまでの秒),high,dive,slow} */
    update(s, dt) {
      this.t += dt; this.poseT += dt;
      if (this.pose && this.poseT > this.poseD) this.pose = null;
      if (this.moodT > 0 && (this.moodT -= dt) <= 0) this.mood = null;
      this.blink -= dt; if (this.blink < -0.12) this.blink = 1.6 + Math.random() * 3;
      if (!this.mood) this.express(this.blink < 0 ? 'blink' : this.base);
      const sp = Math.hypot(s.vx, s.vz) / this.scale, run = Math.min(1, sp / 2.2), lk = 1 - Math.pow(0.0004, dt), k = 1 - Math.pow(0.000004, dt);
      this.phase += dt * (5 + sp * 3.4);
      const cf = Math.cos(s.face), sf = Math.sin(s.face);
      const lx = s.vx * cf - s.vz * sf, lz = s.vx * sf + s.vz * cf; // 体から見た移動方向
      if (s.hand) this.hand = s.hand;
      const H = this.hand;
      // はずむ体
      this.sqv += (-this.sq * 260 - this.sqv * 15) * dt; this.sq += this.sqv * dt; this.sq = Math.max(-0.35, Math.min(0.35, this.sq));
      const hop = Math.abs(Math.sin(this.phase)), bob = run * hop * 0.13, idle = (1 - run) * Math.sin(this.t * 4.2) * 0.02;
      let yaw = 0, lean = Math.max(-0.4, Math.min(0.4, lz * 0.075)), tilt = Math.max(-0.38, Math.min(0.38, -lx * 0.085)), up = bob, sy = 1 + idle - this.sq + run * (hop - 0.5) * 0.08, roll = 0;
      const target = tmp.set(H * 0.62, 0.5 + bob, 0.36), swinging = this.swingT >= 0;
      if (swinging) {
        this.swingT += dt; const q = this.swingT / 0.34;
        if (q < 0.12) { target.copy(this.contact); yaw = 0; }
        else { target.set(-H * (this.pow ? 0.95 : 0.6), this.high ? 0.3 : 1.2, this.pow ? 0.2 : 0.6); yaw = -H * (this.pow ? 1.5 : 0.75) * Math.min(1, (q - 0.12) * 3); }
        if (this.high && q < 0.5) up += 0.25 * (1 - q * 2);
        if (q >= 1) this.swingT = -1;
      } else if (s.soon < 0.5 && s.soon > -0.3) {
        const w = Math.min(1, (0.5 - s.soon) / 0.25);
        target.set(H * (0.62 + 0.25 * w), 0.5 + (s.high ? 0.95 : 0.15) * w, 0.36 - 0.7 * w); yaw = H * 0.55 * w;
        if (s.high) up += Math.max(0, 0.2 - Math.abs(s.soon)) * 1.2;
      }
      let left = tmp2.set(-H * 0.58, 0.44 + bob, 0.3);
      if (s.high && s.soon < 0.5 && s.soon > 0) left.set(-H * 0.4, 1.35, 0.4);
      if (s.ch > 0) { const c = s.ch; sy *= 1 - 0.13 * c + (c >= 1 ? Math.sin(this.t * 55) * 0.014 : 0); if (s.high) target.set(H * 0.62, 1.5 + 0.35 * c, -0.1 - 0.3 * c); else target.set(H * (0.8 + 0.12 * c), 0.62 + 0.12 * c, 0.05 - 0.45 * c); yaw = H * (0.35 + 0.45 * c); this.cheek = c * 0.6; } // 構え: 体をひねって、力をためる
      if (s.dive > 0) { roll = -H * Math.min(1, s.dive * 5) * 1.35; up += 0.12; sy *= 1.08; target.set(H * 1.05, 0.75, 0.2); }
      if (s.slow > 0) { tilt += Math.sin(this.t * 22) * 0.14; }
      const P = this.pose, t = this.poseT;
      if (P === 'joy') { const j = Math.abs(Math.sin(t * 7)); up += j * 0.45; sy += (j - 0.5) * 0.14; target.set(H * 0.5, 1.3 + j * 0.2, 0.25); left.set(-H * 0.5, 1.3 + j * 0.2, 0.25); yaw = Math.sin(t * 3.5) * 0.35; }
      if (P === 'spin') { up += Math.abs(Math.sin(t * 7)) * 0.3; yaw = t * 9; target.set(H * 0.72, 1.05, 0.1); left.set(-H * 0.72, 1.05, 0.1); }
      if (P === 'sad') { sy *= 0.86 + Math.sin(t * 5) * 0.02; lean += 0.22; target.set(H * 0.55, 0.22, 0.3); left.set(-H * 0.5, 0.22, 0.3); }
      if (P === 'flop') { const f = Math.min(1, t * 3.2); lean -= f * f * 1.5; up += Math.sin(Math.min(1, t * 3.2) * Math.PI) * 0.5 + f * 0.1; target.set(H * 0.8, 0.9, 0.2); left.set(-H * 0.8, 0.9, 0.2); }
      if (P === 'wave') { left.set(-H * 0.68, 1.15 + Math.sin(t * 11) * 0.12, 0.25); yaw = Math.sin(t * 2) * 0.12; up += Math.abs(Math.sin(t * 4)) * 0.06; }
      let wide = 0;
      if (P === 'split') { const j = t < 0.18 ? Math.sin((t / 0.18) * Math.PI) : 0, q = t < 0.18 ? 0 : Math.exp(-(t - 0.18) * 5); up += j * 0.2; sy *= 1 + j * 0.05 - q * 0.17; wide = t < 0.18 ? 0.05 : 0.05 + 0.08 * q; target.set(H * 0.5, 0.62, 0.62); left.set(-H * 0.42, 0.6, 0.62); } // スプリットステップ: 小さくはねて、足を開いて着地
      if (P === 'five') { const j = Math.sin(Math.min(1, t * 3.2) * Math.PI); up += j * 0.42; tilt += H * 0.12 * Math.min(1, t * 6); left.set(-H * 0.86, 1.22 + j * 0.1, 0.34); target.set(H * 0.6, 0.62, 0.3); } // ペアのハイタッチ
      if (P === 'charge') { const c = Math.min(1, t * 3); sy *= 1 - 0.18 * c + Math.sin(t * 60) * 0.015; this.cheek = c; target.set(H * 0.9, 0.9, -0.4); left.set(-H * 0.7, 0.8, 0.4); }
      this.yaw += (yaw - this.yaw) * (P === 'spin' ? 1 : k); this.lean += (lean - this.lean) * lk; this.tilt += (tilt + roll - this.tilt) * (roll ? k : lk); this.y += (up - this.y) * k;
      if (P !== 'spin' && Math.abs(this.yaw) > Math.PI) this.yaw %= TAU;
      const sxz = 1 / Math.sqrt(Math.max(0.4, sy));
      this.root.position.set(s.x, s.y || 0, s.z); this.root.rotation.y = s.face;
      this.body.position.y = this.y; this.body.scale.set(sxz, sy, sxz); this.body.rotation.set(this.lean, this.yaw, this.tilt);
      // 足
      this.feet.forEach((f, i) => { const o = i ? 1 : -1, a = this.phase + (i ? 0 : Math.PI), st = run * 0.26; const air = Math.max(0, this.y - 0.16) * 0.9; const dx = lx / (sp * this.scale + 0.01), dz = lz / (sp * this.scale + 0.01); f.position.set(o * (0.24 + wide) + Math.cos(a) * st * dx + Math.sin(this.tilt) * -0.5 * (Math.abs(this.tilt) > 0.5 ? 1 : 0), 0.07 + Math.max(0, Math.sin(a)) * run * 0.17 + air, 0.08 + Math.cos(a) * st * dz + Math.sin(this.lean) * (Math.abs(this.lean) > 0.6 ? 0.7 : 0)); f.rotation.x = -Math.max(0, Math.sin(a)) * run * 0.5 + (P === 'flop' ? -Math.min(1, t * 3) * 1.3 : 0); });
      // 腕とパドル
      const R = this.arms[1], L = this.arms[0];
      if (swinging && this.swingT < 0.05) R.p.copy(target); else R.p.lerp(target, 1 - Math.pow(swinging ? 1e-9 : 0.00002, dt));
      L.p.lerp(left, 1 - Math.pow(0.0001, dt));
      if (this.paddle) {
        by.set(R.p.x * 0.9, Math.max(0.12, R.p.y - 0.25), R.p.z * 0.55 + (swinging ? 0.1 : 0.05)).normalize();
        bz.set(0, 0, 1).addScaledVector(by, -by.z).normalize(); bx.crossVectors(by, bz);
        mat4.makeBasis(bx, by, bz); this.paddle.quaternion.setFromRotationMatrix(mat4); this.paddle.position.copy(R.p);
        if (swinging && this.swingT < 0.05) this.paddle.position.addScaledVector(by, -0.42);
      }
      this.limb(R, H, this.paddle ? this.paddle.position : R.p); this.limb(L, -H, L.p);
      { const q = this.swingT / 0.34, A = this.arc, on = swinging && this.pow && q >= 0 && q < 0.95; A.visible = on; if (on) { const e = Math.min(1, q / 0.4), z = 1 - Math.pow(1 - e, 3); A.material.color.set(this.arcC); A.material.opacity = 0.9 * (q < 0.4 ? 1 : 1 - (q - 0.4) / 0.55); A.position.set(0, 0.75 + this.y, 0.25); if (this.high) { A.rotation.set(0.75, 0, H * (-0.9 + z * 1.2)); A.scale.set(H, 1, 1); } else { A.rotation.set(1.3, 0, H * (-1.1 + z * 1.4)); A.scale.set(H, 1, 1); } } }
      // 耳としっぽ
      this.earV += (-(this.earA) * 90 - this.earV * 7 + -lz * 3 - this.sqv * 1.6) * dt; this.earA = Math.max(-0.7, Math.min(0.7, this.earA + this.earV * dt));
      this.ears.forEach((e, i) => { e.g.rotation.x = e.x + this.earA * (this.id === 'usa' ? 1.3 : 0.6); e.g.rotation.z = e.z + Math.sin(this.t * 1.7 + i) * 0.03; });
      if (this.tailSeg) this.tailSeg.forEach((g, i) => { g.rotation.z = Math.sin(this.t * 2.6 - i * 0.55) * 0.24; g.rotation.x = i ? 0.1 : -0.55; });
      if (this.wag) this.wag.rotation.z = Math.sin(this.t * (P === 'joy' || this.ex === 'happy' ? 26 : 11)) * 0.45;
      if (this.cheeks) { const c = 1 + this.cheek * 1.15; this.cheeks.forEach((m, i) => { m.scale.set(0.14 * c, 0.13 * c, 0.12 * c); m.position.x = (i ? 1 : -1) * (0.36 + this.cheek * 0.08); }); }
      if (this.cape) this.cape.rotation.x = 0.08 + Math.sin(this.t * 3) * 0.03 + run * 0.12;
    }
    limb(A, side, hand) {
      const sx = side * this.d.wb * 0.86, sy = 0.5 + this.y, cy = Math.cos(this.yaw), s = Math.sin(this.yaw);
      const ax = sx * cy, az = -sx * s, dx = hand.x - ax, dy = hand.y - sy, dz = hand.z - az, len = Math.hypot(dx, dy, dz) || 0.01;
      A.a.position.set(ax + dx / 2, sy + dy / 2, az + dz / 2); by.set(dx / len, dy / len, dz / len); A.a.quaternion.setFromUnitVectors(tmp.set(0, 1, 0), by);
      const th = Math.max(0.055, 0.105 - Math.max(0, len - 0.35) * 0.05); A.a.scale.set(th, len, th); A.h.position.copy(hand);
    }
  }

  M.models = { Char, paddle, toon, solid, ball, SPH, SPM, CYL, tex, canvas, outlineMat, DEF, drawFace };
})(window);
