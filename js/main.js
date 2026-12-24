/* もふもふオープン: 操作・演出・大会の進行 */
(function (root) {
  'use strict';
  const M = root.MOFU, D = M.data, S = M.sound, UI = M.ui, { save, store, $ } = UI, T3 = root.THREE;
  const { COURT, clamp } = M.sim, { Char } = M.models, { SOFT } = M.duo, { Run } = M.run, C = M.coach, GD = M.guide, T = M.tactics, KEYS = D.KEYS;
  const SIZE = 0.6; // 試合中のキャラクターの大きさ。小さいほどコートが広く感じる
  const cv = $('c');
  let W, sim = null, P = [], actors = [], foc = null, paused = false, cur = null; // cur: いまの試合の情報
  let freeze = 0, onThaw = null, slowT = 0, slowV = 1, lastEnd = null;

  /* ---- 台本: yield 秒数、または条件の関数 ---- */
  let acts = [];
  const run = g => acts.push({ g, w: 0, f: null });
  function tickActs(dt) {
    for (const a of acts.slice()) {
      if (a.f) { if (!a.f()) continue; a.f = null; } else { a.w -= dt; }
      while (!a.f && a.w <= 0 && acts.includes(a)) { const r = a.g.next(); if (r.done) { acts = acts.filter(q => q !== a); break; } if (typeof r.value === 'function') { a.f = r.value; a.w = 0; } else a.w += r.value; }
    }
  }
  const slow = (v, t) => { slowV = v; slowT = t; };
  const hold = (t, fn) => { freeze = t; onThaw = fn || null; };
  const buzz = p => { if (save.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* 非対応 */ } };

  /* ---- 登場キャラクターの出し入れ ---- */
  const drop = c => { W.scene.remove(c.root); c.dispose(); };
  function clearScene() {
    acts = []; freeze = 0; onThaw = null; slowT = 0; sim = null; cur = null; paused = false; foc = null; lastEnd = null;
    P.concat(actors.map(a => a.ch)).forEach(drop); P = []; actors = [];
    if (M.dojo) M.dojo.stop(); W.bowl.visible = W.iceSpot.visible = false; marks(false); W.net.visible = true; pad.reset(); UI.lesson = null; if (W.wide) W.setWide(false); W.heat = 0; S.heat = 0; S.fast = 1; UI.hud(null); UI.clearFx(); UI.quiet(false); $('cut').hidden = true;
  }
  function put(id, st, o) { const ch = new Char(id, o); W.scene.add(ch.root); const a = { id, ch, st: Object.assign({ x: 0, z: 0, vx: 0, vz: 0, face: 0, hand: 1, soon: 9 }, st) }; actors.push(a); for (let i = 0; i < 12; i++) ch.update(a.st, 1 / 60); return a; }
  const big = id => (id === 'hiyo' ? 1.7 : 1);

  /* ---- タイトル ---- */
  function home() {
    clearScene(); W.setStage(['meadow', 'ice', 'pond', 'roof', 'bamboo', 'festival', 'sky'][save.lap ? 6 : Math.min(save.step, 6)]); W.net.visible = false;
    const pal = UI.cast(save.step).mate, side = W.aspect > 1.2, me = put(save.char, { x: -0.72, z: 3.2, face: 0.16, hand: -1 }, { paddle: save.paddle }); me.ch.play('wave'); const mt = put(pal, { x: 0.78, z: 3.0, face: -0.16, hand: 1 }, { paddle: 'std', big: pal === 'hiyo' ? 1.15 : 1 }); mt.lag = 0.5;
    const rest = Object.keys(D.CHARS).filter(k => k !== save.char && k !== pal); const spots = W.aspect < 0.7 ? [[-1.75, 0.2, 0.25], [1.8, 0.1, 0.25], [0, -0.6, 0.45], [-1.25, -2.4, 0.8], [1.3, -2.5, 0.8], [0, -5, 1.1]] : [[-2.4, 0.9], [2.45, 0.8], [-3.2, -0.9], [3.25, -1], [0, -0.9], [0, -4.4]]; // 3つめは高さ(ひな壇)
    rest.sort((a, b) => (a === 'hiyo') - (b === 'hiyo')).forEach((k, i) => { const a = put(k, { x: spots[i][0], z: spots[i][1], y: spots[i][2] || 0, face: -spots[i][0] * 0.09 }, { big: k === 'hiyo' ? 1.6 : 1 }); a.lag = i * 0.37; });
    const tall = Math.min(1, W.aspect / 0.62);
    foc = side ? { x: 2.9, y: 1, z: 2.4, d: 10.4, h: 2.4, ly: 0.75, a: 0, snap: true } : { x: 0, y: 1, z: 2.4, d: 11.2, h: 2.9, ly: -0.2 - (1 - tall) * 0.2 - (innerHeight < 700 ? 0.3 : 0), a: 0, snap: true }; W.mode = 'focus';
    run((function* () { for (;;) { yield 1.4 + Math.random() * 1.6; const a = actors[(Math.random() * actors.length) | 0]; a.ch.play(Math.random() < 0.3 ? 'spin' : 'joy', 0.9); a.ch.feel('happy', 1.1); if (a.ch === me.ch) { yield 1; me.ch.play('wave'); } } })());
    UI.show('title'); S.play('title');
  }
  const menu = (name, a) => { UI.show(name, a); S.play('menu'); };

  /* ---- 試合の準備 ---- */
  function power(help) { const p = D.PADDLES.find(q => q.id === save.paddle) || D.PADDLES[0], c = D.CHARS[save.char].me, m = p.mod; return { snd: p.snd, me: { speed: c.speed * (m.speed || 1), pow: c.pow * (m.pow || 1), win: c.win * (m.win || 1) * (1 + (help || 0) * 0.08), gauge: c.gauge * (m.gauge || 1) } }; }
  /* ids: [自分, 相手, (味方, 相手2)]。opt: 試合エンジンの設定 */
  function begin(o, ids, opt) {
    P.concat(actors.map(a => a.ch)).forEach(drop); actors = []; const pw = power(o.help); S.call = null;
    sim = new Run(Object.assign({ me: pw.me, auto: save.feet === 'auto', warn: Math.max(0, 3 - save.two), special: [D.CHARS[ids[0]].special, (D.CHARS[ids[1]] || {}).special || 'curve'], style: ids.map(k => D.NATURE[k] || {}) }, opt));
    P = ids.map((k, i) => new Char(k, { paddle: i ? 'std' : save.paddle, big: SIZE * (k === 'hiyo' ? (ids.length > 2 ? 1.18 : i ? 1.5 : 1.2) : 1) * (i ? 0.97 : 1.04) })); P.forEach(p => { p.jy = 0; W.scene.add(p.root); });
    cur = Object.assign({ snd: pw.snd, mpFoe: false, ids, lastWhy: '' }, o); W.setWide(ids.length > 2); UI.quiet(true); UI.show(null); UI.hud(sim.mode, ids[0], D.CHARS[ids[1]] ? ids[1] : 'ham', o.target || '', ids.length > 2 ? ids : null); document.body.classList.toggle('fun', sim.fun); W.mode = 'snap'; foc = null; ghost(false); UI.keys(NAMES, null, null, 0);
  }
  /* 'i'=ダブルスの大会 's'+i=シングルスの大会 */
  const rd = a => { const solo = /^s/.test(a), i = +String(a).replace('s', ''); return { solo, i, m: (solo ? D.LADDER : D.CUP)[i], pg: solo ? save.solo : save }; };
  function vs(q) {
    const { solo, i, m } = rd(q); if (!solo) return vsDuo(i, m); clearScene(); W.setStage(m.stage); W.net.visible = false; S.play(m.stage);
    const a = put(m.foe, { x: 0, z: 1, face: 0.1 }, { paddle: 'std', big: big(m.foe) }); a.ch.play('wave'); a.ch.feel('happy', 2.2);
    const g = m.foe === 'hiyo' ? 1.55 : 1; foc = { x: 0, y: 1.1 * g, z: 1, d: 7.4 * g, h: 0.9, ly: -0.75 * g, a: 0.5, snap: true }; W.mode = 'focus';
    run((function* () { yield 0.05; foc.a = 0; })()); UI.show('vs', q);
  }
  function vsDuo(i, m) {
    clearScene(); W.setStage(m.stage); W.net.visible = false; S.play(m.stage); const foes = UI.cast(i).foes, g = m.foe === 'hiyo' ? 1.3 : 1, side = W.aspect > 1.2;
    foes.forEach((k, n) => { const a = put(k, { x: (n ? 1.0 : -0.8) * g, z: n ? 0.6 : 1.1, face: n ? -0.16 : 0.18, hand: n ? -1 : 1 }, { paddle: 'std', big: k === 'hiyo' ? 1.45 : 1 }); a.lag = n * 0.3; a.ch.play(n ? 'joy' : 'wave'); a.ch.feel('happy', 2.2); });
    foc = { x: side ? 2.1 * g : 0, y: 1.1 * g, z: 1, d: (side ? 8 : innerHeight < 700 ? 13.4 : 9.6) * g, h: 1, ly: side ? -0.1 : (innerHeight < 700 ? -2.55 : -1.5) * g * Math.max(1, 0.62 / W.aspect), a: side ? 0 : 0.4, snap: true }; W.mode = 'focus'; run((function* () { yield 0.05; foc.a = 0; })()); UI.show('vs', String(i));
  }
  function match(q) {
    const { solo, i, m, pg } = rd(q), help = i === pg.step ? Math.min(pg.lost, 4) : 0; clearScene(); W.setStage(m.stage); S.play(m.stage);
    if (solo) begin({ kind: 'match', i, foe: m.foe, help, target: `${m.target}点先取` }, [save.char, m.foe], D.soloOpts(i, pg.lap, help, { first: 0 }));
    else { const c = UI.cast(i), o = D.cupOpts(i, save.lap, help, save.side, { first: 0, skill: D.SKILL[c.mate].v }); beginDuo({ kind: 'cup', cup: i, foe: m.foe, foes: c.foes, mate: c.mate, lv: o.lv[1], stage: m.stage, help, helped: !!help, target: `${o.target}点先取` }, o); }
    save.tot.games++; store();
    run((function* () {
      sim.startRally(); UI.banner(i === 6 ? '決勝戦!' : `${i + 1}回戦!`, { color: '#ffd23e', at: solo ? 0.42 : 0.52 }); S.fx('whistle'); W.stage.crowd.cheer = 1; S.fx('cheer'); if (!solo && i < 2) { yield 0.1; const q = sim.a[0]; UI.pop('▼ あなた', ...near(q.x, 1.35, q.z, 6), { size: 24, r: 0, d: 2.4, color: '#fff', edge: '#d6336c' }); }
      if (!solo) { const h = D.heart(save.bond[cur.mate]), nm = D.duoName(save.char, cur.mate); sim.gauge[0] = h * 10; if (nm) UI.pop(`${nm} 結成!`, innerWidth / 2, innerHeight * 0.7, { size: 26, r: 0, d: 2, color: '#a8f0ff' }); }
      if (help) { yield 1.2; UI.pop('カメ審判のはからい: 相手は少し控えめ', innerWidth / 2, innerHeight * 0.55, { size: 20, d: 1.8, r: 0 }); }
    })());
  }
  /* ---- ダブルス ---- */
  const beginDuo = (o, opt) => begin(o, [save.char, o.foes[0], o.mate, o.foes[1]], opt); // o: {kind, foes:[id,id], mate}
  const smashes = s => { save.tot.smash = (save.tot.smash || 0) + s.stats.smash; if (save.tot.smash >= 50) UI.award('smash50'); };
  const others = (n, not) => { const a = Object.keys(D.CHARS).filter(k => !not.includes(k)); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
  function doubles(again) {
    clearScene(); const d = save.duo, foes = again && again.foes ? again.foes : others(2, [save.char, d.mate]), st = Object.keys(D.STAGES).filter(k => k !== 'dojo'), stage = again && again.stage || st[(Math.random() * st.length) | 0]; W.setStage(stage); S.play(stage);
    beginDuo({ kind: 'duo', foes, mate: d.mate, lv: d.lv, stage, daily: again && again.daily, helped: !!d.help }, D.duoOpts(d.lv, Object.assign({ target: again && again.target || d.pts, rally: !!d.rally, first: again && again.daily ? 0 : (Math.random() * 2) | 0 }, d.help ? { foeErr: 1.7 } : {})));
    save.tot.games++; store();
    run((function* () { UI.pop(again && again.daily ? 'しあげの試合!' : '試合開始!', innerWidth / 2, innerHeight * 0.58, { color: '#ffd23e', edge: '#3a2430', size: 40 }); S.fx('whistle'); W.stage.crowd.cheer = 1; S.fx('cheer'); sim.startRally(); if (!d.rally && !save.seen002) { save.seen002 = true; store(); yield 1.5; UI.kame('最初のサーブだけは1人です。だから「0-0-2」と、2番から始まります'); } })());
  }
  function endless() {
    clearScene(); const foes = Object.keys(D.CHARS).filter(k => k !== save.char), foe = foes[(Math.random() * foes.length) | 0], st = Object.keys(D.STAGES);
    W.setStage(st[(Math.random() * st.length) | 0]); S.play('endless');
    begin({ kind: 'endless', foe }, [save.char, foe], { mode: 'endless', tempo: 0.92, first: 1, solo: { speed: 7, ai: { sp: 11, dink: 0.4, lob: 0.12, aggro: 0.3, place: 0.55, gauge: 0 } } });
    run((function* () { sim.startRally(); UI.banner('むげんラリー!', { color: '#ffd23e', size: 48 }); S.fx('whistle'); yield 1.2; UI.tip('<b>的をねらおう</b>構えたらスティックで調整。的に落とすと5点、3回ミスで終了です'); yield 5; UI.tip(''); })());
  }

  /* ---- 走り方と打ち分けの練習 ---- */
  function lesson(next) {
    clearScene(); W.setStage('dojo'); S.play('menu'); const foe = 'kame', mate = UI.cast(save.step).mate; begin({ kind: 'lesson', foe }, [save.char, foe, mate, others(1, [save.char, mate])[0]], { mode: 'lesson', drill: true, tempo: 0.72, lv: [null, '3.0', '3.5', '3.0'] }); sim.auto = false; sim.state = 'idle'; [[-1.5, 5.6], [1.5, 6.2], [1.6, 5.6], [-1.5, 6.2]].forEach((p, i) => sim.place(sim.a[i], { x: p[0], z: p[1] }));
    const end = () => { save.taught = save.ran = true; store(); next ? next() : home(); }; UI.lesson = end;
    const duo = d => { const s = Math.sign(d.to[0]) || 1, f = d.foes[0]; return Object.assign({ mate: [-s * 1.7, d.me[1]] }, d, { from: [-0.95, d.from[1], d.from[2]], foes: [[-1.5, f[1]], [1.5, f[1]]] }); }; // 1対1の配置に、味方と相手の2人目を足す
    const key = k => `<i class="kc ${k}">${KEYS[k].k}</i>`, R = (a, b) => a + (b - a) * Math.random(), deep = (x, z) => ({ me: [0, 6.2], foes: [[0, -6.4]], shot: 5, from: [0, 0.9, -6.2], to: [x, z], T: 1.6, margin: 0.4 }), side = () => (Math.random() < 0.5 ? -1 : 1);
    const full = [
      { want: ['drive'], n: 2, ch: 0.5, tip: `<b>光る場所へ走って、${key('drive')}を押す</b>押すと構えて、力がたまります。早く着いて早く押すほど、強い球に`, no: ['もう少し早く押してみましょう。球が来る前から構えてOKです', '赤い「強」のボタンです'], make: () => deep(side() * R(1, 1.7), 4.6) },
      { want: ['drive', 'speedup'], n: 2, aim: 1, tip: `<b>構えたら、スティックでねらう</b>相手のコートに出る印を、黄色い的へ動かしましょう`, no: ['構えてから、スティックを的の方へ倒しましょう', '赤い「強」のボタンです'], make: () => deep(side() * R(0.4, 1.2), 4.7) },
      { want: ['dink', 'drop', 'reset'], n: 2, tip: `<b>低い球は、青い${key('dink')}でドロップ</b>前へ走って、相手のキッチンへそっと落とします。床の色が、合うボタンの色です`, no: ['', '低い球は、青い「落」のボタンで'], make: () => ({ me: [0, 4.2], foes: [[0, -2.6]], shot: 7, from: [0, 0.6, -2.2], to: [side() * R(0.5, 1.4), 1.5], T: 1.35, margin: 0.3 }) },
      { want: ['smash'], n: 2, tip: `<b>浮いた球は、前へ出て${key('drive')}でスマッシュ</b>高いうちに追いつくのがコツです`, no: ['', '前へ出て、高いうちに赤い「強」。低くなるとドライブになります'], make: () => ({ me: [0, 5.4], foes: [[0, -5]], shot: 7, from: [0, 0.8, -4.6], to: [side() * R(0.3, 1), 3.9], T: 1.9, margin: 0.8 }) },
      { want: ['deep'], n: 1, tip: `<b>サーブは、1回弾んでから打つ</b>弾む所の後ろで待ち、緑の${key('slice')}で深く返します。サーブした側も、次の球は弾んでから(ツーバウンドルール)`, no: ['', '緑の「深」のボタンです'], make: () => ({ me: [1.4, 7], foes: [[-1.4, -7]], shot: 2, from: [-1.2, 0.8, -6.6], to: [R(0.7, 2), R(4.5, 5.2)], T: 1.35, margin: 0.3 }) },
      { want: ['lob'], n: 1, near: 1, tip: `<b>相手が前にいるときは、黄色い${key('lob')}でロブ</b>頭の上を越します`, no: ['', '黄色い「高」のボタンです'], make: () => Object.assign(deep(side() * R(0.4, 1.2), 4.4), { foes: [[0, -2.6]], from: [0, 0.9, -2.4], T: 1.5 }) },
      { want: ['drive', 'speedup'], n: 2, mid: 1, tip: `<b>迷ったら、2人の間へ${key('drive')}</b>ダブルスでは真ん中が効きます。どちらが取るか迷い、角度もつけにくい球です`, no: ['スティックを倒さずに待つと、真ん中へ飛びます', '赤い「強」のボタンです'], make: () => ({ me: [side() * 0.9, 4.6], foes: [[0, -2.7]], shot: 6, from: [0, 1, -2.6], to: [side() * R(0.4, 1), 4.6], T: 1.5, margin: 0.6 }) }
    ];
    const quick = !!next && !save.taught, st = quick ? [[0, 1, `<b>黄色い丸へ走って、${key('drive')}</b>`], [3, 2, `<b>浮いた球は、前で${key('drive')}!</b>`], [2, 1, `<b>低い球は、${key('dink')}でそっと</b>`], [4, 1, `<b>サーブは、1回弾んでから${key('slice')}</b>`]].map(([i, n, tip]) => Object.assign({}, full[i], { n, tip }, i ? {} : { ch: 0.25 })) : full;
    run((function* () {
      UI.tip(quick ? `<b>${save.hand === 'L' ? '右' : '左'}の親指で、黄色い丸へ</b>` : `<b>${save.hand === 'L' ? '右' : '左'}の親指で走ろう</b>${save.hand === 'L' ? '右' : '左'}側を触って、行きたい方へ倒します。光る場所へどうぞ`); yield 0.4;
      for (const [x, z] of quick ? [[-2.2, 4.4]] : [[-0.3, 6.3], [-2.2, 4.4]]) { cur.go = { x, z }; yield () => Math.hypot(sim.a[0].x - x, sim.a[0].z - z) < 0.6; S.fx('good'); W.fx.burst('star', x, 0.4, z, 8, { color: ['#ffe14a', '#ffffff'], speed: 3 }); }
      if (!quick) { UI.tip('<b>ダブルスは、味方と横に並ぶ</b>ロープでつながっているつもりで、前へ出るときも、下がるときも一緒に。すき間が空くとロープが赤くなります'); cur.rope = true;
      for (const [x, z] of [[1.6, 2.6], [1.6, 5.8]]) { const m = sim.a[2]; m.tx = x; m.tz = z; cur.go = { x: x - 3, z }; yield () => Math.hypot(sim.a[0].x - x + 3, sim.a[0].z - z) < 0.6 && Math.hypot(m.x - x, m.z - z) < 0.5; S.fx('good'); W.fx.burst('star', x - 3, 0.4, z, 8, { color: ['#ffe14a', '#ffffff'], speed: 3 }); P[2].play('five', 0.7); yield 0.5; } }
      cur.go = null; cur.rope = false; UI.banner('いい足!', { size: 46, color: '#ffd23e', d: 1 }); P[0].play('joy', 0.8); yield 1.1;
      for (const q of st) {
        let ok = 0, miss = 0; UI.tip(q.tip); yield 1.3;
        while (ok < q.n) {
          let r = null; cur.done = e => (r = e); const sd = side(); cur.go = null; cur.goal = q.aim ? { x: sd * 2.1, z: -5 } : null; sim.want = T.BTN[q.want[0]] || q.want[0]; cur.smash = q.want[0] === 'smash'; cur.goal = q.mid ? { x: 0, z: -4.8 } : cur.goal; sim.drill(duo(q.make())); yield () => r; cur.done = null;
          const id = r.id, right = r.hit && T.BTN[id] === T.BTN[q.want[0]] && (q.want[0] !== 'smash' || id === 'smash'), good = right && r.inn && (!q.ch || r.c >= q.ch) && (!q.aim || r.land.x * sd > 0.9) && (!q.mid || Math.abs(r.land.x) < 1);
          if (good) { ok++; UI.banner(ok < q.n ? 'その調子!' : 'ばっちり!', { size: 46, color: '#ffd23e', d: 1 }); S.fx('win'); P[1].play('joy', 0.9); P[0].play('joy', 0.8); yield 1.2; }
          else { miss++; UI.tip(q.tip + `<span class="no">${r.reason === 'twobounce' ? '弾む前に打つと反則です。弾む所の後ろまで下がって待ちましょう' : r.reason === 'kitchen' ? 'キッチンの中で、弾む前に打つと反則です。1回弾ませましょう' : !r.hit ? '光る場所まで走ってから、ボタンを押しましょう。間に合わなくても、押せば飛びつきます' : right ? q.no[0] || 'おしい! もう一度' : q.no[1]}</span>`); yield 1.6; if (miss >= 6) break; }
        }
      }
      cur.goal = null; UI.tip(quick ? '<b>準備完了! 1回戦へ</b>' : '<b>これで準備完了です</b>走って、構えて、空いた所へ。試合でも床の色が打ち分けのヒントになります'); S.fx('fanfare'); P.forEach(p => p.play('joy', 2)); yield quick ? 1.6 : 3; end();
    })());
  }

  /* ---- できごと → 演出 ---- */
  const near = (x, y, z, dy) => { const p = W.project(x, y, z); return [p[0], p[1] - (dy || 46)]; };
  const TRAIL = { drive: '#ff4d6d', smash: '#ff2447', dink: '#4aa8ff', slice: '#3ddc8f', lob: '#ffd23e', pop: '#ffffff', float: '#ffffff', serve: '#ffffff' };
  function onHit(e) {
    const who = e.by, pos = new T3.Vector3(e.x, e.y, e.z), me = who === 0, smash = e.kind === 'smash', sp = e.kind === 'special'; if (!P[who]) return;
    W.trailW = 1; if (e.kind === 'feed') { const a = sim.a[who]; P[who].root.position.set(a.x, 0, a.z); P[who].hit(pos, false); S.fx('hit', { rally: 0, q: 1, snd: 'pop' }); W.trailColor = '#ffffff'; return; }
    const full = me && e.q === 3 && e.kind !== 'serve', hard = smash || sp || (e.kind === 'drive' && (full || e.pw > 0.6));
    P[who].hit(pos, e.y > 1.35, hard, smash ? '#fff3b0' : TRAIL[e.kind]); W.trailColor = TRAIL[e.kind] || '#ffffff'; W.trailW = smash ? 2 : full ? 1.7 : e.kind === 'drive' ? 1.25 : 1;
    if (sp) W.trailColor = { cannon: '#ffb36b', curve: '#ff9ec4', ice: '#a8f0ff', stop: '#9be56a', decoy: '#f6ff4d', tornado: '#c4a4ff', fire: '#ff6b2e', meteor: '#ffe14a' }[sim.ball.special] || '#fff';
    S.fx('hit', { rally: e.rally, q: me ? e.q : 1, snd: me ? cur.snd : 'pop', big: smash || sp }); if (hard) S.fx('slam');
    W.fx.add('ring', { x: e.x, y: e.y, z: e.z, size: 0.35, grow: hard ? 12 : full ? 8 : 5, life: 0.22, max: 0.22, color: me && e.kind !== 'serve' ? W.trailColor : '#ffffff', vr: 0 });
    if (me && e.kind !== 'serve') {
      cur.last = e; const [x, y] = near(e.x, 0.1, sim.a[0].z, -50), k = KEYS[e.e.input];
      const kmh = Math.round(Math.hypot(sim.ball.vx, sim.ball.vy, sim.ball.vz) * 3.6);
      if (smash) { const wide = innerWidth > innerHeight, sx = innerWidth * (wide ? (save.hand === 'L' ? 0.8 : 0.2) : 0.5), sy = wide ? innerHeight * 0.32 : Math.max(y + 60, W.project(0, 0, 4.8)[1]); UI.pop(full ? 'スマーッシュ!!' : 'スマッシュ!', sx, sy, { size: wide ? 34 : full ? 50 : 40, color: '#ffe14a', edge: '#e0264b', d: 0.8 }); UI.pop(`${kmh} km/h`, sx, sy + (full && !wide ? 46 : 36), { size: 24, color: '#fff', edge: '#e0264b', d: 0.8, r: -3 }); if (e.chance) S.fx('good'); }
      else if (e.why === 'stretched') UI.pop('とびついた!', x, y, { size: 26, color: '#a8f0ff' });
      else if (e.chance && k) { if (cur.trick !== sim.t) UI.pop(full && e.kind === 'drive' ? `ナイス判断! ${kmh}km/h` : 'ナイス判断!', x, y, { size: full ? 26 : 23, color: '#fff', edge: k.ink || k.c }); S.fx('good'); }
      else if (e.why === 'low') UI.pop('低い球を強打!', x, y, { size: 22, color: '#b9d3ff' });
      else if (full) UI.pop(e.kind === 'drive' ? `フルパワー! ${kmh}km/h` : 'フルパワー!', x, y, { size: 25, color: '#ffe14a', edge: '#e0356b' });
      else if (e.q === 1 && save.hintLv) UI.pop('ため不足', x, y, { size: 19, color: '#b9d3ff' });
      judged(e.e); if (full) { W.fx.burst(save.paddle === 'flower' ? 'petal' : 'star', e.x, e.y, e.z, 12, { color: [W.trailColor, '#ffffff', '#ffe14a'], speed: 5.5 }); buzz(18); if (Math.random() < 0.25) UI.talk('perfect'); } else if (save.paddle === 'flower') W.fx.burst('petal', e.x, e.y, e.z, 5, { color: ['#ffc2dc', '#ffffff'], speed: 2.4, g: 2, life: 1 });
      if (full && !smash && e.kind === 'drive') { hold(0.05); W.shake = 0.14; W.punch = 2.5; UI.lines(0.5); }
      if (sim.combo >= 5) UI.award('c5'); if (sim.combo >= 12) UI.award('c12'); if (e.kind === 'lob') UI.talk('lob'); if (e.kind === 'dink' && Math.random() < 0.15) UI.talk('dink');
      if (e.dive) { S.fx('slide'); if (Math.random() < 0.4) UI.talk('dive'); W.fx.burst('puff', P[0].root.position.x, 0.12, P[0].root.position.z, 12, { size: 0.32, speed: 3.4, g: 0.5, life: 0.55 }); }
    }
    if (smash) { W.shake = me && full ? 0.34 : 0.2; W.punch = me ? 6 : 3; hold(me ? (full ? 0.11 : 0.07) : 0.03); if (me) { slow(0.4, 0.24); UI.lines(full ? 0.95 : 0.6); if (full) UI.flash('#ffffff', 0.3); } buzz(me ? 36 : 20); W.fx.burst('puff', e.x, e.y, e.z, 10, { size: 0.36, speed: 6, g: 0, life: 0.3 }); P.forEach((p, i) => { if (i % 2 !== e.side) p.feel('wow', 0.8); }); W.stage.crowd.cheer = Math.max(W.stage.crowd.cheer, 0.5); }
    else if (e.kind === 'pop') { P[who].feel('wow', 0.7); }
    if (e.dive && e.side) { W.fx.burst('puff', P[who].root.position.x, 0.12, P[who].root.position.z, 9, { size: 0.3, speed: 3, g: 0.5, life: 0.5 }); UI.pop('拾われた!', ...near(e.x, e.y, e.z, 40), { size: 24, color: '#a8f0ff' }); }
    if (sim.mode !== 'lesson') { if (e.rally === 8) UI.talk('r8'); if (e.rally === 12 && sim.mode !== 'endless') { UI.banner('アツアツラリー!', { size: 32, color: '#ffe14a', edge: '#e0356b', at: 0.2, d: 1 }); UI.talk(sim.mode === 'duo' ? 'r12d' : 'r12', true); S.fx('gauge'); } if (e.rally === 20) UI.talk('r20', true); if (e.rally >= 12) UI.award('r12'); if (e.rally >= 25) UI.award('r25'); }
  }
  const WORD = { twobounce: 'ツーバウンド違反!', net: 'ネット!', out: 'アウト!', kitchen: 'キッチン違反!', winner: '決まった!' };
  function onPoint(e) {
    lastEnd = e; UI.tip(''); if (e.winner === 0 && (e.shots || []).some(r => !r.i && r.why === 'stretched')) UI.award('dive');
    if (sim.mode === 'duo') return onPointDuo(e);
    const w = e.winner, l = 1 - w, mine = w === 0, b = sim.ball, sp = b.special && b.hitter === w, smash = b.kind === 'smash' && b.hitter === w;
    const t = WORD[e.reason]; UI.banner(mine || e.reason !== 'winner' ? t : '抜かれた!', { color: mine ? '#ffe14a' : '#b9d3ff', edge: mine ? '#e0356b' : '#2b3f7a', size: 58 });
    if (e.reason !== 'winner') S.fx('whistle');
    P[l].play('sad', 1.6); P[l].feel('sad', 1.9); P[w].play(smash || sp ? 'spin' : 'joy', smash || sp ? 0.75 : 1.4); P[w].feel('happy', 1.9);
    S.fx(mine ? 'win' : 'lose'); S.fx('cheer', { n: clamp(e.rally / 9, 0.5, 2.2) }); W.stage.crowd.cheer = clamp(0.5 + e.rally / 14, 0, 1.4); W.stage.kame.squash(5);
    UI.talk(sp && mine ? 'smash' : { net: 'net', out: 'out', kitchen: mine ? 'kitchen' : 'kitchenMe', twobounce: 'twobounce', winner: mine ? (smash ? 'smash' : 'winner') : 'lost' }[e.reason], true);
    if (mine && sp) UI.award('sp'); if (!mine && e.reason === 'kitchen') UI.award('kitchen');
    save.tot.rally = Math.max(save.tot.rally, e.rally);
    const show = e.reason === 'winner' && (smash || sp); if (show) { slow(0.3, 0.5); const q = P[l].root.position; run((function* () { yield 0.12; if (!sim) return; foc = { x: q.x, y: 0.8, z: q.z, d: l === 0 ? 6 : 6.6, h: 1.7, a: l === 0 ? 0.3 : -0.25, ly: 0.05 }; W.mode = 'focus'; })()); }
    else if (sim.mode === 'match') { const why = C.solo(e, cur.lastWhy, sim.foot); cur.lastWhy = why ? why.id : ''; if (why) UI.kame(why.text); }
    if (sim.over()) return;
    run((function* () {
      yield show ? 1.75 : cur.lastWhy ? 2.1 : 1.45; if (!sim) return; W.mode = 'play'; foc = null; yield 0.12; UI.clearFx(); sim.startRally();
      const mp = sim.matchPoint(); if (mp >= 0) { if (mp === 1) cur.mpFoe = true; UI.talk('match', true); UI.pop('マッチポイント!', innerWidth / 2, innerHeight * 0.3, { size: 36, color: mp ? '#b9d3ff' : '#ffe14a', d: 1.3 }); S.fast = 1.07; P.forEach(p => (p.base = 'focus')); }
      else { S.fast = 1; P.forEach(p => (p.base = 'normal')); if (sim.mode === 'match' && sim.score[0] === sim.score[1] && sim.score[0] >= sim.target - 1) UI.talk('deuce', true); else if (Math.random() < 0.3) UI.talk('serve'); }
    })());
  }
  /* 1打の判断を記録し、ヒントの量を調節する(正解が続くと減る) */
  function judged(r) {
    if (!r || !sim || (sim.mode !== 'duo' && sim.mode !== 'match')) return; const [x, y] = near(r.x, r.y + 1.0, r.z, 56);
    if (save.tot.games > 2 && r.inn && r.id !== 'serve' && r.arr !== undefined && save.hintLv && r.n > 2 && r.id !== 'smash' && r.id !== 'lob' && r.id !== 'special') { const line = sim.a[0].z < 3.1, t = line && r.arr <= 0.75 ? ['▼ 低く届く。線で待つ', '#8ff0c4'] : sim.goal && sim.goal.press ? ['▼ 相手が苦しい。前へ!', '#8ff0c4'] : r.arr <= 0.75 ? ['▼ 低く届く。前へ!', '#8ff0c4'] : r.arr <= 1 ? ['ネットの高さ。途中で止まる', '#ffe98a'] : ['▲ 高く届く。止まって守る', '#ffb0b8']; if ((SOFT.includes(r.id) || r.arr > 1 || t[1] === '#8ff0c4') && cur.trick !== sim.t && (cur.say = (cur.say || 0) + 1) % 3 === 1) UI.pop(t[0], x, y - 26, { size: 18, color: t[1], d: 1.3, r: 0 }); }
    if (cur.kind === 'drill') return; const j = C.judge(r); if (!j) return; const lv = hintLv();
    const day = C.today(), m = save.skill[j[0]]; save.skill[j[0]] = C.observe(m, j[1], { w: C.HINT_W[lv], g: 0.33, gap: m && m.day ? day - m.day : 0, match: lv < 2 }); save.skill[j[0]].day = day;
    const f0 = save.fade.lv; save.fade = C.fade(save.fade, j[1]); if (save.hintLv === 3 && f0 > save.fade.lv) cur.fade = save.fade.lv ? 'ヒントを1つ減らします' : 'ヒントなしで挑戦'; // 次のサーブ前に知らせる
  }
  const hintLv = () => (sim && sim.hintLv !== undefined ? sim.hintLv : save.hintLv === 3 ? (sim && (sim.mode === 'duo' || sim.mode === 'match') ? save.fade.lv : 2) : save.hintLv); // 2=ゾーンの色とボタンの光 1=ゾーンの色だけ 0=しるしだけ
  /* 相手がもう触れない球が弾んだ瞬間: ここで決まり。得点の処理(2回目に弾む)を待たずに祝う */
  function passed(e) {
    const b = sim.ball, big = b.kind === 'smash' || b.kind === 'special', near2 = [1, 3].sort((p, q) => Math.hypot(sim.a[p].x - e.x, sim.a[p].z - e.z) - Math.hypot(sim.a[q].x - e.x, sim.a[q].z - e.z));
    UI.banner('決まった!', { color: '#ffe14a', edge: '#e0356b', size: big ? 60 : 50, d: 1.1 }); S.fx('cheer', { n: big ? 2.2 : 1.2 }); W.stage.crowd.cheer = 1.2;
    P[near2[0]].feel('wow', 1); P[near2[1]].feel('wow', 1); if (big) { slow(0.35, 0.4); W.punch = 5; W.shake = Math.max(W.shake, 0.3); S.fx('slam'); buzz([24, 30, 40]); P[near2[0]].play('flop', 1.5); W.fx.burst('puff', e.x, 0.1, e.z, 14, { size: 0.4, speed: 5, g: 1, life: 0.45 }); W.fx.burst('star', e.x, 0.3, e.z, 14, { color: ['#ffe14a', '#ffffff', '#ff5d73'], speed: 6 }); }
  }
  function onPointDuo(e) {
    const w = e.winner, mine = w === 0, smash = e.last && e.last.id === 'smash' && e.last.side === w, sp = mine && e.last && e.last.id === 'special' && !e.last.side; if (sp) UI.award('sp'); if (!mine && e.reason === 'kitchen') UI.award('kitchen');
    const show = mine && e.reason === 'winner' && (smash || sp) && !sim.over() && !M.calm; if (show) UI.clearFx();
    if (!cur.passed || !mine) UI.banner(e.mid && !mine ? '真ん中を抜かれた!' : mine || e.reason !== 'winner' ? WORD[e.reason] : '抜かれた!', { color: mine ? '#ffe14a' : '#b9d3ff', edge: mine ? '#e0356b' : '#2b3f7a', size: 52 });
    UI.pop(e.res.point >= 0 ? (mine ? 'こちらに1点!' : '相手に1点') + (e.res.sideout ? (mine ? ' サーブもこちらへ' : ' サーブは相手へ') : '') : e.res.second ? (w ? (sim.sc.srv === 0 ? '次はあなたがサーブ(2人目)' : '次は味方がサーブ(2人目)') : '相手は2人目のサーバーに') : mine ? 'サイドアウト! こちらのサーブに' : 'サイドアウト。相手のサーブに', innerWidth / 2, innerHeight * (show ? 0.3 : 0.51), { size: show ? 26 : 21, r: 0, d: 1.7, color: '#ffffff' }); const done = cur.passed; cur.passed = false;
    if (e.reason !== 'winner') S.fx('whistle'); S.fx(mine ? 'win' : 'lose'); S.fx('cheer', { n: clamp(e.rally / 9, 0.5, 2.2) }); W.stage.crowd.cheer = clamp(0.5 + e.rally / 14, 0, 1.4); W.stage.kame.squash(5);
    P.forEach((p, i) => { if (i % 2 === w) { p.play(i % 2 ? (smash ? 'spin' : 'joy') : 'five', i % 2 ? 1.2 : 0.95); p.feel('happy', 1.8); } else { p.play('sad', 1.1); p.feel(i % 2 ? 'sad' : 'normal', 1.2); } });
    if (show) { const a = sim.a[0], m = sim.a[2], q = P[0], r = P[2]; m.x = a.x + (m.x > a.x ? 1.25 : -1.25); m.z = a.z; m.tx = m.x; m.tz = m.z; a.hand = a.x < m.x ? -1 : 1; m.hand = -a.hand; m.vx = m.vz = a.vx = a.vz = 0; q.play('five', 1.4); r.play('five', 1.4); q.feel('happy', 2); r.feel('happy', 2); foc = { x: (a.x + m.x) / 2, y: 0.9, z: a.z, d: 7.2, h: 1.1, ly: -0.1, a: Math.PI - 0.22, snap: true }; W.mode = 'focus'; run((function* () { yield 0.02; foc && (foc.d = 6.3); yield 0.28; if (!sim) return; S.fx('good'); W.fx.burst('star', (a.x + m.x) / 2, 1.7, a.z, 12, { color: ['#ffe14a', '#ffffff'], speed: 4 }); })()); }
    save.tot.rally = Math.max(save.tot.rally, e.rally); if (e.rally >= 12) UI.award('r12'); if (e.rally >= 25) UI.award('r25'); if (e.left) { save.tot.leave = (save.tot.leave || 0) + 1; if (save.tot.leave >= 10) UI.award('leave10'); }
    const why = C.explain(e, sim.foot, cur.lastWhy, !sim.auto); cur.lastWhy = why ? why.id : '';
    if (why) UI.kame(why.text); else UI.talk({ net: 'net', out: 'out', kitchen: 'kitchenMe', twobounce: 'twobounce', winner: mine ? (smash || sp ? 'smash' : 'winner') : 'lost' }[e.reason], true);
    if (sim.over()) return;
    run((function* () {
      const t0 = show ? 1.5 : why ? 2.2 : done ? 1.2 : 1.5; let tt = 0; yield 0.5; while (tt < t0 - 0.5 && !(cur && cur.skip)) { tt += 1 / 30; yield 1 / 30; } if (!sim) return; cur.skip = false; if (show) { foc = null; W.mode = 'snap'; } UI.clearFx(); sim.startRally(); const mp = sim.matchPoint(), sc = sim.score;
      if (mp < 0 && cur.cup !== undefined && !cur.chat && Math.max(sc[0], sc[1]) >= sim.target / 2 && sc[0] !== sc[1] && cur.foes[1] === D.CUP[cur.cup].w) { cur.chat = 1; UI.say(...D.CHAT[cur.cup][sc[0] > sc[1] ? 0 : 1]); }
      if (mp >= 0) { if (mp === 1) cur.mpFoe = true; if (!cur.mpT) UI.talk('match', true); cur.mpT = 1; UI.pop('マッチポイント!', innerWidth / 2, innerHeight * 0.3, { size: 34, color: mp ? '#b9d3ff' : '#ffe14a', d: 1.3 }); } S.fast = mp >= 0 ? 1.05 : 1;
    })());
  }
  const EV = {
    ready(e) {
      S.fx('tick'); if (sim.mode === 'lesson') return; cur.passed = false; if (cur.fade) { UI.pop(cur.fade, innerWidth / 2, innerHeight * 0.62, { size: 20, r: 0, d: 1.4 }); cur.fade = ''; } const mine = e.by === 0; if (sim.mode === 'duo') UI.call(e.call, mine ? 'あなたのサーブ' : e.by === 2 ? '味方のサーブ' : e.recv === 0 ? 'リターンはあなた' : 'リターンは味方', cur.cup !== undefined && sim.sc.rally);
      UI.tip(mine && save.served < 4 ? '<b>あなたのサーブ</b>スティックでねらい、ボタンを押して、離すと打ちます。長く押すほど深く速く' : '');
    },
    hit(e) { if (e.kind === 'serve') { UI.tip(''); UI.call(''); if (e.by === 0 && save.served < 4) { save.served++; store(); } } if (e.kind === 'special' && freeze > 0) { const f = onThaw; onThaw = () => { f && f(); onHit(e); }; } else onHit(e); },
    arm() { S.fx('tick'); }, plant() { S.fx('plant'); const a = sim.a[0]; W.fx.burst('puff', a.x, 0.08, a.z, 5, { size: 0.2, speed: 2, g: 0.6, life: 0.3 }); }, cancel() { S.fx('back'); },
    take() { UI.pop('おねがい!', ...near(sim.a[2].x, 1.3, sim.a[2].z, 8), { size: 22, r: 0, d: 0.8, color: '#ffe98a' }); },
    poach(e) { P[e.i].feel('star', 0.6); S.fx('skid'); if (cur.kind !== 'drill') UI.pop('出た!', ...near(sim.a[e.i].x, 1.5, sim.a[e.i].z, 0), { size: 20, r: 0, d: 0.6, color: '#ffd3a0', edge: '#8a3b12' }); },
    behind(e) { UI.pop('逆をついた!', ...near(sim.a[0].x, 0.1, sim.a[0].z, -84), { size: 26, color: '#ffe14a', edge: '#0f8a52', d: 1 }); S.fx('good'); P[e.i].feel('wow', 0.9); },
    lunge() { S.fx('whiff'); }, skid(e) { S.fx('skid'); W.fx.burst('puff', e.x, 0.08, e.z, 5, { size: 0.24, speed: 2, g: 0.6, life: 0.4 }); },
    knock(e) { P[e.i] && P[e.i].feel('hit', 0.6); W.fx.burst('puff', e.x, 0.1, e.z, 8, { size: 0.28, speed: 3, g: 0.6, life: 0.45 }); if (e.i % 2 && Math.random() < 0.3) UI.talk('knock'); },
    special(e) { const c = e.side ? cur.ids[1] : save.char; UI.cut(e.side, c); S.fx('charge'); UI.talk('special', true); P[e.side].play('charge', 0.8); P[e.side].feel('star', 1.6); P[1 - e.side].feel('wow', 1.4); hold(0.8, () => { S.fx('special'); UI.flash(D.CHARS[c].color, 0.55); W.shake = 0.35; W.punch = 6; buzz([20, 30, 60]); W.fx.burst('star', sim.ball.x, sim.ball.y, sim.ball.z, 22, { color: ['#ffe14a', '#ffffff', D.CHARS[c].color], speed: 8, size: 0.42 }); }); },
    bounce(e) { const sp = sim.ball.special, m = sp === 'meteor' && e.n === 1; W.bounceFx(e.x, e.z, m, e.n === 1 && !e.inn ? '#ff8f8f' : '#ffffff'); S.fx('bounce', { v: e.dead ? 0.5 : 1 }); if (m) { S.fx('boom'); W.shake = 0.6; buzz(60); } if (e.n === 1 && e.inn && e.z < 0 && sim.mode === 'duo' && sim.ball.hitter === 0 && !sim.own[1] && sim.rally > 2 && !cur.passed) { cur.passed = true; passed(e); } },
    net() { S.fx('net'); W.netHit = 1; }, netin(e) { S.fx('net'); W.netHit = 0.6; UI.pop('ネットイン!', ...near(sim.ball.x, 1.2, 0), { size: 30, color: '#a8f0ff' }); },
    mine(e) { const p = P[e.i]; if (sim.mode !== 'duo' || e.side || sim.rally < 2 || (!e.mid && e.i)) return; if (e.mid) { const [x, y] = near(sim.a[e.i].x, 2.5 * p.scale / 1.28, sim.a[e.i].z, 0); UI.pop(e.i ? 'まかせて!' : 'おねがい!', e.i ? x : near(sim.a[2].x, 2.4, sim.a[2].z, 0)[0], y, { size: 22, r: 0, d: 0.8, color: e.i ? '#a8f0ff' : '#ffe98a' }); } },
    read(e) { // 相手の読み
      const a = sim.a[0]; if (e.v < 0) { cur.trick = sim.t; UI.pop('うらをかいた!', ...near(a.x, 0.1, a.z, -50), { size: 26, color: '#ffe14a', edge: '#0f8a52', d: 1 }); S.fx('good'); [1, 3].forEach(i => P[i] && P[i].feel('wow', 0.9)); return; }
      const by = P[1] && P[3] ? (Math.random() < 0.5 ? 1 : 3) : 1; UI.pop('読まれた!', ...near(sim.a[by].x, 1.5, sim.a[by].z, 0), { size: 24, r: 0, color: '#b9d3ff', edge: '#2b3f7a', d: 1 }); P[by].feel('star', 0.8);
      if (!cur.readTip) { cur.readTip = 1; UI.kame('同じ球が3回つづくと、読まれます。高さか方向を変えよう'); }
    },
    leave(e) { UI.pop('アウト!', ...near(sim.a[e.i].x, 2.3, sim.a[e.i].z, 0), { size: 22, r: 0, d: 0.7 }); },
    foot(f) { if (f.split && f.n >= 2) { P[0].play('split', 0.4); if ((cur.spl = (cur.spl || 0) + 1) <= 2 && save.tot.games > 1) UI.pop('ぴたっ', ...near(f.x, 0.2, f.z, -20), { size: 19, r: 0, d: 0.7, color: '#8ff0c4' }); W.fx.add('ring', { x: f.x, y: 0.05, z: f.z, size: 0.3, grow: 4, life: 0.3, max: 0.3, flat: true, vr: 0, color: '#8ff0c4' }); } },
    foul(e) { P[0].hit(new T3.Vector3(e.x, e.y, e.z), e.y > 1.35); S.fx('hit', { rally: 0, q: 1, snd: cur.snd }); W.fx.add('ring', { x: e.x, y: e.y, z: e.z, size: 0.35, grow: 6, life: 0.25, max: 0.25, color: '#ff4f63', vr: 0 }); P[0].feel('wow', 1.2); buzz(30); },
    let(e) { // ツーバウンド違反のはじめの3回: 注意だけで、同じ点からやり直す
      save.two++; store(); S.fx('whistle'); UI.call(''); UI.banner('弾んでから!', { size: 54, color: '#ffe14a', edge: '#e0356b', d: 2, at: innerWidth > innerHeight ? 0.72 : 0.42 }); W.stage.kame.squash(5);
      UI.tip(`<b>ツーバウンドルール</b>サーブとリターンは、1回弾んでから打ちます。弾む所の後ろで待ちましょう。今は注意だけで、やり直します${e.left ? `(注意はあと${e.left}回)` : '。次からは相手の得点です'}`);
      run((function* () { yield 3.6; if (!sim) return; UI.tip(''); UI.clearFx(); sim.startRally(); })());
    },
    drill(e) { if (cur && cur.done) cur.done(e); else if (M.dojo) M.dojo.result(e); },
    slow(e) { if (e.id === 'ice') { const b = sim.ball; W.iceSpot.visible = true; W.iceSpot.position.set(b.x, 0.028, b.z); W.iceT = 3; S.fx('ice'); W.fx.burst('star', b.x, 0.2, b.z, 14, { color: '#c8f4ff', speed: 4 }); UI.pop('つるっ!', ...near(b.x, 0.5, b.z), { size: 38, color: '#c8f4ff' }); } },
    stop() { S.fx('stop'); UI.pop('ピタッ', ...near(sim.ball.x, sim.ball.y, sim.ball.z), { size: 42, color: '#b8f58a' }); }, unstop() { S.fx('whiff'); W.shake = 0.12; }, reveal() { W.fx.burst('puff', sim.ball.x, 0.4, sim.ball.z, 10, { size: 0.3, speed: 3, g: 0, life: 0.35 }); },
    gauge(e) { if (e.side === 0) { S.fx('gauge'); UI.pop('ひっさつ OK!', innerWidth * (save.hand === 'L' ? 0.3 : 0.7), innerHeight - 300, { size: 24, color: '#ffe14a', d: 1.2 }); } },
    score() {}, bowl(e) { S.fx('unlock'); UI.pop('+5', ...near(e.x, 0.6, e.z), { size: 44, color: '#ffe14a', edge: '#e0356b' }); W.fx.burst('star', e.x, 0.3, e.z, 16, { color: ['#ffe14a', '#ff8fb0'], speed: 5 }); UI.talk('bowl'); },
    point: onPoint, over(e) { run(sim.mode === 'duo' ? finishDuo(e.winner) : finish(e.winner)); }
  };

  /* ---- 試合のあと ---- */
  function* finish(winner) {
    yield 1.5; if (!sim) return; const s = sim, c = cur; UI.tip(''); 
    save.tot.perfect += s.stats.perfect; smashes(s);
    if (c.kind === 'endless') {
      const best = s.points > save.best, star = Math.max(3, Math.round(s.points * 0.6)); if (best) save.best = s.points; save.star += star; if (s.points >= 50) UI.award('e50'); if (s.points >= 150) UI.award('e150'); store();
      stand(0, best); S.fx(best ? 'fanfare' : 'defeat'); const pt = s.points;
      const rank = pt < 15 ? 'たまごクラス' : pt < 40 ? 'ひよこクラス' : pt < 80 ? 'もふもふクラス' : pt < 150 ? 'ふわふわ名人' : pt < 300 ? 'もふもふ仙人' : '空とぶ毛玉';
      UI.show('result', { title: best ? '新記録!' : '終了', win: best, line: `${pt}点 「${rank}」`, stats: [['最長ラリー', s.stats.maxRally], ['フルパワー', s.stats.perfect], ['ベスト', save.best]], star, next: ['もう一度', 'endless'] }); return;
    }
    const m = D.LADDER[c.i], pg = save.solo, win = winner === 0; let star = win ? m.prize : Math.round(m.prize * 0.2) + s.score[0] * 2, join = null, note = '', next = ['もう一度', 'match', 's' + c.i], line, last = false;
    if (win) {
      save.tot.win++; UI.award('first'); if (s.score[1] === 0) UI.award('zero'); if (c.mpFoe) UI.award('come'); line = m.win;
      ({ join, last } = advance(pg, c.i, m.foe));
      next = last ? ['次へ', 'ending'] : ['次の試合へ', 'vs', 's' + Math.min(c.i + 1, 6)];
    } else { line = m.lose; if (c.i === pg.step) { pg.lost++; note = D.STYLE[m.foe].lose + (pg.lost > 1 ? '。次は相手が少し控えめです' : ''); } }
    save.star += star; store(); stand(win ? 0 : 1, true, join); S.play('menu'); S.fx(win ? 'fanfare' : 'defeat');
    UI.show('result', { title: win ? '勝ち!' : 'ナイスゲーム!', win, line, stats: [['スコア', `${s.score[0]}-${s.score[1]}`], ['最長ラリー', s.stats.maxRally], ['ナイス判断', s.stats.chance], ['フルパワー', s.stats.perfect], ['とびつき', s.stats.dive], ['走った距離', `${Math.round(s.stats.run)}m`]], star, join, note, next });
  }
  /* 大会で勝ったあと: 次へ進み、仲間が増える */
  function advance(pg, i, foe) {
    let join = null, last = false; if (i !== pg.step) return { join, last }; pg.step++; pg.lost = 0; if (!save.chars.includes(foe)) { save.chars.push(foe); join = foe; }
    if (pg.step >= 7) { last = true; UI.award('king'); if (pg.lap) UI.award('all'); pg.lap++; pg.step = 0; } return { join, last };
  }
  let rematch = null;
  function* finishDuo(winner) {
    yield 2.2; if (!sim) return; const s = sim, c = cur, win = winner === 0, man = !s.auto, base = c.cup !== undefined ? D.CUP[c.cup].prize : D.LV[c.lv].prize; UI.tip(''); 
    let star = Math.round(win ? base : base * 0.35) + s.score[0]; save.tot.perfect += s.stats.perfect; smashes(s); if (win) { save.tot.win++; UI.award('first'); if (s.score[1] === 0 && s.score[0] >= 11) UI.award('golden'); if (c.mpFoe) UI.award('come'); }
    if (s.stats.kitchen) save.tot.clean = 0; else if (!c.daily) { save.tot.clean = (save.tot.clean || 0) + 1; if (save.tot.clean >= 10) UI.award('clean10'); }
    const rep = C.report(s, save.last[c.lv], man); if (!rep.few) save.last[c.lv] = Object.assign({}, save.last[c.lv], rep.now); rematch = { foes: c.foes, stage: c.stage };
    if (rep.fix && !c.daily) { const d = M.drills.SHOTS.find(q => q.id === rep.fix.drill); if (d) save.advice = Object.assign({}, save.advice, { sk: d.sk }); }
    const T0 = win ? '勝ち!' : 'ナイスゲーム!', score = `${s.score[0]}-${s.score[1]}`;
    if (c.daily) { const day = M.dojo.dailyDone(c.daily); star = Math.round(star / 2); save.star += star; store(); standDuo(win, c); UI.show('card', Object.assign({ win, score, gain: star + day.star }, day)); S.play('menu'); S.fx('fanfare'); return; }
    let cup = null; if (c.cup !== undefined) {
      const m = D.CUP[c.cup]; cup = { line: win ? m.win : m.lose2, tip: m.lose, join: null, note: '', next: ['もう一度', 'match', c.cup] };
      const h0 = D.heart(save.bond[c.mate]); save.bond[c.mate] = (save.bond[c.mate] || 0) + (win ? 2 : 1); const h1 = D.heart(save.bond[c.mate]); cup.bond = { id: c.mate, h: h1, up: h1 > h0, t: h1 ? D.BOND[c.mate][h1 - 1] : '' };
      if (win) { const md = D.MEDAL(c.cup, s, save.lap), was = save.medal[c.cup] || 0; save.medal[c.cup] = was | md; cup.medal = { now: was | md, got: md & ~was, task: D.TASK[c.cup][0] }; star += 20 * [2, 4].filter(b => md & ~was & b).length; }
      if (win) { const r = advance(save, c.cup, m.foe); cup.join = r.join; cup.next = r.last ? ['次へ', 'ending'] : ['次の試合へ', 'vs', Math.min(c.cup + 1, 6)]; }
      else if (c.cup === save.step && ++save.lost > 1) cup.note = '次は相手が少し控えめになります';
    }
    save.star += star; store(); standDuo(win, c); S.play('menu'); S.fx(win ? 'fanfare' : 'defeat');
    UI.show('review', { win, title: T0, score, star, rep, lv: c.lv, cup });
  }
  function standDuo(win, c) {
    acts = []; UI.quiet(false); $('cut').hidden = true; UI.hud(null); UI.clearFx(); P.forEach(drop); P = []; sim = null; marks(false); W.setWide(false); W.net.visible = false; freeze = 0; slowT = 0; W.heat = S.heat = 0; S.fast = 1;
    const me = put(save.char, { x: -0.85, z: 1.4, face: 0.18 }, { paddle: save.paddle, big: save.char === 'hiyo' ? 1.15 : 1 }), pt = put(c.mate, { x: 0.85, z: 1.4, face: -0.18, hand: -1 }, { paddle: 'std', big: c.mate === 'hiyo' ? 1.15 : 1 }); [me, pt].forEach(a => { a.ch.feel('happy', 999); a.ch.play(win ? 'joy' : 'wave'); });
    foc = { x: 0, y: 1.2, z: 1.2, d: 11.8, h: 1.6, ly: -2.6 * Math.max(1, 0.62 / W.aspect) / 1.35, a: 0, snap: true }; W.mode = 'focus'; W.stage.crowd.cheer = 1.2;
    run((function* () { for (;;) { if (win) W.fx.burst('star', 0, 2, 1.4, 5, { color: ['#ff8fb0', '#ffe14a', '#ffffff'], speed: 3, up: 2, g: 3, life: 1.3, size: 0.34 }); yield 0.8; } })());
  }
  function party(ok) { // 道場の終わり: 自分とカメ審判
    W.net.visible = false; const me = put(save.char, { x: -0.95, z: 1.4, face: 0.2 }, { paddle: save.paddle, big: save.char === 'hiyo' ? 1.1 : 1 }), k = put('kame', { x: 1.0, z: 1.2, face: -0.2 }); me.ch.feel('happy', 999); k.ch.feel('happy', 999); me.ch.play(ok ? 'joy' : 'wave'); k.ch.play('wave');
    foc = { x: 0, y: 1.2, z: 1.2, d: 11.4, h: 1.6, ly: -2.5 * Math.max(1, 0.62 / W.aspect) / 1.35, a: 0, snap: true }; W.mode = 'focus'; UI.hud(null); UI.drill(null); UI.clearFx();
  }
  function stand(w, cheer, join) { // 結果画面のポーズ
    const [a, b] = [save.char, cur.foe]; acts = []; UI.quiet(false); $('cut').hidden = true; UI.hud(null); UI.clearFx(); P.forEach(drop); P = []; sim = null; marks(false); W.bowl.visible = false; W.net.visible = false; freeze = 0; slowT = 0; W.heat = 0; S.heat = 0; S.fast = 1;
    const G = b === 'hiyo' ? 1.5 : 1, me = put(a, { x: -0.95 * G, z: 1.4, face: 0.25 }, { paddle: save.paddle }), fo = put(b, { x: 0.95 * G, z: 1.1, face: -0.25 }, { paddle: 'std', big: big(b) }), A = [me, fo][w], B = [me, fo][1 - w];
    A.ch.play(cheer ? 'joy' : 'wave'); A.ch.feel('happy', 999); if (join) { B.ch.play('joy'); B.ch.feel('happy', 999); } else { B.ch.play('sad'); B.ch.feel('sad', 999); }
    foc = { x: 0, y: 1.2, z: 1.2, d: 11.8 * G, h: 1.6, ly: -2.6 * G * Math.max(1, 0.62 / W.aspect) / 1.35, a: 0, snap: true }; W.mode = 'focus'; W.stage.crowd.cheer = 1.2;
    run((function* () { for (;;) { W.fx.burst(join || w === 0 ? 'heart' : 'star', 0, 2, 1.4, 5, { color: ['#ff8fb0', '#ffe14a', '#ffffff'], speed: 3, up: 2, g: 3, life: 1.3, size: 0.34 }); W.stage.crowd.cheer = Math.max(W.stage.crowd.cheer, 0.5); yield 0.7; } })());
  }
  function ending() {
    clearScene(); W.setStage('sky'); W.net.visible = false; S.play('end');
    const k = put('hiyo', { x: 0, z: 0, face: 0 }, { big: 2.1 }); k.ch.feel('blink', 9999); if (save.char !== 'hiyo') k.ch.crown.visible = false;
    const h = put(save.char, { x: 0, z: 0, y: 3.02, face: 0.1 }); h.ch.feel('blink', 9999);
    Object.keys(D.CHARS).filter(q => q !== 'hiyo' && q !== save.char).forEach((q, i) => { const s = [[-2.2, 1.2], [2.2, 1.2], [-1.05, 2.2], [1.05, 2.3], [-3.2, 0], [3.2, 0], [0, 2.9]][i]; put(q, { x: s[0], z: s[1], face: -s[0] * 0.1 }).ch.feel('blink', 9999); });
    foc = { x: 0, y: 1.8, z: 0.8, d: 12, h: 2.6, ly: -0.9, a: 0.4, snap: true }; W.mode = 'focus';
    run((function* () { yield 0.1; foc.a = 0; for (;;) { const a = actors[(Math.random() * actors.length) | 0]; const [x, y] = W.project(a.st.x + 0.5, (a.st.y || 0) + 2 * a.ch.scale / 1.28, a.st.z); UI.pop('すぴー', x, y, { size: 24, color: '#ffffff', edge: '#8a7bd0', d: 1.8 }); W.fx.burst('heart', 0, 3, 1, 2, { color: '#ff8fb0', speed: 1.5, up: 1.5, g: 0.5, life: 2 }); yield 1.1; } })());
    UI.show('end');
  }

  /* ---- 床のしるし(打点ゾーン・ねらい・戻る場所) ---- */
  const ghost = v => { if (!W.spot) { W.spot = GD.spot(); W.spot.scale.setScalar(0.85); W.scene.add(W.spot); W.line = new GD.Path(W.scene, 30); } W.spot.visible = !!v; };
  let lineOn = false; const line = (pts, c) => { if (!pts && !lineOn) return; lineOn = !!pts; W.line && W.line.set(pts || [], c); };
  function marks(v) { if (v) return; if (W.me) W.me.visible = false; for (const k of ['land', 'zone', 'aura', 'auraBg', 'aim', 'nvz']) W[k].visible = false; ghost(false); line(null); }
  const NAMES = { drive: 'ドライブ', dink: 'ドロップ', slice: 'スライス', lob: 'ロブ' };
  /* この球に合うボタン。zone=打点 */
  function advise(z, out) {
    if (sim.want) return sim.want; if (out && (z.vol || sim.rally <= 2)) return 'out'; const c = Object.assign(sim.ctx(sim.a[0]), { x: z.x, y: z.y, z: z.z, v: z.v || 0, vol: z.vol, margin: Math.max(z.margin, 0) }); return T.BTN[T.light(c).best[0]] || 'drive';
  }
  const setZone = k => { const m = W.zone.material, t = W.zoneT[k]; if (m.map !== t) { m.map = t; m.needsUpdate = true; } };
  function guides(dt) {
    { const a0 = sim.a[0]; if (!W.me) W.me = W.makeMe(); W.me.visible = true; W.me.position.set(a0.x, 0.032, a0.z + 0.04); }
    W.bowl.visible = !!sim.bowl; if (sim.bowl) { W.bowl.position.set(sim.bowl.x, 0.03, sim.bowl.z); W.bowl.rotation.z += dt * 0.6; }
    if (cur.goal) { W.bowl.visible = true; W.bowl.position.set(cur.goal.x, 0.03, cur.goal.z); }
    if (W.iceT > 0 && (W.iceT -= dt) <= 0) W.iceSpot.visible = false;
    const a = sim.a[0], b = sim.ball, rally = sim.state === 'rally', live = rally && b.hitter === 1, Z = sim.planted ? a.plan : sim.zone, L = sim.land, own = !sim.own[0] || sim.own[0] === a, out = live && L && !sim.inCourt(L.x, L.z) && b.bounces === 0, lv = hintLv(), arm = sim.arm && sim.arm.kind;
    W.land.visible = !!(rally && L && b.bounces === 0); if (W.land.visible) { W.land.position.set(L.x, 0.034, L.z); W.land.scale.setScalar(0.8 + Math.sin(sim.t * 14) * 0.1); W.land.material.color.set(b.hitter ? '#ffffff' : '#ffe14a'); W.land.material.opacity = b.hitter ? 0.9 : 0.55; }
    /* ツーバウンドルールの合図: 弾む所を大きく見せ、前に出すぎたら呼びかける */
    if (live && sim.rally <= 2 && b.bounces === 0 && L && !out && own && (sim.rally > 1 || sim.rv === 0)) {
      W.land.material.color.set('#ffe14a'); W.land.scale.multiplyScalar(1.7);
      if (guides.two !== sim.rally && lv > 0 && sim.mode !== 'lesson') { guides.two = sim.rally; UI.pop('弾んでから', ...near(L.x, 0.1, L.z, -26), { size: 20, r: 0, d: 1.1, color: '#ffe14a' }); }
      if (sim.tooFar && guides.far !== sim.rally) { guides.far = sim.rally; UI.pop('下がって! 弾むまで待つ', ...near(a.x, 1.6, a.z, 30), { size: 24, r: 0, d: 1.1, color: '#fff', edge: '#e0264b' }); S.fx('tick'); buzz(20); }
    } else if (!rally) guides.two = guides.far = 0;
    /* 打点ゾーン: ここに立つと、いちばんよい所で打てる */
    let good = null; const show = cur.go || (live && Z && (own || sim.planted)); W.zone.visible = !!show;
    if (cur.go) { setZone('go'); W.zone.position.set(cur.go.x, 0.04, cur.go.z); W.zone.scale.setScalar(1 + Math.sin(W.t * 7) * 0.08); }
    else if (show) {
      if (!sim.planted || !guides.k) { if (guides.z !== Z) { guides.z = Z; guides.k = advise(Z, out); } } good = guides.k; const q = W.zone.position, far = Math.hypot(q.x - Z.bx, q.z - Z.bz) > 2.5 || guides.n !== sim.rally, k = far ? 1 : 1 - Math.pow(0.0004, dt); guides.n = sim.rally;
      q.x += (Z.bx - q.x) * k; q.z += (Z.bz - q.z) * k; setZone(lv ? good : 'none'); W.zone.scale.setScalar(sim.planted ? 0.86 : 1 + Math.sin(W.t * 9) * 0.05); W.zone.material.opacity = sim.planted ? 0.6 : 0.92;
      if (sim.planted || Z.high) good = good === 'out' ? null : good; if (good === 'out') good = null;
    } else guides.z = guides.k = null;
    /* ため */
    const c = sim.ch, on = (sim.planted || sim.toss >= 0) && c > 0.02; W.aura.visible = W.auraBg.visible = on;
    if (on) { const col = arm && KEYS[arm] ? KEYS[arm].c : '#ffe14a', g = W.aura.geometry; for (const m of [W.aura, W.auraBg]) { m.position.x = a.x; m.position.z = a.z; m.scale.setScalar(c >= 1 ? 1.08 + Math.sin(W.t * 40) * 0.05 : 1); } g.setDrawRange(0, Math.max(1, Math.round(c * 40)) * 6); W.aura.material.color.set('#ffffff'); W.auraBg.material.color.set(col); W.auraBg.material.opacity = 0.35 + 0.4 * c;
      if (Math.random() < dt * (6 + 26 * c)) { const r = Math.random() * 6.28; W.fx.add('star', { x: a.x + Math.cos(r) * 0.6, y: 0.1, z: a.z + Math.sin(r) * 0.6, vy: 2.6, size: 0.1 + 0.1 * c, life: 0.4, max: 0.4, color: Math.random() < 0.5 ? col : '#ffffff', vr: 2 }); }
      if (c >= 1 && !guides.full) { guides.full = true; S.fx('full'); buzz(10); P[0].feel('focus', 0.8); W.fx.add('ring', { x: a.x, y: 0.06, z: a.z, size: 0.5, grow: 5, life: 0.25, max: 0.25, flat: true, vr: 0, color: '#ffffff' }); } } if (c < 0.9) guides.full = false;
    /* ねらい */
    const k = sim.mark; W.aim.visible = !!k; if (k) { const q = W.aim.position, f = guides.aim ? 1 - Math.pow(0.0001, dt) : 1; guides.aim = true; q.x += (k.x - q.x) * f; q.z += (k.z - q.z) * f; W.aim.material.color.set(KEYS[arm] ? KEYS[arm].c : '#ff5d8a'); W.aim.scale.setScalar(1 + Math.sin(W.t * 12) * 0.06); } else guides.aim = false;
    /* 戻る場所: 相手の打点と、自分のコートの奥の真ん中を結ぶ線の上 */
    const g = sim.goal, back = rally && g && lv > 0 && sim.mode !== 'lesson' && !sim.o.drill && sim.mode !== 'endless' && (b.hitter === 0 || !own) && Math.hypot(g.x - a.x, g.z - a.z) > 0.8; ghost(back);
    if (back) { const f = 1 - Math.pow(0.0005, dt), q = W.spot.position; if (Math.hypot(q.x - g.x, q.z - g.z) > 3) q.set(g.x, 0.036, g.z); q.x += (g.x - q.x) * f; q.z += (g.z - q.z) * f; W.spot.material.color.set({ green: '#7dffcf', yellow: '#ffe14a', red: '#ff9aa8' }[g.th] || '#ffffff'); W.spot.material.opacity = 0.9; }
    if (back && g.cx !== undefined && !sim.a[2]) { const pts = []; for (let i = 0; i < 26; i++) { const f = i / 25; pts.push([g.cx * (1 - f), 0.05, g.cz + (6.7 - g.cz) * f]); } line(pts); } else line(null);
    /* 味方とのロープ: 試合では、すき間が空いたときだけ赤い線を出す(練習では、いつも白で出す) */
    const m2 = sim.a[2]; if (m2 && lv > 0 && (cur.rope || (rally && sim.mode === 'duo' && sim.rally > 1))) {
      const gx = Math.abs(a.x - m2.x), gz = Math.abs(a.z - m2.z), bad = gx > 3.7 || (gz > 1.7 && (cur.rope || sim.rally > 4)), pts = []; if ((!bad || cur.passed) && !cur.rope) line(null); else { for (let i = 1; i < 14; i++) pts.push([a.x + (m2.x - a.x) * i / 14, 0.05, a.z + (m2.z - a.z) * i / 14]); line(pts, bad ? '#ff4f63' : '#ffffff'); }
    }
    /* キッチンの中で、ノーバウンドの球を待っている */
    W.nvz.visible = live && b.bounces === 0 && a.z < COURT.K && L && (L.z > 2.6 || sim.rally <= 2) && lv > 0; if (W.nvz.visible) W.nvz.material.opacity = 0.35 + Math.sin(W.t * 16) * 0.15;
    /* ボタンの名前と光 */
    const zz = Z && live ? Z : null, near1 = (zz ? zz.z : a.z) < 3.1; const les = sim.mode === 'lesson'; NAMES.drive = (les ? cur.smash : zz && zz.high && zz.z < 5.2) ? 'スマッシュ' : 'ドライブ'; NAMES.dink = les ? 'ドロップ' : near1 ? 'ディンク' : (zz ? zz.z : a.z) < 5.2 && live ? 'リセット' : 'ドロップ';
    UI.keys(NAMES, lv === 2 && live && show && !sim.planted ? good : null, arm || (sim.toss >= 0 ? 'drive' : null), c);
  }

  /* ---- 操作 ---- */
  const on = () => sim && !paused;
  const pad = new M.Pad({ hand: save.hand, width: innerWidth, height: innerHeight, btns: () => UI.btns(),
    out: { steer(x, z) { if (sim) sim.steer(x, z); }, press(k) { if (on()) { if (sim.state === 'dead') cur.skip = true; sim.press(k); buzz(6); } }, release(k, slide) { if (on() && !slide) sim.release(k); }, base: (x, y, v) => UI.stick(x, y, v), knob: (x, y) => UI.knob(x, y) } });
  const dojo = (f, e) => M.dojo && M.dojo[f](e.clientX, e.clientY);
  cv.addEventListener('pointerdown', e => { S.unlock(); e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* 合成イベント */ } if (!dojo('down', e) && sim) pad.down(e.pointerId, e.clientX, e.clientY); });
  cv.addEventListener('pointermove', e => pad.move(e.pointerId, e.clientX, e.clientY));
  const pu = e => { S.unlock(); if (!dojo('up', e)) pad.up(e.pointerId); }; // iOSの音の許可は、離した時に通る
  cv.addEventListener('pointerup', pu); cv.addEventListener('pointercancel', pu);
  for (const k of ['pauseB', 'pauseB2']) $(k).addEventListener('click', () => pause(true));
  const keys = {}, KB = { ' ': 'drive', j: 'drive', k: 'dink', l: 'slice', i: 'lob', x: 'special' }, DIR = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1] };
  const kd = () => { let x = 0, z = 0; for (const k in DIR) if (keys[k]) { x += DIR[k][0]; z += DIR[k][1]; } if (sim) sim.steer(x, z); }, kn = e => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  addEventListener('keydown', e => { const k = kn(e); if (k === 'Escape' && !e.repeat) return pause(!paused); if (!sim || UI.cur || !(KB[k] || DIR[k])) return; e.preventDefault(); if (e.repeat) return; keys[k] = 1; S.unlock(); if (KB[k]) { if (on()) sim.press(KB[k]); } else kd(); });
  addEventListener('keyup', e => { const k = kn(e); if (!keys[k]) return; delete keys[k]; if (KB[k]) { if (on()) sim.release(KB[k]); } else kd(); });
  document.addEventListener('gesturestart', e => e.preventDefault());
  const letGo = () => { pad.reset(); if (sim && sim.arm) sim.arm.held = false; if (sim && sim.toss >= 0) { sim.toss = -1; sim.fire = false; sim.ch = 0; } };
  function pause(v) { if (!(sim || (M.dojo && M.dojo.ses)) || (v && sim && sim.over()) || (UI.cur && UI.cur !== 'pause' && UI.cur !== 'ask')) return; if (v && UI.cur === 'ask') return; paused = v; letGo(); UI.show(v ? 'pause' : null); if (!v) S.unlock(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if ((sim || M.dojo.ses) && !UI.cur) pause(true); S.sleep(true); } else S.sleep(false); });
  const fit = () => { if (W) W.resize(); step.still = false; pad.width = innerWidth; pad.height = innerHeight; UI.size(); pad.scale = UI.u; letGo(); if (UI.cur === 'vs') vs(UI.arg); };
  addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 350)); // iOSは直後の大きさが古いことがある
  let lostT = 0;
  cv.addEventListener('webglcontextlost', () => { pause(true); lostT = setTimeout(() => UI.pop('画面が戻らないときは、ページを開き直してください', innerWidth / 2, innerHeight * 0.3, { size: 18, d: 8, r: 0 }), 4000); });
  cv.addEventListener('webglcontextrestored', () => { clearTimeout(lostT); step.still = false; });

  /* ---- 画面からの指示 ---- */
  Object.assign(UI.on, {
    home, ladder: a => (!save.ran && !a && !save.step ? vs('0') : menu('ladder', a === 'solo' ? 'solo' : 'duo')), cupRule: v => { save.side = v === '1'; store(); UI.show('ladder', 'duo'); }, pal: k => { save.pal = k; store(); vs(UI.arg); }, chars: () => menu('chars'), shop: () => menu('shop'), awards: () => menu('awards'), settings: () => menu('settings'),
    vs, match: i => (save.ran ? match(i) : lesson(() => match(i))), endless: () => (save.ran ? endless() : lesson(endless)), lesson: () => lesson(), skip() { const f = UI.lesson; pause(false); if (f) f(); }, ending,
    duo: () => menu('duo'), dojo: t => menu('dojo', t || 'rule'), tab: t => UI.show('dojo', t), words: c => UI.show('dojo', 'words:' + c),
    opt(v) { const [k, x] = v.split('='); save.duo[k] = x === 'true' ? true : x === 'false' ? false : /^\d+$/.test(x) ? +x : x; if (k === 'rally' && save.duo.rally) save.duo.pts = 11; store(); UI.show('duo'); },
    startDuo: () => (save.ran ? doubles() : lesson(() => doubles())), again: () => doubles(rematch), daily: () => (save.ran ? M.dojo.daily() : lesson(() => M.dojo.daily())),
    quiz: () => M.dojo.quiz({ n: 5 }), shot: id => M.dojo.shot(id), move: id => M.dojo.move(id), ans: i => M.dojo.answer(i), next: () => M.dojo.next(), replay: () => M.dojo.replay(), redo: () => M.dojo.again(), drillOf: id => (M.drills.SHOTS.some(d => d.id === id) ? M.dojo.shot(id) : M.dojo.move(id)),
    advice(v) { if (save.advice) { save.advice.done = true; if (v === 'yes') { save.star += 20; save.tot.used = (save.tot.used || 0) + 1; } } store(); home(); }, nums: () => UI.show('review', Object.assign({}, UI.arg, { open: !UI.arg.open })), hintLv: v => { save.hintLv = +v; if (+v === 3) save.fade = { lv: 2, run: 0, bad: 0 }; store(); UI.show('settings'); }, feet: v => { save.feet = v; store(); UI.show('settings'); }, hand: v => { save.hand = pad.hand = v; store(); UI.show('settings'); document.body.classList.toggle('left', v === 'L'); },
    pickChar(k) { if (save.chars.includes(k)) { save.char = k; if (save.duo.mate === k) save.duo.mate = Object.keys(D.CHARS).find(q => q !== k); store(); } UI.show('chars', k); },
    paddle(id) { const p = D.PADDLES.find(q => q.id === id); if (!save.paddles.includes(id)) { if (save.star < p.price) { S.fx('back'); return; } save.star -= p.price; save.paddles.push(id); S.fx('unlock'); } save.paddle = id; store(); UI.show('shop'); },
    toggle(k) { save[k] = !save[k]; if (k === 'calm') save.calmSet = true; store(); UI.apply(); UI.show(UI.cur); },
    askWipe: () => UI.show('settings', 'ask'), wipe() { try { localStorage.removeItem('mofu-open-v1'); } catch (e) { /* なし */ } Object.assign(save, UI.fresh(), { star: 0, paddles: ['std'], paddle: 'std', char: 'ham', chars: ['ham'], step: 0, lap: 0, awards: [], best: 0, lost: 0, taught: false, ran: false, tot: { win: 0, rally: 0, perfect: 0, smash: 0, games: 0 } }); pad.hand = save.hand; document.body.classList.remove('left'); home(); },
    resume: () => pause(false), quit: home
  });

  /* ---- 毎フレーム ---- */
  let last = 0, sumT = 0, frames = 0, base = null, capped = false, errN = 0;
  function frame(now) { if (!M.manual) requestAnimationFrame(frame); if (now - last < (sim || (M.dojo && M.dojo.ses) ? 10 : 30)) return; // 試合は60コマ、メニューは30コマまで(電池と熱のため)
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; try { step(dt); errN = 0; } catch (e) { console.error(e); if (++errN === 30) home(); } perf(dt); } // 先に次を予約: 1回の失敗で全部を止めない
  /* 重ければ画質を下げる。下げても速くならなければ、端末側の30fps制限(低電力モード)とみなして元に戻す */
  function perf(dt) {
    if (M.manual || document.hidden || capped || !(sim || M.dojo.ses) || paused) return; frames++; sumT += dt; if (frames < 90) return;
    const avg = sumT / frames; frames = sumT = 0;
    if (base && avg < base.avg * 0.85) { base = null; return; } if (avg < 0.0188) { base = null; return; }
    if (!base) base = { avg, low: W.low }; if (W.low < 2) W.setLow(W.low + 1); else { if (base.low < 2) W.setLow(base.low); capped = true; }
  }
  const SHEET = { ladder: 1, chars: 1, shop: 1, awards: 1, settings: 1, duo: 1, dojo: 1 };
  function step(dt) {
    if (paused) { if (!step.still) W.render(0, null); step.still = true; return; } step.still = false; if (!sim && SHEET[UI.cur]) { tickActs(dt); return; } // 一覧の画面は3Dが見えないので描かない
    let g = dt; if (slowT > 0) { slowT -= dt; g = dt * slowV; }
    let sd = g; if (freeze > 0) { freeze -= dt; sd = 0; if (freeze <= 0) { const f = onThaw; onThaw = null; freeze = 0; if (f) f(); } }
    tickActs(dt);
    if (sim) {
      if (sd) {
        if (sim.planted && sim.ch >= 0.8 && !sim.lunge && sim.a[0].plan.high && sim.a[0].plan.t - sim.t < 0.2) { sd *= 0.45; if (step.up !== sim.rally) { step.up = sim.rally; S.fx('rise'); } } // スマッシュの直前だけ、時間がゆっくりになる
        sim.step(sd);
        for (const e of sim.drain()) if (sim) EV[e.type] && EV[e.type](e);
      }
    }
    if (sim) {
      const sv = sim.state === 'serve';
      const px = freeze > 0 ? 0 : sim.acc; // まだ計算していない端数の時間だけ、先へずらして描く
      sim.a.forEach((a, i) => { if (!P[i]) return; const f = a.side, p = a.plan, soon = p ? (p.t - sim.t) / sim.tempo : 9, pl = !i && sim.planted && !sim.lunge, w = sv && sim.sv === i ? (f ? -1 : 1) : a.hand; if (p && p.y > 1.3 && soon < 0.24 && soon > 0) { P[i].jy = Math.min(1.25, 0.25 + (p.y - 1.0) * 0.95) * Math.sin((1 - soon / 0.24) * 1.571); P[i].jv = 0; } else if (P[i].jy > 0) { P[i].jv += 11 * sd; P[i].jy = Math.max(0, P[i].jy - P[i].jv * sd); }
        P[i].update({ x: a.x + a.vx * px, y: P[i].jy, z: a.z + a.vz * px, ch: pl ? sim.ch : 0, vx: a.vx, vz: a.vz, face: (P[i].fc = (P[i].fc || 0) + (clamp(Math.atan2(sim.ball.x - a.x, Math.max(1.5, Math.abs(sim.ball.z - a.z))), -0.42, 0.42) * (f ? 1 : -1) - (P[i].fc || 0)) * (1 - Math.pow(0.002, sd || 0)), f ? P[i].fc : Math.PI + P[i].fc), hand: f ? w : -w, soon: pl ? Math.min(soon, 0.2) : soon, high: p && p.y > 1.3, dive: a.dive, slow: a.slow }, sd || (freeze > 0 && P[i].pose === 'charge' ? dt : sd)); });
      P[0].root.visible = W.mode !== 'focus' || !foc || foc.z > 0 || W.cam.position.distanceTo(P[0].root.position) > 11; // 寄りの画面で手前をふさがない
      { const a = sim.a[0], v = Math.hypot(a.vx, a.vz); if (v > 3.2 && a.dive <= 0 && sd) { step.d = (step.d || 0) + v * sd; if (step.d > 0.75) { step.d = 0; S.fx('step'); W.fx.burst('puff', a.x - a.vx * 0.05, 0.07, a.z - a.vz * 0.05, 2, { size: 0.17, speed: 1, g: 0.4, life: 0.35 }); } } }
      const r = sim.state === 'rally' ? sim.rally : 0; W.heat = Math.min(0.75, r / 18); S.heat = r >= 12 ? 3 : r >= 8 ? 2 : r >= 3 || S.fast > 1 ? 1 : 0;
      const b = sim.ball; W.drawBall(b, sd, true, px); if (b.special === 'fire' && b.bounces < 2 && sd) W.fx.add('puff', { x: b.x, y: b.y, z: b.z, vy: 1, size: 0.42, life: 0.35, max: 0.35, color: Math.random() < 0.5 ? '#ff8a2e' : '#ffd23e' });
      if (W.netHit) { W.netHit *= Math.pow(0.02, dt); W.net.mesh.position.z = Math.sin(W.t * 40) * 0.09 * W.netHit; }
      guides(dt); UI.tick(sim);
    } else { M.dojo.step(g); const c = M.dojo.clip; W.drawBall(c ? c.ball : { x: 0, y: 0, z: 0 }, dt, !!c && c.show); if (W.netHit) { W.netHit *= Math.pow(0.02, dt); W.net.mesh.position.z = Math.sin(W.t * 40) * 0.09 * W.netHit; } }
    actors.forEach(a => a.ch.update(a.st, dt));
    W.camera(dt, sim ? sim.a[0].x : 0, foc); W.render(dt, sim ? sim.ball : M.dojo.clip ? M.dojo.clip.ball : null);
  }

  function boot() {
    try { W = new M.stage.World(cv); } catch (e) { $('loadT').textContent = 'この端末では3D表示(WebGL)が使えないようです。別のブラウザでお試しください。'; return; }
    UI.apply(); fit(); const p = M.stage.portraits(); UI.faces = p.faces; UI.pads = p.pads; home(); requestAnimationFrame(frame);
  }
  M.dojo.init({ put, run, clearScene, hold, beginDuo, others, party, near, take: a => { drop(a.ch); actors = actors.filter(q => q !== a); }, foc: f => { foc = f; if (f) W.mode = 'focus'; }, doubles, feed: e => onHit(e), get W() { return W; }, get sim() { return sim; }, get P() { return P; } });
  M.game = { step, doubles, goTo: () => cur && cur.go, get acts() { return acts.length; }, setFoc(f) { foc = f; W.mode = 'focus'; }, get foc() { return foc; }, freeze: () => freeze, get sim() { return sim; }, get P() { return P; }, get W() { return W; }, lesson, match, endless, home, vs, ending };
  const fonts = document.fonts ? Promise.race([document.fonts.load('30px "Mochiy Pop One"', 'もふもふオープン強落深高×'), new Promise(r => setTimeout(r, 1500))]).catch(() => {}) : Promise.resolve();
  const late = async () => { const l = $('font'); if (l && l.media !== 'all') l.media = 'all'; for (let i = 0; i < 40 && document.fonts; i++) { const f = await document.fonts.load('30px "Mochiy Pop One"', '強落深高×').catch(() => []); if (f.length >= 1) return W && W.letters(); await new Promise(r => setTimeout(r, 1000)); } };
  fonts.then(() => setTimeout(() => { boot(); late(); }, 30));
})(window);
