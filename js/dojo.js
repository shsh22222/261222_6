/* もふもふオープン: 道場。ルール判定(3Dの場面)・ショット練習・動き方・きょうの3分 */
(function (root) {
  'use strict';
  const M = root.MOFU, UI = M.ui, S = M.sound, C = M.coach, Q = M.quiz, DR = M.drills, T = M.tactics, D = M.data, GD = M.guide, { save, store } = UI, T3 = root.THREE;
  const { clamp } = M.sim, GRAV = 9.8, PIC = { me: 0, mate: 0, foe: 1, foe2: 1 }, rnd = (a, b) => a + (b - a) * Math.random(), any = a => a[(Math.random() * a.length) | 0];
  const say = { right: ['そのとおりです。', '合っています。', 'よく見ていました。'], wrong: ['ここは分かれ目です。', '迷いやすいところです。', '試合でもよくもめる場面です。'] };
  let G, clip = null, ses = null, extra = [];

  /* ---- 場面の再生。u=球の通り道の番号(1.5 なら1番目と2番目の中間) ---- */
  class Clip {
    constructor(c, who) {
      this.c = c; this.t = -(c.wait || 0.35); this.u = 0; this.k = -1; this.rate = 1; this.pts = c.path || []; this.n = Math.max(0, this.pts.length - 1); this.done = false; this.said = []; this.v = 0; this.press = false; this.w = {};
      const W = G.W, big = k => (k === 'hiyo' ? 1.05 : 1);
      for (const k of ['me', 'mate', 'foe', 'foe2']) if (c[k]) { const f = PIC[k], a = G.put(who[k], { x: c[k][0], z: c[k][1], face: f ? 0 : Math.PI, hand: f ? 1 : -1 }, { paddle: c.bare === k ? null : k === 'me' ? save.paddle : 'std', big: (k === 'me' ? 0.95 : 0.88) * big(who[k]) }); a.x0 = c[k][0]; a.z0 = c[k][1]; this.w[k] = a; }
      this.T = []; for (let i = 0; i < this.n; i++) this.T.push(this.time(this.pts[i], this.pts[i + 1])); this.end = c.end === undefined ? this.n + 0.55 : c.end;
      this.ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; this.show = this.pts.length > 0; if (this.show) this.at(0); if (c.prop) { this.prop = GD.prop(c.prop[0]); W.scene.add(this.prop); if (c.prop[0] === 'paddle') this.prop.rotation.set(-Math.PI / 2, 0, 0.6); this.prop.position.set(...c.prop[1]); }
      this.bub = (c.say || []).map(q => { const e = document.createElement('div'); e.className = 'say'; e.textContent = q[1]; e.hidden = true; document.getElementById('fx').append(e); return { e, k: q[0], u: q[2] }; });
      W.trailColor = '#ffffff'; W.tp.length = 0;
    }
    time(a, b) { // ネットを越える弧になるだけの時間をとる
      if (b[3]) return b[3]; let t = clamp(Math.hypot(b[0] - a[0], b[2] - a[2]) / 8.5, 0.3, 2); const f = a[2] * b[2] < 0 ? a[2] / (a[2] - b[2]) : 0;
      if (f) t = Math.max(t, Math.sqrt(Math.max(0, (1.12 - (a[1] + (b[1] - a[1]) * f)) * 2 / (GRAV * f * (1 - f))))); return t;
    }
    at(u) {
      const i = Math.min(this.n - 1, Math.floor(u)), a = this.pts[Math.max(0, i)], b = this.pts[i + 1], q = this.ball; if (!b || i < 0) { [q.x, q.y, q.z] = a || [0, 0, 0]; return; }
      const f = Math.min(1, u - i), t = this.T[i], s = f * t, vy = (b[1] - a[1]) / t + GRAV * t / 2; q.x = a[0] + (b[0] - a[0]) * f; q.z = a[2] + (b[2] - a[2]) * f; q.y = Math.max(0.12, a[1] + vy * s - GRAV * s * s / 2); q.vz = (b[2] - a[2]) / t;
    }
    hit(k) { // 通り道の点に着いたとき
      const p = this.pts[k], b = (this.c.by || [])[k]; if (!p) return; const pos = new T3.Vector3(p[0], p[1], p[2]);
      if (this.w[b]) { this.w[b].ch.hit(pos, p[1] > 1.5); S.fx('hit', { rally: k, q: 2, snd: 'pop', big: p[1] > 1.5 }); G.W.fx.add('ring', { x: p[0], y: p[1], z: p[2], size: 0.4, grow: 6, life: 0.22, max: 0.22, color: '#ffffff', vr: 0 }); }
      else if (b === 'net') { S.fx('net'); G.W.netHit = 1; } else if (b === 'body') { S.fx('boing'); this.w.me.ch.play('flop', 1.4); this.w.me.ch.feel('hit', 9); } else if (p[1] < 0.2) { G.W.bounceFx(p[0], p[2]); S.fx('bounce'); }
      if (this.c.on) this.c.on(k, this);
    }
    uAt(t) { if (t <= 0) return 0; let i = 0; while (i < this.n && t > this.T[i]) t -= this.T[i++]; return i < this.n ? i + t / this.T[i] : this.n + t / 0.6; }
    step(dt) {
      const c = this.c; let g = dt * this.rate; if (!this.done) { this.t += g; const u = this.uAt(this.t); while (this.k < Math.min(this.n, Math.floor(u)) && this.t >= 0) this.hit(++this.k); this.u = u; if (this.show) this.at(Math.min(u, this.n)); if (u >= this.end && this.t >= 0) { this.done = true; if (c.fin) c.fin(this); } } else g = 0;
      for (const k in this.w) {
        const a = this.w[k], s = a.st, px = s.x, pz = s.z;
        if (!(k === 'me' && c.walk)) { let x = a.x0, z = a.z0; for (const m of (c.mv || {})[k] || []) { const f = clamp((this.u - m[0]) / (m[1] - m[0]), 0, 1), e = f * f * (3 - 2 * f); x += (m[2] - x) * e; z += (m[3] - z) * e; } s.x = x; s.z = z; }
        else if (g) { const V = 3.5, up = this.press && !this.hold; this.v = clamp(this.v + (up ? 9 : -12) * g, 0, V); s.z = Math.max(2.45, s.z - this.v * g); if (s.z <= 2.45) this.v = 0; if (c.side && this.u > 1) s.x += clamp(c.side - s.x, -4.5 * g, 4.5 * g); }
        s.vx = g ? (s.x - px) / g : 0; s.vz = g ? (s.z - pz) / g : 0;
        if (k === 'me' && c.hop) { const f = (this.u - c.hop[0]) / (c.hop[1] - c.hop[0]); s.y = f > 0 && f < 1 ? c.hop[2] * 4 * f * (1 - f) : 0; }
        if (k === 'me' && c.turn) s.face = Math.PI + c.turn * clamp(this.u * 1.2, 0, 1);
        s.soon = 9; for (let i = this.k + 1; i <= this.n; i++) if ((c.by || [])[i] === k) { let q = -this.t; for (let j = 0; j < i; j++) q += this.T[j]; s.soon = Math.max(0, q); s.high = this.pts[i][1] > 1.5; break; }
        if (this.show && !c.turn) { const ax = Math.atan2(this.ball.x - s.x, Math.max(1.5, Math.abs(this.ball.z - s.z))); s.face = (PIC[k] ? 0 : Math.PI) + clamp(ax, -0.4, 0.4) * (PIC[k] ? 1 : -1); }
      }
      if (this.prop) { const [, a, b, u0, u1] = c.prop, f = clamp((this.u - u0) / (u1 - u0), 0, 1); this.prop.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + 0.5 * f * (1 - f), a[2] + (b[2] - a[2]) * f); }
      if (c.shake && this.u >= c.shake && !this.shook) { this.shook = true; G.W.netHit = 1.6; S.fx('net'); }
      for (const q of this.bub) { q.e.hidden = this.u < q.u || this.t < -9; if (!q.e.hidden) { const a = this.w[q.k], [x, y] = G.W.project(a.st.x, 2.05 * a.ch.scale / 1.28, a.st.z); q.e.style.transform = `translate(${clamp(x, 70, innerWidth - 70)}px,${Math.max(96, y)}px) translate(-50%,-100%)`; } }
    }
    kill() { this.bub.forEach(q => q.e.remove()); if (this.prop) toss(this.prop); for (const k in this.w) G.take(this.w[k]); }
  }
  const crew = () => { const o = G.others(2, [save.char, save.duo.mate]); return { me: save.char, mate: save.duo.mate, foe: o[0], foe2: o[1] }; };
  const tall = () => innerWidth / innerHeight < 0.75;
  const WIDE = () => (tall() ? { x: 0, y: 0, z: 0, d: 16, h: 24, ly: -7.4 } : { x: 0, y: 0, z: 0, d: 13, h: 12, ly: -2.6 });
  const toss = o => { G.W.scene.remove(o); o.traverse(q => { if (q.geometry) q.geometry.dispose(); if (q.material) { if (q.material.map) q.material.map.dispose(); q.material.dispose(); } }); };
  function clean() { if (clip) clip.kill(); clip = null; extra.forEach(toss); extra = []; G.W.net.visible = true; }
  const mark = (o, x, z, s) => { o.position.x = x; o.position.z = z; if (s) o.scale.setScalar(s); G.W.scene.add(o); extra.push(o); return o; };
  function stage() { G.clearScene(); G.W.setStage('dojo'); S.play('menu'); UI.quiet(true); document.body.className = 'dojo'; }
  function play(c, who) { clean(); clip = new Clip(c, who); G.foc(Object.assign(WIDE(), { snap: true })); return clip; }

  /* ---- ルール判定 ---- */
  /* 寄るカメラ。何を見れば判定できるかを、画面の中央に置く */
  function zoom(q) {
    const c = q.clip, w = clip.w, me = w.me.st, flip = w.mate && w.mate.st.x > me.x ? -1 : 1, last = clip.pts[clip.n], W = G.W; let f = null;
    if (c.foc === 'feet') { // ネット側の低い位置から、つま先と線を見る
      const base = me.z > 5, side = me.x > 3; f = { x: me.x, y: 0.75, z: me.z - 0.15, d: 4.3, h: 1.55, ly: -1.15, a: side ? -2.2 : 2.55 * flip };
      const b = mark(GD.bar(side ? 0.1 : 6.1, side ? 2.13 : 0.1), side ? 3.05 : 0, side ? 1.06 : base ? 6.7 : 2.13); b.material.opacity = 0.95; W.net.visible = false; }
    if (c.foc === 'land') f = { x: last[0], y: 0.1, z: last[2], d: 0.9, h: 3.2, ly: -0.5, a: 0 };
    if (c.foc === 'net') f = { x: ['me', 'foe', 'foe2'].filter(k => w[k]).map(k => w[k].st).sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0].x, y: 0.8, z: 0.2, d: 5.6, h: 1.7, ly: -1.25, a: 1.25 };
    if (c.foc === 'post') f = { x: 3.3, y: 0.4, z: 0.2, d: 7.5, h: 4.4, ly: -1.4, a: 0.5 };
    if (c.foc === 'back' && !w.mate) f = { x: me.x * 0.7, y: 0.6, z: 7.0, d: 5.6, h: 3.6, ly: -1.5, a: 1.0 };
    if (c.foc === 'me') f = { x: me.x, y: 0.8, z: me.z, d: 5, h: 1.4, ly: -1.25, a: 2.1 * flip };
    // 問題文のカードに隠れない大きさに
    if (f && c.foc !== 'land') { const el = document.querySelector('.sheet2'), h = el ? el.offsetHeight / innerHeight : 0.5, k = clamp(0.5 / Math.max(0.2, 1 - h), 1, 1.7); f.d *= (tall() ? 1.12 : 1) * k; f.h *= k; f.ly *= k * clamp(h / 0.49, 0.6, 1.5); } if (!f) { f = WIDE(); if (tall()) { f.d = 18; f.h = 27.5; f.ly = -10.2; } } G.foc(f);
    if (last && last[1] < 0.2 && ['land'].includes(c.foc)) { mark(GD.mark(), last[0], last[2], 0.2); G.W.blob.visible = false; clip.show = false; }
  }
  function quizItem() {
    const q = ses.list[ses.i]; ses.q = q; ses.ans = null; const c = play(Object.assign({}, q.clip), ses.who); G.W.mode = 'focus'; c.rate = 0.85;
    UI.show('ask', { head: `${ses.title}・${q.topic}`, n: `${ses.i + 1}/${ses.list.length}`, q: q.q, choices: q.choices, a: q.a });
  }
  function answer(i) {
    if (!ses) return; if (ses.kind !== 'quiz') return ses.pick && ses.pick(+i); const q = ses.q; if (!q || ses.ans !== null) return; i = +i; ses.ans = i; const ok = i === q.a, day = C.today(), was = save.learn[q.id];
    if (!clip.done) { clip.rate = 3; } if (ok) ses.ok++; else if (!ses.miss.includes(q)) ses.miss.push(q);
    save.skill.rule = C.observe(save.skill.rule, ok, { w: was && was[2] === day ? 0.3 : 1, g: 1 / q.choices.length, gap: was ? day - was[2] : 0 }); save.learn[q.id] = C.review(was, ok, day, false); store();
    S.fx(ok ? 'win' : 'lose'); UI.pop(ok ? '正解!' : 'おしい', innerWidth / 2, innerHeight * 0.24, { size: 46, color: ok ? '#ffe14a' : '#b9d3ff', edge: ok ? '#e0356b' : '#2b3f7a' });
    UI.show('ask', { head: `${ses.title}・${q.topic}`, n: `${ses.i + 1}/${ses.list.length}`, q: q.q, choices: q.choices, a: q.a, got: i, why: (ok ? any(say.right) : any(say.wrong)) + q.why, last: ses.i === ses.list.length - 1 }); ses.zoomed = false; if (Object.keys(save.learn).length >= 30 && Q.QUIZ.every(x => save.learn[x.id] && save.learn[x.id][0] >= 3)) UI.award('ref');
  }
  function quiz(o) { // o: {n, list, title, next}
    stage(); const day = C.today(), bank = Q.QUIZ.map(q => Object.assign({ sk: q.topic }, q)).sort((a, b) => a.lv - b.lv || Math.random() - 0.5);
    let list = o.list || C.pick(bank, save.learn, day, o.n || 5); if (list.length < (o.n || 5) && !o.list) list = list.concat(bank.filter(q => !list.some(x => x.id === q.id)).sort((a, b) => save.learn[a.id][2] - save.learn[b.id][2]).slice(0, (o.n || 5) - list.length));
    ses = { kind: 'quiz', list, i: 0, ok: 0, miss: [], who: crew(), title: o.title || 'ルール判定', next: o.next }; quizItem();
  }
  function nextItem() {
    if (!ses) return; if (ses.kind === 'quiz') { UI.clearFx(); if (++ses.i < ses.list.length) return quizItem(); const s = ses; store(); if (s.next) return s.next(s.ok, s.list.length);
      done({ title: s.ok === s.list.length ? '全問正解!' : `${s.ok}問 正解`, ok: s.ok >= s.list.length - 1, line: s.miss.length ? '間違えた場面は、日をあけてもう一度出します' : '同じ場面を、2日後にもう一度出します。忘れたころが覚えどきです', star: s.ok * 3, again: s.miss.length ? ['間違えた場面だけ、もう一度', () => quiz({ list: s.miss })] : ['つぎの5問', () => quiz({ n: 5 })], tab: 'rule' }); }
    else if (ses.go) ses.go();
  }
  function replay() { if (!ses || !ses.q) return; const got = ses.ans, q = ses.q; clip.kill(); clip = null; extra.forEach(toss); extra = []; G.W.net.visible = true; clip = new Clip(Object.assign({}, q.clip), ses.who); clip.rate = 0.4; G.foc(WIDE()); ses.zoomed = got === null; ses.zoomed = false; }

  /* ---- 終わりの画面 ---- */
  let onAgain = null; function done(o) { const s = ses; ses = null; save.star += o.star; store(); onAgain = o.again[1]; if (s && s.kind !== 'quiz') { G.clearScene(); } else clean(); G.party(o.ok); UI.quiet(false); if (o.ok) S.fx('fanfare'); UI.show('done', o); }

  /* ---- ショット練習(本物の試合エンジン) ---- */
  const lvOf = id => (save.drill[id] || { lv: 1, m: 0 }).lv;
  function shot(id, o) {
    o = o || {}; const d = DR.SHOTS.find(q => q.id === id), lv = o.lv || lvOf(id); G.clearScene(); G.W.setStage('dojo'); S.play('menu');
    const man = save.duo.move === 'self'; G.beginDuo({ kind: 'drill', foes: G.others(2, [save.char, save.duo.mate]), mate: save.duo.mate }, { drill: true, tempo: [0.88, 0.95, 1][lv - 1], lv: [null, '3.5', '3.5', '3.5'], manual: man, target: 99 });
    [[1.3, 6.3], [1.2, 2.6], [-1.3, 6.3], [-1.2, 2.6]].forEach((q, i) => G.sim.place(G.sim.a[i], { x: q[0], z: q[1] })); G.sim.hintLv = id === 'signal' ? 3 - lv : lv === 1 ? 2 : lv === 2 ? 1 : save.hintLv ? 1 : 0; ses = { kind: 'shot', d, lv, i: 0, n: o.n || 8, res: [], man, next: o.next, side: Math.random() < 0.5 ? 1 : -1 };
    UI.drill({ name: d.name, lv, how: d.up[lv - 1], n: ses.n, res: ses.res }); G.run((function* () { UI.kame(d.how + '。' + d.point); yield 1.9; ball(); })());
  }
  function ball() { if (!ses || ses.kind !== 'shot') return; const c = ses.d.make(ses.lv, ses.side, rnd); ses.side *= -1; UI.clearFx(); G.sim.drill(c); const ev = G.sim.drain().filter(e => e.type === 'hit'); G.W.mode = 'play'; ses.wait = true; if (c.note && ses.lv === 1) UI.pop(c.note, innerWidth / 2, innerHeight * 0.36, { size: 20, r: 0, d: 1.6 }); G.hold(0.75, () => { if (G.sim) ev.forEach(G.feed); }); }
  function result(e) {
    if (!ses || ses.kind !== 'shot' || !ses.wait) return; ses.wait = false; const s = ses, ok = !!s.d.ok(e, s.lv, s.man); s.res.push(ok); const lv = G.sim.hintLv;
    if (e.light || e.out) save.skill[s.d.sk] = C.observe(save.skill[s.d.sk], e.out ? !!e.left : !!(e.light && e.light.best.includes(e.id === 'float' ? '' : e.id)), { w: C.HINT_W[lv] * 0.6, g: 0.4, gap: 0 });
    UI.drill({ name: s.d.name, lv: s.lv, how: s.d.up[s.lv - 1], n: s.n, res: s.res }); S.fx(ok ? 'win' : 'lose'); UI.pop(ok ? (e.left ? '見送り!' : '合格!') : 'おしい', innerWidth / 2, innerHeight * 0.36, { size: 44, color: ok ? '#ffe14a' : '#b9d3ff', edge: ok ? '#e0356b' : '#2b3f7a', d: 1 });
    if (ok) { G.P[0].play('joy', 0.8); G.P[2].feel('happy', 1); } UI.kame(DR.shotWord(s.d, e, ok, s.man)); G.run((function* () { yield ok ? 1.35 : 2.3; if (ses !== s) return; if (++s.i < s.n) ball(); else fin(); })());
  }
  function fin() { // ショット・動き方の共通のしめ
    const s = ses, k = s.res.filter(Boolean).length, pass = k >= Math.ceil(s.n * 0.75), id = s.d.id, r = save.drill[id] || (save.drill[id] = { lv: 1, m: 0 }); let up = false; r.day = C.today();
    if (pass && s.lv === r.lv) { up = true; if (r.lv < 3) r.lv++; else r.m = 3; r.m = Math.max(r.m, s.lv); } store(); if (Object.keys(save.drill).filter(q => save.drill[q].m >= 1).length >= 13) UI.award('dojo'); if (s.next) return s.next(k, s.n);
    const go = s.kind === 'shot' ? shot : move; done({ title: pass ? (s.lv === 3 ? '免許皆伝!' : '合格!') : `${k} / ${s.n}`, ok: pass, line: pass ? (s.lv < 3 ? `レベル${s.lv + 1}「${(s.d.up || [])[s.lv] || '判断が速く、難しくなります'}」に進めます` : 'あとは試合で使うだけです') : `合格まで、あと${Math.ceil(s.n * 0.75) - k}球です。わたしも昔は時間がかかりました`, point: s.d.point, star: k * 2 + (up ? 10 : 0), again: [pass && s.lv < 3 ? '次のレベルへ' : 'もう一度', () => go(id)], tab: s.kind === 'shot' ? 'shot' : 'move' });
  }

  /* ---- 動き方(判断の練習) ---- */
  function move(id, o) {
    o = o || {}; stage(); UI.show(null); const d = DR.MOVES.find(q => q.id === id), lv = o.lv || lvOf(id); ses = { kind: 'move', d, lv, i: 0, n: o.n || d.n, res: [], who: crew(), next: o.next, k0: (Math.random() * DR.STAND_N) | 0 };
    UI.hud('dojo', save.char, ses.who.foe, ''); G.W.setWide(true); bar(); UI.kame(d.how + '。' + d.point); G.run((function* () { ses.who = crew(); G.W.mode = 'snap'; yield 1.8; KIND[id](); })());
  }
  const bar = () => UI.drill({ name: ses.d.name, lv: ses.lv, how: ses.d.how, n: ses.n, res: ses.res });
  const view = (snap) => { G.foc(null); G.W.mode = snap ? 'snap' : 'play'; };
  function judged(g, text, after) { // g: 2=ぴったり 1=よい 0=もう一度
    const s = ses, ok = g > 0; s.res.push(ok); bar(); save.skill[s.d.sk] = C.observe(save.skill[s.d.sk], ok, { w: s.lv > 1 ? 1 : 0.5, g: 0.4, gap: save.drill[s.d.id] && save.drill[s.d.id].day ? C.today() - save.drill[s.d.id].day : 0 });
    S.fx(ok ? 'win' : 'lose'); UI.pop(g === 2 ? 'ぴったり!' : ok ? 'よし!' : 'おしい', innerWidth / 2, innerHeight * 0.34, { size: 42, color: ok ? '#ffe14a' : '#b9d3ff', edge: ok ? '#e0356b' : '#2b3f7a', d: 1 }); UI.kame(text);
    G.run((function* () { yield after || (ok ? 1.9 : 2.9); if (ses !== s) return; UI.choice(null); UI.clearFx(); if (++s.i < s.n) KIND[s.d.id](); else fin(); })());
  }
  const setup = c => { clean(); clip = new Clip(c, ses.who); view(true); return clip; };
  const you = () => ({ say: [['me', 'あなた', -1]] });
  const KIND = {
    stand() {
      const s = ses, P = DR.standScene(s.k0 + s.i, Math.random() < 0.5 ? 1 : -1, rnd), c = setup({ mate: [P.mate.x, P.mate.z], foe: P.foes[0], foe2: P.foes[1], path: [P.ball], end: 0 }); c.show = true; [c.ball.x, c.ball.y, c.ball.z] = P.ball; UI.tip(`<b>${P.q}</b>立つ場所をタップ`);
      s.tap = (px, py) => { const f = G.W.floorAt(px, py); if (!f || Math.abs(f.x) > 4.2 || f.z < 0.3 || f.z > 9) return; s.tap = null; UI.tip(''); const off = Math.hypot((f.x - P.spot.x) * 0.9, f.z - P.spot.z), g = off <= 0.6 ? 2 : off <= 1.05 ? 1 : 0;
        const me = G.put(s.who.me, { x: f.x, z: f.z, face: Math.PI, hand: -1 }, { paddle: save.paddle, big: 0.95 }); c.w.me = me; me.x0 = f.x; me.z0 = f.z; c.c.mv = { me: [[0, 1, f.x, f.z]] }; mark(GD.spot('#ffe14a'), P.spot.x, P.spot.z);
        const gp = GD.gap(), L = Math.min(P.mate.x, P.spot.x), Rr = Math.max(P.mate.x, P.spot.x); gp.put(L + 0.45, Rr - 0.45, Math.max(P.mate.z, P.spot.z) + 0.12, Math.max(P.mate.z, P.spot.z) - 0.12); gp.material.color.set('#35d0a0'); G.W.scene.add(gp); extra.push(gp);
        if (!g) { c.walkTo = P.spot; c.t = 0; c.done = false; c.end = 99; c.u = 0; c.c.mv = { me: [[1, 3, P.spot.x, P.spot.z]] }; c.show = true; } judged(g, P.why + (g ? '' : '。黄色い足あとが目安です'), g ? 2 : 3); };
    },
    split() {
      const s = ses, x = 1.4, tc = rnd(...[[1.45, 1.75], [1.3, 1.9], [1.1, 2.2]][s.lv - 1]), side = Math.random() < 0.5 ? -1 : 1, fx = side * 1.2, w = [[0.14, 0.26], [0.11, 0.2], [0.09, 0.16]][s.lv - 1];
      const c = setup({ me: [x, 6.6], mate: [-1.4, 5.0], foe: [-1.2, -2.6], foe2: [1.3, -2.6], walk: true, wait: 0.9, path: [[-1.2, 0.6, 4.7], [fx < 0 ? -1.0 : 1.1, 0.85, -2.2, tc], [x + side * 1.35, 0.7, 4.0, 0.8], [x + side * 1.5, 0.12, 6.4, 0.6]], by: ['mate', fx < 0 ? 'foe' : 'foe2', 0], say: [['me', 'あなた', -1]], on(k, q) { if (k === 1) { q.tc = q.t; } }, end: 2.02 }); c.press = !!s.down;
      s.up = () => { if (c.done || c.judge) return; c.off = c.t; c.moved = c.w.me.z0 - c.w.me.st.z; }; s.dn = () => { c.off = null; };
      c.c.tick = () => { if (c.judge || c.tc === undefined || c.t < c.tc + w[1] + 0.02) return; c.judge = true; const mv = c.w.me.z0 - c.w.me.st.z, d = c.off === null || c.off === undefined ? (c.press ? 9 : -9) : c.off - c.tc, e = Math.abs(d + 0.04); c.hold = true;
        const g = mv < 0.7 ? 0 : e <= w[0] ? 2 : e <= w[1] ? 1 : 0; if (g) { c.w.me.ch.play('split', 0.4); c.c.side = x + side * 0.7; c.c.by[2] = 'me'; } c.after = [g, mv < 0.7 ? '前へ進むのも忘れずに。押している間だけ進みます' : g === 2 ? '相手が打った直後に着地。左右どちらへも動けます' : g ? (d < 0 ? '合格です。もう半歩、進んでから止まれます' : '合格です。相手の振り出しで離すと、もっと楽です') : d < 0 ? '止まるのが早めでした。相手の振り出しまで進みましょう' : '走ったままだと、左右に切り返せません。打つ瞬間に離しましょう']; };
      c.c.fin = () => { if (!c.after) c.after = [0, 'もう一度、相手の打つ瞬間を見ましょう']; judged(c.after[0], c.after[1]); };
    },
    go() {
      const s = ses, u = Math.random(), k = s.lv === 1 ? (u < 0.5 ? 0 : 2) : u < 0.4 ? 0 : u < 0.68 ? 1 : 2, yc = [0.5, 0.93, 1.5][k], hx = rnd(-1.2, 1.2), foe = hx < 0 ? 'foe' : 'foe2', tt = [1.55, 1.5, 1.45][k], z0 = 6.4;
      const c = setup({ me: [1.4, z0], mate: [-1.4, 6.3], foe: [-1.2, -2.6], foe2: [1.2, -2.6], walk: true, wait: 0.9, path: [[1.0, 0.6, 6.0], [hx, yc, k === 0 ? -1.9 : -2.2, tt], k === 0 ? [hx * -0.6, 0.12, 1.5, 0.95] : k === 1 ? [1.2, 0.5, 4.2, 0.75] : [1.7, 0.12, 5.4, 0.5]], by: ['me', foe], mv: { mate: [[0.2, 1, -1.4, [2.6, 4.4, 6.0][k]]] }, end: 2.05, on(q, z) { if (q === 1) { z.judge(); } }, say: [['me', 'あなた', -1]] }); c.press = !!s.down;
      c.judge = () => { const z = c.w.me.st.z, v = c.v, can = 4.0, f = (z0 - z) / can; let r;
        if (k === 0) r = v > 1.6 && z > 2.6 ? [0, '進むのは正解です。打たれる瞬間だけ止まりましょう'] : f >= 0.55 ? [2, '低く沈んだ球は、打ち下ろせません。前へ出る合図です'] : f >= 0.3 ? [1, '進めました。沈んだと分かったら、もう少し大胆に'] : [0, 'いま沈んでいました。低く届く球の後は、前へ出る番です'];
        else if (k === 1) r = v <= 1.2 && f <= 0.75 ? [2, 'ネットの高さなら途中まで。打たれる前に止まれば十分です'] : [0, '相手はネットの高さで打てます。途中で止まって構えましょう'];
        else r = f <= 0.35 && v <= 1.2 ? [2, '浮いた球の後は、がまん。後ろで低く構えれば返せます'] : [0, '浮いた球でした。前へ出ると、足元か頭の上をねらわれます']; c.after = r; c.press = false; c.hold = true; };
      c.c.fin = () => judged(c.after[0], c.after[1]);
    },
    eye() {
      const s = ses, out = Math.random() < 0.5, x0 = rnd(-1.5, 1.5), y0 = rnd(0.85, 1.35), lz = out ? rnd(7.3, 9) : rnd(4.6, 6.2), lx = rnd(0.5, 2.1), v = [12, 13.5, 15][s.lv - 1], stop = [0.3, 0.24, 0.18][s.lv - 1], tt = Math.max((lz + 2.2) / v, 0.45);
      const c = setup({ me: [1.2, 2.6], mate: [-1.2, 2.6], foe: [-1.2, -2.6], foe2: [1.2, -2.6], wait: 0.7, path: [[x0, y0, -2.2], [lx, 0.12, lz, tt]], by: [x0 < 0 ? 'foe' : 'foe2'], end: 1.15, say: [['me', 'あなた', -1]], fin() { mark(GD.mark(), lx, lz, 0.45); judged(c.after[0], c.after[1], 2.2); } });
      { const p = c.pts, f = 2.2 / (2.2 + lz), lin = y0 + (0.12 - y0) * f; c.T[0] = Math.max(tt, Math.sqrt(Math.max(0, (1.05 - lin) * 2 / (GRAV * f * (1 - f))))); void p; }
      c.c.tick = () => { if (!c.asked && c.t >= Math.min(stop, c.T[0] * 0.4)) { c.asked = true; c.rate = 0; UI.choice(['打つ', '見送る']); } };
      s.pick = i => { if (!c.asked || c.after) return; UI.choice(null); const f = (2.6 + 2.2) / (lz + 2.2), h = y0 + (0.12 - y0) * f + GRAV / 2 * c.T[0] * c.T[0] * f * (1 - f), good = (i === 1) === out; c.after = [good ? 2 : 0, out ? (good ? `正解。体の横を高さ${h.toFixed(1)}mで通り、長く抜けました` : `見送ればアウトでした。体の横で高さ${h.toFixed(1)}m。胸(約1.1m)が目安です`) : good ? `正解。体の横で高さ${h.toFixed(1)}m。入る球でした` : `入る球でした。体の横で高さ${h.toFixed(1)}m。胸より低ければ打ちましょう`]; c.rate = 0.55; };
    },
    call() {
      const s = ses, fast = s.lv > 1 && Math.random() < 0.45, left = Math.random() < 0.5, x = left ? -1.25 : 1.25, wide = Math.random() < 0.2, bx = wide ? (Math.random() < 0.5 ? 1 : -1) * rnd(1.4, 2.1) : rnd(-0.35, 0.35), hs = Math.random() < 0.5 ? -1 : 1, lim = fast ? 0.85 : [1.5, 1.25, 1.0][s.lv - 1], m = { bx, v: fast ? 11 : 6, x, hx: hs * 1.2 }, own = DR.owner(m), tt = fast ? 0.8 : [1.35, 1.2, 1.05][s.lv - 1];
      const c = setup({ me: [x, 2.6], mate: [-x, 2.6], foe: [-1.2, -2.6], foe2: [1.2, -2.6], wait: 0.8, path: [[hs * 1.1, 0.8, -2.2], [bx, 0.85, 2.25, tt], [-hs * 0.8, 0.12, -1.5, 0.95]], by: [hs < 0 ? 'foe' : 'foe2', own], mv: { [own]: [[0.35, 1, clamp(bx + (own === 'me' ? x : -x) * 0.5, -2.4, 2.4), 2.6]] }, end: 1.7, say: [['me', 'あなた', -1]], fin() { if (!c.after) c.after = [0, '声が遅いと、お見合いになります。迷っても早めに']; UI.choice(null); judged(c.after[0], c.after[1], 2.4); } });
      if (fast) G.W.trailColor = '#ff5d5d'; c.c.tick = () => { if (!c.asked && c.t >= 0) { c.asked = true; UI.choice(['マイ!', 'ユア!']); } if (c.asked && !c.after && c.t > lim) { UI.choice(null); c.after = [0, '声が遅いと、お見合いになります。迷っても早めに']; } };
      s.pick = i => { if (!c.asked || c.after) return; const me = i === 0, ok = me === (own === 'me'); UI.choice(null); UI.pop(me ? 'マイ!' : 'ユア!', ...G.near(x, 2.2, 2.6, 0), { size: 30, r: 0 }); S.fx('tick');
        c.after = ok ? [c.t < lim * 0.55 ? 2 : 1, wide ? 'はしの球は、その側の人。声も早いです' : fast ? '速い球は、打った相手の斜め向かいの人が見やすいです' : own === 'me' ? 'フォアが真ん中なのはあなた。声が早いと味方も動けます' : 'まかせたら、空いた側をうめに動きましょう'] : [0, wide ? 'はしに来た球は、その側にいる人が取ります' : fast ? '速い球です。打った相手の斜め向かいの人にまかせましょう' : 'ゆるい球は、フォアが真ん中に来る左側の人(右利き同士)が取ります']; };
    }
  };

  /* ---- きょうの3分: ルール3問 → 練習6球 → 3点の試合 → コートで意識すること ---- */
  function weak() { const r = Object.keys(C.SKILLS).filter(k => k !== 'rule').map(k => [k, C.rank(save.skill[k], C.SKILLS[k][1]), save.skill[k] ? save.skill[k].n : 0]).sort((a, b) => a[1] - b[1] || a[2] - b[2]); return r[0][0]; }
  function daily() {
    const sk = save.advice && save.advice.sk && Math.random() < 0.6 ? save.advice.sk : weak(), all = DR.SHOTS.concat(DR.MOVES).filter(d => d.sk === sk).sort((a, b) => ((save.drill[a.id] || {}).day || 0) - ((save.drill[b.id] || {}).day || 0)), d = all[0];
    quiz({ n: 3, title: 'きょうの3分', next: (ok) => { clean(); const go = DR.SHOTS.includes(d) ? shot : move; go(d.id, { n: 6, next: () => { ses = null; G.doubles({ daily: { sk, ok }, target: 3 }); } }); } });
  }
  function dailyDone(info) { // 試合のあとに呼ばれる。画面に出す1枚をかえす
    const day = C.today(), wk = Math.floor((day + 3) / 7); if (save.daily.wk !== wk) save.daily = { wk, n: 0, day: 0, tot: save.daily.tot || 0 }; const first = save.daily.day !== day; if (first) { save.daily.day = day; save.daily.n++; save.daily.tot++; }
    const star = first ? 30 + (save.daily.n === 3 ? 60 : 0) : 10; save.star += star; const L = DR.CARDS[info.sk]; save.advice = { sk: info.sk, text: L[save.daily.tot % L.length], day, done: false }; store(); return { text: save.advice.text, star, n: save.daily.n, first };
  }

  M.dojo = {
    init(g) { G = g; }, get clip() { return clip; }, get ses() { return ses; }, quiz, shot, move, daily, dailyDone, answer, next: nextItem, replay, result, again: () => onAgain && onAgain(),
    stop() { if (clip) clean(); ses = null; UI.choice(null); UI.drill(null); },
    /* 画面を触った・離した。道場の場面が使ったら true */
    down(x, y) { if (!ses || ses.kind !== 'move') return false; ses.down = true; if (ses.tap) ses.tap(x, y); if (clip) { clip.press = true; if (ses.dn) ses.dn(); } return true; },
    up() { if (!ses || ses.kind !== 'move') return false; ses.down = false; if (clip) { clip.press = false; if (ses.up) ses.up(); } return true; },
    step(dt) { if (!clip) return; if (clip.c.tick) clip.c.tick(); if (!clip) return; clip.step(dt); if (ses && ses.kind === 'quiz' && clip && clip.done && ses.ans !== null && !ses.zoomed) { ses.zoomed = true; zoom(ses.q); } }
  };
})(window);
