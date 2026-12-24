/* カゲトビ: 画面と保存 */
(function (root) {
  'use strict';
  const Y = root.YOI, { STAGES, OBST, HONSEN, stage } = Y.course, { SCARF, SUIT } = Y.hero, S = Y.sound, R = Y.rivals; const $ = i => document.getElementById(i);
  const KEY = 'kagetobi1', def = { best: {}, open: 1, zeni: 0, own: ['kaki', 'ai'], look: { scarf: 'kaki', suit: 'ai' }, hon: { runs: 0, win: 0, open: 1, deep: 0, last: -1, best: {}, pct: [] }, cup: 0, runs: 0, end: { best: 0, day: '', d: 0 }, seen: {}, prog: {}, set: { bgm: true, sfx: true, voice: false, vib: true, ghost: false, swap: false, one: false, calm: false } };
  let save; try { const s = JSON.parse(localStorage.getItem(KEY)); save = Object.assign({}, def, s); for (const k of ['set', 'look', 'end', 'prog', 'seen', 'best', 'hon']) save[k] = Object.assign({}, def[k], s && s[k]); } catch (e) { save = JSON.parse(JSON.stringify(def)); }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 保存できない環境でも遊べる */ } };
  const ghosts = { get(id) { try { return JSON.parse(localStorage.getItem(KEY + 'g' + id)); } catch (e) { return null; } }, set(id, g) { try { localStorage.setItem(KEY + 'g' + id, JSON.stringify(g)); } catch (e) { /* 容量不足 */ } } };
  /* 段位の基準(秒)。武芸の免状にならって 切紙 → 目録 → 皆伝 */
  const PAR = [[33.5, 41], [37, 45], [39, 48], [37.5, 46], [47, 58]], MED = { kai: ['皆伝', 'kai', 3], moku: ['目録', 'moku', 2], kiri: ['切紙', 'kiri', 1], keiko: ['稽古', 'keiko', 0] };
  const medal = (i, t) => t <= PAR[i][0] ? 'kai' : t <= PAR[i][1] ? 'moku' : 'kiri';
  const COL = [['#23808f', '#fff0cc'], ['#9c3f6b', '#ffcf9a'], ['#18365c', '#e3b23c'], ['#435c6b', '#e6ebe6'], ['#30369a', '#f8e2ae']];
  const ic = { back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', gear: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>' };
  const LOGO = `<svg class="logo" viewBox="0 -8 590 306" role="img" aria-label="影跳 カゲトビ"><g class="lt"><text transform="translate(0 232) scale(.73 1)" font-size="262">景</text><text x="312" y="232" font-size="262">跳</text></g><g class="sc"><path d="M284 16Q246 62 190 84Q240 48 262 4Z"/><path d="M294 84Q250 142 182 166Q242 122 270 70Z"/><path d="M308 152Q258 262 128 292Q232 230 282 138Z"/></g></svg>`;
  let go = {};
  const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const el = (id, html, cls) => { let s = $(id); if (!s) { s = document.createElement('section'); s.id = id; $('ui').append(s); } s.className = 'scr ' + (cls || ''); s.innerHTML = html; s.scrollTop = 0; return s; };
  let armed = 0; // 画面が出た直後の誤タップを無視する
  function show(id) { armed = performance.now() + (id === 'over' ? 300 : 60); document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === id)); }
  const on = (s, sel, f) => s.querySelectorAll(sel).forEach(b => b.addEventListener('click', e => { if (performance.now() < armed) return; S.init(); S.play('tap'); f(b, e); }));
  const zeni = () => `<span class="zeni"><i></i>${save.zeni}</span>`, mark = i => `<i class="mk m${i}"></i>`, bar = (t) => `<div class="bar"><button class="back" aria-label="もどる">${ic.back}</button><h2>${t}</h2>${zeni()}</div>`;

  function title() {
    const h = save.hon, all = STAGES.every(s => save.best[s.id]);
    const s = el('title', `<button class="round" data-a="set" aria-label="設定">${ic.gear}</button><claude-share class="share"></claude-share><h1>${LOGO}</h1><p class="tag">現代忍者スポーツ「カゲトビ」</p><div class="sp"></div>
    <div class="menu"><button class="btn main" data-a="hon">本戦に挑む<small>${h.win ? '完全制覇 ' + h.win + '回' : h.deep ? '最高 ' + ST[h.deep - 1] + ' 突破' : '1st・2nd・3rd・FINAL'}</small></button><button class="btn wide" data-a="go">五会場の競走<small>三人のライバルと走る</small></button><button class="btn${all ? '' : ' off'}" data-a="cup">五番勝負<small>${save.cup ? '最高 ' + save.cup + '点' : all ? '総合優勝をめざす' : '全会場の完走で開く'}</small></button><button class="btn" data-a="end">日替わり走<small>${save.end.day === String(today()) ? '今日 ' + save.end.d + 'm' : '毎日ちがう道'}</small></button><button class="btn" data-a="dojo">道場<small>技をひとつずつ</small></button><button class="btn" data-a="shop">七方出<small>着せかえ</small></button></div>`);
    on(s, '[data-a]', b => { const a = b.dataset.a; if (a === 'hon') go.hon(); else if (a === 'go') go.select(); else if (a === 'cup') all ? go.cup() : toast('五つの会場をすべて完走すると出られます'); else if (a === 'end') go.endless(); else if (a === 'shop') go.shop(); else if (a === 'dojo') dojo(); else settings(); }); show('title');
  }
  /* ---- 本戦: 四つのステージ ---- */
  const ST = ['1st STAGE', '2nd STAGE', '3rd STAGE', 'FINAL STAGE'], SC = [['#1f7f93', '#f0b896'], ['#3b45b0', '#9a649c'], ['#5a2f7a', '#26408a'], ['#17203a', '#f2622b']];
  function hon() {
    const h = save.hon, s = el('hons', `${bar('本戦')}<p class="rule">一度でも落ちたら、その回は終わり。</p><div class="list">${HONSEN.map((q, i) => { const b = h.best[q.id], lock = i >= h.open, lim = q.limit < Infinity; return `<button class="venue st${lock ? ' lock' : ''}" data-i="${i}" style="--a:${SC[i][0]};--c:${SC[i][1]}"><span class="no">${i === 3 ? 'F' : i + 1}</span><span class="t"><h3>${ST[i]}</h3><p>${lock ? '前を突破すると開く' : b ? (lim ? `最高 残り<b>${(q.limit - b).toFixed(2)}</b>秒` : `最速<b>${b.toFixed(2)}</b>秒`) : h.pct[i] ? '最高到達 ' + h.pct[i] + '%' : q.s}</p></span><span class="lim">${lim ? `<b>${q.limit}</b>秒` : '時間<br>無制限'}</span></button>`; }).join('')}</div><button class="btn main go1" data-a="go">1st から挑む<small>${h.runs ? `これまで ${h.runs}回挑戦${h.win ? '・完全制覇 ' + h.win + '回' : ''}` : '左で走る、右で跳ぶ。つかんだら左右が両手になる'}</small></button>`, 'dim');
    on(s, '.back', () => go.title()); on(s, '[data-a=go]', () => go.honStart()); on(s, '.venue', b => { const i = +b.dataset.i; if (i >= h.open) toast(`${ST[i - 1]} を突破すると練習できます`); else go.honTrain(i); }); show('hons');
  }
  function honClear(d) {
    const nx = HONSEN[d.i + 1], win = d.i === 3; const s = el('over', `<div class="card res"><div class="a">${d.full ? `<p class="lead">第${d.no}回 本戦</p>` : '<p class="lead">練習</p>'}<h2>${win ? (d.full ? '完全制覇' : 'FINAL 登頂') : d.name + ' 突破'}</h2><div class="big">${d.left !== null ? `<small>残り</small>${d.left.toFixed(2)}` : d.t.toFixed(2)}<small>秒</small></div><div class="chips">${d.rec ? `<span class="new">自己ベスト −${d.diff.toFixed(2)}</span>` : ''}</div></div><div class="b">${d.full ? `<p class="lead">${win ? (d.q > 1 ? `100人中 <b>${d.q}</b>人が登りきった` : '100人のうち、登りきったのは あなた<b>1</b>人') : `100人中 <b>${d.q}</b>人が突破`}</p>` : ''}<p class="lead"><span class="zeni"><i></i>＋${d.zeni}</span></p><div class="tipbox">${win ? (d.full ? `<b>四ステージ合計 ${d.tot.toFixed(2)}秒</b>${d.first ? '制覇した者だけの金の襟巻を授かりました。「七方出」で着けられます' : '頂上の景色は、何度見てもいいものです'}` : '<b>次は通しで</b>1st から続けて登りきると、完全制覇です') : `<b>次は ${ST[d.i + 1]}　${nx.limit < Infinity ? '制限 ' + nx.limit + '秒' : '時間無制限'}</b>${nx.sub}`}</div></div><div class="c">${d.full ? '' : '<button class="btn" data-a="re">もう一度</button>'}<button class="btn main" data-a="next">${win ? '本戦の表へ' : ST[d.i + 1] + ' へ'}</button></div></div>`, 'out');
    on(s, '[data-a=next]', () => d.go()); on(s, '[data-a=re]', () => go.retry()); show('over');
  }
  function honOut(d) {
    const s = el('over', `<button class="back top" data-a="back" aria-label="やめる">${ic.back}</button><div class="card"><p class="lead">${d.full ? `第${d.no}回 本戦　` : '練習　'}${d.name}</p><h2>${d.full ? 'リタイア' : d.head}</h2><p class="lead">${d.full ? d.head + '　' : ''}${d.where}</p><div class="barp"><i style="width:${d.pct}%"></i>${d.best ? `<u style="left:${d.best}%"></u>` : ''}</div>${d.full ? `<p class="lead">この回の突破者　100人中 <b>${d.q}</b>人</p>` : ''}<div class="tipbox"><b>解説・丹生アサヒ</b>${d.tip}</div><button class="btn main" data-a="re">${d.full ? '1st からもう一度' : 'もう一度'}</button>${d.full ? `<button class="btn" data-a="tr">${d.name} を練習</button>` : ''}</div>`, 'out');
    on(s, '[data-a=re]', () => go.retry()); on(s, '[data-a=tr]', () => go.honTrain(d.i)); on(s, '[data-a=back]', () => go.quit()); show('over');
  }
  function select() {
    const s = el('select', `${bar('会場をえらぶ')}<div class="list">${STAGES.map((q, i) => { const b = save.best[q.id], lock = i >= save.open, m = b && MED[b.m]; return `<button class="venue${lock ? ' lock' : ''}" data-i="${i}" style="--a:${COL[i][0]};--c:${COL[i][1]}"><span class="no">${i + 1}</span><span class="t"><h3>${q.n}</h3><p>${lock ? '前の会場を完走すると開く' : b && b.t ? `<b>${b.t.toFixed(2)}</b>秒${b.p ? '　最高 ' + b.p + '位' : ''}` : save.prog[q.id] ? '最高到達 ' + save.prog[q.id] + '%' : q.sub}</p></span><span class="m ${m ? m[1] : 'non'}">${m ? m[0] : ''}</span></button>`; }).join('')}</div>`, 'dim');
    on(s, '.back', () => go.title()); on(s, '.venue', b => { const i = +b.dataset.i; if (i >= save.open) toast(`「${STAGES[i - 1].n}」を完走すると開きます`); else go.start(i); }); show('select');
  }
  /* 出走前: 会場と、相手三人の紹介 */
  function intro(c, i, riv, cup) {
    const s = el('intro', `<div class="card"><p class="lead">${cup ? `五番勝負　第${i + 1}戦` : `第${i + 1}会場`}</p><h2>${c.name}</h2><p class="lead">${STAGES[i].sub}</p><ul class="riv">${riv.map((r, k) => `<li>${mark(k + 1)}<b>${r.n}</b><span>${r.w}</span></li>`).join('')}</ul>${cup ? '' : `<div class="row"><span>皆伝<b>${PAR[i][0]}秒</b></span><span>目録<b>${PAR[i][1]}秒</b></span><span>切紙<b>完走</b></span></div>`}<button class="btn main" data-a="go">出走する</button><button class="btn" data-a="back">${cup ? 'やめる' : 'もどる'}</button></div>`, 'dim');
    on(s, '[data-a=go]', () => go.ready()); on(s, '[data-a=back]', () => cup ? go.quit() : go.select()); show('intro');
  }
  function out(d) {
    if (d.hon) return honOut(d);
    const s = el('over', `<button class="back top" data-a="back" aria-label="やめる">${ic.back}</button><div class="card"><h2>${d.head}</h2><p class="lead">${d.where}</p>${d.endless ? `<div class="big">${d.dist}<small>m</small></div>${d.rec ? '<span class="new">自己ベスト</span>' : `<p class="lead">自己ベスト ${save.end.best}m</p>`}` : d.dojo ? '' : `<div class="barp"><i style="width:${d.pct}%"></i>${d.best ? `<u style="left:${d.best}%"></u>` : ''}</div><p class="lead">${d.pct}%${d.best ? (d.pct > d.best ? '　最高到達を更新！' : `　最高 ${d.best}%`) : ' まで到達'}</p>`}<div class="tipbox"><b>解説・丹生アサヒ</b>${d.tip}</div>${d.cp ? '<button class="btn" data-a="cp">中継点から稽古</button>' : ''}<button class="btn main" data-a="re">もう一度</button></div>`, 'out');
    on(s, '[data-a=re]', () => go.retry()); on(s, '[data-a=cp]', () => go.practice()); on(s, '[data-a=back]', () => go.quit()); show('over');
  }
  /* 着順表。rows: [{me, k, n, t, out, pt, tot}] */
  const table = (rows, cup) => `<ol class="rank">${rows.map((r, i) => `<li class="${r.me ? 'me' : ''}"><em>${i + 1}</em>${mark(r.me ? 0 : r.k)}<b>${r.n}</b><span>${r.out ? r.out : r.t.toFixed(2)}</span>${cup ? `${r.pt === undefined ? '' : `<u>＋${r.pt}</u>`}<strong>${r.tot}</strong>` : ''}</li>`).join('')}</ol>`;
  function clear(d) {
    const m = MED[d.m]; const s = el('over', `<div class="card res"><div class="a">${d.place ? `<div class="place p${d.place}">${d.place}<small>位</small></div>` : `<h2>${d.head}</h2>`}${d.t ? `<div class="big">${d.t.toFixed(2)}<small>秒</small></div>` : ''}<div class="chips">${m ? `<span class="chip ${m[1]}">${m[0]}</span>` : ''}${d.rec ? `<span class="new">新記録${d.diff ? ' −' + d.diff.toFixed(2) : ''}</span>` : ''}</div>${d.next ? `<p class="lead">${d.next[0]}まで あと<b>${d.next[1].toFixed(2)}</b>秒</p>` : ''}</div><div class="b">${d.rows ? table(d.rows, d.cup) : ''}<p class="lead"><span class="zeni"><i></i>＋${d.zeni}</span></p>${d.note ? `<div class="tipbox">${d.note}</div>` : d.fact ? `<div class="tipbox"><b>豆知識・${OBST[d.fact[0]].n}<i>${d.fact[1][0]}</i></b>${d.fact[1][1]}</div>` : ''}</div><div class="c">${d.cup ? '' : `<button class="btn" data-a="re">もう一度</button>`}<button class="btn main" data-a="next">${d.nextLabel}</button></div></div>${d.cup ? '' : `<button class="back top" data-a="back" aria-label="会場をえらぶ">${ic.back}</button>`}`, 'out');
    on(s, '[data-a=next]', () => d.go()); on(s, '[data-a=re]', () => go.retry()); on(s, '[data-a=back]', () => go.quit()); show('over');
  }
  /* 表彰台 */
  function podium(d) {
    const s = el('over', `<div class="card res"><div class="a"><p class="lead">五番勝負　総合</p><div class="place p${d.place}">${d.place}<small>位</small></div>${d.place === 1 ? '<span class="new">総合優勝！</span>' : ''}</div><div class="b">${table(d.rows, true)}<div class="tipbox">${d.note}</div></div><div class="c"><button class="btn main" data-a="next">控え室へ</button></div></div>`, 'out'); on(s, '[data-a=next]', () => go.quit()); show('over');
  }
  function dojo() {
    const s = el('dojo', `${bar('道場')}<div class="list tight">${Object.keys(OBST).filter(k => !/^(goal|button|heki)$/.test(k)).sort((a, b) => (Y.course.HON[b] || 0) - (Y.course.HON[a] || 0)).map(k => { const f = Y.talk.FACT[k]; return `<button class="waza" data-k="${k}"><h3>${OBST[k].n}</h3><p>${Y.talk.TIP[k]}</p><p class="fact"><i>${f[0]}</i>${f[1]}</p></button>`; }).join('')}</div>`, 'dim'); on(s, '.back', () => title()); on(s, '.waza', b => go.dojo(b.dataset.k)); show('dojo');
  }
  function shop() {
    const cell = (q, kind) => { const own = save.own.includes(q.id), sel = save.look[kind] === q.id; return `<button class="it${sel ? ' sel' : ''}${own ? '' : ' no'}" data-k="${kind}" data-id="${q.id}"><i class="${kind} ${q.p || ''}" style="--p:${q.a};--q:${q.b}"></i><span>${q.n}</span><small>${own ? (sel ? '着用中' : '') : q.cost < 0 ? '優勝者' : q.cost + '銭'}</small></button>`; };
    const s = el('shop', `${bar('七方出')}<div class="shop"><h3>襟巻</h3><div class="grid">${SCARF.map(q => cell(q, 'scarf')).join('')}</div><h3>装束</h3><div class="grid">${SUIT.map(q => cell(q, 'suit')).join('')}</div></div>`);
    on(s, '.back', () => go.title()); on(s, '.it', b => { const k = b.dataset.k, id = b.dataset.id, q = (k === 'scarf' ? SCARF : SUIT).find(x => x.id === id); if (!save.own.includes(id)) { if (q.cost < 0) return toast('五番勝負で総合優勝した選手だけの襟巻です'); if (save.zeni < q.cost) return toast(`あと ${q.cost - save.zeni}銭。コースの銭を集めよう`); save.zeni -= q.cost; save.own.push(id); S.play('coin'); } save.look[k] = id; store(); go.look(); shop(); }); show('shop');
  }
  const SETS = [['bgm', '音楽'], ['sfx', '効果音'], ['voice', '実況の読み上げ', '端末の音声を使います'], ['vib', '振動', '対応している端末だけ'], ['one', '片手で遊ぶ', '自動で走る。画面のどこでも「跳ぶ」、角のボタンで「止まる」'], ['swap', '左右のボタンを入れ替える'], ['ghost', '自分の追い影', '最速記録の自分も一緒に走る'], ['calm', '画面の揺れを減らす']];
  const setHtml = () => `<div class="sets">${SETS.map(([k, n, d]) => `<button class="set${save.set[k] ? ' on' : ''}" data-s="${k}" aria-pressed="${!!save.set[k]}"><span>${n}${d ? `<small>${d}</small>` : ''}</span><i></i></button>`).join('')}</div>`;
  const bindSet = s => on(s, '.set', b => { const k = b.dataset.s, v = save.set[k] = !save.set[k]; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); store(); apply(); });
  function apply() { S.set('bgm', save.set.bgm); S.set('sfx', save.set.sfx); Y.talk.voice = save.set.voice; document.body.classList.toggle('swap', save.set.swap); document.body.classList.toggle('one', save.set.one); if (go.calm) go.calm(save.set.calm); labels(); }
  function settings() { const s = el('setting', `<div class="card"><h2>設定</h2>${setHtml()}<button class="btn main" data-a="ok">とじる</button></div>`, 'dim'); bindSet(s); on(s, '[data-a=ok]', () => title()); show('setting'); }
  function pause(cup, full) { const s = el('paused', `<div class="card"><h2>一時停止</h2>${setHtml()}<button class="btn main" data-a="on">つづける</button><div class="two">${cup ? '' : '<button class="btn" data-a="re">' + (full ? '1st からやり直す' : '最初から') + '</button>'}<button class="btn" data-a="back"${cup ? ' style="grid-column:1/-1"' : ''}>やめる</button></div></div>`, 'dim'); bindSet(s); on(s, '[data-a=on]', () => go.resume()); on(s, '[data-a=re]', () => go.retry()); on(s, '[data-a=back]', () => go.quit()); show('paused'); }
  function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 2400); }

  /* ---- HUD ---- */
  let sayT = 0, sayP = 0, hintT = 0, lab = ['走る', '跳ぶ']; const talkEl = $('talk'), hintEl = $('hint');
  function say(k, pr, r) { if (hintT > 0 && (pr || 0) < 3) return false; if (sayT > 0 && (pr || 0) < sayP) return false; const l = Y.talk.pick(k, r); if (!l) return false; sayT = 2.2; sayP = pr || 0; $('who').textContent = l[0]; $('say').textContent = l[1]; talkEl.className = 'on' + (l[0][0] === '解' ? ' b' : ''); Y.talk.speak(l[1], l[0], sayP >= 2); return true; }
  function hint(k) { const o = OBST[k]; hintEl.children[0].textContent = o.n; hintEl.children[1].textContent = o.h; hintEl.classList.add('on'); hintT = 2.6; talkEl.classList.remove('on'); sayT = 0; }
  function labels(a, b) { if (a) lab = [a, b]; const one = save.set.one, s = save.set.swap && !one, x = one ? ['止まる', lab[1]] : lab, L = s ? x[1] : x[0], Q = s ? x[0] : x[1]; if ($('kL').textContent !== L) $('kL').textContent = L; if ($('kR').textContent !== Q) $('kR').textContent = Q; }
  function tick(dt) { if (sayT > 0 && (sayT -= dt) <= 0) talkEl.classList.remove('on'); if (hintT > 0 && (hintT -= dt) <= 0) hintEl.classList.remove('on'); }
  function clearHud() { sayT = 0; hintT = 0; talkEl.classList.remove('on'); hintEl.classList.remove('on'); $('fx').innerHTML = ''; $('gauge').className = ''; $('lean').className = ''; $('coach').hidden = true; }
  function ticks(c, n) { const race = !c.endless && !c.dojo && c.stg !== 3; $('prog').hidden = !race; $('pos').hidden = !race || !n; $('score').hidden = !c.endless; $('clock').hidden = !!c.dojo; if (!race) return; $('ticks').innerHTML = c.parts.filter(q => q.t === 'cp').map(q => `<i style="left:${q.x / c.goal.x * 100}%"></i>`).join(''); for (let i = 1; i < 4; i++) $('d' + i).hidden = i > n; }
  function pop(t, x, y, cls) { const old = $('fx').children; for (const o of [...old]) if (+o.dataset.t > performance.now() - 450) o.style.marginTop = (parseFloat(o.style.marginTop || 0) - 46) + 'px'; else o.remove(); const d = document.createElement('div'); d.dataset.t = performance.now(); d.className = 'pop ' + (cls || ''); d.textContent = t; const w = innerWidth; $('fx').append(d); const h = d.offsetWidth / 2 + 10; d.style.left = Math.max(h, Math.min(w - h, x)) + 'px'; d.style.top = Math.max(150, y) + 'px'; setTimeout(() => d.remove(), 850); }
  function count(t, cls) { $('count').innerHTML = t ? `<b class="${cls || ''}">${t}</b>` : ''; }
  function flash(c, o) { const f = $('flash'); f.style.background = c || '#fff'; if (f.animate) f.animate([{ opacity: (o || 0.7) * (save.set.calm ? 0.4 : 1) }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }); }
  Y.ui = { $, save, store, ghosts, PAR, MED, medal, today, show, title, select, hon, honClear, intro, out, clear, podium, shop, dojo, pause, toast, apply, say, hint, labels, tick, clearHud, ticks, pop, count, flash, LOGO, set go(o) { go = o; }, hide() { show(''); }, get hinting() { return hintT > 0; } }; void stage; void R;
})(window);
