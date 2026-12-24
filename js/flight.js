/* もふもふオープン: 球の飛び方(空気抵抗・回転・バウンド・ネット)
   js/sim.js の stepBall / launch / isHigh の置きかえ用。DOMも乱数も使わない。
   ブラウザでは window.MOFU.flight、Node では require('./flight.js')。sim.js より先に読みこむ。
   ball に足す項目: k=空気抵抗の係数(1/m。0なら抵抗なし), s=回転(球の表面の速さ m/s。+トップスピン / -スライス) */
(function (root) {
  'use strict';

  const G = 9.8, DT = 1 / 120;
  const R = 0.12;                 // 絵の球の半径(sim.js と同じ)。地面に着いたときの中心の高さ
  const RR = 0.037;               // 本物の球の半径(直径74mm)
  const LIFT = R - RR;            // 絵の球が大きいぶん、中心の高さは本物より LIFT だけ高い
  const Q = 0.0992;               // 1/2 * 空気密度1.2 * 断面積0.0043m2 / 質量0.026kg
  const CD = 0.33, K = Q * CD;    // 屋外球(40穴)。屋内球(26穴)は CD=0.45, 質量0.024 で K=0.048
  const RPM = 2 * Math.PI * RR / 60; // 回転数(rpm)→ s(m/s)。1200rpm = 4.65
  const E = 0.62, MU = 0.5;       // バウンドの反発と、コートとの摩擦
  const NETC = 0.8636, NETK = 0.0508 / (3.048 * 3.048);

  /* ネットの高さ。中央 86.4cm、サイドライン上 91.4cm(たるみは放物線とみなす) */
  const netH = x => NETC + NETK * Math.min(x * x, 11.3);

  /* 揚力係数。トップスピンは回転に比例して増え、スライスは早く頭打ちになる */
  const lift = (s, v) => { const c = 0.65 * s / v; return c > 0.26 ? 0.26 : c < -0.18 ? -0.18 : c; };

  let AX = 0, AY = 0, AZ = 0;
  function acc(vx, vy, vz, k, s, ax, g) {
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz), d = k * v;
    AX = ax - d * vx; AY = -g - d * vy; AZ = -d * vz;
    if (s !== 0 && k > 0) {
      const u = Math.sqrt(vx * vx + vz * vz);
      if (u > 0.01) { const m = Q * lift(s, v) * v, w = m * vy / u; AX += w * vx; AZ += w * vz; AY -= m * u; }
    }
  }

  /* 1こま進める。返り値: 1=地面, 2=ネットに当たった, 4=ネットの白帯にかすった(sim.js と同じ) */
  function stepBall(b, dt) {
    const px = b.x, py = b.y, pz = b.z, k = b.g2 ? 0 : b.k, s = b.s || 0, g = b.g2 && b.vy < 0 ? b.g2 : G, h = dt / 2;
    acc(b.vx, b.vy, b.vz, k, s, b.ax, g);
    acc(b.vx + AX * h, b.vy + AY * h, b.vz + AZ * h, k, s, b.ax, g);
    b.x += (b.vx + AX * h) * dt; b.y += (b.vy + AY * h) * dt; b.z += (b.vz + AZ * h) * dt;
    b.vx += AX * dt; b.vy += AY * dt; b.vz += AZ * dt;
    let ev = 0;
    if (pz * b.z <= 0 && pz !== 0 && b.vz !== 0) {
      const f = pz / (pz - b.z), y = py + (b.y - py) * f, x = px + (b.x - px) * f;
      if (Math.abs(x) < 3.35) {
        const over = y - netH(x) - LIFT; // 本物の球の中心が、白帯よりどれだけ上か
        if (over < 0) {
          b.z = Math.sign(pz) * 0.06; b.vz *= -0.12; b.vx *= 0.25; b.vy = Math.min(b.vy, 0) * 0.3; b.ax = 0; b.s = 0; ev |= 2;
        } else if (over < RR) { // かすった深さで、減速と跳ねあがりが変わる
          const c = over / RR;
          b.vz *= 0.25 + 0.6 * c; b.vx *= 0.4 + 0.5 * c; b.vy = Math.max(b.vy, 1.7 - 1.2 * c); b.ax = 0; b.s = 0; ev |= 4;
        }
      }
    }
    if (b.y < R && b.vy < 0) { bounce(b); ev |= 1; }
    return ev;
  }

  /* バウンド。球(中空の殻)と床の摩擦で、前後の速さと回転がやりとりされる。
     トップスピンは伸びて低く速く、スライスや無回転の山なりは足が止まる */
  function bounce(b) {
    const vy = -b.vy, u = Math.sqrt(b.vx * b.vx + b.vz * b.vz), s = b.s || 0, c = u - s; // c=接地点のすべる速さ
    const max = (b.mu || MU) * (1 + b.e) * vy, need = 0.4 * Math.abs(c); // need=すべりが止まるのに要る変化
    const du = -Math.sign(c) * Math.min(need, max), r = u > 0.01 ? Math.max(0, u + du) / u : 1;
    b.y = R + (R - b.y) * b.e; b.vy = vy * b.e; b.vx *= r; b.vz *= r; b.s = s - 1.5 * du;
    b.ax = 0; b.g2 = 0; b.bounces++;
  }

  /* 初速 (b.vx,b.vy,b.vz) で T 秒飛ばした位置。結果は PX,PY,PZ と、ネットを越える高さ NY(白帯との差) */
  let PX = 0, PY = 0, PZ = 0, NY = 9;
  function fly(b, T, vx, vy, vz) {
    const n = Math.max(6, Math.ceil(T * 60)), dt = T / n, h = dt / 2, k = b.k, s = b.s || 0, ax = b.ax;
    let x = b.x, y = b.y, z = b.z; NY = 9;
    for (let i = 0; i < n; i++) {
      const px = x, py = y, pz = z;
      acc(vx, vy, vz, k, s, ax, G);
      acc(vx + AX * h, vy + AY * h, vz + AZ * h, k, s, ax, G);
      x += (vx + AX * h) * dt; y += (vy + AY * h) * dt; z += (vz + AZ * h) * dt;
      vx += AX * dt; vy += AY * dt; vz += AZ * dt;
      if (pz * z <= 0 && pz !== 0) { const f = pz / (pz - z), xn = px + (x - px) * f; NY = py + (y - py) * f + G / 2 * f * (1 - f) * dt * dt - netH(xn) - R; }
    }
    PX = x; PY = y; PZ = z;
  }

  /* T 秒後にちょうど (x, R, z) へ着く初速を b.vx,vy,vz に入れる。
     「飛ばしてみる → ずれたぶんだけ初速を直す」を 2〜5回。戻り値は残ったずれ(m) */
  function solve(b, x, z, T, warm) {
    const dx = x - b.x, dz = z - b.z, dy = R - b.y, kd = b.k * Math.hypot(dx, dz);
    let vx, vy, vz, err = 0;
    if (warm) { vx = b.vx; vy = b.vy; vz = b.vz; }
    else { const m = kd > 1e-6 ? (Math.exp(kd) - 1) / kd : 1; vx = dx / T * m - b.ax * T / 2; vz = dz / T * m; vy = dy / T + G * T / 2; }
    for (let i = 0; i < 8; i++) {
      fly(b, T, vx, vy, vz);
      const ex = x - PX, ey = R - PY, ez = z - PZ;
      err = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (err < 0.004) break;
      const j = (1 + b.k * Math.sqrt(vx * vx + vy * vy + vz * vz) * T) / T; // 初速1m/sで着地点が動く量の逆数
      vx += ex * j; vy += ey * (1 + j * T) / 2 / T; vz += ez * j;
    }
    b.vx = vx; b.vy = vy; b.vz = vz;
    return err;
  }

  /* sim.js の launch の置きかえ。safe なら、球の下端が白帯より margin(m) 上を通るまで滞空時間を延ばす。
     戻り値は使った滞空時間 */
  function launch(b, x, z, T, safe, margin) {
    solve(b, x, z, T, false);
    if (!safe || b.z * z >= 0) return T;
    const m = margin === undefined ? 0.12 : margin, f = Math.abs(b.z) / (Math.abs(b.z) + Math.abs(z)), a = G / 2 * f * (1 - f);
    for (let i = 0; i < 9 && NY < m - 0.004 && T < 2.6; i++) { // 山の高さはほぼ T^2 に比例する
      const t2 = Math.sqrt(T * T + (m - NY + 0.004) / a), q = T / t2;
      b.vx *= q; b.vz *= q; b.vy += G / 2 * (t2 - T);
      T = t2; solve(b, x, z, T, true);
    }
    return T;
  }

  /* 打点 (高さ y, ネットまで cz, 横 x) から、コート内(深さ D)へ打てるいちばん速い球の速さ(m/s)。
     白帯の clear(m) 上と、深さ D の点を通る放物線から決まる。60 は「いくらでも強く打てる」 */
  function vmax(y, cz, x, clear, D) {
    clear = clear === undefined ? 0.08 : clear; D = D || 6.3;
    const h = netH(x || 0) + R + clear, L = cz + D;
    const p = (y - R) - L * (y - h) / cz; // <=0 なら、一直線に打ちおろしても入る
    return p <= 0 ? 60 : Math.min(60, Math.sqrt(G * L * D / (2 * p)));
  }
  /* 打ちおろせる打点の高さ(地面からの中心の高さ、ゲーム内の座標)。
     水平(0度)に V m/s で打って、白帯の clear(m) 上を通る条件  y >= ネット + 球の半径 + clear + g*cz^2/(2V^2)
     V=17 は「初速18m/s(40mph)で空気抵抗あり」の計算結果とほぼ一致する */
  const smashY = (cz, x, V, clear) => netH(x || 0) + R + (clear === undefined ? 0.08 : clear) + G * cz * cz / (2 * (V || 17) * (V || 17));
  /* 打点の格づけ。2=打ちおろせる 1=強く打てるが、球は上向きに出る 0=持ち上げるしかない(強打は浮くかネット) */
  const strike = (y, cz, x) => (y >= smashY(cz, x) ? 2 : vmax(y, cz, x) >= 13 ? 1 : 0);

  const api = { G, DT, R, RR, LIFT, Q, CD, K, RPM, E, MU, netH, lift, stepBall, bounce, solve, launch, vmax, smashY, strike, get clear() { return NY; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MOFU = root.MOFU || {}).flight = api;
})(typeof window !== 'undefined' ? window : globalThis);
