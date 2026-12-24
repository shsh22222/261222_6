/* ヨイトビ: コース。五つの宵 + 果てなし宵 */
(function (root) {
  'use strict';
  const Y = root.YOI = root.YOI || {};

  /* 仕掛けの名前とコツ。HUD・コース紹介・実況で使う */
  const OBST = {
    tobi: { n: '飛び石', h: '左を押して走る。右でジャンプ、長押しで高く' },
    poi: { n: '金魚ポイ橋', h: '止まると紙がやぶれる。走りぬけろ' },
    drum: { n: '大太鼓', h: '着地の瞬間に右をタップで大跳ね' },
    swing: { n: '提灯ブランコ', h: '左でこいで、前に振れたら右ではなす' },
    lion: { n: '獅子門', h: '左をはなすと止まる。口が開いたら走れ' },
    yoyo: { n: '水ヨーヨー', h: '沈んで、浮き上がる瞬間に跳ぶ' },
    cork: { n: '射的通り', h: 'コルク弾をジャンプでよける' },
    kendama: { n: 'けん玉くぐり', h: '玉が横へぬけたすきに走る' },
    koi: { n: '鯉のぼり滑り', h: '先っぽギリギリで右。大ジャンプ' },
    bamboo: { n: '竹のぼり', h: '左右交互に連打。突風は両方押してがまん' },
    chime: { n: '風鈴わたり', h: '輪が重なる瞬間にタップ' },
    daruma: { n: 'だるま玉乗り', h: '左を押すと前、はなすと後ろへ傾く' },
    fan: { n: 'うちわの風', h: '風が吹いているうちに跳べ' },
    kite: { n: '凧わたり', h: '右を押すと上がる。煙をよけろ' },
    mortar: { n: '打ち上げ花火', h: '三つ目の合図ぴったりで右' },
    goal: { n: '宵の鐘', h: '鐘まで走れ' }
  };

  class Build {
    constructor(y) { this.x = 0; this.y = y || 3; this.parts = []; this.secs = []; this.n = 0; }
    add(q) { this.parts.push(q); return q; }
    plat(len, o) { this.add(Object.assign({ t: 'plat', x0: this.x, x1: this.x + len, y: this.y, k: this.n++ }, o)); this.x += len; return this; }
    gap(w, dy) { this.x += w; this.y += dy || 0; return this; }
    sec(key) { this.secs.push({ x: Math.max(0, this.x - 3.5), key }); return this; }
    star(dx, dy) { this.add({ t: 'star', x: this.x + dx, y: this.y + dy }); return this; }
    arc(w, h, n) { for (let i = 1; i <= n; i++) { const u = i / (n + 1); this.star(w * u, 0.9 + h * 4 * u * (1 - u)); } return this; } // ジャンプの軌道に沿った金平糖
    cp(len) { this.add({ t: 'cp', x: this.x + 1.6, y: this.y }); return this.plat(len || 7); }
    poi(n, gap) { const r = 1.05; for (let i = 0; i < n; i++) { if (i) this.x += gap || 0; this.add({ t: 'poi', x: this.x + r, y: this.y, r }); this.x += r * 2; } return this; }
    drum(dy) { const r = 1.15; this.y += dy || 0; this.add({ t: 'drum', x: this.x + r, y: this.y, r }); this.x += r * 2; return this; }
    yoyo(dy) { const r = 1.42; this.y += dy || 0; this.add({ t: 'yoyo', x: this.x + r, y: this.y, r }); this.x += r * 2; return this; }
    swing(dx, L, a0) { this.x += dx; this.add({ t: 'swing', x: this.x, y: this.y + 2.8 + L, L, a0: a0 || 0.12 }); return this; }
    lion(at, T, open, ph) { this.add({ t: 'lion', x: this.x + at, y: this.y, T, open, ph }); return this; }
    ball(at, T, ph) { this.add({ t: 'kendama', x: this.x + at, y: this.y, L: 5.5, A: 3.4, T, ph }); return this; }
    cork(at, T, ph, v, range) { this.add({ t: 'cork', x: this.x + at, y: this.y, T, ph, v, range }); return this; }
    koi(len, drop, lip) { this.add({ t: 'koi', x0: this.x, x1: this.x + len, y: this.y, drop, lip }); this.x += len; this.y += lip - drop; return this; }
    bamboo(h, gusts) { this.x += 0.55; this.add({ t: 'bamboo', x: this.x, y0: this.y, y1: this.y + h, gusts }); this.y += h; this.x += 0.8; return this; }
    chime(dx, n, gap, beat) { this.x += dx; this.add({ t: 'chime', x0: this.x, x1: this.x + (n - 1) * gap, y: this.y + 2.75, n, gap, beat }); this.x += (n - 1) * gap; return this; }
    daruma(len, k, c) { this.x += 1.2; this.add({ t: 'daruma', x0: this.x, x1: this.x + len, y: this.y, R: 1.25, k, c }); this.x += len; return this; }
    updraft(w, h, up, T, duty, ph) { this.add({ t: 'fan', x0: this.x, x1: this.x + w, y0: this.y - 6, y1: this.y + h, up, T, duty, ph: ph || 0 }); return this; }
    head(at, w, ax, T, duty, ph) { this.add({ t: 'fan', x0: this.x + at, x1: this.x + at + w, y0: this.y - 1, y1: this.y + 6, ax, T, duty, ph: ph || 0 }); return this; }
    kite(len, dy, hi) { this.x += 1.6; this.add({ t: 'kite', x0: this.x, x1: this.x + len, y: this.y + 2.7, y1: this.y + dy, lo: Math.min(this.y, this.y + dy) - 0.6, hi: this.y + hi }); this.x += len; this.y += dy; return this; }
    smoke(at, h, r, T, ph) { this.add({ t: 'smoke', x: this.x + at, y: this.y + h, r, T, ph }); return this; }
    mortar(vx, vy, fuse) { const r = 1.3; this.add({ t: 'mortar', x: this.x + r, y: this.y, r, vx, vy, fuse: fuse || 1.5 }); this.x += r * 2; return this; }
    goal(len) { this.sec('goal'); const g = { x: this.x + (len || 14) - 4, y: this.y }; this.plat(len || 14, { goal: 1 }); this.add({ t: 'goal', x: g.x, y: g.y }); this.goalAt = g; return this; }
    done(meta) {
      const lo = q => q.x0 !== undefined ? q.x0 : q.x; this.parts.sort((a, b) => lo(a) - lo(b));
      return Object.assign({ parts: this.parts, secs: this.secs, goal: this.goalAt, end: this.x, start: { x: 2.5, y: this.startY || 3 } }, meta);
    }
  }

  const STAGES = [
    { id: 's1', no: '一', n: '参道', sub: '夕焼けの水上参道', theme: 'dusk', limit: 60, make: b => b
      .plat(17).sec('tobi').arc(3.6, 1.3, 2).gap(3.6).plat(6).arc(4.4, 1.6, 3).gap(4.4).plat(5).arc(5, 1.8, 3).gap(5, 0.8).plat(7)
      .sec('poi').poi(4).gap(1.4).plat(4).gap(1.4).poi(3).star(-3.1, 0.9).star(-1, 0.9).gap(3).poi(2).gap(1.6).cp(7)
      .sec('drum').gap(2.6, -0.6).drum().star(1.6, 4.6).star(2.6, 5).gap(3.2).drum().star(1.4, 5).gap(3.4, 1.8).plat(7)
      .sec('swing').swing(3.6, 3.2).arc(6.4, 0.2, 2).swing(6.4, 3.2).gap(4.6, -0.4).cp(8)
      .sec('lion').lion(5, 2.6, 0.62, 0).plat(9).gap(4).lion(4.5, 2.4, 0.6, 0.3).plat(9).arc(5, 1.8, 3).gap(5).goal(15) },
    { id: 's2', no: '二', n: '縁日通り', sub: '屋台の灯りがならぶ宵', theme: 'ennichi', limit: 60, make: b => b
      .plat(14).sec('yoyo').gap(2.8).yoyo().star(1.4, 3).gap(2.8).yoyo(0.5).star(1.4, 3).gap(2.8).yoyo(0.5).gap(3, 1.3).plat(8)
      .sec('cork').cork(23, 1.5, 0, 7.5, 24).gap(1).plat(22).star(-16, 2.9).star(-10, 2.9).star(-4, 2.9).gap(3.8).cp(7)
      .sec('kendama').ball(4.5, 2.6, 0).ball(8, 2.6, 0.18).ball(11.5, 2.6, 0.36).plat(16).star(-9.8, 1).star(-6.2, 1)
      .sec('poi').gap(3).poi(2).gap(3).poi(2).star(-1, 3).gap(3, 0.6).poi(3).gap(1.6).cp(8)
      .sec('swing').swing(3.6, 3.2).gap(0, 1.5).swing(6.2, 3.3).star(-3.1, 1.4).gap(0, 1.5).swing(6.2, 3.2).gap(4.6, 0.6).plat(8)
      .sec('koi').koi(24, 7.6, 1.5).arc(8.5, 2.4, 4).gap(8.5, -0.4).cp(8)
      .sec('lion').lion(4, 2.2, 0.55, 0).lion(9.5, 2.2, 0.55, 0.42).plat(13).gap(4.4).goal(15) },
    { id: 's3', no: '三', n: '竹の谷', sub: '月あかりと竹の音', theme: 'take', limit: 70, make: b => b
      .plat(14).sec('chime').chime(3.2, 6, 1.5, 0.56).gap(4.6, -0.3).plat(8)
      .sec('bamboo').plat(3).bamboo(7.5, [0.5]).plat(8).star(-4, 1).star(-2.5, 1)
      .sec('daruma').daruma(22, 4.2, 2.7).gap(5, -0.6).cp(8)
      .sec('drum').gap(3, -0.4).drum().star(1.7, 5).gap(3.6, 0.8).drum().star(1.7, 5).gap(3.6, 2).plat(6)
      .sec('swing').swing(3.6, 3).swing(6.6, 3.8).star(3.2, 1.2).swing(7, 3).gap(4.6, 0).cp(7)
      .sec('bamboo').plat(2.5).bamboo(10, [0.35, 0.72]).plat(7)
      .sec('chime').chime(3.2, 9, 1.5, 0.5).gap(4.6, -0.3).plat(7)
      .sec('kendama').ball(3.5, 2.2, 0).ball(7, 2.2, 0.25).plat(11).arc(5.2, 1.8, 3).gap(5.2).goal(15) },
    { id: 's4', no: '四', n: '凧の空', sub: '夜明け前、雲の上', theme: 'sora', limit: 72, y: 14, make: b => b
      .plat(14).sec('fan').updraft(10.5, 5, 5.2, 3, 0.62).arc(10.5, 2.4, 4).gap(10.5, 1.4).plat(7).updraft(11, 5.4, 5.4, 2.8, 0.55, 0.3).arc(11, 2.6, 4).gap(11, 1.4).cp(8)
      .sec('kite').smoke(13, 3.4, 1.3, 2.6, 0).smoke(21, 1.2, 1.3, 2.6, 0.4).smoke(28, 3.6, 1.3, 2.6, 0.1).star(17, 4.6).star(25, 1.4).kite(32, -0.6, 6.4).gap(5.5, 0).cp(9)
      .sec('poi').gap(3.4).poi(1).gap(3).poi(1).gap(3, 0.6).poi(1).gap(3, 0.6).poi(2).gap(3).plat(7)
      .sec('chime').chime(3.2, 10, 1.55, 0.44).gap(4.6, 0.2).cp(8)
      .sec('yoyo').gap(3.2).yoyo().gap(3.2).yoyo(0.9).star(1.6, 3.4).gap(3.2).yoyo(0.9).gap(3.3, 1.6).plat(7)
      .sec('koi').koi(26, 9, 1.6).arc(9.4, 2.6, 4).gap(9.4, -0.6).cp(9)
      .sec('kite').smoke(10, 1.5, 1.2, 2.2, 0).smoke(16, 4.2, 1.4, 2.2, 0.5).smoke(22, 1.6, 1.3, 2.2, 0.2).smoke(27, 4, 1.3, 2.2, 0.7).star(13, 4.6).star(19, 2).star(25, 1.6).kite(31, 0, 6.8).gap(5.5, 0).goal(16) },
    { id: 's5', no: '五', n: '天の櫓', sub: '花火の夜、てっぺんの鐘へ', theme: 'yagura', limit: 78, make: b => b
      .plat(13).sec('drum').gap(2.8, 0.2).drum().star(1.7, 5).gap(3.4, 2.4).drum().star(1.7, 5).gap(3.4, 2.4).drum().gap(3.4, 2.4).plat(8)
      .sec('swing').swing(3.6, 3).swing(6.8, 3.6).swing(6.8, 3).star(-3.4, 1.4).gap(4.6, 0.8).cp(8)
      .sec('mortar').gap(3).mortar(6.5, 17).star(4.3, 8.6).star(5.5, 8.2).gap(6.9, 4.6).plat(9)
      .sec('bamboo').plat(2.5).bamboo(12, [0.28, 0.55, 0.82]).cp(8)
      .sec('daruma').daruma(20, 4.8, 3).gap(5, 0).plat(8)
      .sec('kendama').ball(4, 2, 0).ball(7.2, 2, 0.3).cork(21, 1.5, 0, 8, 19).ball(10.4, 2, 0.6).plat(22).gap(4).cp(8)
      .sec('chime').chime(3.2, 10, 1.55, 0.42).gap(4.6, 0.4).plat(7)
      .sec('bamboo').plat(2.5).bamboo(9, [0.4, 0.75]).plat(7)
      .sec('mortar').gap(3).mortar(7, 19, 1.35).star(4.7, 10.4).gap(8.1, 6).goal(17) }
  ];
  const cache = {};
  function stage(i) {
    if (cache[i]) return cache[i]; const s = STAGES[i], b = new Build(s.y); b.startY = b.y; s.make(b);
    return cache[i] = b.done({ id: s.id, no: s.no, name: s.n, sub: s.sub, theme: s.theme, limit: s.limit, idx: i });
  }

  /* ---- 果てなし宵: 種(シード)から作る終わりのないコース ---- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const SEG = { // f: 難しさ 0〜1、r: 乱数。始まりも終わりも足場の上
    tobi: (b, f, r) => { for (let i = 0; i < 3; i++) { const w = 3.4 + r() * 1.6 + f * 1.2; b.arc(w, 1.6, 2).gap(w, r() < 0.4 ? 0.8 : 0).plat(5.5 - f * 2); } },
    poi: (b, f, r) => { for (let i = 0; i < 2 + (f * 3 | 0); i++) { b.poi(r() < f ? 1 : 2).gap(2.6 + r() * 0.8); } b.star(-1, 2.4).plat(6); },
    drum: (b, f, r) => { b.gap(2.6, -0.4); for (let i = 0; i < 2 + (f * 1.9 | 0); i++) { b.drum(i ? 1 : 0).star(1.6, 4.9).gap(3.2 + f * 0.4); } b.gap(0, 1.4).plat(6); },
    swing: (b, f, r) => { b.swing(3.6, 3.2); for (let i = 0; i < 1 + (f * 2.5 | 0); i++) b.swing(6.2 + r() * 0.6, 3 + r() * 0.6).star(-3.2, 1.2); b.gap(4.6, -0.3).plat(7); },
    lion: (b, f, r) => { const T = 2.6 - f * 0.6, o = 0.62 - f * 0.1; b.lion(4, T, o, r()).lion(9, T, o, r()).plat(12); },
    yoyo: (b, f, r) => { for (let i = 0; i < 3; i++) b.gap(3 + f * 0.5).yoyo(i ? 0.5 : 0).star(1.5, 3.1); b.gap(3.2, 0.8).plat(6); },
    cork: (b, f, r) => { b.cork(20, 1.7 - f * 0.4, r(), 7 + f * 2, 21).plat(20).star(-13, 2.8).star(-7, 2.8); },
    kendama: (b, f, r) => { const T = 2.6 - f * 0.6, p = r(); for (let i = 0; i < 3; i++) b.ball(4 + i * 3.6, T, p + i * 0.2); b.plat(15).star(-9.4, 1); },
    koi: (b, f) => { b.koi(22, 6.5, 1.4).arc(7.6 + f, 2.4, 4).gap(7.6 + f, -0.3).plat(8); },
    bamboo: (b, f, r) => { b.plat(2.5).bamboo(6 + f * 4, f > 0.4 ? [0.35, 0.7] : [0.5]).plat(7); },
    chime: (b, f) => { b.chime(3.2, 5 + (f * 5 | 0), 1.5, 0.56 - f * 0.13).gap(4.5, -0.3).plat(7); },
    daruma: (b, f) => { b.daruma(14 + f * 8, 4 + f, 2.7 + f * 0.4).gap(4.8, -0.4).plat(7); },
    fan: (b, f, r) => { b.updraft(10, 5, 5.2, 3 - f * 0.4, 0.62 - f * 0.08, r()).arc(10, 2.4, 4).gap(10, 1).plat(7); },
    kite: (b, f, r) => { for (let i = 0; i < 2 + (f * 2 | 0); i++) b.smoke(11 + i * 6.5, r() < 0.5 ? 1.4 : 4, 1.3, 2.6 - f * 0.5, r()).star(11 + i * 6.5, 2.8); b.kite(18 + 13 * f, 0, 6.5).gap(5.2, -0.2).plat(8); },
    mortar: (b) => { b.gap(3).mortar(6.5, 17).star(4.3, 8.6).gap(6.7, 4).plat(8); }
  };
  const ORDER = ['tobi', 'poi', 'drum', 'swing', 'lion', 'yoyo', 'cork', 'koi', 'kendama', 'chime', 'bamboo', 'fan', 'daruma', 'kite', 'mortar'];
  function endless(seed, count) {
    const r = rng(seed), b = new Build(4); b.startY = 4; b.plat(15); let last = '', last2 = ''; count = count || 90;
    for (let i = 0; i < count; i++) {
      const f = Math.min(1, i / 26), pool = ORDER.slice(0, Math.min(ORDER.length, 5 + i)).filter(k => k !== last && k !== last2 && (b.y < 40 || (k !== 'bamboo' && k !== 'mortar')));
      const k = b.y > 34 ? 'koi' : pool[r() * pool.length | 0]; last2 = last; last = k; b.sec(k); SEG[k](b, f, r);
      if (i % 2 === 1) { b.add({ t: 'gate', x: b.x + 2, y: b.y, add: Math.round(15 - f * 5), cap: 45 }); b.plat(5); }
    }
    return b.done({ id: 'endless', no: '∞', name: '果てなし宵', sub: '', theme: 'ennichi', limit: 32, endless: true, seed });
  }
  /* 部品1つだけのコース(検証用) */
  function sample(key, f, seed) { const b = new Build(key === 'koi' ? 12 : 6); b.startY = b.y; b.plat(15).sec(key); SEG[key](b, f, rng(seed)); b.goal(12); return b.done({ id: key, name: key + ' ' + f, theme: 'ennichi', limit: 60 }); }
  Y.course = { STAGES, OBST, SEG, stage, endless, sample, Build, rng };
  if (typeof module !== 'undefined') module.exports = Y;
})(typeof window !== 'undefined' ? window : globalThis);
