/* カゲトビ: ライバル。走りは tests/rivals.js が本物の物理で走らせた記録(手で書きかえない)
   t: 記録(秒) x: 落ちた位置(0なら完走) o: 出発点 d: 0.1秒ごとの動き */
(function (root) {
  'use strict';
  const Y = root.YOI, MODES = 'ground,air,swing,chime,bamboo,kite,ride,slide,mortar,climb,bitten,wall,warp'.split(','), HZ = 10;
  /* s: 会場ごとの得意(マイナスほど速い) */
  const WHO = [
    { n: '鴫原', f: '鴫原ナギ', b: '汐路急便', w: '後ろの足音は聞かない', s: [-1.5, 0, 0.5, 0, 1.5] },
    { n: '砂子田', f: '砂子田ミオ', b: '湾岸工科大', w: '誤差は三歩で直します', s: [0, 0.5, -1.5, 0.5, 0] },
    { n: '鍬形', f: '鍬形ダイゴ', b: '鍬形工務店', w: 'つかんだら俺の番だ', s: [1.5, 0, 0.5, -2, -0.5] },
    { n: '早瀬川', f: '早瀬川リツ', b: '霧ノ原高校', w: '待つのが一番苦手です', s: [0.5, -1, 2, -1, 0.5] },
    { n: '四十物', f: '四十物カンナ', b: '青天幕サーカス', w: '拍手の方へ跳ぶよ', s: [1, -1.5, 1, 1, 0] },
    { n: '椚田', f: '椚田ゲン', b: '無所属', w: '急ぐのは最後だけでいい', s: [0.5, 1, 0, 0.5, -2] }
  ];
  const RUN = [
/*DATA*/
  ];
  function open(q) { if (q.f) return q.f; const b = atob(q.d), n = b.length / 4, f = []; let x = q.o[0], y = q.o[1]; for (let i = 0; i < n; i++) { x += (b.charCodeAt(i * 4) - 100) * 0.012; y += (b.charCodeAt(i * 4 + 1) - 128) * 0.018; const m = b.charCodeAt(i * 4 + 2); f.push([x, y, MODES[m >> 1], (b.charCodeAt(i * 4 + 3) - 128) / 80, m & 1]); } return q.f = f; }
  /* 時刻 t の姿。戻り値は使い回す */
  const P = { x: 0, y: 0, vx: 0, vy: 0, mode: 'ground', a: 0, side: 1, i: 0, mt: 0.5, ph: 0.2 };
  function at(q, t) { const f = open(q), k = Math.max(0, t) * HZ, i = Math.min(f.length - 1, Math.floor(k)), a = f[i], b = f[Math.min(f.length - 1, i + 1)], u = Math.min(1, k - i), jump = Math.abs(b[0] - a[0]) > 3; P.x = jump ? a[0] : a[0] + (b[0] - a[0]) * u; P.y = jump ? a[1] : a[1] + (b[1] - a[1]) * u; P.vx = jump ? 0 : (b[0] - a[0]) * HZ; P.vy = jump ? 0 : (b[1] - a[1]) * HZ; P.mode = a[2]; P.a = a[3] + (a[2] === b[2] ? (b[3] - a[3]) * u : 0); P.side = a[4] ? 1 : -1; P.i = a[4]; P.end = k >= f.length - 1; return P; }
  /* x を越えた時刻(越えていなければ Infinity) */
  function when(q, x) { const f = open(q); for (let i = 1; i < f.length; i++) if (f[i][0] >= x) return (i - 1 + (x - f[i - 1][0]) / Math.max(0.01, f[i][0] - f[i - 1][0])) / HZ; return Infinity; }
  const near = (v, t, used, fall) => RUN[v].filter(q => !used.includes(q) && !!q.x === !!fall).reduce((a, b) => !a || Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a, null);
  const base = v => Math.min(...RUN[v].filter(q => !q.x).map(q => q.t));
  /* 自己ベストに近い三人を選ぶ。n は出走回数(顔ぶれと落下を入れかえる種) */
  function pick(v, best, n, who) {
    const b = base(v), aim = best ? [best - 0.9, best + 0.6, best + 2.8] : [b + 6.5, b + 9.5, b + 13], used = [], ids = who || [0, 1, 2].map(k => (n * 2 + k * (n % 2 ? 1 : 5) + v) % 6).filter((x, i, a) => a.indexOf(x) === i); while (ids.length < 3) ids.push([0, 1, 2, 3, 4, 5].find(k => !ids.includes(k)));
    const order = who ? ids.map((id, k) => k) : ids.map((id, k) => k).sort((p, q) => WHO[ids[p]].s[v] - WHO[ids[q]].s[v]), res = [];
    order.forEach((k, j) => { const id = ids[k], t = who ? (best ? Math.max(b, best - 1) : b + 6) + WHO[id].s[v] * 1.4 + 0.8 : aim[j], fall = (n * 7 + v * 3 + k * 5) % 6 === 0 && j > 0; const q = near(v, t, used, fall) || near(v, t, used, false); used.push(q); res[k] = Object.assign({ id, run: q }, WHO[id]); }); return res;
  }
  Y.rivals = { WHO, RUN, COL: ['#f2622b', '#1e9db8', '#8a63c9', '#4f8a4b'], at, when, pick, base };
  if (typeof module !== 'undefined') module.exports = Y.rivals;
})(typeof window !== 'undefined' ? window : globalThis);
