/* もふもふオープン: 操作・演出・大会の進行 */
(function (root) {
  'use strict';
  const M = root.MOFU, D = M.data, S = M.sound, UI = M.ui, { save, store, $ } = UI, T3 = root.THREE;
  const { Sim, COURT, clamp } = M.sim, { Char } = M.models, { Duo, SOFT } = M.duo, C = M.coach, GD = M.guide;
  const cv = $('c'), hint = $('hint');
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
    if (M.dojo) M.dojo.stop(); W.land.visible = W.bowl.visible = W.iceSpot.visible = false; rings(false); W.net.visible = true; if (W.wide) W.setWide(false); W.heat = 0; S.heat = 0; S.fast = 1; UI.hud(null); UI.clearFx(); UI.quiet(false); $('cut').hidden = true;
  }
  function put(id, st, o) { const ch = new Char(id, o); W.scene.add(ch.root); const a = { id, ch, st: Object.assign({ x: 0, z: 0, vx: 0, vz: 0, face: 0, hand: 1, soon: 9 }, st) }; actors.push(a); for (let i = 0; i < 12; i++) ch.update(a.st, 1 / 60); return a; }
  const big = id => (id === 'hiyo' ? 1.7 : 1);

  /* ---- タイトル ---- */
  function home() {
    clearScene(); W.setStage(['meadow', 'ice', 'pond', 'roof', 'bamboo', 'festival', 'sky'][save.lap ? 6 : Math.min(save.step, 6)]); W.net.visible = false;
    const me = put(save.char, { x: 0, z: 3.2, face: 0.12 }, { paddle: save.paddle }); me.ch.play('wave');
    const rest = Object.keys(D.CHARS).filter(k => k !== save.char); const spots = W.aspect < 0.7 ? [[-1.35, 1.2], [1.4, 1.1], [-1.9, -0.9, 0.5], [1.95, -1, 0.5], [-1.2, -2.6, 0.75], [1.25, -2.7, 0.75], [0, -5, 1.1]] : [[-1.7, 1.5], [1.75, 1.4], [-3, -0.4], [3.05, -0.5], [-1.15, -1.1], [1.2, -1.2], [0, -4.4]]; // 3つめは高さ(ひな壇)
    rest.sort((a, b) => (a === 'hiyo') - (b === 'hiyo')).forEach((k, i) => { const a = put(k, { x: spots[i][0], z: spots[i][1], y: spots[i][2] || 0, face: -spots[i][0] * 0.09 }, { big: k === 'hiyo' ? 1.6 : 1 }); a.lag = i * 0.37; });
    const tall = Math.min(1, W.aspect / 0.62);
    foc = { x: 0, y: 1, z: 2.4, d: 11.2, h: 2.9, ly: -0.2 - (1 - tall) * 0.2 - (innerHeight < 700 ? 0.3 : 0), a: 0, snap: true }; W.mode = 'focus';
    run((function* () { for (;;) { yield 1.4 + Math.random() * 1.6; const a = actors[(Math.random() * actors.length) | 0]; a.ch.play(Math.random() < 0.3 ? 'spin' : 'joy', 0.9); a.ch.feel('happy', 1.1); if (a.ch === me.ch) { yield 1; me.ch.play('wave'); } } })());
    UI.show('title'); S.play('title');
  }
  const menu = (name, a) => { UI.show(name, a); S.play('menu'); };

  /* ---- 試合の準備 ---- */
  function begin(o) {
    P.concat(actors.map(a => a.ch)).forEach(drop); actors = [];
    const pad = D.PADDLES.find(p => p.id === save.paddle) || D.PADDLES[0], c = D.CHARS[save.char].me, m = pad.mod;
    const me = { speed: c.speed * (m.speed || 1), pow: c.pow * (m.pow || 1), win: c.win * (m.win || 1) * (1 + (o.help || 0) * 0.08), gauge: c.gauge * (m.gauge || 1) };
    S.call = null; sim = new Sim(Object.assign({ manual: false, me, special: [D.CHARS[save.char].special, (D.CHARS[o.foe] || {}).special || 'curve'] }, o.sim));
    P = [new Char(save.char, { paddle: save.paddle, big: big(save.char) > 1 ? 1.25 : 1 }), new Char(o.foe, { paddle: 'std', big: big(o.foe) })];
    P.forEach(p => W.scene.add(p.root)); cur = Object.assign({ snd: pad.snd, mpFoe: false }, o);
    UI.quiet(true); UI.show(null); UI.hud(sim.mode, save.char, D.CHARS[o.foe] ? o.foe : 'ham', o.sim.target ? `${o.sim.target}点先取` : ''); W.mode = 'play'; foc = null;
  }
  function vs(i) {
    i = +i; clearScene(); const m = D.LADDER[i]; W.setStage(m.stage); W.net.visible = false; S.play(m.stage);
    const a = put(m.foe, { x: 0, z: 1, face: 0.1 }, { paddle: 'std', big: big(m.foe) }); a.ch.play('wave'); a.ch.feel('happy', 2.2);
    const g = m.foe === 'hiyo' ? 1.55 : 1; foc = { x: 0, y: 1.1 * g, z: 1, d: 7.4 * g, h: 0.9, ly: -0.75 * g, a: 0.5, snap: true }; W.mode = 'focus';
    run((function* () { yield 0.05; foc.a = 0; })()); UI.show('vs', i);
  }
  function match(i) {
    i = +i; clearScene(); const m = D.LADDER[i], lap = save.lap, help = i === save.step ? Math.min(save.lost, 4) : 0; W.setStage(m.stage); S.play(m.stage);
    const ai = Object.assign({}, m.ai);
    if (lap) { ai.err *= 0.7; ai.pop *= 0.75; ai.def = Math.min(0.88, ai.def + 0.12); ai.react *= 0.75; ai.place = Math.min(1, ai.place + 0.15); ai.sp *= 1.08; }
    if (help) { ai.err += help * 0.022; ai.pop += help * 0.025; ai.def *= 1 - help * 0.09; }
    begin({ kind: 'match', i, foe: m.foe, help, sim: { mode: 'match', target: m.target, tempo: m.tempo * (lap ? 1.08 : 1) * (1 - help * 0.025), ai, foe: { speed: m.speed } } });
    save.tot.games++; store(); W.mode = 'snap';
    run((function* () {
      sim.startRally(); UI.talk('start', true); UI.banner(i === 6 ? '決勝戦!' : `${i + 1}回戦!`, { color: '#ffd23e' }); S.fx('whistle'); W.stage.crowd.cheer = 1; S.fx('cheer');
      if (help) { yield 1.2; UI.pop('カメ審判のはからい: 相手は少し控えめ', innerWidth / 2, innerHeight * 0.55, { size: 20, d: 1.8, r: 0 }); }
    })());
  }
  /* ---- ダブルス ---- */
  const LV = { '3.0': { tempo: 0.86, prize: 45 }, '3.5': { tempo: 0.93, prize: 65 }, '4.0': { tempo: 1, prize: 90 }, '4.5': { tempo: 1.06, prize: 130 } };
  /* キャラクターの性格を、ダブルスの頭脳の値に直す */
  const NATURE = { ham: {}, usa: { rush: 0.35, atk: 0.85 }, pen: { atk: 0.75 }, kero: { lob: 0.22 }, neko: { atk: 1.25 }, pan: { drive: 0.45, atk: 1.3, wild: 0.12 }, shiba: { poach: 0.5, atk: 1.05 }, hiyo: { atk: 1.05, poach: 0.15 } };
  function power(help) { const pad = D.PADDLES.find(p => p.id === save.paddle) || D.PADDLES[0], c = D.CHARS[save.char].me, m = pad.mod; return { snd: pad.snd, me: { speed: c.speed * (m.speed || 1), pow: c.pow * (m.pow || 1), win: c.win * (m.win || 1) * (1 + (help || 0) * 0.08), gauge: c.gauge * (m.gauge || 1) } }; }
  function beginDuo(o, opt) { // o: {kind, foes:[id,id], mate}
    P.concat(actors.map(a => a.ch)).forEach(drop); actors = []; const pw = power(o.help), ids = [save.char, o.foes[0], o.mate, o.foes[1]];
    sim = new Duo(Object.assign({ me: pw.me, special: ['cannon', 'cannon'], style: ids.map(k => NATURE[k] || {}) }, opt));
    P = ids.map((k, i) => new Char(k, { paddle: i ? 'std' : save.paddle, big: (i ? (i === 2 ? 0.86 : 0.9) : 0.96) * (big(k) > 1 ? 1.2 : 1) })); P.forEach(p => W.scene.add(p.root));
    cur = Object.assign({ snd: pw.snd, mpFoe: false, ids, lastWhy: '' }, o); W.setWide(true); UI.quiet(true); UI.show(null); UI.hud('duo', save.char, o.foes[0], '', ids); W.mode = 'snap'; foc = null; ghost(true);
  }
  const others = (n, not) => { const a = Object.keys(D.CHARS).filter(k => !not.includes(k)); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
  function doubles(again) {
    clearScene(); const d = save.duo, foes = again && again.foes ? again.foes : others(2, [save.char, d.mate]), st = Object.keys(D.STAGES).filter(k => k !== 'dojo'), stage = again && again.stage || st[(Math.random() * st.length) | 0]; W.setStage(stage); S.play(stage);
    beginDuo({ kind: 'duo', foes, mate: d.mate, lv: d.lv, stage, daily: again && again.daily, helped: !!d.help }, { target: again && again.target || d.pts, rally: !!d.rally, first: again && again.daily ? 0 : (Math.random() * 2) | 0, tempo: LV[d.lv].tempo, lv: [null, d.lv, d.lv, d.lv], foeErr: d.help ? 1.7 : { '3.0': 1, '3.5': 0.85, '4.0': 0.78, '4.5': 0.7 }[d.lv], manual: d.move === 'self' });
    save.tot.games++; store();
    run((function* () { UI.pop(again && again.daily ? 'しあげの試合!' : '試合開始!', innerWidth / 2, innerHeight * 0.58, { color: '#ffd23e', edge: '#3a2430', size: 40 }); S.fx('whistle'); W.stage.crowd.cheer = 1; S.fx('cheer'); sim.startRally(); if (!d.rally && !save.seen002) { save.seen002 = true; store(); yield 1.5; UI.kame('最初のサーブだけは1人です。だから「0-0-2」と、2番から始まります'); } })());
  }
  function endless() {
    clearScene(); const foes = Object.keys(D.CHARS).filter(k => k !== save.char), foe = foes[(Math.random() * foes.length) | 0], st = Object.keys(D.STAGES);
    W.setStage(st[(Math.random() * st.length) | 0]); S.play('endless');
    begin({ kind: 'endless', foe, sim: { mode: 'endless', tempo: 0.92, foe: { speed: 7 }, ai: { sp: 10.8, dink: 0.4, lob: 0.16, aggro: 0.35, place: 0.55, gauge: 0 } } }); W.mode = 'snap';
    run((function* () { sim.startRally(); UI.banner('むげんラリー!', { color: '#ffd23e', size: 48 }); S.fx('whistle'); yield 1.2; UI.tip('<b>的をねらおう</b>的に落とすと5点。3回ミスで終了です'); yield 5; UI.tip(''); })());
  }

  /* ---- れんしゅう ---- */
  function lesson(next) {
    clearScene(); W.setStage('meadow'); S.play('menu'); begin({ kind: 'lesson', foe: 'kame', sim: { mode: 'lesson', tempo: 0.8 } }); W.mode = 'snap';
    const steps = [
      { feed: 'deep', want: ['drive', 'smash'], n: 2, tip: '<b>輪が重なったら、上にフリック</b>これがドライブ。ななめに払うと、その方向へ飛びます', no: '指を上へ、すばやく払ってみましょう' },
      { feed: 'low', want: ['dink'], n: 2, tip: '<b>低い球は、タップでディンク</b>相手のキッチンへそっと落とします。右を押せば右、左を押せば左へ', no: '払わずに、軽くタップしてみましょう' },
      { feed: 'pop', want: ['smash'], n: 2, tip: '<b>赤い輪は、スマッシュのチャンス</b>浮いた球です。上にフリックで打ちおろします', no: '球が高いうちに、上へフリック' },
      { feed: 'tempt', want: ['drive', 'smash', 'dink', 'lob', 'float'], n: 1, tip: '<b>ネット前の色つきゾーンが「キッチン」</b>入るのは自由です。はずむ前の球を打つと反則になります', no: '1回はずむまで待ってから打ちましょう' },
      { feed: 'deep', want: ['lob'], n: 1, tip: '<b>下にフリックで、ロブ</b>前に詰めた相手の頭の上を越します', no: '指を下へ、すばやく払ってみましょう' }
    ];
    run((function* () {
      yield 0.5;
      for (const st of steps) {
        let ok = 0, miss = 0; UI.tip(st.tip); yield 1.7;
        while (ok < st.n) {
          lastEnd = null; cur.last = null; sim.feed(st.feed); yield () => lastEnd;
          const good = cur.last && st.want.includes(cur.last.kind) && lastEnd.winner === 0;
          if (good) { ok++; UI.banner(ok < st.n ? 'その調子!' : 'ばっちり!', { size: 48, color: '#ffd23e', d: 1 }); S.fx('win'); P[1].play('joy', 0.9); P[0].feel('happy', 1); yield 1.0; }
          else { miss++; UI.tip(st.tip + `<span style="color:#d6336c;display:block">${lastEnd.reason === 'kitchen' ? 'はずむ前に打つと反則です。1回待ちましょう' : st.no}</span>`); yield 1.2; if (miss >= 5) break; }
        }
      }
      UI.tip('<b>これで準備完了です</b>ゲージがたまったら、右下のボタンで「ひっさつ」も使えます'); S.fx('fanfare'); P.forEach(p => p.play('joy', 2)); save.taught = true; store(); yield 2.8;
      next ? next() : home();
    })());
  }

  /* ---- できごと → 演出 ---- */
  const near = (x, y, z, dy) => { const p = W.project(x, y, z); return [p[0], p[1] - (dy || 46)]; };
  const TALLY = [null, null, 'いいね!', 'ジャスト!'];
  function onHit(e) {
    const duo = sim.a.length > 2, who = duo ? e.by : e.side, pos = new T3.Vector3(e.x, e.y, e.z), me = who === 0, smash = e.kind === 'smash', sp = e.kind === 'special'; if (e.kind === 'feed') { P[who].hit(pos, false); S.fx('hit', { rally: 0, q: 1, snd: 'pop' }); W.trailColor = '#ffffff'; return; }
    P[who].hit(pos, smash || (sp && e.y > 1)); W.trailColor = me ? (e.q === 3 ? 'rainbow' : e.q === 2 ? '#ffe14a' : '#ffffff') : smash ? '#ff5d5d' : '#ffffff';
    if (sp) W.trailColor = { cannon: '#ffb36b', curve: '#ff9ec4', ice: '#a8f0ff', stop: '#9be56a', decoy: '#f6ff4d', tornado: '#c4a4ff', fire: '#ff6b2e', meteor: '#ffe14a' }[sim.ball.special] || '#fff';
    S.fx('hit', { rally: e.rally, q: me ? e.q : 1, snd: me ? cur.snd : 'pop', big: smash || sp });
    if (me) {
      cur.last = e;
      if (e.kind !== 'serve') {
        const [x, y] = near(e.x, e.y, e.z, 60), t = e.q < 2 ? (e.diff > 0 ? ['早すぎ!', 'ちょい早い'] : ['遅すぎ!', 'ちょい遅い'])[e.q] : TALLY[e.q];
        UI.pop(e.q === 3 && sim.combo > 1 ? `ジャスト×${sim.combo}` : t, x, y, { size: e.q === 3 ? 34 : 24, color: ['#b9d3ff', '#ffffff', '#ffe98a', '#ffe14a'][e.q], edge: e.q === 3 ? '#e0356b' : '#3a2430' });
        if (e.why && save.hintLv) UI.pop(WHY[e.why], x, y + 34, { size: 19, color: '#b9d3ff' });
        if (duo) judged(e.e);
      }
      if (e.q === 3) { W.fx.burst(save.paddle === 'flower' ? 'petal' : 'star', e.x, e.y, e.z, 9, { color: ['#ffe14a', '#ff8fb0', '#7fe0ff'], speed: 4 }); buzz(14); W.shake = Math.max(W.shake, 0.05); if (Math.random() < 0.3) UI.talk('perfect'); }
      else if (save.paddle === 'flower') W.fx.burst('petal', e.x, e.y, e.z, 5, { color: ['#ffc2dc', '#ffffff'], speed: 2.4, g: 2, life: 1 });
      if (sim.combo >= 5) UI.award('c5'); if (sim.combo >= 12) UI.award('c12');
      if (e.kind === 'lob') UI.talk('lob'); if (e.kind === 'dink' && Math.random() < 0.18) UI.talk('dink');
    }
    W.fx.add('ring', { x: e.x, y: e.y, z: e.z, size: 0.4, grow: smash || sp ? 13 : 6, life: 0.22, max: 0.22, color: me && e.q === 3 ? '#ffe14a' : '#ffffff', vr: 0 });
    if (smash) { W.shake = 0.2; W.punch = 4; hold(me ? 0.07 : 0.04); if (me) slow(0.45, 0.22); buzz(28); W.fx.burst('puff', e.x, e.y, e.z, 8, { size: 0.4, speed: 5, g: 0, life: 0.3 }); P.forEach((p, i) => { if (i % 2 !== e.side) p.feel('wow', 0.8); }); W.stage.crowd.cheer = Math.max(W.stage.crowd.cheer, 0.4); }
    else if (e.kind === 'pop') P[who].feel('wow', 0.7);
    if (e.dive) W.fx.burst('puff', P[who].root.position.x, 0.15, P[who].root.position.z, 9, { size: 0.36, speed: 3, g: 0.5, life: 0.5 });
    if (e.dive && e.side) UI.pop('拾われた!', ...near(e.x, e.y, e.z, 40), { size: 24, color: '#a8f0ff' });
    if (sim.mode !== 'lesson') { if (e.rally === 8) UI.talk('r8'); if (e.rally === 12 && sim.mode !== 'endless') { UI.banner('アツアツラリー!', { size: 44, color: '#ffe14a', edge: '#e0356b' }); UI.talk(sim.mode === 'duo' ? 'r12d' : 'r12', true); S.fx('gauge'); } if (e.rally === 20) UI.talk('r20', true); if (e.rally >= 12) UI.award('r12'); if (e.rally >= 25) UI.award('r25'); }
  }
  const WHY = { early: '早くて浮いた!', late: '遅れて浮いた!', heavy: '球の勢いに負けた!', stretched: '届くのがやっと!', low: '低い球を強打!' };
  const WORD = { twobounce: 'ツーバウンド違反!', net: 'ネット!', out: 'アウト!', kitchen: 'キッチン違反!', face: '体に当たった!', winner: '決まった!' };
  function onPoint(e) {
    lastEnd = e; if (sim.mode === 'duo') return onPointDuo(e); if (sim.mode === 'lesson') { if (e.reason === 'kitchen') { S.fx('whistle'); UI.banner('キッチン違反!', { size: 46, color: '#b9d3ff' }); } return; }
    const w = e.winner, l = 1 - w, mine = w === 0, b = sim.ball, sp = b.special && b.hitter === w, smash = b.kind === 'smash' && b.hitter === w;
    const t = WORD[e.reason]; UI.banner(mine || e.reason !== 'winner' ? t : '抜かれた!', { color: mine ? '#ffe14a' : '#b9d3ff', edge: mine ? '#e0356b' : '#2b3f7a', size: 58 });
    if (e.reason === 'kitchen' || e.reason === 'out' || e.reason === 'net') S.fx('whistle');
    if (e.reason === 'face') { P[e.by].play('flop', 1.5); P[e.by].feel('hit', 1.9); P[e.by].squash(-7); P[w].feel('wow', 0.7); }
    else { P[l].play('sad', 1.6); P[l].feel('sad', 1.9); }
    P[w].play(smash || sp ? 'spin' : 'joy', smash || sp ? 0.75 : 1.4); if (e.reason !== 'face') P[w].feel('happy', 1.9); else setTimeout(() => P[w] && P[w].feel('happy', 1.2), 700);
    S.fx(mine ? 'win' : 'lose'); S.fx('cheer', { n: clamp(e.rally / 9, 0.5, 2.2) }); W.stage.crowd.cheer = clamp(0.5 + e.rally / 14, 0, 1.4); W.stage.kame.squash(5);
    const talk = { net: 'net', out: 'out', kitchen: mine ? 'kitchen' : 'kitchenMe', face: mine ? 'face' : 'faceMe', winner: mine ? (smash ? 'smash' : 'winner') : 'lost' }[e.reason]; UI.talk(sp && mine ? 'smash' : talk, true);
    if (mine && e.reason === 'face') { UI.award('face'); save.tot.face++; if (save.tot.face >= 10) UI.award('face10'); }
    if (mine && sp) UI.award('sp'); if (!mine && e.reason === 'kitchen') UI.award('kitchen');
    save.tot.rally = Math.max(save.tot.rally, e.rally);
    const show = e.reason === 'face' || smash || sp; if (show) { slow(0.3, 0.55); const v = e.reason === 'face' ? P[e.by] : P[l]; const q = v.root.position; run((function* () { yield 0.12; if (!sim) return; foc = { x: q.x, y: 1.1, z: q.z, d: e.by === 0 || l === 0 ? 7.5 : 8.5, h: 2.2, a: l === 0 ? 0.3 : -0.25, ly: 0.1 }; W.mode = 'focus'; })()); }
    if (sim.over()) return;
    run((function* () {
      yield show ? 1.75 : 1.45; if (!sim) return; W.mode = 'play'; foc = null; yield 0.12; UI.clearFx(); sim.startRally();
      const mp = sim.matchPoint(); if (mp >= 0) { if (mp === 1) cur.mpFoe = true; UI.talk('match', true); UI.pop('マッチポイント!', innerWidth / 2, innerHeight * 0.3, { size: 36, color: mp ? '#b9d3ff' : '#ffe14a', d: 1.3 }); S.fast = 1.07; P.forEach(p => (p.base = 'focus')); }
      else { S.fast = 1; P.forEach(p => (p.base = 'normal')); if (sim.mode === 'match' && sim.score[0] === sim.score[1] && sim.score[0] >= sim.target - 1) UI.talk('deuce', true); else if (Math.random() < 0.3) UI.talk('serve'); }
    })());
  }
  /* 1打の判断を記録し、ヒントの量を調節する(正解が続くと減る) */
  function judged(r) {
    if (!r || !sim || sim.mode !== 'duo') return; const [x, y] = near(r.x, r.y + 1.1, r.z, 60);
    if (r.inn && r.id !== 'serve' && r.arr !== undefined && save.hintLv && r.n > 2 && r.id !== 'smash' && r.id !== 'lob') { const t = r.arr <= 0.75 ? ['▼ 低く届く。前へ!', '#8ff0c4'] : r.arr <= 1 ? ['ネットの高さ。途中で止まる', '#ffe98a'] : ['▲ 高く届く。止まって守る', '#ffb0b8']; if (SOFT.includes(r.id) || r.arr > 1) UI.pop(t[0], x, y - 26, { size: 18, color: t[1], d: 1.3, r: 0 }); }
    if (cur.kind !== 'duo') return; const j = C.judge(r); if (!j) return; const lv = hintLv();
    const day = C.today(), m = save.skill[j[0]]; save.skill[j[0]] = C.observe(m, j[1], { w: C.HINT_W[lv], g: 0.33, gap: m && m.day ? day - m.day : 0, match: lv < 2 }); save.skill[j[0]].day = day;
    const f0 = save.fade.lv; save.fade = C.fade(save.fade, j[1]); if (save.hintLv === 3 && f0 > save.fade.lv) UI.pop(save.fade.lv ? 'ヒントを1つ減らします' : 'ヒントなしで挑戦', innerWidth / 2, innerHeight * 0.3, { size: 20, r: 0, d: 1.4 });
  }
  const hintLv = () => (sim && sim.hintLv !== undefined ? sim.hintLv : save.hintLv === 3 ? (sim && sim.mode === 'duo' ? save.fade.lv : 2) : save.hintLv); // 2=文字と色 1=色だけ 0=白い輪だけ
  function onPointDuo(e) {
    const w = e.winner, mine = w === 0, smash = e.last && e.last.id === 'smash' && e.last.side === w;
    UI.banner(e.mid && !mine ? '真ん中を抜かれた!' : mine || e.reason !== 'winner' ? WORD[e.reason] : '抜かれた!', { color: mine ? '#ffe14a' : '#b9d3ff', edge: mine ? '#e0356b' : '#2b3f7a', size: 52 });
    UI.pop(e.res.point ? (mine ? 'こちらに1点!' : '相手に1点') : e.res.second ? (w ? '味方が2人目のサーバーに' : '相手は2人目のサーバーに') : 'サイドアウト。サーブ権が移動', innerWidth / 2, innerHeight * 0.51, { size: 21, r: 0, d: 1.7, color: '#ffffff' });
    if (e.reason !== 'winner') S.fx('whistle'); S.fx(mine ? 'win' : 'lose'); S.fx('cheer', { n: clamp(e.rally / 9, 0.5, 2.2) }); W.stage.crowd.cheer = clamp(0.5 + e.rally / 14, 0, 1.4); W.stage.kame.squash(5);
    P.forEach((p, i) => { if (i % 2 === w) { p.play(i % 2 ? (smash ? 'spin' : 'joy') : 'five', i % 2 ? 1.2 : 0.95); p.feel('happy', 1.8); } else { p.play('sad', 1.1); p.feel(i % 2 ? 'sad' : 'normal', 1.2); } });
    save.tot.rally = Math.max(save.tot.rally, e.rally); if (e.rally >= 12) UI.award('r12'); if (e.rally >= 25) UI.award('r25'); if (e.left) { save.tot.leave = (save.tot.leave || 0) + 1; if (save.tot.leave >= 10) UI.award('leave10'); }
    const why = C.explain(e, sim.foot, cur.lastWhy, sim.o.manual); cur.lastWhy = why ? why.id : '';
    if (why) UI.kame(why.text); else UI.talk({ net: 'net', out: 'out', kitchen: 'kitchenMe', twobounce: 'kitchenMe', winner: mine ? 'winner' : 'lost' }[e.reason], true);
    if (sim.over()) return;
    run((function* () {
      yield why ? 2.5 : 1.7; if (!sim) return; UI.clearFx(); sim.startRally(); const mp = sim.matchPoint();
      if (mp >= 0) { if (mp === 1) cur.mpFoe = true; if (!cur.mpT) UI.talk('match', true); cur.mpT = 1; UI.pop('マッチポイント!', innerWidth / 2, innerHeight * 0.3, { size: 34, color: mp ? '#b9d3ff' : '#ffe14a', d: 1.3 }); } S.fast = mp >= 0 ? 1.05 : 1;
    })());
  }
  const EV = {
    ready(e) { S.fx('tick'); if (sim.mode === 'duo') { UI.call(e.call, e.by === 0 ? 'あなたのサーブ' : e.by === 2 ? '味方のサーブ' : e.recv === 0 ? 'リターンはあなた' : 'リターンは味方'); if (e.by === 0) UI.tip('<b>あなたのサーブ</b>コールのあと、上にフリック。右へ払えば右へ'); else UI.tip(''); return; } if (e.server === 0) UI.tip('<b>あなたのサーブ</b>上にフリック。対角のコートへ入れます'); },
    hit(e) { if (e.kind === 'serve') { UI.tip(''); UI.call(''); } if (e.kind === 'special' && freeze > 0) { const f = onThaw; onThaw = () => { f && f(); onHit(e); }; } else onHit(e); },
    special(e) { const c = e.side ? cur.foe : save.char; UI.cut(e.side, c); S.fx('charge'); UI.talk('special', true); P[e.side].play('charge', 0.8); P[e.side].feel('star', 1.6); P[1 - e.side].feel('wow', 1.4); hold(0.8, () => { S.fx('special'); UI.flash(D.CHARS[c].color, 0.55); W.shake = 0.35; W.punch = 6; buzz([20, 30, 60]); W.fx.burst('star', sim.ball.x, sim.ball.y, sim.ball.z, 22, { color: ['#ffe14a', '#ffffff', D.CHARS[c].color], speed: 8, size: 0.42 }); }); },
    bounce(e) { const sp = sim.ball.special, m = sp === 'meteor' && e.n === 1; W.bounceFx(e.x, e.z, m, e.n === 1 && !e.inn ? '#ff8f8f' : '#ffffff'); S.fx('bounce', { v: e.dead ? 0.5 : 1 }); if (m) { S.fx('boom'); W.shake = 0.6; buzz(60); } },
    net() { S.fx('net'); W.netHit = 1; }, netin(e) { S.fx('net'); W.netHit = 0.6; UI.pop('ネットイン!', ...near(sim.ball.x, 1.2, 0), { size: 30, color: '#a8f0ff' }); },
    whiff(e) { S.fx('whiff'); P[e.side].hit(new T3.Vector3(P[e.side].root.position.x + 0.8, 1, P[e.side].root.position.z + (e.side ? 0.6 : -0.6)), false); if (e.side === 0 && sim.mode === 'duo') UI.pop('早い!', ...near(sim.a[0].x, 1.6, sim.a[0].z), { size: 28, color: '#b9d3ff' }); else if (e.side === 0) { UI.pop('早い!', ...near(sim.a[0].x, 1.6, sim.a[0].z), { size: 28, color: '#b9d3ff' }); UI.talk('whiff'); } else P[1].feel('hit', 0.8); },
    mine(e) { const p = P[e.i]; if (sim.mode !== 'duo' || e.side || sim.rally < 2 || (!e.mid && e.i)) return; if (e.mid) { const [x, y] = near(sim.a[e.i].x, 2.5 * p.scale / 1.28, sim.a[e.i].z, 0); UI.pop(e.i ? 'まかせて!' : 'おねがい!', e.i ? x : near(sim.a[2].x, 2.4, sim.a[2].z, 0)[0], y, { size: 22, r: 0, d: 0.8, color: e.i ? '#a8f0ff' : '#ffe98a' }); } },
    leave(e) { UI.pop('アウト!', ...near(sim.a[e.i].x, 2.3, sim.a[e.i].z, 0), { size: 22, r: 0, d: 0.7 }); },
    foot(f) { if (sim.o.manual && f.split && f.n >= 3) { P[0].play('split', 0.45); UI.pop('ぴたっ', ...near(f.x, 0.2, f.z, -20), { size: 20, r: 0, d: 0.7, color: '#8ff0c4' }); } },
    drill(e) { if (M.dojo) M.dojo.result(e); },
    missed(e) { if (e.out) { UI.pop('見送り!', ...near(sim.a[0].x, 1.6, sim.a[0].z), { size: 26, color: '#8ff0c4' }); return; } if (!e.again) UI.pop('スカッ', ...near(sim.a[0].x, 1.6, sim.a[0].z), { size: 28, color: '#b9d3ff' }); },
    face(e) { S.fx('boing'); hold(0.14); W.shake = 0.3; buzz([30, 20, 40]); UI.pop('もふっ', ...near(e.x, e.y, e.z, 30), { size: 46, color: '#ff8fb0', edge: '#ffffff', d: 1.1 }); W.fx.burst('star', e.x, e.y, e.z, 12, { color: ['#ffe14a', '#ffffff'], speed: 4 }); },
    slow(e) { if (e.id === 'ice') { const b = sim.ball; W.iceSpot.visible = true; W.iceSpot.position.set(b.x, 0.028, b.z); W.iceT = 3; S.fx('ice'); W.fx.burst('star', b.x, 0.2, b.z, 14, { color: '#c8f4ff', speed: 4 }); UI.pop('つるっ!', ...near(b.x, 0.5, b.z), { size: 38, color: '#c8f4ff' }); } },
    stop() { S.fx('stop'); UI.pop('ピタッ', ...near(sim.ball.x, sim.ball.y, sim.ball.z), { size: 42, color: '#b8f58a' }); }, unstop() { S.fx('whiff'); W.shake = 0.12; }, reveal() { W.fx.burst('puff', sim.ball.x, 0.4, sim.ball.z, 10, { size: 0.3, speed: 3, g: 0, life: 0.35 }); },
    gauge(e) { if (e.side === 0) { S.fx('gauge'); UI.pop('ひっさつ OK!', innerWidth - 110, innerHeight - 150, { size: 26, color: '#ffe14a', d: 1.2 }); } },
    armed() { S.fx('arm'); P[0].feel('star', 1.2); buzz(20); },
    super() { P[1].feel('focus', 1); },
    score() {}, bowl(e) { S.fx('unlock'); UI.pop('+5', ...near(e.x, 0.6, e.z), { size: 44, color: '#ffe14a', edge: '#e0356b' }); W.fx.burst('star', e.x, 0.3, e.z, 16, { color: ['#ffe14a', '#ff8fb0'], speed: 5 }); UI.talk('bowl'); },
    point: onPoint, over(e) { run(sim.mode === 'duo' ? finishDuo(e.winner) : finish(e.winner)); }
  };

  /* ---- 試合のあと ---- */
  function* finish(winner) {
    yield 1.5; if (!sim) return; const s = sim, c = cur; UI.tip(''); hint.style.opacity = 0;
    save.tot.perfect += s.stats.perfect;
    if (c.kind === 'endless') {
      const best = s.points > save.best, star = Math.max(3, Math.round(s.points * 0.6)); if (best) save.best = s.points; save.star += star; if (s.points >= 50) UI.award('e50'); if (s.points >= 150) UI.award('e150'); store();
      stand(0, best); S.fx(best ? 'fanfare' : 'defeat'); const pt = s.points;
      const rank = pt < 15 ? 'たまごクラス' : pt < 40 ? 'ひよこクラス' : pt < 80 ? 'もふもふクラス' : pt < 150 ? 'ふわふわ名人' : pt < 300 ? 'もふもふ仙人' : '空とぶ毛玉';
      UI.show('result', { title: best ? '新記録!' : '終了', win: best, line: `${pt}点 「${rank}」`, stats: [['最長ラリー', s.stats.maxRally], ['ジャスト', s.stats.perfect], ['ベスト', save.best]], star, next: ['もう一度', 'endless'] }); return;
    }
    const m = D.LADDER[c.i], win = winner === 0; let star = win ? m.prize : Math.round(m.prize * 0.2) + s.score[0] * 2, join = null, note = '', next = ['もう一度', 'match', c.i], line, last = false;
    star += s.stats.face * 5;
    if (win) {
      save.tot.win++; UI.award('first'); if (s.score[1] === 0) UI.award('zero'); if (c.mpFoe) UI.award('come'); line = m.win;
      if (c.i === save.step) { save.step++; save.lost = 0; if (!save.chars.includes(m.foe)) { save.chars.push(m.foe); join = m.foe; } if (save.step >= D.LADDER.length) { last = true; UI.award('king'); if (save.lap) UI.award('all'); save.lap++; save.step = 0; } }
      next = last ? ['次へ', 'ending'] : ['次の試合へ', 'vs', Math.min(c.i + 1, 6)];
    } else { line = m.lose; if (c.i === save.step) { save.lost++; note = D.STYLE[m.foe].lose + (save.lost > 1 ? '。次は相手が少し控えめです' : ''); } }
    save.star += star; store(); stand(win ? 0 : 1, true, join); S.play('menu'); S.fx(win ? 'fanfare' : 'defeat');
    UI.show('result', { title: win ? '勝ち!' : 'ナイスゲーム!', win, line, stats: [['スコア', `${s.score[0]}-${s.score[1]}`], ['最長ラリー', s.stats.maxRally], ['ジャスト', s.stats.perfect]], star, join, note, next });
  }
  let rematch = null;
  function* finishDuo(winner) {
    yield 2.2; if (!sim) return; const s = sim, c = cur, win = winner === 0, man = !!s.o.manual, base = LV[c.lv].prize; UI.tip(''); hint.style.opacity = 0;
    let star = Math.round(win ? base : base * 0.35) + s.score[0]; save.tot.perfect += s.stats.perfect; if (win) { save.tot.win++; UI.award('first'); if (s.score[1] === 0 && s.score[0] >= 11) UI.award('golden'); if (c.mpFoe) UI.award('come'); }
    if (s.stats.kitchen) save.tot.clean = 0; else if (!c.daily) { save.tot.clean = (save.tot.clean || 0) + 1; if (save.tot.clean >= 10) UI.award('clean10'); }
    const rep = C.report(s, save.last[c.lv], man); if (!rep.few) save.last[c.lv] = Object.assign({}, save.last[c.lv], rep.now); rematch = { foes: c.foes, stage: c.stage };
    if (rep.fix && !c.daily) { const d = M.drills.SHOTS.find(q => q.id === rep.fix.drill); if (d) save.advice = Object.assign({}, save.advice, { sk: d.sk }); }
    const T0 = win ? '勝ち!' : 'ナイスゲーム!', score = `${s.score[0]}-${s.score[1]}`;
    if (c.daily) { const day = M.dojo.dailyDone(c.daily); star = Math.round(star / 2); save.star += star; store(); standDuo(win, c); UI.show('card', Object.assign({ win, score, gain: star + day.star }, day)); S.play('menu'); S.fx('fanfare'); return; }
    save.star += star; store(); standDuo(win, c); S.play('menu'); S.fx(win ? 'fanfare' : 'defeat');
    UI.show('review', { win, title: T0, score, star, rep, lv: c.lv });
  }
  function standDuo(win, c) {
    acts = []; UI.quiet(false); $('cut').hidden = true; UI.hud(null); UI.clearFx(); P.forEach(drop); P = []; sim = null; rings(false); W.land.visible = false; ghost(false); W.setWide(false); W.net.visible = false; freeze = 0; slowT = 0; W.heat = S.heat = 0; S.fast = 1;
    const me = put(save.char, { x: -0.85, z: 1.4, face: 0.18 }, { paddle: save.paddle, big: save.char === 'hiyo' ? 1.15 : 1 }), pt = put(c.mate, { x: 0.85, z: 1.4, face: -0.18, hand: -1 }, { paddle: 'std', big: c.mate === 'hiyo' ? 1.15 : 1 }); [me, pt].forEach(a => { a.ch.feel('happy', 999); a.ch.play(win ? 'joy' : 'wave'); });
    foc = { x: 0, y: 1.2, z: 1.2, d: 11.8, h: 1.6, ly: -2.6 * Math.max(1, 0.62 / W.aspect) / 1.35, a: 0, snap: true }; W.mode = 'focus'; W.stage.crowd.cheer = 1.2;
    run((function* () { for (;;) { if (win) W.fx.burst('star', 0, 2, 1.4, 5, { color: ['#ff8fb0', '#ffe14a', '#ffffff'], speed: 3, up: 2, g: 3, life: 1.3, size: 0.34 }); yield 0.8; } })());
  }
  function party(ok) { // 道場の終わり: 自分とカメ審判
    W.net.visible = false; const me = put(save.char, { x: -0.95, z: 1.4, face: 0.2 }, { paddle: save.paddle, big: save.char === 'hiyo' ? 1.1 : 1 }), k = put('kame', { x: 1.0, z: 1.2, face: -0.2 }); me.ch.feel('happy', 999); k.ch.feel('happy', 999); me.ch.play(ok ? 'joy' : 'wave'); k.ch.play('wave');
    foc = { x: 0, y: 1.2, z: 1.2, d: 11.4, h: 1.6, ly: -2.5 * Math.max(1, 0.62 / W.aspect) / 1.35, a: 0, snap: true }; W.mode = 'focus'; UI.hud(null); UI.drill(null); UI.clearFx();
  }
  function stand(w, cheer, join) { // 結果画面のポーズ
    const [a, b] = [save.char, cur.foe]; acts = []; UI.quiet(false); $('cut').hidden = true; UI.hud(null); UI.clearFx(); P.forEach(drop); P = []; sim = null; rings(false); W.land.visible = W.bowl.visible = false; W.net.visible = false; freeze = 0; slowT = 0; W.heat = 0; S.heat = 0; S.fast = 1;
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

  /* ---- ガイド(輪っか・着地点・ヒント) ---- */
  function rings(v) { W.ringA.visible = W.ringB.visible = W.ringC.visible = v; if (!v) W.ringD.visible = false; if (!v) hint.style.opacity = 0; }
  /* 色だけに頼らない: 形(二重の輪)・記号・文字でも区別できるようにする */
  const ink = 'color:#3a2430;border-color:#3a2430;background:';
  const HUE = { none: ['#ffffff', '', ''], high: ['#e8003a', '▲ 上フリックで打つ', 'color:#fff;border-color:#fff;background:#d10034'], tap: ['#00a7a0', '● タップで落とす', ink + '#a5f3ea'], flick: ['#ffc400', '↑ 上フリック', ink + '#ffd84d'], lob: ['#ffc400', '↓ 下フリックで深く', ink + '#ffd84d'], wait: ['#ffffff', 'はずむまで待つ', ink + '#ffffff'], out: ['#3a2430', '× 見送ればアウト', 'color:#fff;border-color:#fff;background:#3a2430'] };
  /* この球の、おすすめの打ち方 */
  function advise(p, out) {
    if (out && p.vol) return 'out';
    if (sim.mode === 'duo') { const c = Object.assign(sim.ctx(sim.a[0]), { x: p.x, y: p.y, z: p.z, v: p.v || 0, vol: p.vol }), l = M.tactics.light(c), k = l.best[0]; return k === 'smash' ? 'high' : SOFT.includes(k) ? 'tap' : k === 'deep' || k === 'lob' ? (c.shot === 2 ? 'lob' : 'flick') : 'flick'; }
    return p.high ? 'high' : (p.y < 0.8 && p.z < 3.3) || (sim.rally === 2 && sim.a[1].z > -3.8) ? 'tap' : 'flick';
  }
  /* 立つ場所の足あと。色は自分たちの球の出来 */
  const ghost = v => { if (!W.spot) { W.spot = GD.spot(); W.scene.add(W.spot); } W.spot.visible = !!v; };
  function footprint(dt) {
    const g = sim.goal, on = sim.mode === 'duo' && !sim.o.drill && g && hintLv() > 0 && sim.state === 'rally' && !sim.a[0].plan; ghost(on); if (!on) return; const k = 1 - Math.pow(0.001, dt || 0), q = W.spot.position; if (Math.hypot(q.x - g.x, q.z - g.z) > 3) q.set(g.x, 0.036, g.z); q.x += (g.x - q.x) * k; q.z += (g.z - q.z) * k;
    W.spot.material.color.set({ green: '#7dffcf', yellow: '#ffe14a', red: '#ff9aa8' }[g.th] || '#ffffff'); W.spot.material.opacity = sim.o.manual ? 0.95 : 0.5;
  }
  function guides(dt) {
    W.bowl.visible = !!sim.bowl; if (sim.bowl) { W.bowl.position.set(sim.bowl.x, 0.03, sim.bowl.z); W.bowl.rotation.z += dt * 0.6; }
    if (W.iceT > 0 && (W.iceT -= dt) <= 0) W.iceSpot.visible = false;
    const b = sim.ball, live = sim.state === 'rally' && b.hitter === 1 && freeze <= 0, p = sim.a[0].plan, L = sim.land, out = live && L && !sim.inCourt(L.x, L.z) && b.bounces === 0;
    footprint(dt); W.land.visible = !!(sim.state === 'rally' && L && b.bounces === 0 && (b.hitter === 0 || hintLv() > 0)); if (W.land.visible) { W.land.position.set(L.x, 0.034, L.z); W.land.scale.setScalar(1 + Math.sin(sim.t * 14) * 0.12); W.land.material.color.set(out && hintLv() === 2 ? '#3a2430' : b.hitter ? '#ffffff' : '#ffe14a'); W.land.material.opacity = b.hitter ? 0.9 : 0.55; }
    if (!live || !p || sim.a[0].swing) return rings(false);
    const d = (p.t - sim.t) / sim.tempo; if (d > 1.15 || d < -0.12) return rings(false);
    if (guides.key !== p) { guides.key = p; guides.kind = advise(p, out); } const lv = hintLv(), wait = !p.vol && b.bounces === 0 && Math.abs(p.bz) < COURT.K && b.y > 0.9, kind = lv ? (wait ? 'wait' : guides.kind) : 'none', [col, txt, sty] = HUE[kind];
    rings(true); for (const r of [W.ringA, W.ringB, W.ringC]) { r.position.set(p.x, p.y, p.z); r.quaternion.copy(W.cam.quaternion); }
    const hot = Math.abs(d) < 0.055 * sim.me.win * sim.window(p.v) + 0.012, k = W.wide ? 0.88 : 1; W.ringA.scale.setScalar(k); W.ringC.scale.setScalar(k); W.ringA.material.color.set(hot ? '#ffffff' : col); W.ringC.material.color.set(col); W.ringC.material.opacity = hot ? 0.75 : 0.22; W.ringB.material.color.set(col); W.ringB.scale.setScalar(k * Math.min(1.3, 0.4 + Math.max(0, d) * 0.95)); W.ringB.material.opacity = Math.min(1, (1.2 - d) * 1.6);
    W.ringD.visible = kind === 'high'; if (W.ringD.visible) { W.ringD.position.copy(W.ringA.position); W.ringD.quaternion.copy(W.cam.quaternion); W.ringD.scale.setScalar(k * 1.35); }
    if (lv === 2 && d < 0.95) { const [x, y] = W.project(p.x, p.y, p.z); if (hint.textContent !== txt) { hint.textContent = txt; hint.style.cssText = sty; hint.w = hint.offsetWidth; } hint.style.opacity = 1; hint.style.transform = `translate(${clamp(x - hint.w / 2, 6, innerWidth - hint.w - 6)}px,${Math.min(innerHeight - 60, y + 76)}px)`; } else hint.style.opacity = 0;
  }

  /* ---- 操作 ---- */
  const can = () => sim && !paused && freeze <= 0;
  let clk = { ms: 0, t: 0, rate: 1 }, pend = null, from = null; // clk: 最後のフレームの実時刻と試合時刻
  const at = ms => (sim ? Math.min(sim.t + 0.02, clk.t + ((ms - clk.ms) / 1000) * clk.rate) : 0);
  function act(kind, aim, when, redo) {
    if (sim && !paused && freeze > 0) { pend = [kind, aim, performance.now()]; return; } // 演出で止まっている間の入力は、120msだけ覚えておく
    if (!can()) return; if (sim.state === 'serve' && sim.stateT < (sim.mode === 'duo' ? 0.95 : 0.4)) { if (sim.mode === 'duo' && sim.sv === 0) UI.pop('スコアを言い終えてから', innerWidth / 2, innerHeight * 0.62, { size: 20, r: 0 }); return; } // コールの前には打てない
    if (redo) sim.a[0].swing = null; const r = sim.swing(kind, aim, when); if (r && r !== 'refine' && r !== 'whiff' && r !== 'kitchen') hint.style.opacity = 0;
  }
  const ahead = () => { if (sim && sim.free) { from = null; sim.walk(null, M.tactics.C.LINE); } };
  const pad = new M.Pad({ hand: save.hand, width: innerWidth, phase: () => (!sim || sim.state === 'serve' ? 'serve' : sim.free ? 'move' : 'hit'),
    out: {
      shot: (kind, aim, on, redo) => act(kind, aim, at(on), redo), touch: on => sim && sim.touch(on), hold: ahead, stop() { from = null; if (sim && sim.halt) sim.halt(); },
      drag(dx, dy) { if (!sim || !sim.free) return; const a = sim.a[0]; from = from || { x: a.x, z: a.z }; sim.walk(Math.abs(dx) > 14 ? from.x + (dx - Math.sign(dx) * 14) * 0.03 : null, dy > 26 ? from.z + (dy - 26) * 0.05 : M.tactics.C.LINE); },
      slowTap() { if (save.hintLv && sim && sim.state === 'rally') UI.pop('軽く「トン」でOK', innerWidth / 2, innerHeight * 0.62, { size: 20, r: 0 }); }
    } });
  const dojo = (f, e) => M.dojo && M.dojo[f](e.clientX, e.clientY);
  const pd = e => { S.unlock(); e.preventDefault(); from = null; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* 合成イベント */ } if (!dojo('down', e)) pad.down(e.pointerId, e.clientX, e.clientY, e.timeStamp); };
  const pm = e => { const c = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (c.length ? c : [e]).forEach(q => pad.move(e.pointerId, q.clientX, q.clientY, q.timeStamp)); };
  const pu = e => { S.unlock(); if (!dojo('up', e)) pad.up(e.pointerId, e.clientX, e.clientY, e.timeStamp, e.type === 'pointercancel'); }; // iOSの音の許可は、離した時に通る
  cv.addEventListener('pointerdown', pd); cv.addEventListener('pointermove', pm); cv.addEventListener('pointerup', pu); cv.addEventListener('pointercancel', pu);
  // ひっさつボタン: 満タンの時の「トン」だけがボタン。払いはコートと同じに扱う
  let sp0 = null; const spB = $('spB');
  spB.addEventListener('pointerdown', e => { sp0 = sim && sim.gauge[0] >= 100 && !sim.armed[0] ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; if (!sp0) pd(e); else e.preventDefault(); });
  spB.addEventListener('pointermove', e => { if (sp0 && Math.hypot(e.clientX - sp0.x, e.clientY - sp0.y) > 14) { pad.down(e.pointerId, sp0.x, sp0.y, sp0.t); sp0 = null; } if (!sp0) pm(e); });
  spB.addEventListener('pointerup', e => { if (sp0) { sp0 = null; S.unlock(); if (can()) sim.arm(); } else pu(e); }); spB.addEventListener('pointercancel', e => { sp0 = null; pu(e); });
  $('rotB').addEventListener('click', () => { document.body.dataset.wide = 1; });
  for (const k of ['pauseB', 'pauseB2']) $(k).addEventListener('click', () => pause(true));
  const keys = {};
  addEventListener('keydown', e => { if (e.repeat) return; keys[e.key] = 1; const aim = (keys.ArrowRight ? 0.8 : 0) - (keys.ArrowLeft ? 0.8 : 0); if (!sim) return; S.unlock(); const k = { ' ': 'drive', ArrowUp: 'drive', ArrowDown: 'lob', z: 'dink', Enter: 'dink' }[e.key]; if (k && !UI.cur) { e.preventDefault(); act(k, aim); } if (e.key === 'x' && can()) sim.arm(); if (e.key === 'w') ahead(); if (e.key === 'Escape') pause(!paused); });
  addEventListener('keyup', e => { delete keys[e.key]; if (e.key === 'w' && sim && sim.halt) sim.halt(); });
  document.addEventListener('gesturestart', e => e.preventDefault());
  function pause(v) { if (!(sim || (M.dojo && M.dojo.ses)) || (v && sim && sim.over()) || (UI.cur && UI.cur !== 'pause' && UI.cur !== 'ask')) return; if (v && UI.cur === 'ask') return; paused = v; UI.show(v ? 'pause' : null); if (!v) S.unlock(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if ((sim || M.dojo.ses) && !UI.cur) pause(true); S.sleep(true); } else S.sleep(false); });
  const fit = () => { if (W) { W.resize(); step.still = false; pad.width = innerWidth; } };
  addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 350)); // iOSは直後の大きさが古いことがある
  let lostT = 0;
  cv.addEventListener('webglcontextlost', () => { pause(true); lostT = setTimeout(() => UI.pop('画面が戻らないときは、ページを開き直してください', innerWidth / 2, innerHeight * 0.3, { size: 18, d: 8, r: 0 }), 4000); });
  cv.addEventListener('webglcontextrestored', () => { clearTimeout(lostT); step.still = false; });

  /* ---- 画面からの指示 ---- */
  Object.assign(UI.on, {
    home, ladder: () => menu('ladder'), chars: () => menu('chars'), shop: () => menu('shop'), awards: () => menu('awards'), settings: () => menu('settings'),
    vs, match: i => (save.taught ? match(i) : lesson(() => match(i))), endless: () => (save.taught ? endless() : lesson(endless)), lesson: () => lesson(), ending,
    duo: () => menu('duo'), dojo: t => menu('dojo', t || 'rule'), tab: t => UI.show('dojo', t), words: c => UI.show('dojo', 'words:' + c),
    opt(v) { const [k, x] = v.split('='); save.duo[k] = x === 'true' ? true : x === 'false' ? false : /^\d+$/.test(x) ? +x : x; if (k === 'rally' && save.duo.rally) save.duo.pts = 11; store(); UI.show('duo'); },
    startDuo: () => (save.taught ? doubles() : lesson(() => doubles())), again: () => doubles(rematch), daily: () => (save.taught ? M.dojo.daily() : lesson(() => M.dojo.daily())),
    quiz: () => M.dojo.quiz({ n: 5 }), shot: id => M.dojo.shot(id), move: id => M.dojo.move(id), ans: i => M.dojo.answer(i), next: () => M.dojo.next(), replay: () => M.dojo.replay(), redo: () => M.dojo.again(), drillOf: id => (M.drills.SHOTS.some(d => d.id === id) ? M.dojo.shot(id) : M.dojo.move(id)),
    advice(v) { if (save.advice) { save.advice.done = true; if (v === 'yes') { save.star += 20; save.tot.used = (save.tot.used || 0) + 1; } } store(); home(); }, nums: () => UI.show('review', Object.assign({}, UI.arg, { open: !UI.arg.open })), hintLv: v => { save.hintLv = +v; if (+v === 3) save.fade = { lv: 2, run: 0, bad: 0 }; store(); UI.show('settings'); }, hand: v => { save.hand = pad.hand = v; store(); UI.show('settings'); document.body.classList.toggle('left', v === 'L'); },
    pickChar(k) { if (save.chars.includes(k)) { save.char = k; store(); } UI.show('chars', k); },
    paddle(id) { const p = D.PADDLES.find(q => q.id === id); if (!save.paddles.includes(id)) { if (save.star < p.price) { S.fx('back'); return; } save.star -= p.price; save.paddles.push(id); S.fx('unlock'); } save.paddle = id; store(); UI.show('shop'); },
    toggle(k) { save[k] = !save[k]; if (k === 'calm') save.calmSet = true; store(); UI.apply(); UI.show(UI.cur); },
    askWipe: () => UI.show('settings', 'ask'), wipe() { try { localStorage.removeItem('mofu-open-v1'); } catch (e) { /* なし */ } Object.assign(save, UI.fresh(), { star: 0, paddles: ['std'], paddle: 'std', char: 'ham', chars: ['ham'], step: 0, lap: 0, awards: [], best: 0, lost: 0, taught: false, tot: { win: 0, rally: 0, perfect: 0, face: 0, games: 0 } }); home(); },
    resume: () => pause(false), quit: home
  });

  /* ---- 毎フレーム ---- */
  let last = 0, sumT = 0, frames = 0, base = null, capped = false, errN = 0;
  function frame(now) { if (!M.manual) requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; try { step(dt); errN = 0; } catch (e) { console.error(e); if (++errN === 30) home(); } perf(dt); } // 先に次を予約: 1回の失敗で全部を止めない
  /* 重ければ画質を下げる。下げても速くならなければ、端末側の30fps制限(低電力モード)とみなして元に戻す */
  function perf(dt) {
    if (M.manual || document.hidden || capped) return; frames++; sumT += dt; if (frames < 90) return;
    const avg = sumT / frames; frames = sumT = 0;
    if (base && avg < base.avg * 0.85) { base = null; return; } if (avg < 0.026) { base = null; return; }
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
        if (pend) { const q = pend; pend = null; if (performance.now() - q[2] < 120) act(q[0], q[1]); }
        const h = sim.ball.hitter; sim.step(sd); clk = { ms: performance.now(), t: sim.t, rate: (sim.state === 'rally' ? sim.tempo : 1) * (slowT > 0 ? slowV : 1) };
        if (h === 0 && sim.ball.hitter === 1 && !sim.free) pad.phaseChanged(clk.ms);
        for (const e of sim.drain()) if (sim) EV[e.type] && EV[e.type](e);
      }
    }
    if (sim) {
      const sv = sim.state === 'serve';
      const px = freeze > 0 ? 0 : sim.acc; // まだ計算していない端数の時間だけ、先へずらして描く
      sim.a.forEach((a, i) => { if (!P[i]) return; const f = a.side, p = a.plan, w = sv && sim.sv === i ? (f ? -1 : 1) : a.hand; P[i].update({ x: a.x + a.vx * px, z: a.z + a.vz * px, vx: a.vx, vz: a.vz, face: (P[i].fc = (P[i].fc || 0) + (clamp(Math.atan2(sim.ball.x - a.x, Math.max(1.5, Math.abs(sim.ball.z - a.z))), -0.42, 0.42) * (f ? 1 : -1) - (P[i].fc || 0)) * (1 - Math.pow(0.002, sd || 0)), f ? P[i].fc : Math.PI + P[i].fc), hand: f ? w : -w, soon: p ? (p.t - sim.t) / sim.tempo : 9, high: p && p.y > 1.3, dive: a.dive, slow: a.slow }, sd || (freeze > 0 && P[i].pose === 'charge' ? dt : sd)); });
      P[0].root.visible = W.mode !== 'focus' || !foc || foc.z > 0 || W.cam.position.distanceTo(P[0].root.position) > 11; // 寄りの画面で手前をふさがない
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
    UI.apply(); const p = M.stage.portraits(); UI.faces = p.faces; UI.pads = p.pads; home(); requestAnimationFrame(frame);
  }
  M.dojo.init({ put, run, clearScene, hold, beginDuo, others, party, near, take: a => { drop(a.ch); actors = actors.filter(q => q !== a); }, foc: f => { foc = f; if (f) W.mode = 'focus'; }, doubles, feed: e => onHit(e), get W() { return W; }, get sim() { return sim; }, get P() { return P; } });
  M.game = { step, doubles, get acts() { return acts.length; }, setFoc(f) { foc = f; W.mode = 'focus'; }, get foc() { return foc; }, freeze: () => freeze, get sim() { return sim; }, get P() { return P; }, get W() { return W; }, lesson, match, endless, home, vs, ending };
  const fonts = document.fonts ? Promise.race([document.fonts.load('30px "Mochiy Pop One"', 'もふもふオープン'), new Promise(r => setTimeout(r, 1500))]).catch(() => {}) : Promise.resolve();
  fonts.then(() => setTimeout(boot, 30));
})(window);
