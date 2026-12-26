/* カゲトビ: 進行。入力 → 物理 → 演出 をつなぐ */
(function (root) {
  'use strict';
  const Y = root.YOI, T3 = root.THREE, { Sim, DT, clamp, lionShut, beamX, } = Y.sim, { stage, endless, sample, honsen, SEASONS, seasonOf, stgOf, roleOf, first, rng, STAGES, OBST } = Y.course, G = Y.gym, { Hero } = Y.hero, S = Y.sound, U = Y.ui, R = Y.rivals, A = Y.art, { $, save, store } = U;
  const W = new Y.world.World($('c')), HZ = 10, PT = [10, 6, 4, 2], LANE = [-0.55, -0.9, -1.2];
  let sim = null, hero = null, ghost = null, gdata = null, rec = null, mode = 'title', course = null, idx = 0, from = null, prac = false, cup = null, riv = [], acc = 0, slow = 1, stop = 0, paused = false, backT = 0, readyT = 0, quick = false, overT = 0, beat = 0, zn = 0, best = 0, lowT = 0, gripSaid = false, script = null, simT = 0, hintI = 0, shown = {}, after = null, miss = 0, rank = { n: 4, w: 4, t: 0, say: 0 }, px = 0, py = 0;
  const inp = { l: false, r: false, le: 0, re: 0 }, v3 = new T3.Vector3(), vis = { x: 0, y: 0 };
  const buzz = p => { if (save.set.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* 非対応 */ } };
  const live = () => mode === 'play' || mode === 'ready';

  /* ---- 入力: 画面の左半分 / 右半分、またはキーボード ---- */
  const pad = $('pad'), zl = pad.children[0], zr = pad.children[1], ptr = new Map(), keys = new Set();
  const flip = () => save.set.swap && !save.set.one; // 左右の入れ替え
  function sync() {
    let a = false, b = false; for (const s of ptr.values()) s ? (b = true) : (a = true); zl.classList.toggle('on', a); zr.classList.toggle('on', b); if (flip()) [a, b] = [b, a]; for (const k of keys) k === 'r' ? (b = true) : (a = true);
    inp.l = save.set.one ? !a : a; inp.r = b; // 片手: 左は「止まる」
  }
  function press(side) { if (side) inp.re = 1; else if (!save.set.one) inp.le = 1; sync(); }
  pad.addEventListener('pointerdown', e => {
    e.preventDefault(); S.init(); let s = e.clientX > innerWidth / 2 ? 1 : 0; if (save.set.one) { const q = zl.getBoundingClientRect(); s = e.clientX > q.left - 10 && e.clientX < q.right + 10 && e.clientY > q.top - 10 ? 0 : 1; }
    ptr.set(e.pointerId, s); press(s ^ (flip() ? 1 : 0));
  }, { passive: false });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (ptr.delete(e.pointerId)) sync(); });
  for (const n of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart']) pad.addEventListener(n, e => e.preventDefault(), { passive: false });
  const KM = { ArrowRight: 'l', KeyD: 'l', KeyF: 'l', ShiftLeft: 'l', Space: 'r', ArrowUp: 'r', KeyJ: 'r', KeyK: 'r' };
  addEventListener('keydown', e => {
    if (e.code === 'Escape' && live()) return paused ? resume() : pause(); const k = KM[e.code];
    if (!live() || paused) { if (mode === 'over' && !after && !e.repeat && k === 'r') { const b = document.querySelector('.scr.on .btn.main'); if (b) { e.preventDefault(); b.click(); } } return; }
    if (!k) return; e.preventDefault(); if (e.repeat) return; S.init(); keys.add(k); press(k === 'r' ? 1 : 0);
  });
  addEventListener('keyup', e => { const k = KM[e.code]; if (k && keys.delete(k)) sync(); });
  const letGo = () => { ptr.clear(); keys.clear(); sync(); inp.le = inp.re = 0; };
  addEventListener('blur', () => { letGo(); if (live()) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (live()) pause(); S.sleep(true); } else S.sleep(false); });
  let wide = innerWidth > innerHeight; addEventListener('resize', () => { const w = innerWidth > innerHeight; if (w !== wide) { wide = w; letGo(); if (live()) pause(); } });
  for (const n of ['pointerdown', 'touchend']) addEventListener(n, () => S.init(), { passive: true });

  /* ---- 場面の切り替え ---- */
  const shades = [1, 2, 3].map(i => { const h = new Hero(null, R.COL[i]); h.root.visible = false; W.scene.add(h.root); return h; });
  function makeHero() { for (const h of [hero, ghost]) if (h) { W.scene.remove(h.root); h.dispose(); } hero = new Hero(save.look); ghost = new Hero(null, R.COL[0]); ghost.root.visible = false; W.scene.add(hero.root, ghost.root); }
  const hideAll = () => { ghost.root.visible = false; shades.forEach(h => { h.root.visible = false; }); };
  function demo(th) { course = stage(th); W.load(course); sim = new Sim(course, { x: 5, y: course.start.y }); riv = []; hideAll(); W.party = false; W.view = 'title'; W.stream(sim, 5); W.camera({ x: 5, y: course.start.y, gy: course.start.y, mode: 'ground' }, 0, true); hero.root.visible = true; hero.aura.visible = false; $('hud').hidden = true; mode = 'title'; paused = false; U.clearHud(); U.count(''); S.music('title'); S.heat(0); }
  const last = () => clamp(save.open - 1, 0, 4);
  function title() { cup = null; if (mode !== 'title' || W.view !== 'title') demo(last()); U.title(); }
  function select() { cup = null; if (mode !== 'title') demo(last()); U.select(); }
  /* ---- 本戦: 1st → 2nd → 3rd → FINAL。通しの挑戦では、一度の失敗でその回が終わる ---- */
  let later = []; const lat = (t, f) => later.push([t, f]), duo = k => { U.say(k, 9, '', 0); lat(2.1, () => U.say(k, 9, '', 1)); }; // 実況 → 解説の順に二人で話す
  let hon = null, lowS = 99, hgt = 0; const isHon = () => course && course.stg !== undefined, NO = ['1st', '2nd', '3rd', 'FINAL'], inTower = p => course.tower !== undefined && p.x > course.towerX + 5; // 塔に取りついているか
  function honMenu(k) { cup = hon = null; if (mode !== 'title') demo(last()); U.hon(k); }
  function uraMenu() { cup = hon = null; if (mode !== 'title') demo(last()); U.ura(); }
  function honCont(k) { k = k || 0; const c = U.sea(k).cont; if (!c) return honStart(0, k); cup = null; hon = { no: c.no, full: true, tot: c.tot, k }; honStage(stgOf(k & 3, c.i), 0, k > 3); } // 突破したところまでは覚えている
  function honStart(q, k) { k = k || 0; const h = U.sea(k); cup = null; h.cont = null; hon = { no: ++h.runs, full: true, tot: 0, k }; store(); honStage(stgOf(k & 3, 0), q, k > 3); } // k: 春夏秋冬(0〜3)、そのハード(4〜7)
  function honTrain(i, hd) { cup = null; hon = { no: 0, full: false }; honStage(i, 0, hd); }
  const pctI = () => course.stg + (course.hd ? 20 : 0), taikai = () => seasonOf(course.stg) + (course.hd ? 4 : 0); // 到達記録の場所と、大会の番号
  /* 初めての一本: 地上から低い塔を登りきり、時計を止めるまで。記録には残さない */
  function pro(lim) { cup = null; hon = { no: 0, full: false }; prac = false; riv = []; idx = 3; setup(Object.assign({}, first(), { limit: lim || 30 })); if (lim) return ready(true); mode = 'wait'; $('hud').hidden = true; S.music(null); U.pro(); }
  function proEnd() { save.seen.pro = 1; store(); mode = ''; W.party = false; document.body.classList.remove('hon', 'free', 'fin', 'ki', 'won'); paused = false; S.duck(false); title(); }
  /* FINAL では、いちばん良かった自分が影になって隣を登る */
  function keep(v, done) { const id = course.id, o = U.ghosts.get(id); if (!o || (done ? !o.done || v < o.v : !o.done && v > o.v)) U.ghosts.set(id, { f: rec, v, done: done ? 1 : 0 }); }
  /* 裏本戦: FINAL を登りきると開く。ごほうびは着せかえ */
  const KAGE = '<b>「影の道」が開きました</b>', PRIZE = { u1: 'oboro', u2: 'kare', u4: 'kage' }, SKYP = 60;
  function award(id) { if (!id || save.own.includes(id)) return ''; save.own.push(id); const q = Y.hero.SCARF.concat(Y.hero.SUIT).find(x => x.id === id); return `<b>${Y.hero.SCARF.includes(q) ? 'マフラー' : 'ウェア'}「${q.n}」を手に入れました</b>「着がえ」で着けられます`; }
  function skyEnd() { // 天の綱: 登った高さが記録
    const h = Math.max(0, sim.top0 - course.tower), old = save.hon.sky || 0, was = U.kageOpen(); zn += Math.floor(h / 10) * 3; save.hon.sky = Math.max(old, +h.toFixed(1)); let note = h >= SKYP ? award('ama') : ''; if (!was && U.kageOpen()) note = KAGE + note;
    return { sky: true, h, rec: h > old && old > 0, old, zeni: zn, note, tip: Y.talk.TIP.sky };
  }
  function honStage(i, q, hd) { idx = i; prac = false; riv = []; setup(honsen(i, hd)); ready(q); }
  function honEnd(why, d) {
    const i = course.stg, p = sim.p, best = save.hon.pct[pctI()] || 0; if (course.climb) keep(p.y, 0); const up = course.tower !== undefined ? clamp((p.y - course.tower) / (course.goal.y - course.tower), 0, 1) : 0, tw = inTower(p); d.pct = clamp(Math.floor((course.climb ? up : course.tower !== undefined ? (tw ? 0.75 + up * 0.25 : p.x / course.goal.x * 0.75) : p.x / course.goal.x) * 100), 0, 99); d.best = best; save.hon.pct[pctI()] = Math.max(best, d.pct);
    Object.assign(d, { hon: true, no: hon && hon.no, full: hon && hon.full, name: course.name, i }); if (tw) d.where = `頂上まで あと${Math.max(0.1, course.goal.y - p.y - 0.9).toFixed(1)}m`; d.k = taikai(); d.r = roleOf(i); if (d.full) { const h = U.sea(d.k); h.cont = null; h.last = d.r; h.deep = Math.max(h.deep, d.r); }
  }
  function honClear(t) {
    if (course.pro) { save.seen.pro = 1; store(); duo('pc'); after = () => { W.card = true; U.proClear({ left: course.limit - t }); }; return; } if (course.climb) keep(t, 1);
    const i = course.stg, hd = !!course.hd, k = taikai(), r = roleOf(i), ur = r < 0, h = ur ? null : U.sea(k), id = course.id, lim = course.limit, old = save.hon.best[id], rec = !old || t < old, z = zn + (ur ? [40, 50, 0, 100][i - 4] : [10, 20, 30, 60][r] * (hd ? 2 : 1)), gateWas = U.uraOpen(), was = U.kageOpen(), full = hon && hon.full; if (rec) save.hon.best[id] = +t.toFixed(3); save.hon.pct[pctI()] = 100; if (h) h.open = Math.max(h.open, Math.min(4, r + 2)); save.zeni += z; if (full) { hon.tot += t; h.deep = Math.max(h.deep, r + 1); }
    const win = full && r === 3, first = win && !h.win, gate = r === 3 && !gateWas; if (full) h.cont = r < 3 ? { i: r + 1, no: hon.no, tot: hon.tot } : null; if (win) h.win++; let note = first ? award(['kin', 'nami', 'momiji', 'tsurara'][k] || 'inazuma') : ur ? award(PRIZE[id]) : ''; if (win && [0, 1, 2, 3].every(q => U.sea(q).win)) { const n = award('shiki'); if (n) note = '<b>春夏秋冬、四大会を制覇！</b>' + n; } if (win && [4, 5, 6, 7].every(q => U.sea(q).win)) { const n = award('shikkoku'); if (n) note = '<b>ハードの四大会を、すべて制覇！</b>' + n; } if (ur && !was && U.kageOpen()) note = KAGE + note; store(); duo(r === 3 && !full ? 'hc4p' : ur || r === 3 ? 'hc' + (i + 1) : 'hc' + (r + 1));
    const d = { i, k, r, name: course.name, t, left: lim < Infinity ? Math.max(0, lim - t) : null, rec: rec && !!old, diff: old ? old - t : 0, full, no: hon ? hon.no : 0, tot: hon ? hon.tot : 0, zeni: z, first, note, gate, go: () => ur || r === 3 ? quit() : full ? honStage(i + 1, 0, hd) : honTrain(i + 1, hd) }; after = () => { W.card = true; U.honClear(d); };
  }
  let gtop = null; // FINAL の影(前の自分)
  function setup(c, at) {
    course = c; from = at || null; later = []; festT = 0; S.last(0); S.rise(0); S.thin(0); beatT = 0; hero.dark(!!c.dark); sim = new Sim(c, from); W.party = W.card = false; W.load(c); W.view = 'run'; const p = sim.p; W.stream(sim, p.x); W.camera({ x: p.x, y: p.y, gy: p.y, mode: 'ground' }, 0, true); hero.spin = 0; hero.rot = 0; hero.root.visible = true; hideAll();
    acc = 0; slow = 1; stop = 0; backT = 0; simT = sim.t; rec = []; zn = 0; lowT = 0; miss = 0; gripSaid = false; shown = {}; px = p.x; py = p.y; after = null; bounce = -1; hintI = 0; while (hintI < c.secs.length && c.secs[hintI].x < p.x - 6) hintI++;
    { const h = c.stg !== undefined, b = document.body.classList; b.toggle('hon', h); b.toggle('free', h && c.limit === Infinity); b.toggle('fin', !!(c.climb || c.sky)); b.toggle('ki', h && !!c.ki); b.remove('won'); $('stg').innerHTML = h ? (roleOf(c.stg) < 0 ? `<em>${c.name}</em>` : c.pro ? '' : (c.stg > 7 ? `<i>${SEASONS[seasonOf(c.stg)].n}</i>` : '') + (c.climb ? '<b>FINAL</b>' + (c.hd ? '<span class="hd">HARD</span>' : '') : `<b>${NO[roleOf(c.stg)]}</b><span${c.hd ? ' class="hd">HARD' : '>STAGE'}</span>`)) : ''; lowS = 99; hgt = 0; sim.any = save.set.one; }
    const race = !c.endless && !c.dojo && !prac && c.stg === undefined, b = race && save.best[c.id]; if (!race) riv = []; else if (!riv.length || riv.id !== c.id || (cup && riv.cup !== cup)) { riv = R.pick(c.idx, b && b.t, save.runs, cup && cup.who); riv.id = c.id; riv.cup = cup; } riv.forEach(r => { r.st = 0; r.outT = 0; });
    rank = { n: riv.length + 1, w: riv.length + 1, t: 0, say: 0 }; U.clearHud(); U.ticks(c, riv.length); $('coach').hidden = !!save.seen.run || save.set.one; $('posM').textContent = riv.length + 1; $('hud').hidden = false; best = c.endless || c.dojo || c.stg !== undefined ? 0 : save.prog[c.id] || 0; gdata = race && !cup && save.set.ghost ? U.ghosts.get(c.id) : null; gtop = null; ghost.own[0].opacity = 0.5; ghost.own[1].opacity = 0.85; ghost.own.forEach(m => m.color.set(c.climb ? '#a9dcff' : R.COL[0])); if (c.climb && !c.pro) { const g = U.ghosts.get(c.id); if (g && g.f && g.f.length > 9) { gdata = g.f; gtop = g; } } $('gdot').hidden = !gdata; S.music(c.theme); S.heat(0); hud(true);
  }
  function start(i) { idx = i; prac = false; riv = []; setup(stage(i)); mode = 'intro'; $('hud').hidden = true; U.intro(course, i, riv, !!cup); }
  function ready(q) { mode = 'ready'; quick = !!q; readyT = q ? 0.7 : isHon() && (course.climb || course.sky) ? 4.2 : 1.8; if (isHon() && !q) S.music(null); // 「はじめ」までは音を消して待つ
    beat = 9; U.hide(); $('hud').hidden = false; U.count(''); W.view = 'run'; if (isHon()) { const k = course.pro ? 'pro' : course.hd ? 'hd' + (roleOf(course.stg) + 1) : 'hs' + (course.stg + 1); q ? U.say(k, 2) : duo(k); } else if (!course.dojo) U.say(q ? 'retry' : course.endless ? 'solo' : 'start', 1); letGo(); }
  function retry() { paused = false; S.duck(false); if (course.pro) return pro(course.limit); if (isHon()) return hon && hon.full ? honStart(true, hon.k) : honStage(course.stg, true, course.hd); if (course.dojo) return dojo(course.id); if (course.endless) { setup(endless(U.today())); return ready(true); } const p = prac; prac = false; if (p) riv = []; setup(stage(idx)); ready(true); }
  function practice() { const c = sim.cp; if (!c) return; prac = true; setup(course, { x: c.x, y: c.y, t: Math.min(c.t, course.limit - 40), limit: course.limit, ki: 100 }); ready(true); }
  function dojo(k) { prac = false; cup = null; const c = Object.assign(sample(k, 0.2, 7), { dojo: true, limit: 999, ki: 100, theme: Y.course.HON[k] ? 'hon' + (1 + ({ salmon: 1, spider: 1, belt: 1, lift: 1, fbar: 2, cliff: 2, pipe: 2, rope: 3 }[k] || 0)) : ['unga', 'okujo', 'kojo', 'keikoku', 'dome'][Object.keys(OBST).indexOf(k) % 5] }); setup(c); ready(true); }
  function startCup() { const n = save.runs % 6; cup = { i: 0, who: [n, (n + 2) % 6, (n + 3) % 6], pt: [0, 0, 0, 0] }; start(0); }
  function quit(ura) { if (course.pro) return proEnd(); if (hon && hon.full && mode !== 'over') { U.sea(hon.k).cont = null; store(); } paused = false; S.duck(false); if (isHon()) { mode = ''; W.party = false; document.body.classList.remove('hon', 'free', 'fin', 'ki', 'won'); return ura === 1 || roleOf(course.stg) < 0 ? uraMenu() : honMenu(taikai()); } const e = course.endless || cup, d = course.dojo; mode = ''; W.party = false; if (e || d) { title(); if (d) U.dojo(); } else select(); }
  function pause() { if (paused) return; paused = true; backT = 0; U.count(''); S.duck(true); U.pause(!!cup, isHon() && hon && hon.full); }
  function resume() { paused = false; S.duck(false); U.hide(); letGo(); if (mode === 'play') { backT = 1.2; beat = 9; } }
  $('pauseB').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); S.init(); if (live()) pause(); }); // click だと、もう一方の指で走っている間は届かない
  $('ui').addEventListener('pointerdown', e => { if (e.target.id === 'over' && e.clientX > innerWidth / 2 && mode === 'over' && sim.over !== 'clear' && !cup && !(isHon() && hon && hon.full)) { const b = e.target.querySelector('.btn.main'); if (b) b.click(); } });
  W.onBolt = () => { if (mode === 'play') S.play('thunder'); };
  U.go = { proGo: () => ready(false), proEnd, pro, hon: honMenu, ura: uraMenu, honStart, honCont, honTrain, start, select, title, dojo, retry, practice, quit, resume, ready: () => ready(false), cup: startCup, endless() { prac = false; cup = null; setup(endless(U.today())); ready(false); }, shop() { W.view = 'shop'; U.shop(); }, look() { makeHero(); hero.cheer = 1.6; }, calm(v) { W.calm = v; } };

  /* ---- 物理からの出来事を、音・粒・声に変える ---- */
  const scr = dy => { const p = vis.x ? vis : sim.p; v3.set(p.x, p.y + (dy === undefined ? 2.3 : dy), 0).project(W.cam); return [(v3.x * 0.5 + 0.5) * W.w, (0.5 - v3.y * 0.5) * W.h]; };
  const pop = (t, c, dy) => { const [x, y] = scr(dy); U.pop(t, x, y, c); };
  /* 会心の動き。続けるほど大きくほめる */
  function nice(t, s) { const n = sim.p.flow; pop(n > 1 ? `${t} ${n}連` : t, n > 2 ? 'big' : 'good'); if (s) stop = Math.max(stop, s); if (n >= 3) { W.cheer = 1; S.play('cheer', 0.35 + Math.min(0.5, n * 0.05)); } if (n === 5 || (n < 3 && Math.random() < 0.2)) U.say('good', 1); }
  const dust = (x, y, n, c) => W.spark(x, y + 0.1, 0, n, c || '#f7f5ea', { v: 2.4, l: 0.35, s: 0.22, flat: 1 });
  const hurt = (t, k, sh, z) => { pop(t, 'big bad'); W.shake = sh; buzz(z || 80); stop = 0.07; if (k) U.say(k, 2); };
  function event(q) {
    const p = sim.p, x = q.x, y = q.y, a = q.a;
    switch (q.e) {
      case 'sec': if (course.stg === 7) { if (a === 'heki') { U.say('spire', 2); break; } if (a !== 'goal' && Math.random() < 0.6) break; } U.say(a, 1); if (a === 'goal') { W.cheer = 1; S.play('cheer', 0.8); } break;
      case 'flow': S.play('flow', a); break;
      case 'jump': bounce = nextSolid(p.on) && nextSolid(p.on).t === 'drum' ? p.on : -1; S.play('jump'); dust(x, y, 6); break;
      case 'yojump': S.play('jump'); W.ring(x, y, 0, '#bff0ff', 2.2, true); if (a) nice('無音'); break;
      case 'land': bounce = -1; S.play('land', a); hero.land(a); if (a > 9) { dust(x, y, 8); W.shake = Math.max(W.shake, clamp((a - 7) / 20, 0.18, 0.5)); } { const n = sim.parts[p.on]; if (n && n.t === 'poi') S.play('crack'); } break;
      case 'ukemi': hero.roll(); S.play('ukemi'); nice('受け身'); break;
      case 'drum': bounce = p.on; S.play('drum', a); W.ring(x, p.gy + 0.1, 0, a ? '#ffd36a' : '#fff', a ? 5 : 2.6, true); W.shake = a ? 0.6 : 0.3; buzz(a ? 40 : 18); if (a) { W.spark(x, p.gy + 0.3, 0, 22, ['#cbd47c', '#f7f5ea', '#f2622b'], { v: 7, vy: 4, l: 0.8, s: 0.3 }); nice('無音', 0.045); } break;
      case 'tear': S.play('ice'); W.spark(x, y, 0, 18, ['#fff', '#c4eef8'], { v: 3, vy: -1, l: 0.8, g: 9, s: 0.26 }); break;
      case 'grab': S.play(a === 'swing' ? 'hook' : a === 'wall' ? 'wall' : 'grab', 1); buzz(14); if (a !== 'wall') W.ring(x, y + 1.8, 0, '#fff', 1.2); break;
      case 'pump': S.play('reel'); break;
      case 'letgo': S.play('letgo', a ? 1 : 0); if (a > 1) { buzz(20); nice('無音', 0.03); } else if (a) pop('よし', ''); break;
      case 'kick': S.play('jump'); S.play('wall', 1); dust(x, y + 0.4, 10); W.ring(x, y + 0.5, -1.2, '#f2622b', a ? 2.6 : 1.4); if (a) { buzz(24); nice('無音', 0.035); } break;
      case 'chime': { S.play('chime', a); const n = [...W.nodes.values()].find(g => g.userData.ring && Math.abs(sim.parts[g.userData.i].x0 - x) < 40 && x > sim.parts[g.userData.i].x0 - 3 && x < sim.parts[g.userData.i].x1 + 3); if (n) n.userData.ring(a.i); W.spark(x, y + 2, 0.3, a.best ? 12 : 5, ['#fff', '#cbd47c', '#c4eef8'], { v: 3, g: 2, l: 0.6, s: 0.2 }); buzz(10); if (a.best) pop(a.combo > 1 ? a.combo + '拍' : 'ぴたり', '', 2.9); break; }
      case 'clank': S.play('clank'); pop(a ? '遅い' : '早い', 'bad'); buzz(60); U.say('clank', 0); break;
      case 'climb': if (p.mode === 'rope') { S.play('pull', { k: p.eff, r: p.kick, n: Math.floor((p.y - (course.tower !== undefined && inTower(p) ? course.tower : sim.parts[p.on].y0)) / 1.5) }); if (p.kick) { pop('ぐいっ', 'good', 2.6); buzz(14); } } else S.play('climb', a); break; case 'full': S.play('full'); buzz(12); break; case 'slipstep': S.play('slipstep'); pop(a ? '早い' : p.mode === 'quad' ? '逆の足' : '逆の手', 'bad'); break;
      case 'gustwarn': S.play('gustwarn'); U.say('gustwarn', 2); pop(save.set.one ? '押しつづけて！' : '両手で！', 'big bad'); break; case 'gust': S.play('gust'); W.shake = 0.6; buzz([30, 30, 30]); break; case 'held': S.play('held'); nice('耐えた'); U.say('held', 2); break;
      case 'top': S.play('letgo', 1); break;
      case 'kickoff': S.play('jump'); S.play('wall', a.s); dust(x, y, a.best ? 9 : 4); hero.squash = 0.4; if (a.best) { buzz(16); if (sim.p.combo2 > 1) pop(sim.p.combo2 + '連', 'good', 2.4); } break;
      case 'joltwarn': S.play('gustwarn'); pop(save.set.one ? '押しつづけて！' : '両手で！', 'big bad'); break; case 'jolt': S.play(a ? 'held' : 'bonk'); W.shake = a ? 0.45 : 0.9; buzz(a ? 30 : [60, 40, 60]); W.spark(x, y, 0, 16, ['#fff', '#f2622b', '#c9975c'], { v: 5, l: 0.6, s: 0.26 }); if (a) nice('耐えた'); else pop('手がはなれる！', 'big bad'); break;
      case 'sori': S.play('dash'); break; case 'edge': S.play('grab'); S.play('cheer', 0.8); W.cheer = 1; W.ring(x + 0.3, y + 1.9, 0.4, '#f2622b', 2.6); buzz(40); nice('つかんだ', 0.05); break; case 'sorimiss': pop(`あと${Math.max(0.05, a).toFixed(2)}m`, 'big bad'); S.play('aww'); break; case 'back': S.play('slide'); break;
      case 'rung': S.play('rung', a.best ? 1 : 0); W.shake = 0.2; buzz(a.best ? 24 : 12); W.spark(x, y + 1.88, -0.9, 6, ['#fff', '#f2622b'], { v: 3, l: 0.35, s: 0.18 }); W.spark(x, y + 1.88, 0.9, 6, ['#fff', '#f2622b'], { v: 3, l: 0.35, s: 0.18 }); if (a.best) pop('ぴたり', 'good', 2.9); break; case 'weak': S.play('clank'); pop('もっと長く', 'bad'); buzz(30); break;
      case 'heave': S.play('heave', a); W.shake = Math.max(W.shake, 0.14); buzz(8); break; case 'liftup': S.play('held'); pop(save.set.one ? '上がった！' : '左でくぐれ！', 'big'); buzz(30); break; case 'under': S.play('dash'); dust(x, y, 8); break; case 'thud': S.play('door'); S.play('drum', 0); W.shake = 0.5; W.spark(x, y + 0.1, 0, 14, '#f7f5ea', { v: 4, l: 0.5, s: 0.3, flat: 1 }); break;
      case 'throwbar': S.play(a ? 'letgo' : 'clank', a ? 1 : 0); if (a > 1) nice('無音', 0.03); else if (!a) pop('ぎりぎり', 'bad'); buzz(20); break; case 'ready': S.play('reel'); break;
      case 'button': S.music(null); S.last(0); pop('ボタンを押せ！', 'big'); stop = 0.06; break;
      case 'ride': S.play('land', 12); W.shake = 0.3; break; case 'tumble': S.play('clank'); pop('おっと', 'bad'); break; case 'bump': S.play('bonk'); W.shake = 0.6; buzz(30); break;
      case 'slide': S.play('slide'); break; case 'koijump': S.play('jump'); W.shake = 0.35; W.spark(x, y, 0, 22, ['#fbf6e4', '#3b45b0', '#f2622b'], { v: 6, l: 0.8, s: 0.28 }); nice('無音', 0.04); break;
      case 'found': S.play('spot'); W.spark(x, y + 1, 0, 14, '#ffe45a', { v: 5, l: 0.5, s: 0.3 }); hurt('見つかった ＋2秒', 'found', 0.5); break;
      case 'hidden': S.play('stick'); if (a) nice('隠形'); else pop('隠れた', 'good'); U.say('hidden', 0); break;
      case 'dash': S.play('dash'); W.ring(x, y + 0.9, 0, '#fff', 2.4); dust(x, y, 12); break;
      case 'bite': S.play('door'); S.play('bite'); hurt('はさまれた', 'bite', 0.7, [50, 40, 50]); break; case 'spit': S.play('spit'); break;
      case 'bonk': case 'pop': S.play(q.e); W.spark(x, y + 1, 0, 18, ['#fff', '#17203a'], { v: 6, l: 0.5, s: 0.3 }); hurt(q.e === 'bonk' ? '丸太に当たった' : '玉に当たった', q.e, 0.8); break;
      case 'smoke': S.play('smoke'); W.spark(x, y + 1, 0, 22, ['#4f5a7c', '#f7f5ea'], { v: 5, g: 0, l: 0.8, s: 0.6 }); hurt('煙に巻かれた', 'smoke', 0.6, 60); break;
      case 'fuse': S.play('tick', 0); break; case 'tick': S.play('tick', a); buzz(12); break;
      case 'launch': case 'launchUp': S.play('launch', a); W.shake = 1; buzz([20, 20, 80]); W.spark(x, y, 0, 50, ['#fff', '#cfd7e8', '#f2622b'], { v: 9, vy: 5, l: 1, s: 0.5 }); W.ring(x, y + 0.2, 0, '#fff', 6, true); hero.spin = 0; if (a) nice('無音', 0.05); break;
      case 'star': zn++; S.play('star', zn); { const s = sim.parts[a]; W.spark(s.x, s.y, 0, 8, ['#ffd36a', '#fff'], { v: 3.4, g: 1, l: 0.5, s: 0.2 }); } break;
      case 'kifull': S.play('kifull'); U.say('kifull', 1); if (!save.seen.ki) { save.seen.ki = 1; pop('気が満ちた', 'good', 2.9); } break;
      case 'kawarimi': S.play('kawari'); U.flash('#fff', 0.5); stop = 0.1; W.spark(vis.x, vis.y + 0.9, 0, 34, ['#fff', '#cfd7e8', '#4f5a7c'], { v: 5, g: 0, l: 0.9, s: 0.8 }); pop('空蝉', 'big'); U.say('kawarimi', 4); W.cheer = 1; S.play('cheer', 0.7); buzz([30, 40, 60]); break;
      case 'warped': W.spark(x, y + 0.9, 0, 26, ['#fff', '#cfd7e8'], { v: 4, g: 0, l: 0.7, s: 0.7 }); px = p.x; py = p.y; break;
      case 'cp': S.play('cp'); split(); U.say('cp', 0); break; case 'lap': S.play('lap', a.h / 10); S.rise(a.h / 10); W.cheer = 1; pop(`${a.h}m　＋${a.a.toFixed(1).replace('.0', '')}秒`, 'big', 3); buzz([20, 30, 20]); if (a.h % 50 === 0 || a.h === 30) U.say(a.h >= 100 ? 'sky100' : a.h >= 50 ? 'sky50' : 'sky30', 3); break; case 'gate': S.play('cp'); S.play('cheer', 0.6); U.say('gate', 2); pop('＋' + a + '秒', 'big'); W.cheer = 1; break;
      case 'ledge': S.play('grab'); if (a) { pop('しがみついた', ''); U.say('ledge', 1); W.shake = 0.3; buzz(30); S.play('cheer', 0.3); } break;
      case 'slip': S.play(a === 'rope' ? 'drop' : 'slipstep'); if (a === 'rope') { W.shake = 0.55; buzz([30, 30, 60]); } pop(a === 'quad' ? '足がすべった' : a === 'spider' ? '壁からはがれた' : a === 'rope' ? '手がすべった' : '握力切れ', 'big bad'); U.say('slip', 3); break;
      case 'out': ended(a); break; case 'clear': cleared(); break;
    }
  }
  /* 中継点での差。並んでいる相手とのタイム差だけを見せる */
  function split() {
    if (!riv.length) { pop('中継点', '', 2.7); return; } const x = sim.cp.x, t = sim.time(), L = riv.map(r => [r.n, R.when(r.run, x)]).filter(q => q[1] < Infinity), up = L.filter(q => q[1] < t).sort((a, b) => b[1] - a[1])[0], dn = L.filter(q => q[1] >= t).sort((a, b) => a[1] - b[1])[0];
    pop(up ? `${up[0]}まで ${(t - up[1]).toFixed(2)}秒` : dn ? `首位　${(dn[1] - t).toFixed(2)}秒差` : '中継点', 'cp', 2.9);
  }

  /* ---- 競走: 三人の影と順位 ---- */
  function race(dt) {
    if (!riv.length) return; const t = sim.t + (sim.over ? sim.outT : 0), me = sim.p.x, gx = course.goal.x; let n = 1;
    riv.forEach((r, i) => {
      const P = R.at(r.run, t), h = shades[i], x = P.x, end = P.end; P.z = P.mode === 'wall' ? -1.02 : LANE[i]; P.out = P.win = false; P.fly = 0;
      if (end && r.run.x) { r.outT += dt; P.out = true; P.y -= r.outT * 3; P.mode = 'air'; if (!r.st) { r.st = 1; $('d' + (i + 1)).classList.add('x'); if (!sim.over) { S.play('aww'); U.say('rivalfall', 2, r.n); rank.say = 4; } } } else if (end) { P.win = true; P.vx = 0; P.mode = 'ground'; P.y = course.goal.y; r.st = 2; }
      const see = Math.abs(x - me) < 34 && r.outT < 0.7; h.root.visible = see; if (see) h.set(P, dt, W.t); if (r.st === 2 || x > me) n++; $('d' + (i + 1)).style.left = clamp(r.st === 2 ? 100 : x / gx * 100, 0, 100) + '%'; r.x = x;
    });
    rank.say -= dt; if (sim.over) return; if (n !== rank.w) { rank.w = n; rank.t = 0; } else if (n !== rank.n && (rank.t += dt) > 0.4 && sim.t > 1.2) {
      const up = n < rank.n, was = rank.n; rank.n = n; $('posN').textContent = n; const el = $('pos'); el.className = up ? 'up' : 'dn'; void el.offsetWidth; el.classList.add('go'); S.play('pass', up ? 1 : 0); if (up) W.cheer = Math.max(W.cheer, 0.8);
      if (rank.say <= 0 && sim.t > 3) { const L = riv.filter(r => up ? r.x <= me : r.x > me).sort((a, b) => Math.abs(a.x - me) - Math.abs(b.x - me)); if (L[0] && !L[0].st && U.say(up ? 'overtake' : 'overtaken', 2, L[0].n)) rank.say = 4; } void was;
    }
  }
  /* 着順。完走した順、そのあとは進んだ距離の順 */
  function result() {
    const gx = course.goal.x, row = (me, k, n, t, x) => ({ me, k, n, t, x, out: x ? `途中 ${Math.min(99, Math.floor(x / gx * 100))}%` : '' });
    return [row(true, 0, 'あなた', sim.time(), sim.over === 'clear' ? 0 : Math.max(0.1, sim.p.x)), ...riv.map((r, i) => row(false, i + 1, r.f, r.run.t, r.run.x))].sort((a, b) => a.x && b.x ? b.x - a.x : a.x ? 1 : b.x ? -1 : a.t - b.t);
  }
  /* 五番勝負の一戦ぶんを締める */
  function cupRound(d) {
    d.rows.forEach((r, i) => { r.pt = PT[i]; r.tot = cup.pt[r.k] += PT[i]; }); d.cup = true; const i = cup.i;
    if (i < 4) { d.nextLabel = `第${i + 2}戦へ`; d.go = () => { cup.i = i + 1; start(i + 1); }; return; }
    d.nextLabel = '総合成績へ'; d.go = () => {
      const T = d.rows.slice().sort((a, b) => b.tot - a.tot || (b.me ? 1 : 0) - (a.me ? 1 : 0)).map(r => ({ me: r.me, k: r.k, n: r.n, tot: r.tot, out: r.me ? '無名の影' : riv[r.k - 1].b })), place = T.findIndex(r => r.me) + 1, mine = cup.pt[0]; save.cup = Math.max(save.cup, mine); let note = place === 1 ? '五会場を制した、文句なしの優勝です。' : '総合優勝まで、あと' + (T[0].tot - mine) + '点。'; if (place === 1 && !save.own.includes('kin')) { save.own.push('kin'); note += '優勝者だけの金のマフラーを手に入れました'; } store(); W.party = place === 1; W.view = 'win'; W.card = true; U.say('grand', 9); U.podium({ place, rows: T, note });
    };
  }
  function fest() { document.body.classList.add('won'); slow = 0.55; W.view = 'win'; W.party = true; W.nextW = 0; W.cheer = 1; S.play('bell'); lat(0.15, () => S.play('clear')); lat(0.25, () => S.play('cheer', 1.6)); buzz([40, 60, 40, 60, 200]); U.flash('#fff', 0.5); save.runs++; honClear(sim.time()); }
  function ended(why) {
    mode = 'over'; later = []; S.last(0); S.rise(0); S.thin(0); overT = why === 'time' ? (isHon() ? 2.4 : 1.1) : isHon() ? 1.1 : 0.6; S.heat(0); const bz = why === 'time' && isHon(); if (bz) { S.music(null); S.play('buzzer'); U.count('時間切れ', 'go long'); buzz([400]); U.flash('#f2622b', 0.5); } if (why === 'fall') { W.splash(sim.p.x, 0); S.play('splash'); W.shake = 0.8; slow = 0.6; } else if (why === 'net') { S.play('drum', 0); W.dip = 1; W.shake = 0.4; slow = 0.7; } else if (!bz) S.play('stamp'); if (bz) lat(0.7, () => S.play('aww')); else { S.play('aww'); buzz([60, 40, 120]); } { const k = isHon() && (roleOf(course.stg) < 0 ? 'hf' + (course.stg + 1) : bz && inTower(sim.p) ? 'hf4' : ''); if (k) lat(bz ? 1 : 0.2, () => duo(k)); else if (bz) lat(1, () => U.say(why, 9)); else U.say(why, 9); } const sec = course.secs[Math.max(0, sim.sec)] || { key: 'tobi' };
    const dist = Math.floor(sim.p.x), pct = course.endless ? 0 : clamp(Math.floor(sim.p.x / course.goal.x * 100), 0, 99), near = why !== 'time' && miss > 0.02 && miss < 3 ? `　あと${Math.max(0.1, miss).toFixed(1)}m` : '', d = { head: why === 'time' ? '時間切れ' : why === 'net' ? '安全網へ' : '落水', where: OBST[sec.key].n + (near || 'でここまで'), tip: Y.talk.TIP[why === 'time' && !inTower(sim.p) ? 'time' : sec.key], pct, best, dojo: course.dojo, cp: !course.endless && !cup && !course.dojo && !!sim.cp };
    if (course.pro) { const L = Math.min(45, course.limit + 5); overT = 2; after = () => pro(L); return; } if (near) pop(near.trim(), 'big'); if (course.sky) { const k = skyEnd(); save.zeni += zn; save.runs++; store(); after = () => U.skyOut(k); return; } save.zeni += zn; save.runs++; if (isHon()) honEnd(why, d); else if (course.endless) { const day = String(U.today()); d.endless = true; d.dist = dist; d.rec = dist > save.end.best; save.end.best = Math.max(save.end.best, dist); save.end.d = save.end.day === day ? Math.max(save.end.d, dist) : dist; save.end.day = day; } else if (!prac && !course.dojo) save.prog[course.id] = Math.max(best, pct);
    if (cup) { const c = { rows: result(), zeni: zn, head: d.head, note: `<b>${d.where}</b>途中記録として、進んだ距離で順位がつきます` }; c.place = c.rows.findIndex(r => r.me) + 1; cupRound(c); after = () => U.clear(c); overT = 1.4; } else after = () => U.out(d); store();
  }
  let festT = 0, beatT = 0;
  function cleared() {
    if (isHon()) { // 押す音だけが鳴り、ひと呼吸おいてから、鐘と歓声
      const t = sim.time(), l = course.limit < Infinity, g = [...W.nodes.values()].find(n => n.userData.press), tw = course.tower !== undefined; mode = 'over'; S.heat(0); S.last(0); S.music(null); S.play('push'); stop = 0.07; W.shake = 0.6; buzz(60); if (g) g.userData.press(l ? course.limit - t : t, l); W.ring(sim.p.x + 0.6, sim.p.y + 1, 0.3, '#f2622b', 6); txt('tm', (l ? course.limit - t : t).toFixed(2)); $('clock').className = 'stop'; txt('pen', '');
      festT = l && course.limit - t < 3 ? 0.75 : 0.42; if (tw) { W.up = 1; W.upT = festT + 0.1; S.play('lights'); } overT = festT + (tw ? hon && hon.full ? 5 : 3.8 : 2.3); return;
    }
    mode = 'over'; overT = 1.9; slow = 0.55; S.heat(0); W.view = 'win'; W.party = true; W.nextW = 0; W.cheer = 1; S.play('bell'); S.play('clear'); S.play('cheer', 1.6); buzz([40, 60, 40, 60, 200]); U.flash('#fff', 0.5); const gn = [...W.nodes.values()].find(n => n.userData.ringBell); if (gn) gn.userData.ringBell(); save.runs++; const t = sim.time();
    if (course.dojo) { save.zeni += zn; store(); U.say('good', 9); after = () => { W.card = true; U.clear({ m: 'keiko', head: '会得！', t, zeni: zn, fact: [course.id, Y.talk.FACT[course.id]], nextLabel: '道場へ', go: quit }); }; return; }
    const id = course.id, i = course.idx, old = save.best[id], end = i === 4, rows = riv.length ? result() : null, place = rows ? rows.findIndex(r => r.me) + 1 : 0, m = prac ? 'keiko' : U.medal(i, t), recd = !prac && (!old || !old.t || t < old.t), diff = recd && old && old.t ? old.t - t : 0, rk = k => U.MED[k] ? U.MED[k][2] : 0; let z = zn + 5 + (place ? PT[place - 1] : 0), note = '';
    if (!prac) { z += old && rk(old.m) >= rk(m) ? 2 : [0, 5, 10, 20][rk(m)]; save.best[id] = { t: recd ? +t.toFixed(3) : old.t, m: old && rk(old.m) > rk(m) ? old.m : m, p: Math.min(old && old.p || 9, place || 9) }; if (recd) U.ghosts.set(id, rec); } else if (!old) save.best[id] = { m: 'keiko' };
    if (save.open < 5 && i + 1 >= save.open) { save.open = i + 2; note = `<b>新しい会場</b>「${STAGES[i + 1].n}」が開きました`; } else if (end && (!old || !old.t) && !prac) note = '<b>全会場を完走</b>「五番勝負」に出られるようになりました'; if (prac) note = '<b>練習での完走</b>' + (note ? note.replace(/<[^>]*>/g, '') : '最初から落ちずに走ると、記録とメダルがつきます'); save.zeni += z;
    const d = { m: prac ? null : m, t, rec: recd, diff, zeni: z, note, rows, place, head: '完走！', next: m === 'kai' || prac ? null : m === 'moku' ? ['金', t - U.PAR[i][0]] : ['銀', t - U.PAR[i][1]], nextLabel: end ? '会場をえらぶ' : '次の会場へ', go: () => end ? quit() : start(i + 1) };
    if (cup) cupRound(d); store(); U.say(place === 1 ? 'win' : 'clear', 9); after = () => { W.card = true; U.clear(d); };
  }

  /* FINAL の影。重なる間は薄くし、前に力つきた高さを越えたら知らせる */
  let side = 0.5;
  function shadow(P, p, dt) {
    P.z = -0.6; side += ((/rope|btn|hop/.test(P.mode) ? 0.85 : 0.45) - side) * Math.min(1, dt * 4); P.x -= P.mode === 'ground' ? 0 : side; const d = Math.hypot(P.x - p.x, P.y - p.y), a = clamp((d - 0.2) / 1.4, 0.3, 1); ghost.own[0].opacity = 0.6 * a; ghost.own[1].opacity = 0.9 * a; ghost.root.visible = !sim.over; if (mode !== 'play') return;
    if (!shown.ghost && sim.t > 4 && P.y - course.tower > 1) { shown.ghost = 1; U.say('ghost', 1); }
    if (!gtop.done && !shown.past && p.y > gtop.v + 0.3 && p.y - course.tower > 2) { shown.past = 1; pop('前の自分を越えた！', 'big', 3); W.cheer = 1; S.play('cheer', 1); buzz([20, 40, 20]); }
  }

  /* ---- HUD ---- */
  let gx = 0, gy = 0; const txt = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };
  function ahead(t, r) { const p = sim.p; for (let i = sim.lo; i < sim.parts.length; i++) { const q = sim.parts[i], x = q.x0 !== undefined ? q.x0 : q.x; if (x > p.x + r) break; if (q.t === t && (q.x1 !== undefined ? q.x1 : q.x) > p.x) return i; } return -1; }
  function hud(force) {
    const p = sim.p, left = sim.left(), low = left < 10 && mode === 'play'; if (isHon()) { if (sim.over !== 'clear') { txt('tm', course.limit === Infinity ? '時間無制限' : left.toFixed(2)); $('clock').className = course.limit === Infinity ? '' : left < 10 && mode !== 'ready' ? 'low' + (left < 5 ? ' last' : '') : ''; } if (sim.over && sim.over !== 'clear') { /* 決着した時の高さを残す */ } else if (course.sky) txt('hgt', `${Math.max(0, (sim.top0 || p.y) - course.tower).toFixed(1)}m`); else if (course.tower !== undefined) { txt('hgt', sim.over === 'clear' ? '登頂' : `あと ${Math.max(0, course.goal.y - p.y - 0.9).toFixed(1)}m`); if (!course.climb) document.body.classList.toggle('fin', inTower(p)); $('hgt').classList.toggle('bad', mode === 'play' && inTower(p) && W.cky > p.y + 0.4); } } else { txt('tm', course.endless || low ? left.toFixed(1) : sim.time().toFixed(1)); $('clock').className = low ? 'low' : course.endless ? 'rest' : ''; } txt('pen', isHon() ? '' : low ? '残り' : sim.pen ? (sim.pen > 0 ? '＋' : '−') + Math.abs(sim.pen).toFixed(1) : ''); if (course.endless) txt('dist', String(Math.max(0, Math.floor(p.x)))); else $('dot').style.left = clamp(p.x / course.goal.x * 100, 0, 100) + '%'; if (force) { txt('posN', String(rank.n)); $('pos').className = ''; for (let i = 1; i < 4; i++) $('d' + i).className = 'mk m' + i; }
    const k = $('ki'); k.className = p.used ? 'used' : p.ki >= 100 ? 'full' : ''; $('kiB').style.width = p.ki + '%'; hero.aura.visible = p.ki >= 100 && !p.used && !sim.over;
    const m0 = p.mode, g = $('gauge'), show = p.grip < 99 && !sim.over; g.className = show ? 'on' + (p.grip < 25 ? ' bad' : p.grip < 50 ? ' warn' : '') : ''; if (show || force) { const [x, y] = scr(1.2), tx = clamp(x + (W.tall ? 66 : 84), 40, W.w - 40); gx = force ? tx : gx + (tx - gx) * 0.3; gy = force ? y : gy + (y - gy) * 0.3; g.style.transform = `translate(${gx}px,${gy}px)`; $('gArc').style.strokeDashoffset = 150.8 * (1 - p.grip / 100); $('gCap').style.strokeDashoffset = course.rest && m0 === 'ground' ? 150.8 * (1 - p.cap / 100) : 150.8; }
    const ln = $('lean'); ln.className = p.mode === 'ride' && !sim.over && !save.set.one ? 'on' : ''; if (p.mode === 'ride') ln.children[0].style.left = 50 + clamp(p.a / 0.85, -1, 1) * 50 + '%';
    /* 二つのボタンの役目。go: いま押す合図 nx: 次に出す手 off: はなす合図 */
    let L = '走る', Q = '跳ぶ', go = '', nx = '', off = false, both = false, rel = false, fill = 0; const m = p.mode, q = p.on >= 0 ? sim.parts[p.on] : null, d = p.on >= 0 ? sim.d[p.on] : null;
    if (m === 'swing') { L = 'こぐ'; Q = '飛ぶ'; if (d.a > 0.42 && d.a < 0.9 && d.w > 0.4) go = 'r'; } else if (m === 'wall') { L = '押したまま'; Q = '蹴る'; if (q.x1 - p.x < 1.9) go = 'r'; }
    else if (m === 'bamboo') { L = '左手'; Q = save.set.one ? 'のぼる' : '右手'; both = d.t !== 0; if (both) L = Q = 'つかむ'; else nx = p.side === 1 ? 'l' : 'r'; } else if (m === 'chime') { L = Q = '拍子'; if (Math.abs(p.ph - q.beat) < 0.15) go = 'lr'; } else if (m === 'kite') { L = '　'; Q = '上がる'; } else if (m === 'mortar') { L = '　'; Q = '三つ目で'; if (Math.abs(p.ph - q.fuse) < 0.13) go = 'r'; } else if (m === 'ride') L = '前へ'; else if (m === 'slide') { if (q.x1 - p.x < p.av * 0.17) go = 'r'; }
    else if (m === 'quad' || (m === 'hop' && sim.parts[p.to].t === 'quad')) { const s = m === 'quad' ? p.side : sim.quadSide(sim.parts[p.to], p.ni); L = '左足'; Q = '右足'; if (m === 'quad' || (1 - p.mt) * p.ht < 0.12) go = save.set.one ? 'r' : s < 0 ? 'l' : 'r'; else nx = s < 0 ? 'l' : 'r'; if (go === 'l' && inp.l && p.i) L = '押しなおす'; }
    else if (m === 'log') { both = d.k < q.bumps.length && q.x0 + (q.x1 - q.x0) * q.bumps[d.k] - d.x < Math.max(2, d.v) * 0.75; L = Q = both ? 'しめる' : inp.l || inp.r ? 'はなす' : '待つ'; }
    else if (m === 'sori') { L = '押したまま'; if (!p.side && p.av < 4.6 && p.av > -1.2) go = 'r'; } else if (m === 'back') L = '助走へ';
    else if (m === 'salmon') { L = '　'; rel = p.ph >= G.CHARGE - 0.03; Q = p.i >= q.n ? 'そのまま' : rel ? 'はなす！' : p.ph > 0 ? '押したまま' : '長押し'; fill = Math.min(1, p.ph / G.CHARGE); if (p.ph <= 0 && p.want <= 0) nx = 'r'; if (!p.i && !U.hinting && !sim.over) U.hint('salmon'); }
    else if (m === 'spider' || m === 'rope' || (m === 'cliff' && !p.i)) { L = '左手'; Q = save.set.one ? '進む' : '右手'; if (m === 'rope' && q.y1 - p.y > 2.5 && (p.grip < 30 || p.held && p.grip < 64) && left > 3) { both = true; L = '両方で'; Q = '休む'; } else nx = p.side === 1 ? 'l' : 'r'; }
    else if (m === 'lift') { L = 'くぐる'; Q = '連打'; go = d.top > 0 ? 'l' : 'r'; }
    else if (m === 'cliff' || m === 'fbar' || (m === 'pipe' && p.i)) { L = '　'; Q = '飛ぶ'; if (G.swGo(p.mt, m === 'cliff' ? 1.15 : m === 'fbar' ? 1 : 1.05) && p.want <= 0) go = 'r'; } else if (m === 'pipe') { L = 'すべる'; Q = '　'; }
    else if (m === 'btn') { L = Q = '　'; if (p.mt >= p.lock) { Q = '押せ！'; go = 'r'; } }
    else if (m === 'ground') { if (q && q.t === 'yoyo' && d.v > 2.4) go = 'r'; const i = ahead('scan', 0); if (i >= 0) { const b = beamX(sim.parts[i], sim.t), s = sim.parts[i]; if (b !== null && b > p.x - 0.4 && b - p.x < s.v + (p.vx > 1 ? p.vx : 0)) { L = save.set.one ? '止まる' : 'はなす'; off = true; } else if (p.dash > 0) { L = '走れ'; go = 'l'; } } }
    else if (m === 'air') { if (p.vy < 0) { const n = sim.findTop(p.x + p.vx * 0.1, p.y + 0.1, p.y + p.vy * 0.15); if (n >= 0 && sim.parts[n].t === 'drum') go = 'r'; } }
    if (sim.over) { go = nx = ''; both = rel = false; fill = 0; if (isHon()) L = Q = '　'; } if (save.set.one) go = go.replace('l', ''); U.labels(L, Q); const zL = flip() ? zr : zl, zR = flip() ? zl : zr, st = (z, c) => { z.classList.toggle('go', go.includes(c)); z.classList.toggle('nx', nx === c && !save.set.one); z.classList.toggle('both', both && !(save.set.one && c === 'l')); }; st(zL, 'l'); st(zR, 'r'); zL.classList.toggle('off', off); zR.classList.remove('off'); zR.classList.toggle('rel', rel); zR.classList.toggle('fill', fill > 0 && !rel); zR.style.setProperty('--c', fill);
  }

  /* ---- 近くの仕掛けが出す音 ---- */
  let doors = new Map(), hum = 0, scanT = 0;
  function around(dt) {
    const p = sim.p; hum -= dt; scanT -= dt; let near = 0; for (let i = sim.lo; i < sim.parts.length; i++) { const q = sim.parts[i], x = q.x0 !== undefined ? q.x0 : q.x; if (x > p.x + 12) break; if (q.t === 'lion' && Math.abs(q.x - p.x) < 11) { const s = lionShut(q, sim.t); if (doors.get(i) !== undefined && doors.get(i) !== s && s) S.play('door'); doors.set(i, s); } else if (q.t === 'yoyo') near = Math.max(near, 1 - Math.abs(q.x - p.x) / 12); else if (q.t === 'scan' && scanT <= 0) { const b = beamX(q, sim.t); if (b !== null && b > p.x - 1 && b - p.x < 9) { scanT = 0.16; S.play('scan', 1 - Math.abs(b - p.x) / 9); } } }
    if (near > 0 && hum <= 0) { hum = 0.42; S.play('drone', near); }
  }

  /* 片手用: 畳返しの前後で、このまま走ると次の足場を越えてしまうか */
  let bounce = -1;
  const nextSolid = i => { while (++i < sim.parts.length) if (/^(plat|poi|drum|yoyo|koi|mortar)$/.test(sim.parts[i].t)) return sim.parts[i]; return null; };
  function over(p) {
    const q = nextSolid(bounce); if (!q) return false; const e = q.x0 !== undefined ? q.x0 + 1.6 : q.x, up = Math.max(0, p.vy), top = p.y + up * up / 42, t = up / 21 + (p.vy < 0 ? (Math.sqrt(p.vy * p.vy + 54 * Math.max(0, p.y - q.y)) + p.vy) / 27 : Math.sqrt(2 * Math.max(0, top - q.y) / 27)); return p.x + p.vx * t > e;
  }

  /* ---- ループ ---- */
  let lastT = 0, footP = 0, foot = 1, wind = 0;
  const pose = (p, o) => Object.assign({ x: vis.x, y: vis.y, z: p.z, vx: p.vx, vy: p.vy, mode: p.mode, a: p.a, ph: p.ph, i: p.i, mt: p.mt, side: p.side, stun: p.stun, held: p.held, want: p.want, duck: p.duck, grip: p.grip, push: p.pressed, to: p.mode === 'hop' ? sim.parts[p.to].t : '', up: p.on >= 0 && sim.parts[p.on] && sim.parts[p.on].up }, o);
  const cam = () => { const p = sim.p; return { x: vis.x, y: sim.over === 'fall' ? Math.max(1.2, vis.y) : vis.y, gy: p.gy, mode: p.mode === 'warp' ? 'ground' : p.mode, tower: course.tower !== undefined && (course.climb || course.sky || inTower(p)) && !(sim.over && sim.over !== 'clear' && p.y < 6), vx: p.vx, fly: p.noT > 1.2, near: course.tower !== undefined && !course.sky ? clamp((6 - (course.goal.y - p.y)) / 6, 0, 1) : 0 }; };
  function frame(now) { requestAnimationFrame(frame); const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016); lastT = now; if (!document.hidden) step(dt); }
  function step(dt) {
    if (paused) { W.r.render(W.scene, W.cam); return; } const p = sim.p; U.tick(dt); if (later.length) { const L = later; later = []; for (const q of L) if ((q[0] -= dt) > 0) later.push(q); else q[1](); } if (festT > 0 && (festT -= dt) <= 0) fest();
    if (mode === 'title' || mode === 'intro') { vis.x = p.x; vis.y = p.y; W.stream(sim, p.x); hero.cheer = Math.max(0, (hero.cheer || 0) - dt); hero.set({ x: p.x, y: p.y, vx: 0, mode: 'ground', win: hero.cheer > 0 }, dt, W.t); simT += dt; W.camera({ x: p.x, y: p.y, gy: p.y, mode: 'ground' }, dt); W.tick(dt, sim, simT); return; }
    if (mode === 'wait') { vis.x = p.x; vis.y = p.y; W.stream(sim, p.x); hero.set(pose(p, { mode: 'ground', vx: 0 }), dt, W.t); const f = cam(); f.x += 5; f.y += 4.5; W.camera(f, dt); W.tick(dt, sim, 0); return; }
    if (mode === 'ready') {
      readyT -= dt; const n = Math.ceil(readyT / 0.6); if (n !== beat && n >= 1 && n <= 3 && !quick) { beat = n; U.count(String(n)); S.play(isHon() ? 'pip' : 'count', isHon() ? 0 : n); } vis.x = p.x; vis.y = p.y; hero.set(pose(p, { mode: 'ground', vx: 0 }), dt, W.t); { const f = cam(), u = clamp((readyT - 2.3) / 1.6, 0, 1); if ((course.climb || course.sky) && !quick) { f.x += (10 - f.x) * u; f.y += (course.sky ? 21 : (course.goal.y - course.tower) * 0.85) * u * u * (3 - 2 * u); } W.camera(f, dt); } W.stream(sim, p.x); race(dt); W.tick(dt, sim, sim.t); hud(); if (readyT <= 0) { mode = 'play'; U.count(isHon() ? 'はじめ' : '走れ', 'go'); S.play('count', 0); if (isHon()) { S.play('pip', 2); S.music(course.theme); } W.cheer = 1; S.play('cheer', 0.6); inp.re = inp.le = 0; } return;
    }
    if (!$('coach').hidden && mode === 'play' && inp.l) { $('coach').hidden = true; save.seen.run = 1; } // はじめて走りだしたら案内を消す
    if (backT > 0) { backT -= dt; const n = Math.ceil(backT / 0.4); if (n !== beat && n >= 1) { beat = n; U.count(String(n)); S.play('count', n); } inp.re = inp.le = 0; if (backT <= 0) U.count(''); W.camera(cam(), dt); W.r.render(W.scene, W.cam); return; }
    if (stop > 0) { stop -= dt; W.camera(cam(), dt); W.tick(dt * 0.1, sim, sim.t); return; } // ヒットストップ
    if (mode === 'play') {
      const left = sim.left(); S.heat(left < 10 ? 1 : clamp(p.x / course.end * 0.5 + (p.flow > 2 ? 0.3 : 0), 0, 0.8)); if (isHon()) { const n = Math.ceil(left); if (left < 10 && n !== lowS) { lowS = n; S.play('pip', n <= 5 ? 1 : 0); buzz(n <= 5 ? 20 : 8); S.play('heart'); if (n <= 5) lat(0.5, () => { if (mode === 'play') S.play('heart'); }); } S.last(left < 5 ? 2 : left < 10 ? 1 : 0); if (left >= 10) lowS = 99; if (left < 10 && !shown.low) { shown.low = 1; U.say(course.sky || !inTower(p) ? 'low' : W.cky > p.y ? 'lowB' : 'lowA', 2); W.cheer = 1; } if (course.limit === Infinity) { if (p.mode !== 'ground' && p.grip < 60 && (beatT -= dt) <= 0) { beatT = p.grip < 28 ? 0.55 : 1; S.play('heart'); } if (course.dry) { S.thin(p.grip < 40 ? 2 : p.grip < 70 ? 1 : 0); if (p.grip < 50 && !shown.dry) { shown.dry = 1; U.say('dry', 2); } } } if (course.sky) { S.heat(clamp(1 - left / 14, 0.1, 1)); const b = save.hon.sky || 0; if (b > 5 && sim.top0 - course.tower > b && !shown.rec) { shown.rec = 1; pop('自己ベストを更新中！', 'big', 3); W.cheer = 1; S.play('cheer', 1); buzz([20, 40, 20]); } } else if (inTower(p)) { S.heat(left < 10 ? 1 : clamp(1 - left / 35, 0.2, 1)); const m = Math.floor((p.y - course.tower) / 5), H = course.goal.y - course.tower; if (m > hgt) { hgt = m; pop(m * 5 + 'm', 'big', 3); W.cheer = 1; S.play('cheer', 0.3 + m * 0.12); if (H - m * 5 <= 5.2) U.say('near', 3); } } } else if (left < 10) { lowT -= dt; if (lowT <= 0) { lowT = left < 4 ? 0.25 : 0.5; S.play('low'); } if (!shown.low) { shown.low = 1; U.say('low', 2); } } if (p.grip < 28 && p.mode !== 'ground' && !gripSaid) { gripSaid = true; U.say('grip', 1); buzz([20, 60, 20]); } if (p.grip > 70) gripSaid = false; slow = p.mode === 'btn' && p.side && p.mt < 0.6 ? 0.25 : 1; around(dt); // 頂上に手が届いたら、時計がゆっくりになる
      const s = course.secs[hintI]; if (s && $('coach').hidden && p.x >= s.x - (isHon() ? (s.key === 'rope' ? 1 : 5) : 9.5) && (p.mode === 'ground' || p.x >= s.x || (isHon() && p.mode === 'hop')) && !(course.tower !== undefined && s.key === 'rope' && s.x > course.towerX && p.y < course.ropeY)) { hintI++; const n = save.seen[s.key] || 0; if ((n < 3 || prac || course.dojo) && !shown[s.key] && s.key !== 'button') { shown[s.key] = 1; save.seen[s.key] = n + 1; U.hint(s.key); } }
    }
    acc += dt * slow; let n = 0; const one = save.set.one;
    while (acc >= DT && n < 14) {
      let l = inp.l, r = inp.r; if (mode !== 'play') l = r = false; else {
        if (one && p.mode === 'bamboo') { if (inp.re && p.side === 1) { sim.pr = false; sim.pj = true; inp.re = 0; } l = true; } else if (one && (p.mode === 'spider' || p.mode === 'rope' || (p.mode === 'cliff' && !p.i))) { if (inp.re && p.side === 1) { sim.pr = false; sim.pj = true; inp.re = 0; } l = true; } else if (one && p.mode === 'ground' && course.rest && p.grip < Math.min(70, p.cap - 1)) l = false; else if (one && p.mode === 'ride') l = p.a + p.av * 0.35 < 0.1; else if (one && p.mode === 'air' && bounce >= 0 && l) l = !over(p); // 片手では、手の入れかえと玉乗りのつりあいを自動にする。3rd の足場では、握力が戻るまで止まって待つ
        if (inp.le) { l = true; sim.pr = false; } if (inp.re) { r = true; sim.pj = false; } // 前の指が残っていても、新しく押したら必ず効く
        if (script) { const s = script[Math.floor(sim.t / DT / (script.n || 6) + 1e-3)]; l = !!(s && s[0]); r = !!(s && s[1]); }
      }
      px = p.x; py = p.y; sim.step(l, r); inp.le = inp.re = 0; acc -= DT; n++;
      if (p.mode === 'air' && p.vy < 0 && !sim.over) { for (let i = sim.lo; i < sim.parts.length; i++) { const q = sim.parts[i], e = q.x0 !== undefined ? q.x0 : q.x - (q.r || 0); if (e <= p.x || !/^(plat|poi|drum|yoyo|koi|mortar)$/.test(q.t)) continue; if (py >= q.y && p.y < q.y) miss = e - p.x - 0.24; break; } }
      if (sim.ev.length) for (const e of sim.ev.splice(0)) event(e); if (stop > 0) break;
    }
    if (n >= 14) acc = 0; const u = clamp(acc / DT, 0, 1), far = Math.abs(p.x - px) > 1 || Math.abs(p.y - py) > 1; vis.x = far ? p.x : px + (p.x - px) * u; vis.y = far ? p.y : py + (p.y - py) * u; if (sim.over === 'net' && W.netY !== null) vis.y = Math.max(vis.y, W.netY + 0.1);
    if (mode === 'play' && !course.endless) while (rec.length <= sim.t * HZ) rec.push([+p.x.toFixed(2), +p.y.toFixed(2), p.mode, +(p.mode === 'swing' ? sim.d[p.on].a : p.a).toFixed(2), p.side === 1 || p.i % 2 ? 1 : 0]);
    if ((p.mode === 'ground' || p.mode === 'wall') && Math.abs(p.vx) > 2 && !sim.over) { footP += Math.abs(p.vx) * dt; if (footP > 1.45) { footP = 0; foot = -foot; if (p.mode === 'wall') { S.play('wall', foot); dust(p.x, p.y + 0.3, 2); } else S.play('step'); } }
    if (p.mode === 'slide' || (p.mode === 'air' && Math.abs(p.vx) > 9.4) || (p.mode === 'ground' && p.vx > 9)) { wind -= dt; if (wind <= 0) { wind = 0.04; W.spark(p.x - 0.4, p.y + 0.5, (Math.random() - 0.5) * 0.8, 1, '#fff', { v: 0.6, g: 0, l: 0.4, s: 0.2 }); } }
    if (p.mode === 'air' && p.noT > 1.2) W.spark(p.x, p.y + 0.6, 0, 1, ['#fff', '#cfd7e8'], { v: 1, g: 0, l: 0.7, s: 0.6 });
    const i0 = p.mode === 'ground' ? ahead('scan', 0) : -1; hero.set(pose(p, { win: sim.over === 'clear', out: sim.over === 'fall' || sim.over === 'net', brake: p.mode === 'ground' && !inp.l && !script && p.vx > 2, hide: i0 >= 0 && Math.abs(p.vx) < 1 && p.x > sim.parts[i0].x0, a: p.mode === 'swing' ? sim.d[p.on].a : p.a, hold: inp.l && inp.r, fly: p.mode === 'air' && p.noT > 1.2 && p.vy > -6 ? 1 : 0 }), dt * (sim.over ? slow : 1), W.t); hero.root.visible = sim.over !== 'fall' || sim.p.y > -1.2 || sim.outT < 0.2;
    race(dt); if (gdata && gdata.length) { const P = R.at({ f: gdata }, sim.t); P.z = P.mode === 'wall' ? -1.02 : -0.3; P.out = P.win = false; P.up = gtop && P.mode === 'spider'; if (gtop) shadow(P, p, dt); else ghost.root.visible = !sim.over && !P.end && Math.abs(P.x - p.x) > 0.8 && Math.abs(P.x - p.x) < 34; if (ghost.root.visible) ghost.set(P, dt, W.t); $('gdot').style.left = clamp(P.x / course.goal.x * 100, 0, 100) + '%'; }
    W.stream(sim, p.x); W.camera(cam(), dt); W.tick(dt, sim, sim.t); hud();
    if (mode === 'over' && after) { overT -= dt; if (sim.over === 'clear' && overT < 1.1) slow = 1; if (overT <= 0) { const f = after; after = null; $('hud').hidden = true; U.count(''); f(); } }
  }

  /* ---- 起動 ---- */
  /* 初めて出る仕掛けで画面が止まらないよう、全種類の材質を先に用意しておく */
  function warm() { const g = A.Gp(W.scene), seen = {}; for (let i = 0; i < 25; i++) for (const q of (i < 5 ? stage(i) : honsen(i - 5)).parts) if (!seen[q.t] && A.MAKE[q.t]) { seen[q.t] = 1; g.add(A.MAKE[q.t](q, 'unga')); } for (const k of ['unga', 'okujo', 'kojo', 'keikoku', 'dome', 'tatami', 'hazard'].concat(Array.from({ length: 20 }, (_, i) => 'hon' + (i + 1)))) W.r.initTexture(A.TX[k]()); shades.concat(ghost).forEach(h => { h.root.visible = true; }); W.r.compile(W.scene, W.cam); g.traverse(o => { const m = o.material && o.material.map; if (m) W.r.initTexture(m); }); hideAll(); W.drop(g); }
  function boot() { makeHero(); W.load(stage(last())); try { warm(); } catch (e) { console.warn(e); } U.apply(); if (save.seen.pro) title(); else pro(); requestAnimationFrame(frame); }
  const F = document.fonts, wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]), glyph = '怪力不動指先静心耐久登頂心押残タイム反押せ影跳疾走無音見切終点中継的当橋一番秒＋−½影をえらぶボンはじめ前自分越えた！この塔登りきれ画面て両方で休む左右手春夏秋冬大会水しぶき空気追い風夕凪涼長丁場粘宵天まで花火祭実晴疾石垣焼堅守指先虫音根名月紅葉登頂薄氷初雪冴怪力白息踏張無忍耐深一本綱星裏';
  const css = new Promise(r => { const l = document.querySelector('link[href*="googleapis"]'); if (!l || l.media === 'all') return r(); l.addEventListener('load', r); l.addEventListener('error', r); setTimeout(r, 1800); });
  css.then(() => F && F.load ? wait(Promise.all([F.load('40px "Dela Gothic One"', glyph), F.load('800 40px "Saira Condensed"', '27')]), 2600) : 0).catch(() => 0).then(boot);
  Y.debug = { get sim() { return sim; }, W, step, get mode() { return mode; }, get riv() { return riv; }, get cup() { return cup; }, get hero() { return hero; }, hon(i, s, full, hd) { save.seen.run = 1; hon = { no: 1, full: !!full, tot: 0 }; honStage(i, true, hd); script = s || null; }, start(i, s) { save.open = 5; cup = null; start(i); ready(true); script = s || null; }, dojo, inp, setScript(s) { script = s; }, get paused() { return paused; }, setup(c, at) { prac = !!at; setup(c, at); ready(true); } };
})(window);
