/* もふもふオープン: 操作・演出・大会の進行 */
(function (root) {
  'use strict';
  const M = root.MOFU, D = M.data, S = M.sound, UI = M.ui, { save, store, $ } = UI, T3 = root.THREE;
  const { Sim, COURT, clamp } = M.sim, { Char } = M.models;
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
    W.land.visible = W.bowl.visible = W.iceSpot.visible = false; rings(false); W.net.visible = true; W.heat = 0; S.heat = 0; S.fast = 1; UI.hud(null); UI.clearFx(); UI.quiet(false); $('cut').hidden = true;
  }
  function put(id, st, o) { const ch = new Char(id, o); W.scene.add(ch.root); const a = { ch, st: Object.assign({ x: 0, z: 0, vx: 0, vz: 0, face: 0, hand: 1, soon: 9 }, st) }; actors.push(a); for (let i = 0; i < 12; i++) ch.update(a.st, 1 / 60); return a; }
  const big = id => (id === 'hiyo' ? 1.7 : 1);

  /* ---- タイトル ---- */
  function home() {
    clearScene(); W.setStage(['meadow', 'ice', 'pond', 'roof', 'bamboo', 'festival', 'sky'][save.lap ? 6 : Math.min(save.step, 6)]); W.net.visible = false;
    const me = put(save.char, { x: 0, z: 3.2, face: 0.12 }, { paddle: save.paddle }); me.ch.play('wave');
    const rest = Object.keys(D.CHARS).filter(k => k !== save.char); const spots = [[-1.7, 1.5], [1.75, 1.4], [-3, -0.4], [3.05, -0.5], [-1.15, -1.1], [1.2, -1.2], [0, -4.4]];
    rest.sort((a, b) => (a === 'hiyo') - (b === 'hiyo')).forEach((k, i) => { const a = put(k, { x: spots[i][0], z: spots[i][1], face: -spots[i][0] * 0.09 }, { big: k === 'hiyo' ? 1.6 : 1 }); a.lag = i * 0.37; });
    const tall = Math.min(1, W.aspect / 0.62);
    foc = { x: 0, y: 1, z: 2.4, d: 9.6, h: 2.9, ly: 0.05 - (1 - tall) * 0.2, a: 0, snap: true }; W.mode = 'focus';
    run((function* () { for (;;) { yield 1.4 + Math.random() * 1.6; const a = actors[(Math.random() * actors.length) | 0]; a.ch.play(Math.random() < 0.3 ? 'spin' : 'joy', 0.9); a.ch.feel('happy', 1.1); if (a.ch === me.ch) { yield 1; me.ch.play('wave'); } } })());
    UI.show('title'); S.play('title');
  }
  const menu = (name, a) => { UI.show(name, a); S.play('menu'); };

  /* ---- 試合の準備 ---- */
  function begin(o) {
    P.concat(actors.map(a => a.ch)).forEach(drop); actors = [];
    const pad = D.PADDLES.find(p => p.id === save.paddle) || D.PADDLES[0], c = D.CHARS[save.char].me, m = pad.mod;
    const me = { speed: c.speed * (m.speed || 1), pow: c.pow * (m.pow || 1), win: c.win * (m.win || 1) * (1 + (o.help || 0) * 0.08), gauge: c.gauge * (m.gauge || 1) };
    sim = new Sim(Object.assign({ me, special: [D.CHARS[save.char].special, (D.CHARS[o.foe] || {}).special || 'curve'] }, o.sim));
    P = [new Char(save.char, { paddle: save.paddle, big: big(save.char) > 1 ? 1.25 : 1 }), new Char(o.foe, { paddle: 'std', big: big(o.foe) })];
    P.forEach(p => W.scene.add(p.root)); cur = Object.assign({ snd: pad.snd, mpFoe: false }, o);
    UI.quiet(true); UI.show(null); UI.hud(sim.mode, save.char, D.CHARS[o.foe] ? o.foe : 'ham', o.sim.target ? `${o.sim.target}点先取` : ''); W.mode = 'play'; foc = null; track = [];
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
      if (help) { yield 1.2; UI.pop('カメさんのおなさけ: すこし手加減!', innerWidth / 2, innerHeight * 0.55, { size: 20, d: 1.8, r: 0 }); }
    })());
  }
  function endless() {
    clearScene(); const foes = Object.keys(D.CHARS).filter(k => k !== save.char), foe = foes[(Math.random() * foes.length) | 0], st = Object.keys(D.STAGES);
    W.setStage(st[(Math.random() * st.length) | 0]); S.play('endless');
    begin({ kind: 'endless', foe, sim: { mode: 'endless', tempo: 0.92, foe: { speed: 7 }, ai: { sp: 10.8, dink: 0.4, lob: 0.16, aggro: 0.35, place: 0.55, gauge: 0 } } }); W.mode = 'snap';
    run((function* () { sim.startRally(); UI.banner('むげんラリー!', { color: '#ffd23e', size: 48 }); S.fx('whistle'); yield 1.2; UI.tip('<b>まとをねらおう</b>まとに落とすと5点。3回ミスしたらおしまい'); yield 5; UI.tip(''); })());
  }

  /* ---- れんしゅう ---- */
  function lesson(next) {
    clearScene(); W.setStage('meadow'); S.play('menu'); begin({ kind: 'lesson', foe: 'kame', sim: { mode: 'lesson', tempo: 0.8 } }); W.mode = 'snap';
    const steps = [
      { feed: 'deep', want: ['drive', 'smash'], n: 2, tip: '<b>輪っかが重なったら、上にフリック!</b>ななめに払うと、その方向へ飛びます', no: '上に向かって、シュッと払ってみよう' },
      { feed: 'low', want: ['dink'], n: 2, tip: '<b>低い球は、タップで「ちょこん」</b>画面の右を押せば右、左を押せば左に落ちます', no: '払わずに、軽くタップしてみよう' },
      { feed: 'pop', want: ['smash'], n: 2, tip: '<b>赤い輪っかは、スマッシュのチャンス!</b>思いきり上にフリック!', no: '高いうちに、上へフリック!' },
      { feed: 'tempt', want: ['drive', 'smash', 'dink', 'lob', 'float'], n: 1, tip: '<b>ピンクの場所は「キッチン」</b>この中では、バウンドを待ってから打つルールです', no: 'あわてず、1回はずむまで待とう' },
      { feed: 'deep', want: ['lob'], n: 1, tip: '<b>下にフリックすると、高いロブ</b>前に出てきた相手の頭をこえます', no: '下に向かって、シュッと払ってみよう' }
    ];
    run((function* () {
      yield 0.5;
      for (const st of steps) {
        let ok = 0, miss = 0; UI.tip(st.tip); yield 1.7;
        while (ok < st.n) {
          lastEnd = null; cur.last = null; sim.feed(st.feed); yield () => lastEnd;
          const good = cur.last && st.want.includes(cur.last.kind) && lastEnd.winner === 0;
          if (good) { ok++; UI.banner(ok < st.n ? 'その調子!' : 'ばっちり!', { size: 48, color: '#ffd23e', d: 1 }); S.fx('win'); P[1].play('joy', 0.9); P[0].feel('happy', 1); yield 1.0; }
          else { miss++; UI.tip(st.tip + `<span style="color:#d6336c;display:block">${lastEnd.reason === 'kitchen' ? 'キッチン違反! 1回はずむまで待とう' : st.no}</span>`); yield 1.2; if (miss >= 5) break; }
        }
      }
      UI.tip('<b>これで準備ばんたん!</b>ゲージがたまったら、右下のボタンで「ひっさつ」も出せるよ'); S.fx('fanfare'); P.forEach(p => p.play('joy', 2)); save.taught = true; store(); yield 2.8;
      next ? next() : home();
    })());
  }

  /* ---- できごと → 演出 ---- */
  const near = (x, y, z, dy) => { const p = W.project(x, y, z); return [p[0], p[1] - (dy || 46)]; };
  const TALLY = ['あわわ', null, 'いいね!', 'ジャスト!'];
  function onHit(e) {
    const pos = new T3.Vector3(e.x, e.y, e.z), me = e.side === 0, smash = e.kind === 'smash', sp = e.kind === 'special';
    P[e.side].hit(pos, smash || (sp && e.y > 1)); W.trailColor = me ? (e.q === 3 ? 'rainbow' : e.q === 2 ? '#ffe14a' : '#ffffff') : smash ? '#ff5d5d' : '#ffffff';
    if (sp) W.trailColor = { cannon: '#ffb36b', curve: '#ff9ec4', ice: '#a8f0ff', stop: '#9be56a', decoy: '#f6ff4d', tornado: '#c4a4ff', fire: '#ff6b2e', meteor: '#ffe14a' }[sim.ball.special] || '#fff';
    S.fx('hit', { rally: e.rally, q: me ? e.q : 1, snd: me ? cur.snd : 'pop', big: smash || sp });
    if (me) {
      cur.last = e;
      if (e.kind !== 'serve') {
        const [x, y] = near(e.x, e.y, e.z, 60), t = e.q === 1 ? (e.diff > 0 ? 'ちょい早い' : 'ちょい遅い') : TALLY[e.q];
        UI.pop(e.q === 3 && sim.combo > 1 ? `ジャスト×${sim.combo}` : t, x, y, { size: e.q === 3 ? 34 : 24, color: ['#b9d3ff', '#ffffff', '#ffe98a', '#ffe14a'][e.q], edge: e.q === 3 ? '#e0356b' : '#3a2430' });
        if (e.kind === 'float' && save.hint) UI.pop('浮いちゃった!', x, y + 34, { size: 19, color: '#b9d3ff' });
      }
      if (e.q === 3) { W.fx.burst(save.paddle === 'flower' ? 'petal' : 'star', e.x, e.y, e.z, 9, { color: ['#ffe14a', '#ff8fb0', '#7fe0ff'], speed: 4 }); buzz(14); W.shake = Math.max(W.shake, 0.05); if (Math.random() < 0.3) UI.talk('perfect'); }
      else if (save.paddle === 'flower') W.fx.burst('petal', e.x, e.y, e.z, 5, { color: ['#ffc2dc', '#ffffff'], speed: 2.4, g: 2, life: 1 });
      if (sim.combo >= 5) UI.award('c5'); if (sim.combo >= 12) UI.award('c12');
      if (e.kind === 'lob') UI.talk('lob'); if (e.kind === 'dink' && Math.random() < 0.18) UI.talk('dink');
    }
    W.fx.add('ring', { x: e.x, y: e.y, z: e.z, size: 0.4, grow: smash || sp ? 13 : 6, life: 0.22, max: 0.22, color: me && e.q === 3 ? '#ffe14a' : '#ffffff', vr: 0 });
    if (smash) { W.shake = 0.2; W.punch = 4; hold(me ? 0.07 : 0.04); if (me) slow(0.45, 0.22); buzz(28); W.fx.burst('puff', e.x, e.y, e.z, 8, { size: 0.4, speed: 5, g: 0, life: 0.3 }); P[1 - e.side].feel('wow', 0.8); W.stage.crowd.cheer = Math.max(W.stage.crowd.cheer, 0.4); }
    else if (e.kind === 'pop') P[1].feel('wow', 0.7);
    if (e.dive) W.fx.burst('puff', P[e.side].root.position.x, 0.15, P[e.side].root.position.z, 9, { size: 0.36, speed: 3, g: 0.5, life: 0.5 });
    if (e.dive && !me) UI.pop('とどいた!', ...near(e.x, e.y, e.z, 40), { size: 24, color: '#a8f0ff' });
    if (sim.mode !== 'lesson') { if (e.rally === 8) UI.talk('r8'); if (e.rally === 12 && sim.mode === 'match') { UI.banner('アツアツラリー!', { size: 44, color: '#ffe14a', edge: '#e0356b' }); UI.talk('r12', true); S.fx('gauge'); } if (e.rally === 20) UI.talk('r20', true); if (e.rally >= 12) UI.award('r12'); if (e.rally >= 25) UI.award('r25'); }
  }
  const WORD = { net: 'ネット!', out: 'アウト!', kitchen: 'キッチン違反!', face: 'がんめん!', winner: '決まった!' };
  function onPoint(e) {
    lastEnd = e; if (sim.mode === 'lesson') { if (e.reason === 'kitchen') { S.fx('whistle'); UI.banner('まだ早い!', { size: 46, color: '#b9d3ff' }); } return; }
    const w = e.winner, l = 1 - w, mine = w === 0, b = sim.ball, sp = b.special && b.hitter === w, smash = b.kind === 'smash' && b.hitter === w;
    const t = WORD[e.reason]; UI.banner(mine || e.reason !== 'winner' ? t : 'とられた!', { color: mine ? '#ffe14a' : '#b9d3ff', edge: mine ? '#e0356b' : '#2b3f7a', size: 58 });
    if (e.pts === 2) UI.pop('アツアツ 2点!', innerWidth / 2, innerHeight * 0.52, { size: 34, color: '#ff8fb0', d: 1.4 });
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
  const EV = {
    ready(e) { S.fx('tick'); if (e.server === 0) UI.tip('<b>あなたのサーブ</b>フリックで打ちだそう'); },
    hit(e) { if (e.kind === 'serve') UI.tip(''); if (e.kind === 'special' && freeze > 0) { const f = onThaw; onThaw = () => { f && f(); onHit(e); }; } else onHit(e); },
    special(e) { const c = e.side ? cur.foe : save.char; UI.cut(e.side, c); S.fx('charge'); UI.talk('special', true); P[e.side].play('charge', 0.8); P[e.side].feel('star', 1.6); P[1 - e.side].feel('wow', 1.4); hold(0.8, () => { S.fx('special'); UI.flash(D.CHARS[c].color, 0.55); W.shake = 0.35; W.punch = 6; buzz([20, 30, 60]); W.fx.burst('star', sim.ball.x, sim.ball.y, sim.ball.z, 22, { color: ['#ffe14a', '#ffffff', D.CHARS[c].color], speed: 8, size: 0.42 }); }); },
    bounce(e) { const sp = sim.ball.special, m = sp === 'meteor' && e.n === 1; W.bounceFx(e.x, e.z, m, e.n === 1 && !e.inn ? '#ff8f8f' : '#ffffff'); S.fx('bounce', { v: e.dead ? 0.5 : 1 }); if (m) { S.fx('boom'); W.shake = 0.6; buzz(60); } },
    net() { S.fx('net'); W.netHit = 1; }, netin(e) { S.fx('net'); W.netHit = 0.6; UI.pop('ネットイン!', ...near(sim.ball.x, 1.2, 0), { size: 30, color: '#a8f0ff' }); },
    whiff(e) { S.fx('whiff'); P[e.side].hit(new T3.Vector3(P[e.side].root.position.x + 0.8, 1, P[e.side].root.position.z + (e.side ? 0.6 : -0.6)), false); if (e.side === 0) { UI.pop('はやい!', ...near(sim.a[0].x, 1.6, sim.a[0].z), { size: 28, color: '#b9d3ff' }); UI.talk('whiff'); } else P[1].feel('hit', 0.8); },
    missed(e) { if (!e.again) UI.pop('スカッ', ...near(sim.a[0].x, 1.6, sim.a[0].z), { size: 28, color: '#b9d3ff' }); },
    face(e) { S.fx('boing'); hold(0.14); W.shake = 0.3; buzz([30, 20, 40]); UI.pop('もふっ', ...near(e.x, e.y, e.z, 30), { size: 46, color: '#ff8fb0', edge: '#ffffff', d: 1.1 }); W.fx.burst('star', e.x, e.y, e.z, 12, { color: ['#ffe14a', '#ffffff'], speed: 4 }); },
    slow(e) { if (e.id === 'ice') { const b = sim.ball; W.iceSpot.visible = true; W.iceSpot.position.set(b.x, 0.028, b.z); W.iceT = 3; S.fx('ice'); W.fx.burst('star', b.x, 0.2, b.z, 14, { color: '#c8f4ff', speed: 4 }); UI.pop('つるっ!', ...near(b.x, 0.5, b.z), { size: 38, color: '#c8f4ff' }); } },
    stop() { S.fx('stop'); UI.pop('ピタッ', ...near(sim.ball.x, sim.ball.y, sim.ball.z), { size: 42, color: '#b8f58a' }); }, unstop() { S.fx('whiff'); W.shake = 0.12; }, reveal() { W.fx.burst('puff', sim.ball.x, 0.4, sim.ball.z, 10, { size: 0.3, speed: 3, g: 0, life: 0.35 }); },
    gauge(e) { if (e.side === 0) { S.fx('gauge'); UI.pop('ひっさつ OK!', innerWidth - 110, innerHeight - 150, { size: 26, color: '#ffe14a', d: 1.2 }); } },
    armed() { S.fx('arm'); P[0].feel('star', 1.2); buzz(20); },
    super() { P[1].feel('focus', 1); },
    score() {}, bowl(e) { S.fx('unlock'); UI.pop('+5', ...near(e.x, 0.6, e.z), { size: 44, color: '#ffe14a', edge: '#e0356b' }); W.fx.burst('star', e.x, 0.3, e.z, 16, { color: ['#ffe14a', '#ff8fb0'], speed: 5 }); UI.talk('bowl'); },
    point: onPoint, over(e) { run(finish(e.winner)); }
  };

  /* ---- 試合のあと ---- */
  function* finish(winner) {
    yield 1.5; if (!sim) return; const s = sim, c = cur; UI.tip(''); hint.style.opacity = 0;
    save.tot.perfect += s.stats.perfect;
    if (c.kind === 'endless') {
      const best = s.points > save.best, star = Math.max(3, Math.round(s.points * 0.6)); if (best) save.best = s.points; save.star += star; if (s.points >= 50) UI.award('e50'); if (s.points >= 150) UI.award('e150'); store();
      stand(0, best); S.fx(best ? 'fanfare' : 'defeat'); const pt = s.points;
      const rank = pt < 15 ? 'たまごクラス' : pt < 40 ? 'ひよこクラス' : pt < 80 ? 'もふもふクラス' : pt < 150 ? 'ふわふわ名人' : pt < 300 ? 'もふもふ仙人' : '空とぶ毛玉';
      UI.show('result', { title: best ? '新記録!' : 'おしまい', win: best, line: `${pt}点 「${rank}」`, stats: [['最長ラリー', s.stats.maxRally], ['ジャスト', s.stats.perfect], ['ベスト', save.best]], star, next: ['もういちど', 'endless'] }); return;
    }
    const m = D.LADDER[c.i], win = winner === 0; let star = win ? m.prize : Math.round(m.prize * 0.2) + s.score[0] * 2, join = null, note = '', next = ['もういちど', 'match', c.i], line, last = false;
    star += s.stats.face * 5;
    if (win) {
      save.tot.win++; UI.award('first'); if (s.score[1] === 0) UI.award('zero'); if (c.mpFoe) UI.award('come'); line = m.win;
      if (c.i === save.step) { save.step++; save.lost = 0; if (!save.chars.includes(m.foe)) { save.chars.push(m.foe); join = m.foe; } if (save.step >= D.LADDER.length) { last = true; UI.award('king'); if (save.lap) UI.award('all'); save.lap++; save.step = 0; } }
      next = last ? ['つぎへ', 'ending'] : ['つぎの試合へ', 'vs', Math.min(c.i + 1, 6)];
    } else { line = m.lose; if (c.i === save.step) { save.lost++; note = save.lost > 1 ? 'カメ審判が、もうすこし手加減してくれるようです' : '浮いた球は打ちこまれます。低い球はタップで返そう'; } }
    save.star += star; store(); stand(win ? 0 : 1, true, join); S.play('menu'); S.fx(win ? 'fanfare' : 'defeat');
    UI.show('result', { title: win ? 'かった!' : 'まけた…', win, line, stats: [['スコア', `${s.score[0]}-${s.score[1]}`], ['最長ラリー', s.stats.maxRally], ['ジャスト', s.stats.perfect]], star, join, note, next });
  }
  function stand(w, cheer, join) { // 結果画面のポーズ
    const [a, b] = [save.char, cur.foe]; acts = []; UI.quiet(false); $('cut').hidden = true; UI.hud(null); UI.clearFx(); P.forEach(drop); P = []; sim = null; rings(false); W.land.visible = W.bowl.visible = false; W.net.visible = false; freeze = 0; slowT = 0; W.heat = 0; S.heat = 0; S.fast = 1;
    const G = b === 'hiyo' ? 1.5 : 1, me = put(a, { x: -1.15 * G, z: 1.4, face: 0.25 }, { paddle: save.paddle }), fo = put(b, { x: 1.15 * G, z: 1.1, face: -0.25 }, { paddle: 'std', big: big(b) }), A = [me, fo][w], B = [me, fo][1 - w];
    A.ch.play(cheer ? 'joy' : 'wave'); A.ch.feel('happy', 999); if (join) { B.ch.play('joy'); B.ch.feel('happy', 999); } else { B.ch.play('sad'); B.ch.feel('sad', 999); }
    foc = { x: 0, y: 1.2, z: 1.2, d: 10.4 * G, h: 1.6, ly: -2.35 * G * Math.max(1, 0.62 / W.aspect) / 1.35, a: 0, snap: true }; W.mode = 'focus'; W.stage.crowd.cheer = 1.2;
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
  function rings(v) { W.ringA.visible = W.ringB.visible = W.ringC.visible = v; if (!v) hint.style.opacity = 0; }
  const HUE = { high: ['#ff4f63', '↑ スマッシュ!'], low: ['#35b85a', 'タップで ちょこん'], mid: ['#ff9f1a', '↑ フリック'], wait: ['#8b8fa8', 'まだまだ…'], out: ['#4b7fd6', '見送ればアウト!'] };
  function guides(dt) {
    W.bowl.visible = !!sim.bowl; if (sim.bowl) { W.bowl.position.set(sim.bowl.x, 0.03, sim.bowl.z); W.bowl.rotation.z += dt * 0.6; }
    if (W.iceT > 0 && (W.iceT -= dt) <= 0) W.iceSpot.visible = false;
    const b = sim.ball, live = sim.state === 'rally' && b.hitter === 1 && freeze <= 0, p = sim.a[0].plan, L = sim.land, out = live && L && !sim.inCourt(L.x, L.z) && b.bounces === 0;
    W.land.visible = !!(sim.state === 'rally' && L && b.bounces === 0 && (b.hitter === 1 || sim.t % 1 < 2)); if (W.land.visible) { W.land.position.set(L.x, 0.034, L.z); W.land.scale.setScalar(1 + Math.sin(sim.t * 14) * 0.12); W.land.material.color.set(out ? '#5b8cff' : b.hitter ? '#ffffff' : '#ffe14a'); W.land.material.opacity = b.hitter ? 0.9 : 0.55; }
    if (!live || !p || sim.a[0].swing) return rings(false);
    const d = (p.t - sim.t) / sim.tempo; if (d > 1.15 || d < -0.12) return rings(false);
    const wait = !p.vol && b.bounces === 0 && Math.abs(p.bz) < COURT.K && b.y > 0.9, kind = out && p.vol ? 'out' : wait ? 'wait' : p.high ? 'high' : p.y < 0.72 && p.z < 3.3 ? 'low' : 'mid', [col, txt] = HUE[kind];
    rings(true); for (const r of [W.ringA, W.ringB, W.ringC]) { r.position.set(p.x, p.y, p.z); r.quaternion.copy(W.cam.quaternion); }
    const hot = Math.abs(d) < 0.055 * sim.me.win * sim.window(p.v) + 0.012; W.ringA.material.color.set(hot ? '#ffffff' : col); W.ringC.material.color.set(col); W.ringC.material.opacity = hot ? 0.75 : 0.22; W.ringB.material.color.set(col); W.ringB.scale.setScalar(0.4 + Math.max(0, d) * 1.75); W.ringB.material.opacity = Math.min(1, (1.2 - d) * 1.6);
    if (save.hint && d < 0.9) { const [x, y] = W.project(p.x, p.y, p.z); if (hint.textContent !== txt) { hint.textContent = txt; hint.style.setProperty('--c', col); hint.w = hint.offsetWidth; } hint.style.opacity = 1; hint.style.transform = `translate(${clamp(x - hint.w / 2, 6, innerWidth - hint.w - 6)}px,${y - 78}px)`; } else hint.style.opacity = 0;
  }

  /* ---- 操作 ---- */
  let track = [], pid = null, down = null, fired = 0;
  const can = () => sim && !paused && freeze <= 0;
  function act(kind, aim, when) { if (!can()) return; const r = sim.swing(kind, aim, when); if (r && r !== 'refine' && r !== 'whiff' && r !== 'kitchen') hint.style.opacity = 0; }
  function flick(e, first) {
    const now = performance.now(); track.push({ x: e.clientX, y: e.clientY, t: now }); while (track.length > 2 && now - track[0].t > 110) track.shift();
    const o = track[0], dx = e.clientX - o.x, dy = e.clientY - o.y; if (Math.hypot(dx, dy) < 26) return;
    const lob = dy > Math.abs(dx) * 0.6, aim = clamp(Math.atan2(dx, Math.abs(dy) + 1) / 0.8, -1, 1);
    if (!fired) { fired = now; act(lob ? 'lob' : 'drive', aim, sim && sim.t - 0.012 * sim.tempo); } else if (now - fired < 80 && sim && sim.a[0].swing) act(lob ? 'lob' : 'drive', aim);
    else if (now - fired > 240) { fired = 0; track = [track[track.length - 1]]; } // 指を離さず、続けて払える
  }
  cv.addEventListener('pointerdown', e => { S.unlock(); e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (x) { /* 合成イベント */ } fired = 0; track = [{ x: e.clientX, y: e.clientY, t: performance.now() }]; down = { t: performance.now(), s: sim ? sim.t : 0, x: e.clientX }; });
  cv.addEventListener('pointermove', e => { if (e.pointerId === pid) (e.getCoalescedEvents ? e.getCoalescedEvents().concat(e).slice(-3) : [e]).forEach(q => flick(q)); });
  const up = e => { if (e.pointerId !== pid) return; pid = null; if (e.type === 'pointerup' && !fired && down && performance.now() - down.t < 260 && sim) act('dink', clamp((down.x / innerWidth - 0.5) * 2.3, -1, 1), Math.max(down.s + 0.03, sim.t - 0.12)); down = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('spB').addEventListener('pointerdown', e => { e.preventDefault(); S.unlock(); if (can()) sim.arm(); });
  $('pauseB').addEventListener('click', () => pause(true));
  const keys = {};
  addEventListener('keydown', e => { if (e.repeat) return; keys[e.key] = 1; const aim = (keys.ArrowRight ? 0.8 : 0) - (keys.ArrowLeft ? 0.8 : 0); if (!sim) return; S.unlock(); const k = { ' ': 'drive', ArrowUp: 'drive', ArrowDown: 'lob', z: 'dink', Enter: 'dink' }[e.key]; if (k && !UI.cur) { e.preventDefault(); act(k, aim); } if (e.key === 'x' && can()) sim.arm(); if (e.key === 'Escape') pause(!paused); });
  addEventListener('keyup', e => { delete keys[e.key]; });
  document.addEventListener('gesturestart', e => e.preventDefault());
  function pause(v) { if (!sim || (UI.cur && UI.cur !== 'pause')) return; paused = v; UI.show(v ? 'pause' : null); if (!v) S.unlock(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (sim && !UI.cur) pause(true); S.sleep(true); } else S.sleep(false); });
  addEventListener('resize', () => W && W.resize());

  /* ---- 画面からの指示 ---- */
  Object.assign(UI.on, {
    home, ladder: () => menu('ladder'), chars: () => menu('chars'), shop: () => menu('shop'), awards: () => menu('awards'), settings: () => menu('settings'),
    vs, match: i => (save.taught ? match(i) : lesson(() => match(i))), endless: () => (save.taught ? endless() : lesson(endless)), lesson: () => lesson(), ending,
    pickChar(k) { if (save.chars.includes(k)) { save.char = k; store(); } UI.show('chars', k); },
    paddle(id) { const p = D.PADDLES.find(q => q.id === id); if (!save.paddles.includes(id)) { if (save.star < p.price) { S.fx('back'); return; } save.star -= p.price; save.paddles.push(id); S.fx('unlock'); } save.paddle = id; store(); UI.show('shop'); },
    toggle(k) { save[k] = !save[k]; if (k === 'calm') save.calmSet = true; store(); UI.apply(); UI.show(UI.cur); },
    askWipe: () => UI.show('settings', 'ask'), wipe() { try { localStorage.removeItem('mofu-open-v1'); } catch (e) { /* なし */ } Object.assign(save, { star: 0, paddles: ['std'], paddle: 'std', char: 'ham', chars: ['ham'], step: 0, lap: 0, awards: [], best: 0, lost: 0, taught: false, tot: { win: 0, rally: 0, perfect: 0, face: 0, games: 0 } }); home(); },
    resume: () => pause(false), quit: home
  });

  /* ---- 毎フレーム ---- */
  let last = 0, slowN = 0, frames = 0;
  function frame(now) { const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; step(dt); perf(dt); if (!M.manual) requestAnimationFrame(frame); }
  function perf(dt) { if (M.manual || document.hidden) return; frames++; if (dt > 0.026) slowN++; if (frames >= 90) { if (slowN > 50) W.degrade(); frames = slowN = 0; } }
  function step(dt) {
    if (paused) { W.render(0, null); return; }
    let g = dt; if (slowT > 0) { slowT -= dt; g = dt * slowV; }
    let sd = g; if (freeze > 0) { freeze -= dt; sd = 0; if (freeze <= 0) { const f = onThaw; onThaw = null; freeze = 0; if (f) f(); } }
    tickActs(dt);
    if (sim) {
      if (sd) { sim.step(sd); for (const e of sim.drain()) if (sim) EV[e.type] && EV[e.type](e); }
    }
    if (sim) {
      const sv = sim.state === 'serve';
      [0, 1].forEach(i => { const a = sim.a[i], p = a.plan, w = sv && sim.sv === i ? (i ? -1 : 1) : a.hand; P[i].update({ x: a.x, z: a.z, vx: a.vx, vz: a.vz, face: i ? 0 : Math.PI, hand: i ? w : -w, soon: p ? (p.t - sim.t) / sim.tempo : 9, high: p && p.y > 1.3, dive: a.dive, slow: a.slow }, sd || (freeze > 0 && P[i].pose === 'charge' ? dt : sd)); });
      P[0].root.visible = W.mode !== 'focus' || !foc || foc.z > 0 || W.cam.position.distanceTo(P[0].root.position) > 11; // 寄りの画面で手前をふさがない
      const r = sim.state === 'rally' ? sim.rally : 0; W.heat = Math.min(0.75, r / 18); S.heat = r >= 12 ? 3 : r >= 8 ? 2 : r >= 3 || S.fast > 1 ? 1 : 0;
      const b = sim.ball; W.drawBall(b, sd, true); if (b.special === 'fire' && b.bounces < 2 && sd) W.fx.add('puff', { x: b.x, y: b.y, z: b.z, vy: 1, size: 0.42, life: 0.35, max: 0.35, color: Math.random() < 0.5 ? '#ff8a2e' : '#ffd23e' });
      if (W.netHit) { W.netHit *= Math.pow(0.02, dt); W.net.mesh.position.z = Math.sin(W.t * 40) * 0.09 * W.netHit; }
      guides(dt); UI.tick(sim);
    } else { W.drawBall({ x: 0, y: 0, z: 0 }, dt, false); }
    actors.forEach(a => a.ch.update(a.st, dt));
    W.camera(dt, sim ? sim.a[0].x : 0, foc); W.render(dt, sim ? sim.ball : null);
  }

  function boot() {
    try { W = new M.stage.World(cv); } catch (e) { $('loadT').textContent = 'この端末では3D表示(WebGL)が使えないようです。別のブラウザでお試しください。'; return; }
    UI.apply(); const p = M.stage.portraits(); UI.faces = p.faces; UI.pads = p.pads; home(); requestAnimationFrame(frame);
  }
  M.game = { step, get sim() { return sim; }, get P() { return P; }, get W() { return W; }, lesson, match, endless, home, vs, ending };
  const fonts = document.fonts ? Promise.race([document.fonts.load('30px "Mochiy Pop One"', 'もふもふオープン'), new Promise(r => setTimeout(r, 1500))]).catch(() => {}) : Promise.resolve();
  fonts.then(() => setTimeout(boot, 30));
})(window);
