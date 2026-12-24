/* もふもふオープン: メニュー画面・HUD・保存 */
(function (root) {
  'use strict';
  const M = root.MOFU, D = M.data, S = M.sound, C = M.coach, DR = M.drills, Q = M.quiz;
  const $ = id => document.getElementById(id);
  const KEY = 'mofu-open-v1';
  /* 学びの記録。skill=段位のもと learn=クイズの復習 drill=練習の段階 last=前の試合の数字 advice=コートで意識すること */
  const fresh = () => ({ duo: { mate: 'pen', lv: '3.0', rally: false, pts: 7, help: false }, skill: {}, fade: { lv: 2, run: 0, bad: 0 }, learn: {}, drill: {}, last: {}, advice: null, daily: { wk: 0, n: 0, day: 0, tot: 0 }, hand: 'R', hintLv: 3, seen002: false, feet: 'self', served: 0, two: 0, solo: { step: 0, lap: 0, lost: 0 }, pal: null, side: false, bond: {}, medal: {} }); // step・lap・lost=ダブルスの大会 solo=シングルスの大会 pal=大会で組む味方 side=大会もサイドアウト制
  const save = Object.assign(fresh(), { star: 0, paddles: ['std'], paddle: 'std', char: 'ham', chars: ['ham'], step: 0, lap: 0, awards: [], best: 0, lost: 0, taught: false, ran: false, bgm: true, se: true, vib: true, calm: false, hint: true, tot: { win: 0, rally: 0, perfect: 0, smash: 0, games: 0 } }, (() => { try { const o = JSON.parse(localStorage.getItem(KEY)) || {}; if (o.step !== undefined && !o.solo) { o.solo = { step: o.step, lap: o.lap, lost: o.lost }; o.step = o.lap = o.lost = 0; } return o; } catch (e) { return {}; } })()); // 前の版の大会は、シングルスの記録として残す
  /* こわれた保存データや、古い版の保存データを直す */
  (() => {
    const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo), ids = (v, ok, must) => [...new Set([].concat(must, Array.isArray(v) ? v : []))].filter(k => ok.includes(k));
    save.chars = ids(save.chars, Object.keys(D.CHARS), ['ham']); if (!save.chars.includes(save.char)) save.char = 'ham';
    save.paddles = ids(save.paddles, D.PADDLES.map(p => p.id), ['std']); if (!save.paddles.includes(save.paddle)) save.paddle = 'std';
    save.awards = ids(save.awards, D.AWARDS.map(a => a.id), []);
    save.step = num(save.step, 0, D.CUP.length - 1) | 0; { const q = save.solo || {}; save.solo = { step: num(q.step, 0, D.LADDER.length - 1) | 0, lap: num(q.lap, 0, 1e7) | 0, lost: num(q.lost, 0, 1e7) | 0 }; } save.side = !!save.side; if (!D.CHARS[save.pal]) save.pal = null; for (const k of ['star', 'lap', 'best', 'lost']) save[k] = num(save[k], 0, 1e7) | 0;
    const t = save.tot && typeof save.tot === 'object' ? save.tot : {}; save.tot = {}; for (const k of ['win', 'rally', 'perfect', 'smash', 'games']) save.tot[k] = num(t[k], 0, 1e9) | 0; for (const k of ['leave', 'clean', 'used']) if (t[k]) save.tot[k] = num(t[k], 0, 1e9) | 0;
  })();
  (() => { const f = fresh(), obj = v => v && typeof v === 'object' && !Array.isArray(v); for (const k in f) if (obj(f[k]) && !obj(save[k])) save[k] = f[k]; save.duo = Object.assign(f.duo, save.duo); if (!D.CHARS[save.duo.mate] || save.duo.mate === save.char) save.duo.mate = Object.keys(D.CHARS).find(k => k !== save.char); if (!['3.0', '3.5', '4.0', '4.5'].includes(save.duo.lv)) save.duo.lv = '3.0'; save.daily = Object.assign(f.daily, save.daily); save.fade = Object.assign(f.fade, save.fade); if (![0, 1, 2, 3].includes(save.hintLv)) save.hintLv = 3; for (const k in save.bond) if (!D.CHARS[k] || !(save.bond[k] > 0)) delete save.bond[k]; for (let i = 0; i < D.CUP.length; i++) { const v = (save.medal[i] & 7) | (i < save.step || save.lap ? 1 : 0); if (v) save.medal[i] = v; else delete save.medal[i]; } for (const k of ['two', 'served']) save[k] = +save[k] > 0 ? Math.min(99, +save[k]) | 0 : 0; if (save.feet !== 'auto') save.feet = 'self'; if (![5, 7, 9, 11].includes(save.duo.pts)) save.duo.pts = 7; for (const k in f.daily) save.daily[k] = +save.daily[k] > 0 ? +save.daily[k] : 0;
    for (const k in save.drill) { const q = save.drill[k]; if (!obj(q) || !(q.lv >= 1 && q.lv <= 3)) delete save.drill[k]; } for (const k in save.learn) if (!Array.isArray(save.learn[k]) || save.learn[k].length !== 5) delete save.learn[k]; })();
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 保存できない環境でも遊べる */ } };
  if (save.hand !== 'L') save.hand = 'R';
  if (!('calm' in save) || (save.calm === false && root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches && !save.calmSet)) save.calm = true;
  const apply = () => { S.on.bgm = save.bgm; S.on.se = save.se; S.apply(); M.calm = save.calm; };

  const UI = { save, store, apply, fresh, on: {}, faces: {}, pads: {}, cast: i => D.cast(i, save.char, save.chars, save.pal) };
  const go = (name, ...a) => UI.on[name] && UI.on[name](...a);
  const face = (id, ex) => (UI.faces[id] || {})[ex || 'normal'] || '';
  const star = '<i class="star"></i>';
  const BACK = '<button class="round" data-go="home" aria-label="戻る"><svg viewBox="0 0 24 24"><path d="M14.5 5 8 12l6.5 7"/></svg></button>';
  const medal = n => `<span class="md" aria-label="メダル">${[1, 2, 4].map(b => `<i class="${n & b ? 'on' : ''}"></i>`).join('')}</span>`, hearts = n => `<span class="ht" aria-label="絆${n}">${'♥\uFE0E'.repeat(n)}<s>${'♥\uFE0E'.repeat(5 - n)}</s></span>`;
  const tint = c => `color-mix(in srgb, ${c} 45%, #fff)`;

  const SCREENS = {
    title: () => {
      const day = C.today(), did = save.daily.day === day, wk = save.daily.wk === Math.floor((day + 3) / 7) ? save.daily.n : 0, ad = save.advice && !save.advice.done && save.advice.text && save.advice.day < day ? save.advice : null, cs = UI.cast(save.step);
      return `<div class="top"><claude-share></claude-share><span class="chip">${star}${save.star}</span></div>
      <h1 class="logo"><span data-t="もふもふ">もふもふ</span><span data-t="オープン">オープン</span></h1><div class="sp"></div>
      ${ad ? `<div class="box ask1"><p><small>前回「コートで意識すること」</small><br><b>${ad.text}</b></p><div class="row"><button class="btn" data-go="advice" data-a="yes">コートでできた</button><button class="btn" data-go="advice" data-a="no">まだこれから</button></div></div>` : ''}
      <div class="menu"><button class="btn main" data-go="ladder"><span>ダブルス大会<small>${save.step === D.CUP.length - 1 ? '決勝' : `${save.step + 1}回戦`} ${cs.name}</small></span><i class="two"><img src="${face(cs.foes[1])}" alt=""><img src="${face(cs.foes[0])}" alt=""></i></button>
      <button class="btn blue" data-go="duo"><span>フリー対戦<small>味方と強さを選んで、本式のルールで</small></span></button>
      <div class="row"><button class="btn" data-go="daily"><span>きょうの3分<small>${did ? '今日はすみました' : 'ルールと練習と試合'}</small><i class="dots">${[0, 1, 2].map(i => `<u class="${i < wk ? 'on' : ''}"></u>`).join('')}</i></span></button><button class="btn" data-go="dojo"><span>道場<small>ルール・打ち分け</small><small>動き方</small></span></button></div>
      <div class="row four"><button class="btn" data-go="chars">なかま</button><button class="btn" data-go="shop">パドル</button><button class="btn" data-go="awards">記録</button><button class="btn" data-go="settings">設定</button></div></div>`; },
    duo: () => {
      const d = save.duo, seg = (k, list) => `<div class="seg">${list.map(q => `<button data-go="opt" data-a="${k}=${q[0]}" aria-pressed="${String(d[k]) === String(q[0])}">${q[1]}${q[2] ? `<small>${q[2]}</small>` : ''}</button>`).join('')}</div>`;
      return `<div class="head">${BACK}<h2>フリー対戦</h2></div><div class="list">
        <h3 class="lbl">味方</h3><div class="grid">${Object.keys(D.CHARS).filter(k => k !== save.char).map(k => `<button class="cell ${k === d.mate ? 'sel' : ''}" data-go="opt" data-a="mate=${k}" aria-label="${D.CHARS[k].name}" aria-pressed="${k === d.mate}"><img src="${face(k, k === d.mate ? 'happy' : 'normal')}" alt=""></button>`).join('')}</div>
        <p class="note"><b>${D.CHARS[d.mate].name}</b> ${D.STYLE[d.mate].type}。${D.STYLE[d.mate].pair}</p>
        <h3 class="lbl">強さ <small>(ゲーム内の目安)</small></h3>${seg('lv', [['3.0', '3.0', 'ミス多め'], ['3.5', '3.5', '落とせる'], ['4.0', '4.0', '組み立てる'], ['4.5', '4.5', '崩れない']])}
        <h3 class="lbl">得点</h3>${seg('rally', [['false', 'サイドアウト制', 'サーブ側だけ得点'], ['true', 'ラリー制', '毎回どちらかに1点']])}${d.rally ? '' : seg('pts', [[5, '5点', '約3分'], [7, '7点', '約5分'], [11, '11点', '公式の長さ']])}
        <button class="sw" data-go="opt" data-a="help=${!d.help}" aria-pressed="${!!d.help}"><span>相手に少し控えめにしてもらう</span><i></i></button></div>
        <button class="btn main" data-go="startDuo">試合開始</button>`; },
    dojo: a => {
      const [t, sub] = String(a || 'rule').split(':'), tabs = [['rule', 'ルール判定'], ['shot', 'ショット'], ['move', '動き方'], ['words', '用語集']], day = C.today(), L = save.learn, due = Object.keys(L).filter(k => L[k][1] <= day).length, know = Object.keys(L).filter(k => L[k][0] >= 3).length;
      const dr = (d, kind) => { const q = save.drill[d.id] || { lv: 1, m: 0 }; return `<button class="card dr" data-go="${kind}" data-a="${d.id}"><span class="t"><h3>${d.name}</h3><p>${d.sub}</p></span><span class="lv" aria-label="レベル3のうち${q.m}まで合格">${[1, 2, 3].map(i => `<i class="${i <= q.m ? 'on' : ''}">${i <= q.m ? '合' : i}</i>`).join('')}</span></button>`; };
      const body = { rule: () => `<div class="card kame"><img src="${face('kame')}" alt=""><span class="t"><h3>今度は、あなたが審判です</h3><p>場面を見て「フォルト」か「続行」を判定します。1回5問、約2分</p></span></div>
          <div class="stat"><div><b>${Object.keys(L).length}/${Q.QUIZ.length}</b>出会った問題</div><div><b>${know}</b>身についた</div><div><b>${due}</b>きょう復習</div></div><button class="btn main" data-go="quiz">5問はじめる</button>
          <p class="note">USA Pickleball 公式ルール2027年版(2027年1月1日施行)をもとに作りました。公認の教材ではありません。大会では、その大会の要項と審判の判断を優先してください。</p>`,
        shot: () => DR.SHOTS.map(d => dr(d, 'shot')).join(''), move: () => `<p class="note">見て、判断する練習です。足の運びそのものは、コートで。準備運動をして、痛みがある日は休みましょう。</p>` + DR.MOVES.map(d => dr(d, 'move')).join(''),
        words: () => `<div class="seg wrap">${Object.entries(Q.CATS).map(([k, v]) => `<button data-go="words" data-a="${k}" aria-pressed="${(sub || 'rule') === k}">${v}</button>`).join('')}</div>` + Q.WORDS.filter(w => w[0] === (sub || 'rule')).map(w => `<div class="word"><h3>${w[1]}</h3><p>${w[2]}</p>${w[3] ? `<p class="tip">${w[3]}</p>` : ''}</div>`).join('') }[t]();
      return `<div class="head">${BACK}<h2>カメ審判の道場</h2></div><div class="seg tabs">${tabs.map(q => `<button data-go="tab" data-a="${q[0]}" aria-pressed="${q[0] === t}">${q[1]}</button>`).join('')}</div><div class="list">${body}</div>`; },
    ask: q => `<div class="sheet2"><div class="qh"><button class="round" data-go="dojo" aria-label="やめる"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button><b>${q.head}</b><span>${q.n}</span></div><p class="q">${q.q}</p>
      ${q.got === undefined ? `<div class="ans">${q.choices.map((c, i) => `<button class="btn" data-go="ans" data-a="${i}">${c}</button>`).join('')}</div>` : `<div class="why"><img src="${face('kame', q.got === q.a ? 'happy' : 'normal')}" alt=""><p><b>答えは「${q.choices[q.a]}」</b>${q.why}</p></div>`}
      <div class="row"><button class="btn" data-go="replay">ゆっくり見る</button>${q.got === undefined ? '' : `<button class="btn main sm" data-go="next">${q.last ? 'おわる' : '次の場面へ'}</button>`}</div></div>`,
    done: o => `<div class="ttl" data-t="${o.title}" style="--tc:${o.ok ? 'var(--pink)' : '#4b7fd6'}">${o.title}</div><div class="box"><div class="why"><img src="${face('kame', 'happy')}" alt=""><p>${o.line}</p></div>${o.point ? `<p class="point"><small>コートで見るところ</small><br><b>${o.point}</b></p>` : ''}<div class="gain">${star}+${o.star}</div>
      <button class="btn main" data-go="redo">${o.again[0]}</button><button class="btn" data-go="dojo" data-a="${o.tab}">道場へ戻る</button></div>`,
    review: o => `<div class="ttl" data-t="${o.title}" style="--tc:${o.win ? 'var(--pink)' : '#4b7fd6'}">${o.title}</div><div class="box rev"><div class="rh"><b>${o.score}</b>${o.cup && o.cup.medal ? medal(o.cup.medal.now) : ''}<span class="gain">${star}+${o.star}</span></div>
      ${o.cup ? `<p class="quip">${o.cup.line}</p>${o.cup.bond && !o.cup.join ? `<p class="bond"><img src="${face(o.cup.bond.id, 'happy')}" alt=""><span>${hearts(o.cup.bond.h)}${o.cup.bond.up ? ' <b>なかよくなった!</b>' : ''}<br>${o.cup.bond.t || '息を合わせていこう'}</span></p>` : ''}${o.cup.medal && !(o.cup.medal.now & 2) && !o.cup.join ? `<p class="note">まだのお題: ${o.cup.medal.task}</p>` : ''}${o.cup.join ? `<div class="new"><img src="${face(o.cup.join, 'happy')}" alt=""><span><b>${D.CHARS[o.cup.join].name}が仲間になった!</b><br><small>自分にも、味方にも選べます</small></span></div>` : ''}` : ''}
      ${o.rep.few ? '<div class="why"><img src="' + face('kame') + '" alt=""><p>ラリーが少ないので、今日は講評なしです</p></div>' : o.open ? `<div class="nums">${o.rep.rows.map(r => `<div class="${r.good ? 'g' : r.bad ? 'b' : ''}"><span>${r.m.name}</span><b>${r.good ? '◎' : r.bad ? '△' : '○'} ${r.v}${r.m.unit}</b></div>`).join('')}</div>` : `
      <div class="why good"><img src="${face('kame', 'happy')}" alt=""><p><b>よかったところ</b>${o.rep.good.text}</p></div>${o.cup && !o.win ? `<div class="why fix"><p><b>この相手には</b>${o.cup.tip}</p></div>` : o.rep.fix && !(o.cup && o.cup.join) ? `<div class="why fix"><p><b>次に直すなら、これ1つ</b>${o.rep.fix.text}</p></div>` : ''}`}
      ${o.rep.few ? '' : `<div class="row"><button class="btn" data-go="nums">${o.open ? '講評を見る' : '数字を見る'}</button>${o.rep.fix && !(o.cup && o.cup.join) ? `<button class="btn blue" data-go="drillOf" data-a="${o.rep.fix.drill}">この練習をする</button>` : ''}</div>`}${o.cup && o.cup.note ? `<p class="note">${o.cup.note}</p>` : ''}<div class="row"><button class="btn" data-go="home">タイトルへ</button><button class="btn main sm" data-go="${o.cup ? o.cup.next[1] : 'again'}" data-a="${o.cup && o.cup.next[2] !== undefined ? o.cup.next[2] : ''}">${o.cup ? o.cup.next[0] : 'もう1試合'}</button></div></div>`,
    card: o => `<div class="ttl" data-t="おつかれさま!">おつかれさま!</div><div class="box"><p style="text-align:center">しあげの試合 <b>${o.score}</b></p><div class="court"><small>つぎにコートで意識すること</small><b>${o.text}</b><span>1つだけで十分です。できたかどうか、次に開いたとき聞かせてください</span></div>
      <div class="gain">${star}+${o.gain}<i class="dots">${[0, 1, 2].map(i => `<u class="${i < o.n ? 'on' : ''}"></u>`).join('')}</i></div><p style="font-size:14px;text-align:center">${o.n >= 3 ? '今週は3日できました。休んだ日があっても、記録は消えません' : `今週${o.n}日目。3日でごほうびです`}</p><button class="btn main" data-go="home">おわる</button></div>`,
    ladder: a => {
      const solo = a === 'solo', n = D.LADDER.length, top = lap => `<div class="head">${BACK}<h2>${lap ? `大会 ${lap + 1}周目` : '大会'}</h2><span class="chip">${star}${save.star}</span></div><div class="seg tabs">${[['duo', 'ダブルス'], ['solo', 'シングルス']].map(q => `<button data-go="ladder" data-a="${q[0]}" aria-pressed="${(q[0] === 'solo') === solo}">${q[1]}</button>`).join('')}</div><div class="list">`;
      if (!solo) return top(save.lap) + `<p class="note">味方と組んで7試合。勝つと仲間が増えます。メダルは「勝つ・お題・2周目で勝つ」の3つ。</p><div class="seg">${[[false, 'ラリー制', '短め。毎回どちらかに1点'], [true, 'サイドアウト制', '本式。サーブ側だけ得点']].map(q => `<button data-go="cupRule" data-a="${q[0] ? 1 : 0}" aria-pressed="${save.side === q[0]}">${q[1]}<small>${q[2]}</small></button>`).join('')}</div>` +
        D.CUP.map((m, i) => { const c = D.CHARS[m.foe], cs = UI.cast(i), done = i < save.step, now = i === save.step, lock = i > save.step && !save.chars.includes(m.foe);
          return `<button class="card ${now ? 'now' : ''} ${lock ? 'lock' : ''}" style="--c:${tint(c.color)}" ${done || now ? `data-go="vs" data-a="${i}"` : 'disabled'}><i class="two"><img src="${face(cs.foes[1])}" alt=""><img src="${face(m.foe, done ? 'happy' : 'normal')}" alt=""></i><span class="t"><h3>${lock ? '???' : cs.name}</h3><p>${i === D.CUP.length - 1 ? '決勝' : `${i + 1}回戦`}・${save.side ? Math.min(m.target, 7) : m.target}点先取</p>${lock ? '' : medal(save.medal[i] || 0)}</span><span class="tag">${done ? '勝利' : now ? '対戦する' : '未対戦'}</span></button>`; }).join('') + '</div>';
      return top(save.solo.lap) + `<button class="card end" data-go="endless"><span class="t"><h3>むげんラリー</h3><p>3回ミスするまで続ける。的に落とすと5点${save.best ? `<br>ベスト ${save.best}点` : ''}</p></span><span class="tag">遊ぶ</span></button><p class="note">1対1で、コート全部を走ります。追いつく練習にどうぞ。</p>` +
        D.LADDER.map((m, i) => { const c = D.CHARS[m.foe], done = i < save.solo.step, now = i === save.solo.step, lock = i > save.solo.step && !save.chars.includes(m.foe);
          return `<button class="card ${now ? 'now' : ''} ${lock ? 'lock' : ''}" style="--c:${tint(c.color)}" ${done || now ? `data-go="vs" data-a="s${i}"` : 'disabled'}><img src="${face(m.foe, done ? 'happy' : 'normal')}" alt=""><span class="t"><h3>${lock ? '???' : c.name}</h3><p>${i === n - 1 ? '決勝' : `${i + 1}回戦`}・${m.target}点先取<br>${lock ? '???' : D.STYLE[m.foe].type}</p></span><span class="tag">${done ? '勝利' : now ? '対戦する' : '未対戦'}</span></button>`; }).join('') + '</div>';
    },
    chars: a => {
      const id = a || save.char, c = D.CHARS[id], has = save.chars.includes(id);
      return `<div class="head">${BACK}<h2>なかま</h2><span class="chip" style="padding-left:14px">${save.chars.length} / 8</span></div><div class="list">
        <div class="big" style="--c:${tint(c.color)}"><img src="${face(id, has ? 'happy' : 'normal')}" alt="" ${has ? '' : 'style="filter:brightness(0);opacity:.2"'}><h3>${has ? c.name : '???'}</h3>
        <div class="in">${has ? c.trait : '大会で勝つと、仲間になります'}<div class="bar"><span>足の速さ</span><i style="--v:${c.bars[0]}"></i></div><div class="bar"><span>パワー</span><i style="--v:${c.bars[1]}"></i></div><div class="bar"><span>ためる早さ</span><i style="--v:${c.bars[2]}"></i></div></div>
        ${has ? `<div class="in"><b>味方にすると</b><br>${D.STYLE[id].pair}</div>` : ''}<div class="in"><b>${has ? c.spName : 'ひっさつ ???'}</b><br>${has ? c.spDesc : 'なかまになるまでのお楽しみ'}</div></div>
        <div class="grid">${Object.keys(D.CHARS).map(k => `<button class="cell ${k === id ? 'sel' : ''} ${save.chars.includes(k) ? '' : 'lock'}" data-go="pickChar" data-a="${k}" aria-label="${save.chars.includes(k) ? D.CHARS[k].name : 'まだいない'}"><img src="${face(k)}" alt=""></button>`).join('')}</div></div>`;
    },
    shop: () => `<div class="head">${BACK}<h2>パドル</h2><span class="chip">${star}${save.star}</span></div><div class="list">` +
      D.PADDLES.map(p => { const own = save.paddles.includes(p.id), sel = save.paddle === p.id; return `<button class="card pad ${sel ? 'sel' : ''}" data-go="paddle" data-a="${p.id}"><img src="${UI.pads[p.id]}" alt=""><span class="t"><h3>${p.name}</h3><p>${p.desc}</p></span><span class="tag" style="background:${sel ? 'var(--pink);color:#fff' : own ? 'var(--soft)' : save.star >= p.price ? 'var(--sun)' : 'var(--soft)'}">${sel ? '使用中' : own ? '使う' : star + p.price}</span></button>`; }).join('') + '</div>',
    awards: () => `<div class="head">${BACK}<h2>記録</h2><span class="chip" style="padding-left:14px">${D.AWARDS.filter(a => save.awards.includes(a.id)).length} / ${D.AWARDS.length}</span></div><div class="list">
      <div class="stat">${[['勝利数', save.tot.win], ['最長ラリー', save.tot.rally], ['むげんベスト', save.best], ['フルパワー', save.tot.perfect], ['スマッシュ', save.tot.smash], ['試合数', save.tot.games]].map(q => `<div><b>${q[1]}</b>${q[0]}</div>`).join('')}</div>
      <h3 class="lbl">判断の段位 <small>(ゲーム内の目安。日をあけても正しく選べると上がります)</small></h3><div class="ranks">${Object.keys(C.SKILLS).map(k => { const n = C.rank(save.skill[k], C.SKILLS[k][1]); return `<div><span>${C.SKILLS[k][0]}</span><i style="--v:${n}"></i><b>${C.RANKS[n]}</b></div>`; }).join('')}</div><h3 class="lbl">実績</h3>
      ${D.AWARDS.map(a => `<div class="card aw ${save.awards.includes(a.id) ? 'done' : ''}"><i class="star"></i><span class="t"><h3>${a.name}</h3><p>${a.desc}</p></span><span class="tag">${star}${a.star}</span></div>`).join('')}</div>`,
    settings: a => `<div class="head">${BACK}<h2>設定</h2></div><div class="list">${[['bgm', '音楽'], ['se', '効果音'], ['vib', '振動(対応する機種だけ)'], ['calm', '画面の揺れを控えめにする']].map(q => `<button class="sw" data-go="toggle" data-a="${q[0]}" aria-pressed="${!!save[q[0]]}"><span>${q[1]}</span><i></i></button>`).join('')}
      <h3 class="lbl">足の動き</h3><div class="seg">${[['self', '自分で走る', 'スティックで動く'], ['auto', 'おまかせ', '離すと自動で動く']].map(q => `<button data-go="feet" data-a="${q[0]}" aria-pressed="${save.feet === q[0]}">${q[1]}<small>${q[2]}</small></button>`).join('')}</div>
      <h3 class="lbl">打ち分けのヒント</h3><div class="seg wrap two">${[[3, 'おまかせ', '慣れると減る'], [2, '全部', 'ボタンも光る'], [1, 'ゾーンだけ', '床の色と文字'], [0, 'なし', '']].map(q => `<button data-go="hintLv" data-a="${q[0]}" aria-pressed="${save.hintLv === q[0]}">${q[1]}${q[2] ? `<small>${q[2]}</small>` : ''}</button>`).join('')}</div>
      <h3 class="lbl">ボタンの位置</h3><div class="seg">${[['R', '右にボタン', '左で走る'], ['L', '左にボタン', '右で走る']].map(q => `<button data-go="hand" data-a="${q[0]}" aria-pressed="${save.hand === q[0]}">${q[1]}<small>${q[2]}</small></button>`).join('')}</div><button class="btn" data-go="lesson" style="font-size:16px;min-height:52px">走り方と打ち分けの練習</button><p class="note">キーボード: 矢印かWASDで走る。J ドライブ / K ドロップ / L スライス / I ロブ / X ひっさつ</p><p class="note">記録はこの端末だけに保存されます。iPhoneのSafariは、7日開かないと記録を消すことがあります。ホーム画面に追加すると消えにくくなります。</p>
      <button class="btn ${a === 'ask' ? 'main' : ''}" data-go="${a === 'ask' ? 'wipe' : 'askWipe'}" style="font-size:16px;min-height:52px;margin-top:10px">${a === 'ask' ? 'もう一度押すと、すべて消えます' : 'データを消して最初から始める'}</button></div>`,
    vs: a => {
      if (!/^s/.test(a)) { const m = D.CUP[+a], c = D.CHARS[m.foe], cs = UI.cast(+a), P = D.pals(+a, save.char, save.chars);
        return `<div class="bub"><h3 style="color:color-mix(in srgb, ${c.color} 62%, #3a2430)">${cs.name}</h3><p>${m.intro}</p><p class="info"><b>作戦</b> ${m.hint}${save.ran ? `<br><b>お題</b> ${D.TASK[+a][0]}` : ''}</p></div>
        ${!P.length && !save.ran ? '' : `<div class="box pals"><b>味方</b>${P.length ? `<div class="pl">${P.map(k => `<button class="cell ${k === cs.mate ? 'sel' : ''}" data-go="pal" data-a="${k}" aria-label="${D.CHARS[k].name}" aria-pressed="${k === cs.mate}"><img src="${face(k)}" alt=""></button>`).join('')}</div>` : `<div class="pl"><span class="cell sel"><img src="${face(cs.mate, 'happy')}" alt=""></span></div>`}<small><b>${P.length ? D.CHARS[cs.mate].name : `助っ人の${D.CHARS[cs.mate].name}`}</b> ${hearts(D.heart(save.bond[cs.mate]))}${D.duoName(save.char, cs.mate) ? ` ${D.duoName(save.char, cs.mate)}` : ''}<br>「${D.SKILL[cs.mate].n}」${D.SKILL[cs.mate].d}</small></div>`}
        ${save.ran ? `<div class="row"><button class="btn" data-go="ladder">やめておく</button><button class="btn main sm" data-go="match" data-a="${a}">試合開始</button></div>` : `<button class="btn main" data-go="match" data-a="${a}">1分練習して、試合へ</button><button class="btn" data-go="ladder">やめておく</button>`}`; }
      const i = +a.slice(1), m = D.LADDER[i], c = D.CHARS[m.foe]; return `<div class="bub"><h3 style="color:color-mix(in srgb, ${c.color} 62%, #3a2430)">${c.name}</h3><p>${m.intro}</p><p class="info"><b>${D.STYLE[m.foe].type}</b> ${D.STYLE[m.foe].hint}<br>ひっさつ「${c.spName}」${c.spDesc}</p></div><button class="btn main" data-go="match" data-a="${a}">試合開始</button><button class="btn" data-go="ladder" data-a="solo">やめておく</button>`; },
    pause: () => `<div class="box"><h2 style="font:400 26px/1.2 var(--pop);text-align:center">タイムアウト</h2><button class="btn main" data-go="resume">続ける</button><div class="row"><button class="btn" data-go="toggle" data-a="bgm">音楽 ${save.bgm ? 'オン' : 'オフ'}</button><button class="btn" data-go="toggle" data-a="se">効果音 ${save.se ? 'オン' : 'オフ'}</button></div>${UI.lesson ? '<button class="btn" data-go="skip">練習をとばす</button>' : ''}<button class="btn" data-go="quit">やめる</button></div>`,
    result: r => `<div class="ttl" data-t="${r.title}" style="--tc:${r.win ? 'var(--pink)' : '#4b7fd6'}">${r.title}</div>
      <div class="box">${r.line ? `<p style="text-align:center;font-size:17px;font-weight:800">${r.line}</p>` : ''}<div class="stat">${r.stats.map(q => `<div><b>${q[1]}</b>${q[0]}</div>`).join('')}</div>
      <div class="gain">${star}+${r.star}</div>${r.join ? `<div class="new"><img src="${face(r.join, 'happy')}" alt=""><span><b style="font:400 18px/1.3 var(--pop)">${D.CHARS[r.join].name}が仲間になった!</b><br><small>「なかま」から選べます</small></span></div>` : ''}${r.note ? `<p style="font-size:14px;text-align:center">${r.note}</p>` : ''}
      <button class="btn main" data-go="${r.next[1]}" data-a="${r.next[2] === undefined ? '' : r.next[2]}">${r.next[0]}</button><button class="btn" data-go="home">タイトルへ</button></div>`,
    end: () => `<div class="bub"><h3>もふもふチャンピオン!</h3><p>こうして${D.CHARS[save.char].name}は、<br>世界一ふわふわな場所で、<br>すやすや眠りました。</p><p class="info">大会の2周目に出られるようになりました。<br>みんな、もっと強くなって待っています。</p></div><button class="btn main" data-go="home">おしまい</button>`
  };
  UI.show = (name, arg) => {
    document.querySelectorAll('.scr').forEach(e => { if (e.id === 'load') e.remove(); else e.classList.remove('on'); });
    if (!name) { UI.cur = null; return; }
    let e = $(name); if (!e) { e = document.createElement('section'); e.id = name; e.className = 'scr' + (['ladder', 'chars', 'shop', 'awards', 'settings', 'duo', 'dojo'].includes(name) ? ' sheet' : ''); $('ui').append(e); }
    const l = e.querySelector('.list'), keep = UI.cur === name && l && ((name !== 'dojo' && name !== 'ladder') || UI.arg === arg) ? l.scrollTop : 0;
    e.innerHTML = SCREENS[name](arg); e.classList.add('on'); UI.cur = name; UI.arg = arg;
    const nl = e.querySelector('.list'); if (nl) { nl.scrollTop = keep; if (name === 'ladder') { const n = nl.querySelector('.now'); if (n) nl.scrollTop = Math.max(0, n.offsetTop - nl.offsetTop + n.offsetHeight + 90 - nl.clientHeight); } }
  };
  $('ui').addEventListener('click', ev => { const b = ev.target.closest('[data-go]'); if (!b) return; S.unlock(); S.fx(b.dataset.go === 'home' ? 'back' : 'ui'); go(b.dataset.go, b.dataset.a); });

  /* ---- 文字のポップ ---- */
  const pool = []; let pi = 0;
  UI.pop = (t, x, y, o) => {
    o = o || {};
    if (pool.length < 10) { const d = document.createElement('div'); d.className = 'f'; d.innerHTML = '<span></span>'; $('fx').append(d); pool.push(d); }
    const d = pool[pi++ % pool.length], s = document.createElement('span'); s.textContent = s.dataset.t = t; d.replaceChildren(s);
    const size = Math.min(o.size || 34, (innerWidth * 0.92) / Math.max(3, t.length)), half = size * t.length * 0.55 + 10;
    d.style.cssText = `--s:${size}px;--c:${o.color || '#fff'};--k:${o.edge || '#3a2430'};--d:${o.d || 0.8}s;--r:${o.r === undefined ? -6 : o.r}deg;transform:translate(${Math.max(half, Math.min(innerWidth - half, x))}px,${Math.max(140, y)}px)`;
  };
  UI.banner = (t, o) => UI.pop(t, innerWidth / 2, innerHeight * ((o && o.at) || 0.42), Object.assign({ size: 62, d: 1.3 }, o));
  UI.clearFx = () => pool.forEach(d => d.replaceChildren());
  UI.lines = v => { if (!M.calm) $('lines').animate([{ opacity: v, transform: 'scale(1.25) rotate(0deg)' }, { opacity: v, transform: 'scale(1.05) rotate(3deg)', offset: 0.5 }, { opacity: 0, transform: 'scale(1) rotate(5deg)' }], { duration: 340 }); }; // 集中線
  UI.flash = (c, v) => { const f = $('flash'); if (M.calm) return; f.style.background = c; f.animate([{ opacity: v || 0.6 }, { opacity: 0 }], { duration: 260 }); };
  UI.cut = (side, id) => { const c = D.CHARS[id], e = $('cut'); e.hidden = false; e.className = side ? 'foe' : ''; e.style.setProperty('--c', c.color); const [img, sm, b] = [e.querySelector('img'), e.querySelector('small'), e.querySelector('b')]; img.src = face(id, 'star'); sm.textContent = c.name; b.textContent = c.spName; b.style.fontSize = `${Math.min(46, (Math.min(innerWidth, 620) * 0.48) / c.spName.length)}px`; e.querySelectorAll('.band,img').forEach(x => { x.style.animation = 'none'; void x.offsetWidth; x.style.animation = ''; }); clearTimeout(UI.cutT); UI.cutT = setTimeout(() => (e.hidden = true), 820); };

  let lastTalk = 0; const used = {};
  UI.talk = (k, force) => {
    const now = performance.now(), L = D.TALK[k]; if (!L || (!force && now - lastTalk < 1500)) return; lastTalk = now;
    let i = Math.floor(Math.random() * L.length); if (L.length > 1 && used[k] === i) i = (i + 1) % L.length; used[k] = i;
    speak(face('inko', 'happy'), L[i], 3000);
  };
  const speak = (img, t, ms) => { $('talkImg').src = img; $('talkT').textContent = t; $('talk').classList.add('on'); clearTimeout(UI.talkTm); UI.talkTm = setTimeout(() => $('talk').classList.remove('on'), ms); };
  UI.say = (id, t) => { lastTalk = performance.now(); speak(face(id), t, 3200); };
  /* カメ審判: 理由と次の一手 */
  UI.kame = t => { lastTalk = performance.now() + 1500; speak(face('kame', 'happy'), t, 2200 + t.length * 45); };
  /* スコアコール */
  UI.call = (t, who, keep) => { const e = $('call'); e.classList.toggle('on', !!t); if (t) { e.firstElementChild.textContent = t; e.lastElementChild.textContent = who || ''; if (!keep) $('hTarget').textContent = t; } };
  /* 道場の選択ボタンと、進みぐあい */
  UI.choice = l => { const e = $('choice'); e.innerHTML = l ? l.map((c, i) => `<button class="btn ${i ? 'blue' : 'main sm'}" data-go="ans" data-a="${i}">${c}</button>`).join('') : ''; };
  $('choice').addEventListener('pointerdown', ev => { const b = ev.target.closest('[data-go]'); if (b) { S.unlock(); go('ans', b.dataset.a); } });
  UI.drill = d => { const e = $('drill'); e.hidden = !d; if (d) { $('pauseB2').hidden = false; e.querySelector('div').innerHTML = `<b>${d.name}<small>レベル${d.lv}</small></b><span>${d.how}</span><p>${Array.from({ length: d.n }, (_, i) => `<i class="${d.res[i] === undefined ? '' : d.res[i] ? 'ok' : 'ng'}">${d.res[i] === undefined ? '' : d.res[i] ? '○' : '×'}</i>`).join('')}</p>`; } };
  UI.tip = h => { $('tip').innerHTML = h ? `<div>${h}</div>` : ''; document.body.classList.toggle('tip', !!h); };

  /* ---- スティックと打ち分けボタン ---- */
  const KB = {}; document.querySelectorAll('.key').forEach(e => (KB[e.dataset.k] = e)); const kst = {};
  UI.size = () => { const u = Math.max(0.84, Math.min(1.35, Math.min(innerWidth, innerHeight) / 390)); $('pad').style.setProperty('--u', u + 'px'); UI.u = u; UI.spots = null; };
  /* ボタンの中心と半径(px)。大きさが変わったら測り直す */
  UI.btns = () => { if (!UI.spots || !UI.spots.length || UI.spots.hid) { UI.spots = Object.keys(KB).map(k => { const r = KB[k].getBoundingClientRect(); return { kind: k, x: r.left + r.width / 2, y: r.top + r.height / 2, r: KB[k].offsetWidth / 2 }; }).filter(q => q.r > 0); } return KB.special.classList.contains('full') ? UI.spots : UI.spots.filter(q => q.kind !== 'special'); };
  UI.stick = (x, y, on) => { const e = $('stick'); e.classList.toggle('on', on); if (on) { const r = e.offsetWidth / 2, p = $('pad').getBoundingClientRect(); e.style.left = `${x - p.left - r}px`; e.style.top = `${y - p.top - r}px`; e.style.right = e.style.bottom = 'auto'; } else { e.style.cssText = ''; e.firstElementChild.style.transform = ''; } };
  UI.knob = (dx, dy) => { $('stick').firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; };
  /* names=場面に合わせた名前 good=おすすめ on=構えている球 ch=ため0〜1 */
  UI.keys = (names, good, on, ch) => { for (const k in KB) { const o = kst[k] || (kst[k] = {}), e = KB[k], g = k === good, a = k === on, c = a ? Math.round(ch * 20) * 5 : 0, n = names && names[k]; if (o.g !== g) { o.g = g; e.classList.toggle('good', g); } if (o.a !== a) { o.a = a; e.classList.toggle('on', a); } if (o.c !== c) { o.c = c; e.style.setProperty('--ch', c); } if (n && o.n !== n) { o.n = n; e.lastElementChild.textContent = n; } } };

  const toasts = []; let busy = false;
  const toastEl = document.createElement('div'); toastEl.id = 'toast'; toastEl.setAttribute('role', 'status'); document.body.append(toastEl);
  UI.quiet = v => { UI.hush = v;  if (!v) nextToast(); else if (toastEl.classList.contains('on')) { toastEl.classList.remove('on'); toasts.unshift(toastEl.innerHTML); } }; // 試合中は実績の通知をためておく
  function nextToast() { if (busy || UI.hush || !toasts.length) return; busy = true; toastEl.innerHTML = toasts.shift(); toastEl.classList.add('on'); S.fx('unlock'); setTimeout(() => toastEl.classList.remove('on'), 2300); setTimeout(() => { busy = false; nextToast(); }, 2700); }
  UI.award = id => { if (save.awards.includes(id)) return; const a = D.AWARDS.find(q => q.id === id); save.awards.push(id); save.star += a.star; store(); toasts.push(`${star}<span><b>${a.name}</b>${a.desc} (+${a.star})</span>`); nextToast(); };

  /* ---- HUD ---- */
  UI.hud = (mode, me, foe, target, ids) => {
    const h = $('hud'); h.hidden = !mode; document.body.className = (mode || '') + (save.hand === 'L' ? ' left' : ''); UI.call(''); if (!mode) return; UI.size(); $('stick').style.cssText = '';
    $('hMe').src = face(me); $('hMe').style.setProperty('--c', tint(D.CHARS[me].color)); $('hFoe').src = face(foe); $('hFoe').style.setProperty('--c', tint(D.CHARS[foe].color));
    $('spImg').src = face(me, 'star'); $('talkImg').src = face('inko', 'happy'); $('hTarget').textContent = target; $('hMe2').hidden = $('hFoe2').hidden = !ids; if (ids) { $('hMe2').src = face(ids[2]); $('hMe2').style.setProperty('--c', tint(D.CHARS[ids[2]].color)); $('hFoe2').src = face(ids[3]); $('hFoe2').style.setProperty('--c', tint(D.CHARS[ids[3]].color)); } $('talk').classList.remove('on'); UI.tip(''); UI.last = {};
  };
  const put = (id, v) => { const L = UI.last; if (L[id] === v) return false; const first = L[id] === undefined; L[id] = v; $(id).textContent = v; return !first; };
  const bump = e => { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };
  UI.tick = (sim, char) => {
    if (sim.mode === 'match' || sim.mode === 'duo') { if (put('sMe', sim.score[0])) bump($('sMe')); if (put('sFoe', sim.score[1])) bump($('sFoe')); if (UI.last.sv !== sim.server) { UI.last.sv = sim.server; $('hServe').style.transform = `translateX(${sim.server ? 22 : -22}px)`; } }
    if (sim.mode === 'endless') { if (put('sMe', sim.points)) bump($('sMe')); put('hTarget', `あと${sim.lives}ミス`); }
    const g = Math.round(sim.gauge[0]); if (UI.last.g !== g) { UI.last.g = g; $('gMe').style.strokeDasharray = `${g * 1.131} 200`; }
    const f = Math.round(sim.gauge[1]); if (UI.last.f !== f) { UI.last.f = f; $('gFoe').style.strokeDasharray = `${f * 1.131} 200`; }
    const st = g >= 100; if (UI.last.st !== st) { UI.last.st = st; KB.special.classList.toggle('full', st); UI.spots = null; }
    const r = sim.state === 'rally' ? sim.rally : 0; if (UI.last.r !== r) { UI.last.r = r; const e = $('rally'); e.classList.toggle('on', r > 2); e.classList.toggle('hot', r >= 12); if (r) { e.firstElementChild.textContent = r; if (r > 2) bump(e); } }
  };
  UI.$ = $; UI.face = face; M.ui = UI;
})(window);
