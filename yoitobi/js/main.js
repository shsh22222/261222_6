/* ヨイトビ: 進行。入力 → 物理 → 演出 をつなぐ */
(function (root) {
  'use strict';
  const Y = root.YOI, T3 = root.THREE, { Sim, DT, clamp } = Y.sim, { stage, endless, STAGES, OBST } = Y.course, { Hero } = Y.hero, S = Y.sound, U = Y.ui, { $, save, store } = U;
  const W = new Y.world.World($('c')); W.onWork = b => S.play('work', b);
  let sim = null, hero = null, ghost = null, gdata = null, rec = null, mode = 'title', course = null, idx = 0, from = null, prac = false, grand = null, acc = 0, slow = 1, stop = 0, paused = false, readyT = 0, overT = 0, lastCount = 0, konN = 0, best = 0, lowT = 0, gripSaid = false, script = null, simT = 0, shown = {};
  const inp = { l: false, r: false }, v3 = new T3.Vector3();
  const buzz = p => { if (save.set.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* 非対応 */ } };

  /* ---- 入力: 画面の左半分 / 右半分、またはキーボード ---- */
  const pad = $('pad'), zl = pad.children[0], zr = pad.children[1], ptr = new Map(), keys = new Set();
  function sync() { let l = false, r = false; for (const s of ptr.values()) s ? (r = true) : (l = true); zl.classList.toggle('on', l); zr.classList.toggle('on', r); if (save.set.swap) [l, r] = [r, l]; for (const k of keys) k === 'r' ? (r = true) : (l = true); inp.l = l; inp.r = r; }
  pad.addEventListener('pointerdown', e => { e.preventDefault(); S.init(); ptr.set(e.pointerId, e.clientX > innerWidth / 2 ? 1 : 0); sync(); const r = ptr.get(e.pointerId) ^ (save.set.swap ? 1 : 0); if (r) inp.re = 1; else inp.le = 1; }, { passive: false });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (ptr.delete(e.pointerId)) sync(); });
  for (const n of ['touchstart', 'touchmove', 'contextmenu', 'gesturestart']) pad.addEventListener(n, e => e.preventDefault(), { passive: false });
  const KM = { ArrowRight: 'l', KeyD: 'l', KeyF: 'l', ShiftLeft: 'l', Space: 'r', ArrowUp: 'r', KeyJ: 'r', KeyK: 'r' };
  addEventListener('keydown', e => { if (e.code === 'Escape' && (mode === 'play' || mode === 'ready')) return paused ? resume() : pause(); const k = KM[e.code]; if (!k || (mode !== 'play' && mode !== 'ready') || paused) return; e.preventDefault(); if (e.repeat) return; S.init(); keys.add(k); if (k === 'r') inp.re = 1; else inp.le = 1; sync(); });
  addEventListener('keyup', e => { const k = KM[e.code]; if (k && keys.delete(k)) sync(); });
  addEventListener('blur', () => { ptr.clear(); keys.clear(); sync(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play' || mode === 'ready') pause(); S.sleep(true); } else S.sleep(false); });
  addEventListener('pointerdown', () => S.init(), { passive: true });

  /* ---- 場面の切り替え ---- */
  function makeHero() { if (hero) W.scene.remove(hero.root); hero = new Hero(save.look); W.scene.add(hero.root); if (ghost) W.scene.remove(ghost.root); ghost = new Hero(save.look, true); ghost.root.visible = false; W.scene.add(ghost.root); }
  function demo(th) { course = stage(th); W.load(course); sim = new Sim(course, { x: 5, y: course.start.y }); W.party = false; W.view = 'title'; W.stream(sim, 5); W.camera({ x: 5, y: course.start.y, gy: course.start.y, mode: 'ground' }, 0, true); hero.root.visible = true; ghost.root.visible = false; $('hud').hidden = true; mode = 'title'; paused = false; U.clearHud(); U.count(''); S.music('title'); S.heat(0); }
  function title() { grand = null; if (mode !== 'title' || W.view !== 'title') demo(save.open > 4 ? 4 : Math.max(0, save.open - 1)); U.title(); }
  function select() { grand = null; if (mode !== 'title') demo(Math.max(0, Math.min(4, save.open - 1))); U.select(); }
  function setup(c, at) {
    course = c; from = at || null; sim = new Sim(c, from); W.party = W.card = false; W.load(c); W.view = 'run'; const p = sim.p; W.stream(sim, p.x); W.camera({ x: p.x, y: p.y, gy: p.y, mode: 'ground' }, 0, true); hero.spin = 0; hero.rot = 0; acc = 0; slow = 1; stop = 0; simT = sim.t; rec = []; konN = 0; lowT = 0; gripSaid = false; shown = {}; U.clearHud(); U.ticks(c); $('hud').hidden = false; $('konN').textContent = '0';
    best = c.endless ? 0 : save.prog[c.id] || 0; gdata = !prac && save.set.ghost && !c.endless ? U.ghosts.get(c.id) : null; ghost.root.visible = false; $('gdot').hidden = !gdata; S.music(c.theme); S.heat(0); hud(true);
  }
  function start(i) { idx = i; prac = false; setup(stage(i)); mode = 'intro'; $('hud').hidden = true; U.intro(course, i, !!grand); }
  function ready(quick) { mode = 'ready'; readyT = quick ? 1.3 : 2.5; lastCount = 9; U.hide(); $('hud').hidden = false; U.count(''); W.view = 'run'; U.say(quick ? 'retry' : 'start', 1); ptr.clear(); keys.clear(); sync(); }
  function retry() { paused = false; S.duck(false); prac = false; if (grand) { grand = { t: 0, i: 0 }; idx = 0; return start(0); } setup(course.endless ? endless(U.today()) : stage(idx)); ready(true); }
  function practice() { const c = sim.cp; if (!c) return; prac = true; setup(course, { x: c.x, y: c.y, t: Math.min(c.t, course.limit - 40), limit: course.limit }); ready(true); }
  function quit() { paused = false; S.duck(false); const e = course.endless || grand; mode = ''; W.party = false; e ? title() : select(); }
  function pause() { if (paused) return; paused = true; S.duck(true); U.pause(prac); }
  function resume() { paused = false; S.duck(false); U.hide(); ptr.clear(); keys.clear(); sync(); }
  $('pauseB').addEventListener('click', () => { S.init(); if (mode === 'play' || mode === 'ready') pause(); });
  U.go = { start, select, title, ready: () => ready(false), retry, practice, quit, resume, grand() { grand = { t: 0, i: 0 }; start(0); }, endless() { prac = false; grand = null; setup(endless(U.today())); ready(false); }, shop() { W.view = 'title'; U.shop(); }, look() { makeHero(); if (mode === 'title') hero.cheer = 1.2; } };

  /* ---- 物理からの出来事を、音・粒・声に変える ---- */
  const scr = (dy) => { const p = sim.p; v3.set(p.x, p.y + (dy === undefined ? 2.3 : dy), 0).project(W.cam); return [(v3.x * 0.5 + 0.5) * W.w, (0.5 - v3.y * 0.5) * W.h]; };
  const pop = (t, c, dy) => { const [x, y] = scr(dy); U.pop(t, x, y, c); };
  const nice = (t) => { pop(t, 'big'); W.cheer = 1; S.play('cheer', 0.45); if (Math.random() < 0.55) U.say('good', 1); };
  function event(q) {
    const p = sim.p, x = q.x, y = q.y, a = q.a;
    switch (q.e) {
      case 'sec': if (a !== 'tobi' || !shown.tobi) U.say(a, 1); if (!shown[a]) { shown[a] = 1; const n = save.seen[a] || 0; if (n < 4 || prac) { U.hint(a); save.seen[a] = n + 1; } } if (a === 'goal') { W.cheer = 1; S.play('cheer', 0.8); } break;
      case 'jump': S.play('jump'); W.spark(x, y + 0.1, 0, 6, '#ffe6c0', { v: 2, l: 0.35, s: 0.2, flat: 1 }); break;
      case 'yojump': S.play('jump'); S.play('letgo', 1); W.ring(x, y, 0, '#8fe0ff', 2.2, true); if (a) nice('ふわり！'); break;
      case 'land': S.play('land', a); hero.land(a); if (a > 9) { W.spark(x, y + 0.1, 0, 8, '#ffe0b0', { v: 2.6, l: 0.4, s: 0.24, flat: 1 }); W.shake = Math.max(W.shake, 0.18); } break;
      case 'drum': S.play('drum', a); W.ring(x, p.gy + 0.1, 0, a ? '#ffd36a' : '#fff', a ? 5 : 2.6, true); W.shake = a ? 0.7 : 0.35; buzz(a ? 40 : 18); if (a) { stop = 0.045; W.spark(x, p.gy + 0.3, 0, 26, ['#ffd36a', '#ff7a4a'], { v: 7, vy: 4, l: 0.8, s: 0.36 }); nice('大跳ね！'); } break;
      case 'tear': S.play('tear'); W.spark(x, y, 0, 16, '#fff', { v: 2.4, vy: -1, l: 0.8, g: 5, s: 0.24 }); break;
      case 'grab': S.play('grab'); buzz(14); W.ring(x, y + 1.8, 0, '#fff1c0', 1.2); break;
      case 'letgo': S.play('letgo', a); if (a) nice('粋な離し！'); break;
      case 'chime': { S.play('chime', a); const n = [...W.nodes.values()].find(g => g.userData.ring && g.userData.i === p.on) || (p.mode === 'air' && null); if (n) n.userData.ring(a.i); W.spark(x, y + 2, 0.3, a.best ? 14 : 6, ['#9fe8ff', '#fff', '#ffe07a'], { v: 3, g: 2, l: 0.6, s: 0.24 }); buzz(10); if (a.best) pop(a.combo > 1 ? a.combo + '連！' : 'ぴったり', '', 2.9); break; }
      case 'clank': S.play('clank'); pop('ズレた', 'bad'); buzz(60); U.say('clank', 0); break;
      case 'climb': S.play('climb', a); break; case 'slipstep': S.play('slipstep'); pop('逆の手！', 'bad'); break;
      case 'gustwarn': S.play('gustwarn'); U.say('gustwarn', 2); pop('両手で！', 'big'); break; case 'gust': S.play('gust'); W.shake = 0.6; buzz([30, 30, 30]); break; case 'held': S.play('held'); nice('耐えた！'); U.say('held', 2); break;
      case 'top': S.play('letgo', 1); break;
      case 'ride': S.play('land', 12); W.shake = 0.3; break; case 'tumble': S.play('clank'); pop('おっと！', 'bad'); break; case 'bump': S.play('bonk'); W.shake = 0.6; buzz(30); break;
      case 'slide': S.play('slide'); break; case 'koijump': S.play('jump'); S.play('drum', 1); W.shake = 0.4; W.spark(x, y, 0, 26, ['#ffd36a', '#ff8a5a', '#fff'], { v: 6, l: 0.8, s: 0.34 }); stop = 0.04; nice('龍になった！'); break;
      case 'bite': S.play('bite'); W.shake = 0.7; buzz([50, 40, 50]); pop('がぶっ！', 'big bad'); U.say('bite', 2); stop = 0.08; break; case 'spit': S.play('spit'); break;
      case 'bonk': case 'pop': S.play(q.e); W.shake = 0.8; buzz(80); stop = 0.07; W.spark(x, y + 1, 0, 18, ['#fff', '#ffd36a'], { v: 6, l: 0.5, s: 0.32 }); pop(q.e === 'bonk' ? 'ゴツン！' : 'ポコッ！', 'big bad'); U.say(q.e, 2); break;
      case 'smoke': S.play('smoke'); W.shake = 0.6; buzz(60); W.spark(x, y + 1, 0, 22, ['#c9a8e0', '#ffb08a'], { v: 5, g: 0, l: 0.8, s: 0.6 }); pop('けむい！', 'bad'); U.say('smoke', 2); break;
      case 'fuse': S.play('tick', 0); break; case 'tick': S.play('tick', a); buzz(12); break;
      case 'launch': case 'launchUp': S.play('launch', a); W.shake = 1; buzz([20, 20, 80]); W.spark(x, y, 0, 60, ['#ffd36a', '#ff6a4a', '#fff'], { v: 9, vy: 5, l: 1, s: 0.5 }); W.ring(x, y + 0.2, 0, '#ffd36a', 6, true); hero.spin = 0; if (a) { stop = 0.05; nice('たーまやー！'); W.firework(x + 6, y + 12, -14, true); } break;
      case 'star': konN++; $('konN').textContent = konN; S.play('star', konN); { const s = sim.parts[a]; W.spark(s.x, s.y, 0, 10, ['#ffe07a', '#fff', '#ff9fc0'], { v: 3.4, g: 1, l: 0.5, s: 0.24 }); } break;
      case 'cp': S.play('cp'); U.say('cp', 0); pop('休み提灯', '', 2.6); break; case 'gate': S.play('cp'); S.play('cheer', 0.6); U.say('gate', 2); pop('＋' + a + '秒', 'big'); W.cheer = 1; break;
      case 'ledge': S.play('grab'); if (a) { pop('しがみついた！', ''); U.say('ledge', 1); W.shake = 0.3; buzz(30); S.play('cheer', 0.3); } break;
      case 'slip': S.play('slipstep'); pop('握力切れ！', 'big bad'); U.say('slip', 3); break;
      case 'out': ended(a); break; case 'clear': cleared(); break;
    }
  }
  function ended(why) {
    mode = 'over'; overT = why === 'time' ? 1.5 : 1.35; S.heat(0); if (why === 'fall') { W.splash(sim.p.x, 0); S.play('splash'); W.shake = 0.9; slow = 0.45; } else if (why === 'cloud') { S.play('poof'); W.spark(sim.p.x, sim.p.y, 0, 40, '#fff', { v: 5, g: 0, l: 1, s: 1 }); slow = 0.5; } else { S.play('stamp'); S.play('bell'); } S.play('aww'); buzz([60, 40, 120]); U.say(why, 9); const sec = course.secs[Math.max(0, sim.sec)] || { key: 'tobi' };
    const dist = Math.floor(sim.p.x), pct = clamp(Math.floor(sim.p.x / course.goal.x * 100), 0, 99), d = { head: why === 'time' ? '時間切れ' : why === 'cloud' ? '雲に落下' : '落水', where: `${OBST[sec.key].n}で力尽きる`, tip: why === 'time' ? '急ぎすぎは落ちる、ゆっくりは間に合わん。得意な所で飛ばすんじゃ。' : Y.talk.TIP[sec.key], pct, best, cp: !course.endless && !grand && !!sim.cp, grand: !!grand };
    if (course.endless) { const day = String(U.today()); d.endless = true; d.dist = dist; d.rec = dist > save.end.best; save.end.best = Math.max(save.end.best, dist); save.end.d = save.end.day === day ? Math.max(save.end.d, dist) : dist; save.end.day = day; save.kon += konN; d.where += `　金平糖 ＋${konN}`; } else { save.kon += konN; if (!prac) save.prog[course.id] = Math.max(best, pct); } save.runs++; store(); after = () => { S.duck(false); U.out(d); };
  }
  let after = null;
  function cleared() {
    mode = 'over'; overT = 2.6; slow = 0.55; S.heat(0); W.view = 'win'; W.party = true; W.nextW = 0; W.cheer = 1; S.play('bell'); S.play('clear'); S.play('cheer', 1.6); buzz([40, 60, 40, 60, 200]); U.flash('#fff3c8', 0.6); const gn = [...W.nodes.values()].find(n => n.userData.ringBell); if (gn) gn.userData.ringBell(); hero.win = true; const t = sim.t, id = course.id, i = course.idx, old = save.best[id], last = i === 4; let kon = konN + 5, note = '';
    const m = prac ? 'keiko' : U.medal(i, t), recd = !prac && (!old || !old.t || t < old.t), diff = recd && old && old.t ? old.t - t : 0; if (!prac) { kon += [0, 5, 10, 20][U.MED[m][2]] * (old && U.MED[old.m] && U.MED[old.m][2] >= U.MED[m][2] ? 0.2 : 1); kon = Math.round(kon); if (recd) { const bm = old && U.MED[old.m] && U.MED[old.m][2] > U.MED[m][2] ? old.m : m; save.best[id] = { t: +t.toFixed(3), m: bm }; U.ghosts.set(id, rec); } } else if (!old) save.best[id] = { m: 'keiko' };
    if (save.open < 5 && i + 1 >= save.open) { save.open = i + 2; note = `「${STAGES[i + 1].n}」が開きました`; } if (prac) note = '稽古での踏破です。' + (note || '最初から落ちずに渡ると、記録と松竹梅がつきます'); save.kon += kon; save.runs++;
    const d = { m, t, rec: recd, diff, kon, note, head: '踏破！', next: m === 'matsu' || prac ? null : m === 'take' ? ['松', t - U.PAR[i][0]] : ['竹', t - U.PAR[i][1]], nextLabel: last ? '宵をえらぶ' : '次の宵へ', go: () => last ? quit() : start(i + 1) };
    if (grand) { grand.t += t; d.grand = true; if (last) { const T = grand.t, r = !save.grand || T < save.grand; if (r) save.grand = +T.toFixed(2); if (!save.own.includes('hoshi')) { save.own.push('hoshi'); d.note = '五つの宵をひと息に踏破。「星のお面」を授かりました'; } else d.note = '五つの宵をひと息に踏破しました'; d.head = '完全踏破！'; d.t = T; d.rec = r; d.diff = 0; d.next = null; d.nextLabel = '祭りの広場へ'; d.go = () => { grand = null; mode = ''; W.party = false; title(); }; U.say('grand', 9); } else { d.note = `ここまで ${grand.t.toFixed(2)}秒。落ちずに、次の宵へ`; d.go = () => { grand.i = i + 1; start(i + 1); }; } } else if (last && !old) d.note = '五つの宵を渡りきりました。「通し宵」が開きました'; store(); if (!grand || !last) U.say('clear', 9); after = () => { W.card = true; U.clear(d); };
  }

  /* ---- HUD ---- */
  let gx = 0, gy = 0;
  function hud(force) {
    const p = sim.p, left = sim.left(), tm = $('tm'), s = left.toFixed(left < 10 ? 2 : 1); if (tm.textContent !== s) tm.textContent = s; $('clock').classList.toggle('low', left < 10 && mode === 'play'); if (course.endless) $('dist').textContent = Math.max(0, Math.floor(p.x)); else $('dot').style.left = clamp(p.x / course.goal.x * 100, 0, 100) + '%';
    const g = $('gauge'), show = p.grip < 99 && !sim.over; g.className = show ? 'on' + (p.grip < 25 ? ' bad' : p.grip < 50 ? ' warn' : '') : ''; if (show || force) { const [x, y] = scr(1.2), tx = clamp(x + (W.tall ? 66 : 84), 40, W.w - 40); gx = force ? tx : gx + (tx - gx) * 0.3; gy = force ? y : gy + (y - gy) * 0.3; g.style.transform = `translate(${gx}px,${gy}px)`; $('gArc').style.strokeDashoffset = 150.8 * (1 - p.grip / 100); }
    const ln = $('lean'); ln.className = p.mode === 'ride' && !sim.over ? 'on' : ''; if (p.mode === 'ride') ln.children[0].style.left = 50 + clamp(p.a / 0.85, -1, 1) * 50 + '%';
    let L = '走る', R = '跳ぶ', go = '', both = false; const m = p.mode; if (m === 'swing') { L = 'こぐ'; R = 'はなす'; const d = sim.d[p.on]; if (d.a > 0.32 && d.a < 0.98 && d.w > 0.4) go = 'r'; } else if (m === 'bamboo') { L = '左手'; R = '右手'; const d = sim.d[p.on]; both = d.t !== 0; if (both) L = R = 'つかむ'; else go = p.side === 1 ? 'l' : p.side === -1 ? 'r' : ''; } else if (m === 'chime') { L = R = '拍子'; if (Math.abs(p.ph - sim.parts[p.on].beat) < 0.15) go = 'lr'; } else if (m === 'kite') { L = '風'; R = '上がる'; } else if (m === 'mortar') { L = '…'; R = '点火'; const q = sim.parts[p.on]; if (Math.abs(p.ph - q.fuse) < 0.13) go = 'r'; } else if (m === 'ride') { L = '前へ'; } else if (save.runs < 3 && mode === 'play' && m === 'ground' && !p.vx && sim.t > 0.6 && p.x < 14) go = 'l';
    U.labels(L, R); const sw = save.set.swap; const zL = sw ? zr : zl, zR = sw ? zl : zr; zL.classList.toggle('go', go.includes('l')); zR.classList.toggle('go', go.includes('r')); zl.classList.toggle('both', both); zr.classList.toggle('both', both);
  }

  /* ---- ループ ---- */
  let lastT = 0, footP = 0, wind = 0;
  const poseOf = (p, extra) => Object.assign({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, mode: p.mode, a: p.a, ph: p.ph, i: p.i, mt: p.mt, side: p.side, stun: p.stun }, extra);
  function frame(now) {
    requestAnimationFrame(frame); let dt = Math.min(0.05, (now - lastT) / 1000 || 0.016); lastT = now; if (document.hidden) return; step(dt);
  }
  function step(dt) {
    if (paused) { W.r.render(W.scene, W.cam); return; } const p = sim.p; U.tick(dt);
    if (mode === 'title' || mode === 'intro') { W.stream(sim, p.x); hero.cheer = Math.max(0, (hero.cheer || 0) - dt); hero.set({ x: p.x, y: p.y, vx: 0, mode: 'ground', win: hero.cheer > 0 }, dt, W.t); simT += dt; W.camera({ x: p.x, y: p.y, gy: p.y, mode: 'ground' }, dt); W.tick(dt, sim, simT); return; }
    if (mode === 'ready') { readyT -= dt; const n = Math.ceil(readyT / 0.62); if (n !== lastCount && n <= 3 && n >= 1) { lastCount = n; U.count('一二三'[n - 1]); S.play('count', n); } hero.win = false; hero.set(poseOf(p, { mode: 'ground', vx: 0 }), dt, W.t); W.camera({ x: p.x, y: p.y, gy: p.y, mode: 'ground' }, dt); W.stream(sim, p.x); W.tick(dt, sim, sim.t); hud(); if (readyT <= 0) { mode = 'play'; U.count('跳べ', 'go'); S.play('count', 0); W.cheer = 1; S.play('cheer', 0.7); inp.re = inp.le = 0; } return; }
    if (stop > 0) { stop -= dt; W.camera(cam(), dt); W.tick(dt * 0.1, sim, sim.t); return; }
    if (mode === 'play') { // 握力切れ寸前・残り時間わずかの演出
      const left = sim.left(); S.heat(left < 10 ? 1 : clamp(sim.p.x / course.end * 0.5, 0, 0.5)); if (left < 10) { lowT -= dt; if (lowT <= 0) { lowT = left < 4 ? 0.25 : 0.5; S.play('low'); } if (!shown.low) { shown.low = 1; U.say('low', 2); } } if (p.grip < 28 && p.mode !== 'ground' && !gripSaid) { gripSaid = true; U.say('grip', 1); buzz([20, 60, 20]); } if (p.grip > 70) gripSaid = false; slow = 1;
    }
    acc += dt * slow; let n = 0; while (acc >= DT && n < 14) { let l = inp.l, r = inp.r; if (inp.le) { l = true; } if (inp.re) { r = true; } if (script) { const s = script[Math.floor(sim.t / DT / 6 + 1e-6)]; l = !!(s && s[0]); r = !!(s && s[1]); } if (mode !== 'play') l = r = false; sim.step(l, r); inp.le = inp.re = 0; acc -= DT; n++; if (sim.ev.length) for (const e of sim.ev.splice(0)) event(e); if (stop > 0) break; } if (n >= 14) acc = 0;
    if (mode === 'play') { const k = Math.floor(sim.t * 15); if (!course.endless && rec.length <= k) while (rec.length <= k) rec.push([+p.x.toFixed(2), +p.y.toFixed(2), 'gascbkrlmtx'['ground,air,swing,chime,bamboo,kite,ride,slide,mortar,climb,bitten'.split(',').indexOf(p.mode)], +(p.a || (p.mode === 'swing' ? sim.d[p.on].a : 0)).toFixed(2), p.side || p.i % 2]); }
    if (p.mode === 'ground' && Math.abs(p.vx) > 2 && !sim.over) { footP += Math.abs(p.vx) * dt; if (footP > 1.5) { footP = 0; S.play('step'); } }
    if (p.mode === 'slide' || (p.mode === 'air' && Math.abs(p.vx) > 9)) { wind -= dt; if (wind <= 0) { wind = 0.03; W.spark(p.x - 0.4, p.y + 0.5, (Math.random() - 0.5) * 0.8, 1, '#fff0d0', { v: 0.6, g: 0, l: 0.45, s: 0.3 }); } }
    if (p.mode === 'air' && p.noT > 1.2) { p.flyT = 1; W.spark(p.x, p.y + 0.6, 0, 2, ['#ffd36a', '#ff7a4a'], { v: 1.2, g: 2, l: 0.6, s: 0.4 }); }
    hero.set(poseOf(p, { win: sim.over === 'clear', out: sim.over === 'fall' || sim.over === 'cloud', brake: p.mode === 'ground' && !inp.l && !script && p.vx > 2, a: p.mode === 'swing' ? sim.d[p.on].a : p.a, hold: inp.l && inp.r, run: inp.l, fly: p.mode === 'air' && p.noT > 1.2 && p.vy > -6 ? 1 : 0 }), dt * (sim.over ? slow : 1), W.t);
    if (sim.over === 'fall') hero.root.visible = sim.p.y > -1.2 || sim.outT < 0.2; else hero.root.visible = true;
    if (gdata && !sim.over) { const f = sim.t * 15, i = Math.floor(f), a = gdata[i], b = gdata[i + 1] || a; if (a) { const u = f - i, md = { g: 'ground', a: 'air', s: 'swing', c: 'chime', b: 'bamboo', k: 'kite', r: 'ride', l: 'slide', m: 'mortar', t: 'climb', x: 'bitten' }[a[2]] || 'air'; ghost.root.visible = Math.abs(a[0] - p.x) > 0.8; ghost.set({ x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, z: -0.5, vx: (b[0] - a[0]) * 15, vy: (b[1] - a[1]) * 15, mode: md, a: a[3], side: a[4] || -1, i: a[4], mt: 0.5, ph: 0.2 }, dt, W.t); $('gdot').style.left = clamp(a[0] / course.goal.x * 100, 0, 100) + '%'; } else ghost.root.visible = false; } else ghost.root.visible = false;
    W.stream(sim, p.x); W.camera(cam(), dt); W.tick(dt, sim, sim.t); hud();
    if (mode === 'over') { overT -= dt; if (overT < 1.4 && sim.over === 'clear') slow = 1; if (overT <= 0 && after) { const f = after; after = null; $('hud').hidden = true; f(); } }
  }
  const cam = () => { const p = sim.p; return { x: p.x, y: sim.over === 'fall' ? Math.max(1.2, p.y) : p.y, gy: p.gy, mode: p.mode, vx: p.vx, fly: p.noT > 1.2 }; };

  /* ---- 起動 ---- */
  function boot() { makeHero(); U.apply(); title(); W.r.compile(W.scene, W.cam); requestAnimationFrame(frame); }
  const fonts = document.fonts && document.fonts.load ? Promise.race([Promise.all(['祭宵竹空跳登休鐘風涼金魚夜', '＋秒0123456789の'].map(t => document.fonts.load('40px "Reggae One"', t))).catch(() => 0), new Promise(r => setTimeout(r, 2600))]) : Promise.resolve();
  const css = new Promise(r => { const l = document.querySelector('link[href*="googleapis"]'); if (!l || l.media === 'all') return r(); l.addEventListener('load', r); l.addEventListener('error', r); setTimeout(r, 1800); }); css.then(() => fonts).then(() => document.fonts && document.fonts.load ? Promise.race([document.fonts.load('40px "Reggae One"', '祭宵竹空跳登休鐘風涼'), new Promise(r => setTimeout(r, 1500))]) : 0).catch(() => 0).then(boot);
  Y.debug = { get sim() { return sim; }, W, step, get mode() { return mode; }, start(i, s) { save.open = 5; start(i); ready(true); script = s || null; }, inp, setScript(s) { script = s; }, get paused() { return paused; } };
})(window);
