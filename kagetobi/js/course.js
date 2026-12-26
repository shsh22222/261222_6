/* カゲトビ: コース。五つの会場 + 日替わり走 */
(function (root) {
  'use strict';
  const Y = root.YOI = root.YOI || {};

  /* 仕掛けの名前と、走りながら読める短いコツ(10字まで) */
  const OBST = {
    tobi: { n: '浮橋', h: '長押しで高く跳ぶ' }, wall: { n: '壁走り', h: '左は押したまま' }, poi: { n: '薄氷', h: '止まらず走る' }, drum: { n: '畳返し', h: '着く瞬間に右' }, lion: { n: 'どんでん扉', h: '左をはなして待つ' },
    swing: { n: '鉤縄', h: '前に振れたら右' }, cork: { n: '玉よけ', h: '低い玉を跳ぶ' }, koi: { n: '巻物すべり', h: '端ぎりぎりで右' }, scan: { n: '隠れ身', h: '光が来たら止まる' },
    yoyo: { n: '水蜘蛛', h: '浮きあがりで跳ぶ' }, kendama: { n: '揺れ丸太', h: '抜けた直後に走る' }, chime: { n: '鳴子わたり', h: '輪が重なる時に押す' }, fan: { n: '昇り風', h: '風が立ったら跳ぶ' }, kite: { n: 'ムササビ翼', h: '右で上がる' },
    bamboo: { n: '石垣のぼり', h: '左右を交互に', o: 'くり返し押す' }, daruma: { n: 'ほうろく玉乗り', h: '左で前、はなすと後' }, mortar: { n: 'のろし筒', h: '三つ目の音で右' }, goal: { n: '終点', h: 'そのまま駆けこめ' },
    /* ここから本戦の仕掛け */
    quad: { n: '五段とび', h: '着いた側を押す', o: '着いたら押す' }, log: { n: '丸太すべり', h: '段差で両方押す', o: '段差で押しつづける' }, sori: { n: '反り壁', h: '止まる寸前に跳ぶ' }, salmon: { n: '懸垂はしご', h: '長押し、光ったらはなす' }, spider: { n: '両壁わたり', h: '左右交互、両方はなすと下がる', o: 'くり返し押す' }, belt: { n: '逆走ベルト', h: '左は押したまま' },
    lift: { n: '持ち上げ扉', h: '左は押したまま右を連打', o: '連打する' }, fbar: { n: '飛び棒', h: '前に振れたら右' }, cliff: { n: '指がけ', h: '左右交互、端で待って右', o: 'くり返し、端で輪を待つ' }, pipe: { n: '筒すべり', h: '止まって前に振れたら右' }, rope: { n: '綱登り', h: '左右交互に引く', o: 'くり返し押す' }, heki: { n: '両壁のぼり', h: '左右交互、両方はなすと下がる', o: 'くり返し押す' }, button: { n: '終点ボタン', h: '押して時計を止める' }
  };
  const HON = { quad: 1, log: 1, sori: 1, salmon: 1, spider: 1, belt: 1, lift: 1, fbar: 1, cliff: 1, pipe: 1, rope: 1 };

  class Build {
    constructor(y) { this.x = 0; this.y = y || 3; this.parts = []; this.secs = []; this.n = 0; }
    add(q) { this.parts.push(q); return q; }
    plat(len, o) { this.add(Object.assign({ t: 'plat', x0: this.x, x1: this.x + len, y: this.y, k: this.n++ }, o)); this.x += len; return this; }
    gap(w, dy) { this.x += w; this.y += dy || 0; return this; }
    sec(key, at) { this.secs.push({ x: Math.max(0, this.x - (at === undefined ? 3.5 : at)), key }); return this; }
    star(dx, dy) { this.add({ t: 'star', x: this.x + dx, y: this.y + dy }); return this; }
    arc(w, h, n) { for (let i = 1; i <= n; i++) { const u = i / (n + 1); this.star(w * u, 0.9 + h * 4 * u * (1 - u)); } return this; } // ジャンプの軌道に沿った銭
    cp(len) { this.add({ t: 'cp', x: this.x + 1.6, y: this.y }); return this.plat(len || 7); }
    poi(n, gap) { const r = 1.05; for (let i = 0; i < n; i++) { if (i) this.x += gap || 0; this.add({ t: 'poi', x: this.x + r, y: this.y, r }); this.x += r * 2; } return this; }
    drum(dy, w) { const r = w || 1.2; this.y += dy || 0; this.add({ t: 'drum', x: this.x + r, y: this.y, r }); this.x += r * 2; return this; }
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
    /* 壁走り: len m の壁と、そのあとのすき間 */
    wall(len, w, dy) { this.add({ t: 'wall', x0: this.x - 0.4, x1: this.x + len, y0: this.y - 2.6, y1: this.y + 5 }); return this.gap(len + (w || 0), dy); }
    /* 走査光: at から w m の床を、光が出口側から手前へなめる */
    scan(at, w, T, ph, v) { const x0 = this.x + at; this.add({ t: 'scan', x0, x1: x0 + w, y: this.y, T, ph, v: v || 7 }); return this; }
    /* 近道(上の道)。上段に床を置くと下の人がつかえるので、薄氷・巻物・翼だけで作る */
    up(dx, dy, n) { for (let i = 0; i < n; i++) this.add({ t: 'poi', x: this.x + dx + 1.05 + i * 2.1, y: this.y + dy, r: 1.05 }); return this.star2(dx + n * 1.05, dy + 1); }
    star2(dx, dy) { for (const k of [-1.2, 0, 1.2]) this.star(dx + k, dy); return this; }
    upkoi(dx, dy, len, drop, lip) { this.add({ t: 'koi', x0: this.x + dx, x1: this.x + dx + len, y: this.y + dy, drop, lip }); return this; }
    upkite(dx, dy, len, hi) { this.add({ t: 'kite', x0: this.x + dx, x1: this.x + dx + len, y: this.y + dy, y1: this.y + 3, lo: this.y + 2.5, hi: this.y + (hi || 8) }); return this; }
    goal(len) { this.sec('goal'); const g = { x: this.x + (len || 14) - 4, y: this.y }; this.plat(len || 14, { goal: 1 }); this.add({ t: 'goal', x: g.x, y: g.y }); this.goalAt = g; return this; }
    /* ---- 本戦の仕掛け ---- */
    quad(n, gap, first) { this.x += 2; this.add({ t: 'quad', x0: this.x, x1: this.x + (n - 1) * gap, y: this.y - 0.2, n, gap, first: first || -1 }); this.x += (n - 1) * gap; return this.gap(3.4); }
    log(len, drop, bumps) { this.x += 0.7; this.add({ t: 'log', x0: this.x, x1: this.x + len, y: this.y, drop, bumps }); this.x += len; this.y -= drop; return this.gap(2.6); }
    sori(h) { h = h || 5.15; const w = Y.gym.soriW(h); this.add({ t: 'sori', x0: this.x, x1: this.x + w, y: this.y, h }); this.x += w; this.y += h; return this; }
    salmon(n) { const g = 0.72; this.x += 1; this.add({ t: 'salmon', x: this.x, y: this.y + 2.6, n, gap: g, y0: this.y }); this.y += n * g + 0.3; return this.gap(2.5); }
    spider(dx, len, dy) { this.x += dx; this.y += dy; this.add({ t: 'spider', x0: this.x, x1: this.x + len, y: this.y }); this.x += len; return this.gap(2.6); }
    belt(len, v) { return this.plat(len, { belt: v }); }
    lift(at, kg, up, dn) { this.add({ t: 'lift', x: this.x + at, y: this.y, kg, up, dn }); return this; }
    /* 指がけ: [長さ, 高さの差, 薄い棚か] を並べる */
    cliff(L) { this.x += 1.7; let y = this.y + 2.7; L.forEach(([len, dy, thin], i) => { if (i) this.x += 2.1; y += dy; this.add({ t: 'cliff', x0: this.x, x1: this.x + len, y, thin: thin || 0 }); this.x += len; }); return this.gap(2.7, y - this.y - 2.7); }
    fbar(n, gap) { this.x += 1.7; this.add({ t: 'fbar', x0: this.x, x1: this.x + (n - 1) * gap, y: this.y + 2.75, n, gap }); this.x += (n - 1) * gap; return this.gap(2.8); }
    pipe(len, drop) { this.x += 1.7; this.add({ t: 'pipe', x0: this.x, x1: this.x + len, y: this.y + 2.75, drop }); this.x += len; this.y -= drop; return this.gap(3.6); }
    rope(dx, h, o) { this.x += dx; this.add(Object.assign({ t: 'rope', x: this.x, y0: this.y, y1: this.y + h }, o)); this.y += h; return this; }
    /* 塔: 床のうえの両壁のぼり h1 m → 綱登り h2 m → 頂上のボタン。床(13m)も一緒に置く */
    spire(h1, h2) {
      const ox = this.x; this.plat(13); this.secs.push({ x: ox + 5.5, key: 'heki' }); this.add({ t: 'spider', up: 1, x: ox + 7.6, y0: this.y, y1: this.y + h1, to: 'tsuna' }); this.tower = this.y; this.towerX = ox - 4; this.ropeY = this.y + h1 - 2; this.y += h1 - 0.6; this.x = ox + 7.6; this.secs.push({ x: ox + 8.6, key: 'rope' });
      this.rope(1.9, h2, { id: 'tsuna', btn: 1 }); this.y += 0.9; this.goalAt = { x: ox + 11.3, y: this.y }; this.add({ t: 'goal', x: ox + 11.3, y: this.y, btn: 1, top: 1, th: this.y - this.tower }); this.x = ox + 14; return this;
    }
    /* 季節の塔: [種類, 高さ m か段数] を下から積む。床(13m)も一緒に置き、最後はかならず綱と頂上のボタン */
    tall(L) {
      const ox = this.x, y0 = this.y; this.plat(13); this.tower = y0; this.towerX = ox - 4; this.ropeY = -9; let y = y0;
      L.forEach(([k, h], i) => {
        const last = i === L.length - 1, o = { id: 't' + i, to: last ? undefined : 't' + (i + 1), sky: 1 }, b = i ? y - 0.6 : y;
        if (i === 0) this.secs.push({ x: ox + (k === 'rope' ? 7.4 : 5.5), key: k }); else if (k === 'rope' && this.ropeY < 0) { this.ropeY = y - 2; this.secs.push({ x: ox + 8.6, key: 'rope' }); }
        if (k === 'salmon') { this.add(Object.assign(o, { t: 'salmon', x: ox + 7.6, y: y + 2.6, n: h, gap: 0.72, y0: y })); y += h * 0.72 + 0.9; } else { this.add(Object.assign(o, k === 'heki' ? { t: 'spider', up: 1, x: ox + 7.6 } : { t: 'rope', x: ox + 9.5 }, { y0: b, y1: y + h }, last ? { btn: 1 } : {})); y += h; }
      });
      this.y = y + 0.9; this.goalAt = { x: ox + 11.3, y: this.y }; this.add({ t: 'goal', x: ox + 11.3, y: this.y, btn: 1, top: 1, th: this.y - y0 }); this.x = ox + 14; return this;
    }
    /* 終わりのない綱: 綱と両壁を 10m ずつ交互に、n 回つなぐ */
    endlessRope(n) {
      this.plat(13); this.tower = this.y; this.towerX = -9; this.ropeY = -9; this.secs.push({ x: 7.4, key: 'rope' }); this.add({ t: 'spire', x: 9.6, y: this.y }); let y = this.y;
      for (let i = 0; i < n; i++) { const up = i % 2, to = i + 1 < n ? 'u' + (i + 1) : undefined; this.add(up ? { t: 'spider', up: 1, x: 7.6, y0: y - 0.6, y1: y + 10, id: 'u' + i, to, sky: 1 } : { t: 'rope', x: 9.5, y0: i ? y - 0.6 : y, y1: y + 10, id: 'u' + i, to, sky: 1 }); y += 10; }
      this.goalAt = { x: 9.5, y }; this.x = 14; return this;
    }
    fin(len) { this.sec('button', 0); const g = { x: this.x + (len || 13) - 4, y: this.y }; this.plat((len || 13) + 4, { goal: 1 }); this.add({ t: 'goal', x: g.x, y: g.y, btn: 1 }); this.goalAt = g; return this; }
    done(meta) {
      const lo = q => q.x0 !== undefined ? q.x0 : q.x; this.parts.sort((a, b) => lo(a) - lo(b));
      return Object.assign({ parts: this.parts, secs: this.secs, goal: this.goalAt, end: this.x, start: { x: 2.5, y: this.startY || 3 } }, meta);
    }
  }

  const STAGES = [
    { id: 'k1', no: '一', n: '朝の運河', sub: '水面を一気に駆けぬける', theme: 'unga', limit: 60, ki: 50, make: b => b
      .plat(16).sec('tobi').arc(3.4, 1.3, 2).gap(3.4).plat(6).arc(4.2, 1.6, 3).gap(4.2).plat(5).arc(4.8, 1.8, 3).gap(4.8, 0.6).plat(8)
      .sec('wall').star(3, 2.2).star(5, 2.2).wall(6.5, 3.4).plat(7).star(4, 2.2).star(6, 2.2).wall(8, 3.6).cp(8)
      .sec('poi').poi(4).gap(1.4).poi(3).star(-3.1, 0.9).star(-1, 0.9).gap(3).poi(2).gap(1.6).plat(7)
      .sec('drum').gap(2.4, -0.6).drum(0, 1.5).star(1.6, 4.6).star(2.6, 5).gap(2.9).drum(0, 1.5).star(1.4, 5).gap(3.2, 1.4).cp(8)
      .sec('lion').lion(5, 2.6, 0.62, 0).lion(11, 2.6, 0.62, 0.45).plat(16).gap(2.4, -0.4).drum(0, 1.5).star(2.6, 5.2).star(4.2, 5.6).gap(3, 0.4).lion(4, 2.6, 0.5, 0.3).cp(12)
      .sec('poi').gap(3).poi(3).sec('wall').wall(9, 3.6).plat(5).gap(2.7, -0.4).drum(0, 1.5).gap(3.1, 1.3).plat(5).gap(4.6, -0.4).sec('poi').poi(3).gap(1.4).poi(2).sec('wall').star(4, 2).star(6, 2).wall(9, 3.8).goal(16) },
    { id: 'k2', no: '二', n: '夕暮れの屋上', sub: 'ビルからビルへ、縄と風に乗って', theme: 'okujo', limit: 66, ki: 100, y: 15, make: b => b
      .plat(15).sec('swing').swing(3.6, 3.2).arc(6.4, 0.2, 2).swing(6.4, 3.2).gap(4.6, -0.4).plat(9)
      .sec('cork').cork(23, 1.6, 0, 7.5, 24).gap(1).plat(22).star(-16, 2.9).star(-10, 2.9).gap(3.6).cp(9)
      .sec('fan').updraft(10.5, 5, 5.2, 3, 0.62).arc(10.5, 2.4, 4).gap(10.5, 1).plat(8)
      .sec('wall').star(5, 2.2).wall(8, 3.6).plat(4).sec('swing').swing(3.8, 3.2).swing(6.6, 3.6).up(5.4, 2.2, 6).gap(4.6).plat(9).sec('yoyo').gap(2.8).yoyo().star(1.4, 3).gap(2.8).yoyo(0.5).star(1.4, 3).gap(3, 0.8).cp(8)
      .sec('drum').gap(2.8, 0.2).drum().star(1.7, 5).star(4, 5).gap(3.4, 2.4).drum().star(1.7, 5).gap(3.4, 2.4).plat(8)
      .sec('lion').lion(4, 2.2, 0.55, 0).cork(26, 1.7, 0.3, 8, 16).lion(9, 2.2, 0.55, 0.4).plat(22).gap(3.8)
      .sec('poi').poi(2).gap(3).poi(2).star(-1, 2.6).gap(3, 0.6).poi(2).gap(1.6).cp(7)
      .sec('koi').koi(28, 9, 1.6).arc(8, 2.6, 4).star(13, 3.4).gap(8, -0.4).goal(20) },
    { id: 'k3', no: '三', n: '夜の湾岸工場', sub: '光をさけ、音をたてずに', theme: 'kojo', limit: 74, y: 4, make: b => b
      .plat(12).sec('scan').scan(1, 13, 3.4, 0.5).scan(17, 13, 3.4, 0.1).plat(33)
      .sec('yoyo').gap(2.8).yoyo().star(1.4, 3).gap(2.8).yoyo(0.5).star(1.4, 3).gap(3, 1).cp(8)
      .sec('kendama').ball(4.5, 2.6, 0).ball(8, 2.6, 0.18).ball(11.5, 2.6, 0.36).plat(16).star(-9.8, 1).star(-6.2, 1)
      .sec('chime').chime(3.2, 7, 1.5, 0.56).gap(4.6, -0.3).cp(8)
      .sec('yoyo').gap(3).yoyo().up(2.2, 3.4, 6).gap(3, 0.6).sec('scan').scan(2, 14, 3, 0.2).plat(18)
      .sec('swing').swing(3.6, 3).star(3.4, 1.6).swing(6.6, 3.8).gap(4.6).cp(8)
      .sec('poi').gap(3).poi(3).gap(3).poi(3).gap(2.4).plat(7)
      .sec('chime').chime(3.2, 6, 1.5, 0.5).gap(4.6, -0.3).sec('scan').scan(1, 13, 3, 0.6).plat(15).sec('kendama').ball(3.5, 2.2, 0).ball(7, 2.2, 0.25).plat(11).arc(4, 1.6, 3).gap(4).goal(16) },
    { id: 'k4', no: '四', n: '霧の渓谷', sub: '風に乗って、ダムを越える', theme: 'keikoku', limit: 74, y: 17, make: b => b
      .plat(14).sec('fan').updraft(10.5, 5, 5.2, 3, 0.62).arc(10.5, 2.4, 4).gap(10.5, 1.4).plat(7).updraft(11, 5.4, 5.4, 2.8, 0.55, 0.3).arc(11, 2.6, 4).gap(11, 1.4).cp(9)
      .sec('kite').smoke(11, 3.4, 1.3, 2.6, 0).star(7, 3).star(15, 1.4).kite(18, -0.6, 6.4).gap(5.5).cp(9)
      .sec('drum').gap(2.8, -0.4).drum().gap(4, 0.4).sec('bamboo').plat(2).bamboo(9, [0.3, 0.7]).plat(8).star(-4, 1).star(-2.5, 1)
      .sec('daruma').daruma(20, 4.2, 2.7).gap(5, -0.6).cp(8)
      .sec('wall').star(4, 2.2).star(6, 2.2).wall(8.5, 3.2).plat(5).star(5, 2.2).star(9, 1.8).wall(9.5, 3.4).plat(8)
      .sec('koi').koi(26, 9, 1.6).upkite(11, 5.4, 25.6).sec('kite').gap(3.4).smoke(14, 1.5, 1.2, 2.2, 0).smoke(21, 4.2, 1.4, 2.2, 0.5).smoke(28, 1.6, 1.3, 2.2, 0.2).star(17, 4.6).star(25, 3).kite(32, 0, 6.8).gap(5.5).goal(17) },
    { id: 'k5', no: '五', n: 'ドーム決勝', sub: 'すべての技を、ひと息に', theme: 'dome', limit: 82, y: 4, make: b => b
      .plat(13).sec('drum').gap(2.8, 0.2).drum().star(1.7, 5).gap(3.4, 2.4).drum().star(1.7, 5).gap(3.4, 2.4).plat(5).sec('wall').star(5, 2.2).wall(9.5, 3.4).plat(4)
      .sec('swing').swing(3.8, 3).swing(6.8, 3.6).star(3.3, 1.2).gap(4.6, 0.4).cp(8)
      .sec('scan').scan(1, 14, 2.8, 0.35, 8).plat(18).sec('chime').chime(3.2, 8, 1.5, 0.46).gap(4.6).plat(10)
      .sec('bamboo').plat(2.5).bamboo(9, [0.35, 0.7]).cp(8)
      .sec('daruma').daruma(20, 4.8, 3).gap(5).plat(8)
      .sec('kendama').cork(20, 1.6, 0, 8, 19).ball(5, 2, 0).ball(9, 2, 0.4).plat(16).sec('fan').updraft(10.5, 5, 5.2, 2.8, 0.58).arc(10.5, 2.4, 4).gap(10.5, 1).cp(9)
      .sec('mortar').gap(3).mortar(6.5, 17).star(4.3, 8.6).star(5.5, 8.2).upkoi(7.5, 7.4, 22, 4, 1.2).gap(6.9, 4.6).sec('scan').scan(1.5, 12, 2.8, 0.1, 8).plat(15).sec('wall').star(4, 2.2).star(7, 2.2).wall(10, 4).plat(8).gap(4).goal(20) }
  ];
  /* ---- 本戦: 一度落ちたら終わりの四ステージ ---- */
  const HONSEN = [
    { id: 's1', n: '1st STAGE', s: '跳んで、つかんで登る', sub: '三十五秒以内に、終点のボタンを押します', theme: 'hon1', limit: 35, y: 6, make: b => b
      .plat(9).sec('quad').quad(5, 2.1).plat(8).sec('log').log(22, 3, [0.3, 0.58, 0.84]).plat(9).sec('drum').gap(2.6, -0.4).drum(0, 1.9).sec('spider', -1.4).spider(1.8, 9, 2.6).gap(0, -2.2).plat(8)
      .sec('swing').swing(3.8, 3.4).gap(4.8, 0.2).plat(14).sec('sori').sori().plat(4).sec('rope').rope(1.3, 6).gap(2.6, 0.3).fin(12) },
    { id: 's2', n: '2nd STAGE', s: '時計との競走', sub: '腕と脚の両方で、時計と競走します', theme: 'hon2', limit: 38, y: 4, make: b => b
      .plat(8).sec('salmon').salmon(7).plat(7).sec('spider').spider(1.6, 13, 0.6).gap(0, -0.8).plat(5).sec('salmon').salmon(4).plat(7).sec('belt').cork(16.62, 2.1, 0.2, 5, 14).belt(16, 5.4).gap(0, 1.52).plat(6)
      .sec('lift').lift(3, 30, 0.2, 0.3).lift(7, 40, 0.155, 0.32).lift(11, 50, 0.125, 0.34).plat(14).fin(9) },
    { id: 's3', n: '3rd STAGE', s: '敵は自分の握力', sub: '時計はありません。敵は自分の握力だけです', theme: 'hon3', limit: Infinity, rest: 38, y: 7, make: b => b
      .plat(8).sec('fbar').fbar(6, 1.9).plat(6).sec('cliff').cliff([[3.2, 0], [3.2, 0.5], [3.6, 0.4]]).plat(6).sec('chime').chime(3.2, 9, 1.5, 0.5).gap(4.6, -0.3).plat(5.5)
      .sec('cliff').cliff([[3.4, 0, 1], [2.6, 0.7, 1], [2.6, -0.4, 1], [3.6, 0.6, 1]]).plat(5).sec('pipe').pipe(15, 3.4).fin(12) },
    { id: 's4', n: 'FINAL STAGE', s: '塔の上のボタンへ', sub: '二十五メートル上のボタンを、三十五秒以内に押します', theme: 'hon4', limit: 35, climb: 1, y: 4, make: b => b.spire(10, 14.6) }
  ];
  /* ---- 裏本戦: FINAL を登りきると現れる四つの隠しコース ---- */
  const URA = [
    { id: 'u1', n: 'おぼろ夜', s: '見えるのは足もとだけ', sub: '明かりが消え、自分のまわりしか見えません', theme: 'hon5', limit: 40, dark: 1, y: 6, make: b => b
      .plat(9).sec('quad').quad(5, 2.1).plat(8).sec('scan').scan(1.5, 13, 3.2, 0.35).plat(17).sec('chime').chime(3.2, 7, 1.5, 0.52).gap(4.6, -0.3).plat(7)
      .sec('lion').lion(4, 2.4, 0.58, 0).lion(9, 2.4, 0.58, 0.4).plat(13).sec('log').log(22, 3, [0.3, 0.58, 0.84]).plat(8).sec('rope').rope(1.3, 6).gap(2.6, 0.3).fin(12) },
    { id: 'u2', n: '枯れ手', s: '休んでも戻らない握力', sub: '時間無制限。足場で休んでも、握力は戻りません', theme: 'hon6', limit: Infinity, dry: 1, y: 7, make: b => b
      .plat(8).sec('spider').spider(1.6, 9, 0.6).gap(0, -0.8).plat(5).sec('fbar').fbar(5, 1.9).plat(5).sec('chime').chime(3.2, 7, 1.5, 0.5).gap(4.6, -0.3).plat(5.5)
      .sec('cliff').cliff([[2.8, 0], [2.6, 0.5, 1]]).plat(5).sec('pipe').pipe(13, 2.8).fin(12) },
    { id: 'u3', n: '天の綱', s: 'どこまで登れるか', sub: '終わりのない綱。10mごとに残り時間が増えます', theme: 'hon7', limit: 20, sky: 1, y: 4, make: b => b.endlessRope(80) },
    { id: 'u4', n: '影の道', s: '地上から塔の上まで', sub: '覚えた技をつなぎ、地上から塔の頂上へ登ります', theme: 'hon8', limit: 100, ki: 100, y: 6, make: b => b
      .plat(9).sec('quad').quad(6, 2.1).plat(7).sec('wall').wall(8, 3.4).plat(6).sec('log').log(20, 2.4, [0.35, 0.75]).plat(8).sec('sori').sori().plat(5)
      .sec('swing').swing(3.8, 3.2).swing(6.6, 3.6).gap(4.6).plat(8).sec('salmon').salmon(5).plat(7).sec('spider').spider(1.6, 10, 0.6).gap(0, -0.8).plat(7)
      .sec('lift').lift(3, 30, 0.2, 0.3).lift(7, 40, 0.155, 0.32).plat(11).sec('fbar').fbar(5, 1.9).plat(6).sec('cliff').cliff([[2.8, 0], [2.6, 0.5, 1], [2.6, -0.4, 1]]).plat(6)
      .sec('chime').chime(3.2, 7, 1.5, 0.5).gap(4.6, -0.3).plat(7).sec('pipe').pipe(13, 2.8).plat(5).spire(8, 12) }
  ];
  /* ---- 夏・秋・冬の大会。春(いちばん上の四つ)と同じ 1st → 2nd → 3rd → FINAL の形 ---- */
  const SEASONS = [
    { k: 'haru', n: '春', w: '跳んで、つかんで、登る。基本の大会', list: HONSEN },
    { k: 'natsu', n: '夏', w: '水しぶきと風の大会', list: [
      { id: 'n1', n: '1st STAGE', s: '水の上を、いっきに', sub: '浮き沈みする足場と、長いすべり台があります', theme: 'hon9', limit: 33, y: 10, make: b => b
        .plat(9).sec('quad').quad(4, 2.1).plat(7).sec('yoyo').gap(2.8).yoyo().gap(2.8).yoyo(0.5).gap(3, 0.8).plat(8).sec('wall').wall(8, 3.4).plat(6).sec('swing').swing(3.8, 3.2).swing(6.6, 3.6).gap(4.6).plat(9)
        .sec('koi').koi(24, 7, 1.5).gap(7.8, -0.3).plat(9).sec('tobi').gap(4.2).plat(5).gap(4.8, 0.6).plat(8).sec('spider').spider(1.6, 9, 0.8).gap(0, -0.8).plat(10).sec('sori').sori().plat(4).fin(9) },
      { id: 'n2', n: '2nd STAGE', s: '風に乗って、渡る', sub: '下からの風と、振り子の丸太が待っています', theme: 'hon10', limit: 30, y: 4, make: b => b
        .plat(8).sec('spider').spider(1.6, 11, 0.8).gap(0, -0.8).plat(6).sec('fan').updraft(10.5, 5, 5.2, 3, 0.62).gap(10.5, 1).plat(8).sec('salmon').salmon(6).plat(7).sec('kendama').ball(4.5, 2.6, 0).ball(8, 2.6, 0.25).plat(13)
        .sec('lift').lift(3, 30, 0.2, 0.3).lift(7, 50, 0.125, 0.34).plat(10).fin(9) },
      { id: 'n3', n: '3rd STAGE', s: '長い腕の旅', sub: '時計はありません。筒と棒と棚が続きます', theme: 'hon11', limit: Infinity, rest: 38, y: 9, make: b => b
        .plat(8).sec('pipe').pipe(13, 2.8).plat(6).sec('fbar').fbar(5, 1.9).plat(6).sec('cliff').cliff([[3.2, 0], [2.8, 0.6, 1], [3.2, 0.4]]).plat(6).sec('spider').spider(1.6, 9, 0.6).gap(0, -0.8).plat(5.5).sec('chime').chime(3.2, 8, 1.5, 0.5).gap(4.6, -0.3).fin(12) },
      { id: 'n4', n: 'FINAL STAGE', s: 'はしごから、綱へ', sub: '地上から懸垂はしごを上がり、長い綱で頂上へ', theme: 'hon12', limit: 38, climb: 1, y: 4, make: b => b.tall([['salmon', 6], ['rope', 18]]) }] },
    { k: 'aki', n: '秋', w: '風が鳴る、石垣の大会', list: [
      { id: 'a1', n: '1st STAGE', s: '丸太と、閉じる扉', sub: '丸太すべりから始まり、扉を抜けて綱を登ります', theme: 'hon13', limit: 33, y: 7, make: b => b
        .plat(9).sec('log').log(22, 3, [0.3, 0.58, 0.84]).plat(8).sec('drum').gap(2.6, -0.4).drum(0, 1.5).gap(3.2).drum(1, 1.5).gap(3.2, 1.4).plat(7).sec('lion').lion(4, 2.4, 0.58, 0).lion(9, 2.4, 0.58, 0.4).plat(13)
        .sec('swing').swing(3.8, 3.4).gap(4.8, 0.2).plat(12).sec('sori').sori().plat(4).sec('rope').rope(1.3, 6).gap(2.6, 0.3).fin(11) },
      { id: 'a2', n: '2nd STAGE', s: '石垣を、駆けのぼれ', sub: '突風に耐えながら、石垣をよじのぼります', theme: 'hon14', limit: 37, y: 4, make: b => b
        .plat(9).sec('belt').cork(14.62, 2.1, 0.2, 5, 12).belt(14, 5).gap(0, 1.52).plat(6).sec('bamboo').plat(2).bamboo(8, [0.4, 0.75]).plat(8).sec('spider').spider(1.6, 12, 0.6).gap(0, -0.8).plat(7)
        .sec('salmon').salmon(5).plat(7).sec('lift').lift(3, 40, 0.155, 0.32).lift(7, 50, 0.125, 0.34).plat(10).fin(9) },
      { id: 'a3', n: '3rd STAGE', s: '指先だけが頼り', sub: '時計はありません。細い棚が何度も出てきます', theme: 'hon15', limit: Infinity, rest: 38, y: 8, make: b => b
        .plat(8).sec('cliff').cliff([[3.4, 0], [3, 0.6, 1], [3, 0.4, 1]]).plat(6).sec('chime').chime(3.2, 9, 1.5, 0.48).gap(4.6, -0.3).plat(6).sec('cliff').cliff([[2.6, 0, 1], [2.6, 0.7, 1], [2.6, -0.4, 1], [2.6, 0.5, 1]]).plat(6).sec('fbar').fbar(7, 1.9).plat(5.5).sec('pipe').pipe(16, 3.6).fin(12) },
      { id: 'a4', n: 'FINAL STAGE', s: '壁と綱を、交互に', sub: '両壁、綱、両壁、綱。地上から二十七メートル', theme: 'hon16', limit: 39, climb: 1, y: 4, make: b => b.tall([['heki', 6], ['rope', 7], ['heki', 6], ['rope', 7]]) }] },
    { k: 'fuyu', n: '冬', w: '静けさと、薄い氷の大会', list: [
      { id: 'f1', n: '1st STAGE', s: '割れる前に、次へ', sub: '乗るとすぐ割れる薄氷を、止まらずに渡ります', theme: 'hon17', limit: 36, y: 11, make: b => b
        .plat(9).sec('poi').poi(3).gap(2.8).poi(2).gap(2.4).plat(7).sec('quad').quad(6, 2.1).plat(8).sec('wall').wall(8.5, 3.4).plat(6).sec('koi').koi(22, 6.5, 1.4).gap(7.6, -0.3).plat(8).sec('spider', -0.4).spider(1.6, 9, 0.8).gap(0, -0.8).plat(10).sec('sori').sori().plat(4).sec('rope').rope(1.3, 6).gap(2.6, 0.3).fin(10) },
      { id: 'f2', n: '2nd STAGE', s: 'いちばん重い扉', sub: '終わりぎわに、六十キロの扉があります', theme: 'hon18', limit: 43, y: 4, make: b => b
        .plat(8).sec('salmon').salmon(8).plat(7).sec('belt').cork(16.62, 1.9, 0.2, 5, 14).belt(16, 5.6).gap(0, 1.52).plat(7).sec('spider').spider(1.6, 13, 0.6).gap(0, -0.8).plat(6).sec('bamboo').plat(2).bamboo(7, [0.4]).plat(8)
        .sec('lift').lift(3, 40, 0.155, 0.32).lift(7, 50, 0.125, 0.34).lift(11, 60, 0.11, 0.35).plat(14).fin(9) },
      { id: 'f3', n: '3rd STAGE', s: '凍える指で', sub: '時計はありません。六つの難所が続きます', theme: 'hon19', limit: Infinity, rest: 38, y: 9, make: b => b
        .plat(8).sec('fbar').fbar(7, 1.9).plat(6).sec('spider').spider(1.6, 11, 0.6).gap(0, -0.8).plat(6).sec('cliff').cliff([[3, 0, 1], [2.6, 0.7, 1], [3, -0.4, 1]]).plat(6).sec('chime').chime(3.2, 10, 1.5, 0.48).gap(4.6, -0.3).plat(6).sec('pipe').pipe(14, 3).plat(6).sec('cliff').cliff([[2.8, 0, 1], [2.8, 0.5, 1], [2.8, 0.4, 1]]).fin(12) },
      { id: 'f4', n: 'FINAL STAGE', s: '一本の綱、それだけ', sub: '地上から頂上まで、二十二メートルの綱だけ', theme: 'hon20', limit: 35, climb: 1, y: 4, make: b => b.tall([['rope', 21]]) }] }
  ];
  const ALL = HONSEN.concat(URA, SEASONS[1].list, SEASONS[2].list, SEASONS[3].list); // 通し番号 stg: 0〜3 春、4〜7 裏本戦、8〜11 夏、12〜15 秋、16〜19 冬
  const seasonOf = i => i < 4 ? 0 : i < 8 ? -1 : (i >> 2) - 1, stgOf = (k, r) => k ? 4 + k * 4 + r : r, roleOf = i => i > 3 && i < 8 ? -1 : i % 4; // 季節(裏は -1)、番号、何番目のステージか
  /* ハード: 同じ並びのまま、仕掛けを増やして速くする。跳ぶ距離と、押しどきの合図は変えない */
  class Hard extends Build {
    quad(n, gap, f) { return super.quad(n + 1, gap, f); }
    salmon(n) { return super.salmon(n + 1); }
    lion(at, T, open, ph) { return super.lion(at, T * 0.86, open, ph); }
    ball(at, T, ph) { return super.ball(at, T * 0.88, ph); }
    cork(at, T, ph, v, range) { return super.cork(at, T * 0.88, ph, v * 1.1, range); }
    chime(dx, n, gap, beat) { return super.chime(dx, n + 2, gap, beat * 0.92); }
    fbar(n, gap) { return super.fbar(n + 1, gap); }
    cliff(L) { return super.cliff(L.map(([len, dy]) => [len + (L.length > 3 ? -0.35 : 0.2), dy, 1])); }
    spider(dx, len, dy) { return super.spider(dx, len + 2, dy); }
    lift(at, kg, up, dn) { return super.lift(at, kg + 10, up * 0.92, dn); }
    bamboo(h, g) { return super.bamboo(h + 1.5, g); }
    spire(h1, h2) { return super.spire(h1 + 1, h2 + 3); }
    tall(L) { return super.tall(L.map(([k, h]) => [k, k === 'salmon' ? h + 1 : h + (L.length > 2 ? 0.5 : L.length > 1 ? 2 : 3)])); }
  }
  const HLIM = { 0: 31, 1: 37, 3: 35, 8: 29, 9: 27, 11: 37, 12: 27, 13: 35, 15: 36, 16: 31, 17: 43, 19: 34 }, HSUB = ['段が増え、玉や扉も速くなります', '扉はもっと重く、握力も早く減ります', '棚はすべて薄く、戻る握力も少なめです', '塔がさらに高くなります。始まりは同じ、地上から'];
  const hc = {};
  function honsen(i, hd) {
    hd = hd && roleOf(i) >= 0; const key = i + (hd ? 'h' : ''); if (hc[key]) return hc[key]; const s = ALL[i], b = new (hd ? Hard : Build)(s.y); b.startY = b.y; s.make(b);
    return hc[key] = b.done(Object.assign({ id: s.id, name: s.n, sub: s.sub, theme: s.theme, limit: s.limit, rest: s.rest, stg: i, tower: b.tower, towerX: b.towerX, ropeY: b.ropeY, climb: s.climb, dark: s.dark, dry: s.dry, sky: s.sky, ki: s.ki }, hd ? { id: s.id + 'h', hd: 1, gm: s.rest ? 1.08 : 1.15, limit: HLIM[i] || Infinity, rest: s.rest && 34, sub: HSUB[i % 4] } : {}));
  }
  /* 初めて開いた人のための、低い塔。FINAL と同じく地上から登り、同じ手順で時計を止める */
  let fc = null;
  function first() {
    if (fc) return fc; const b = new Build(4); b.startY = 4; b.spire(4, 6);
    return fc = b.done({ id: 'pro', name: '最初の塔', sub: '', theme: 'hon4', limit: 30, stg: 3, pro: 1, climb: 1, tower: b.tower, towerX: b.towerX, ropeY: b.ropeY });
  }
  const cache = {};
  function stage(i) {
    if (cache[i]) return cache[i]; const s = STAGES[i], b = new Build(s.y); b.startY = b.y; s.make(b);
    return cache[i] = b.done({ id: s.id, no: s.no, name: s.n, sub: s.sub, theme: s.theme, limit: s.limit, ki: s.ki || 0, idx: i });
  }

  /* ---- 日替わり走: 種(シード)から作る終わりのないコース ---- */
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
    wall: (b, f, r) => { for (let i = 0; i < 1 + (f * 1.9 | 0); i++) b.star(3.5, 2.2).star(5.5, 2.2).wall(7 + f * 3 * r(), 3.4 + f * 0.6).plat(6); },
    scan: (b, f, r) => { b.scan(1.5, 13, 3.4 - f * 0.6, r(), 7 + f).plat(17); },
    mortar: (b) => { b.gap(3).mortar(6.5, 17).star(4.3, 8.6).gap(6.7, 4).plat(8); },
    /* 本戦の仕掛け(道場と検証用。日替わり走には出ない) */
    quad: (b, f) => { b.quad(5 + (f * 2 | 0), 2.1).plat(8); }, log: (b, f) => { b.log(20 + f * 6, 2.4, f < 0.4 ? [0.35, 0.75] : [0.3, 0.58, 0.84]).plat(8); }, sori: (b) => { b.sori().plat(6); }, salmon: (b, f) => { b.salmon(5 + (f * 4 | 0)).plat(8); },
    spider: (b, f) => { b.spider(1.6, 8 + f * 6, 0.8).gap(0, -0.8).plat(8); }, belt: (b, f) => { b.cork(14.62, 2.2 - f * 0.4, 0.2, 5, 12).belt(14, 4.6 + f * 1.4).gap(0, 1.52).plat(7); }, lift: (b, f) => { b.lift(3, 30, 0.2, 0.3).lift(7, 40 + f * 10, 0.16 - f * 0.03, 0.32).plat(12); },
    fbar: (b, f) => { b.fbar(4 + (f * 3 | 0), 1.9).plat(8); }, cliff: (b, f) => { b.cliff(f < 0.4 ? [[2.8, 0], [2.8, 0.5]] : [[3.2, 0, 1], [2.6, 0.7, 1], [3, -0.4, 1]]).plat(8); }, pipe: (b, f) => { b.pipe(12 + f * 5, 2.8).plat(9); }, rope: (b, f) => { b.rope(1.2, 7 + f * 6).gap(2.6, 0.3).plat(8); }
  };
  const ORDER = ['tobi', 'poi', 'wall', 'drum', 'swing', 'lion', 'scan', 'yoyo', 'cork', 'koi', 'kendama', 'chime', 'bamboo', 'fan', 'daruma', 'kite', 'mortar'];
  const THEMES = ['unga', 'okujo', 'kojo', 'keikoku', 'dome'];
  function endless(seed, count) {
    const r = rng(seed), b = new Build(6); b.startY = 6; b.plat(15); let last = '', last2 = ''; count = count || 240;
    for (let i = 0; i < count; i++) {
      const f = Math.min(1, i / 26), pool = ORDER.slice(0, Math.min(ORDER.length, 5 + i)).filter(k => k !== last && k !== last2 && (k !== 'koi' || b.y > 9.5) && (b.y < 40 || (k !== 'bamboo' && k !== 'mortar')));
      const k = b.y > 34 ? 'koi' : pool[r() * pool.length | 0]; last2 = last; last = k; b.sec(k); SEG[k](b, f, r); if (b.y < 4) b.gap(2.8, 1.2).plat(5); // 水面より下へ道が沈まないように
      if (i % 2 === 1) { b.add({ t: 'gate', x: b.x + 2, y: b.y, add: Math.max(4, Math.round(15 - f * 5 - Math.max(0, i - 26) * 0.12)), cap: 45 }); b.plat(5); }
    }
    return b.done({ id: 'endless', no: '∞', name: '日替わり走', sub: '', theme: THEMES[seed % 5], limit: 32, endless: true, seed });
  }
  /* 部品1つだけのコース(検証用) */
  function sample(key, f, seed) { const b = new Build(key === 'koi' ? 12 : 6); b.startY = b.y; b.plat(15).sec(key); SEG[key](b, f, rng(seed)); b.goal(12); return b.done({ id: key, name: key + ' ' + f, theme: 'unga', limit: 60 }); }
  Y.course = { HON, HONSEN, URA, ALL, SEASONS, seasonOf, stgOf, roleOf, honsen, first, STAGES, OBST, SEG, stage, endless, sample, Build, rng };
  if (typeof module !== 'undefined') module.exports = Y;
})(typeof window !== 'undefined' ? window : globalThis);
