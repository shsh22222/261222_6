/* ヨイトビ: 画面と保存 */
(function (root) {
  'use strict';
  const Y = root.YOI, { STAGES, OBST, stage } = Y.course, { MASKS, HAPPI } = Y.hero, S = Y.sound; const $ = i => document.getElementById(i);
  const KEY = 'yoitobi1', def = { best: {}, open: 1, kon: 0, own: ['kitsune', 'aka'], look: { mask: 'kitsune', happi: 'aka' }, grand: 0, runs: 0, end: { best: 0, day: '', d: 0 }, seen: {}, prog: {}, set: { bgm: true, sfx: true, voice: false, vib: true, ghost: true, swap: false } };
  let save; try { const s = JSON.parse(localStorage.getItem(KEY)); save = Object.assign({}, def, s); for (const k of ['set', 'look', 'end', 'prog', 'seen', 'best']) save[k] = Object.assign({}, def[k], s && s[k]); } catch (e) { save = JSON.parse(JSON.stringify(def)); }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 保存できない環境でも遊べる */ } };
  const ghosts = { get(id) { try { return JSON.parse(localStorage.getItem(KEY + 'g' + id)); } catch (e) { return null; } }, set(id, g) { try { localStorage.setItem(KEY + 'g' + id, JSON.stringify(g)); } catch (e) { /* 容量不足 */ } } };
  /* 松竹梅の基準(秒) */
  const PAR = [[24, 32], [32, 42], [42, 53], [41, 51], [52, 64]], MED = { matsu: ['松', 'matsu', 3], take: ['竹', 'take', 2], ume: ['梅', 'ume', 1], keiko: ['稽古', 'keiko', 0] };
  const medal = (i, t) => t <= PAR[i][0] ? 'matsu' : t <= PAR[i][1] ? 'take' : 'ume';
  const COL = [['#a83a5a', '#ffb765'], ['#24357e', '#ffb45a'], ['#0f5a50', '#d8f08a'], ['#5570b8', '#ffd0c0'], ['#4a1a5e', '#ff6a4a']];
  const ic = { back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', gear: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>' };
  let go = {}; // main.js が入れる操作
  const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const el = (id, html, cls) => { let s = $(id); if (!s) { s = document.createElement('section'); s.id = id; $('ui').append(s); } s.className = 'scr ' + (cls || ''); s.innerHTML = html; return s; };
  function show(id) { document.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === id)); }
  const on = (s, sel, f) => s.querySelectorAll(sel).forEach(b => b.addEventListener('click', e => { S.init(); S.play('tap'); f(b, e); }));
  const kon = () => `<span class="kon"><i></i>${save.kon}</span>`;

  function title() {
    const first = !Object.keys(save.best).length, all = STAGES.every(s => save.best[s.id]);
    const s = el('title', `<button class="round" data-a="set" aria-label="設定">${ic.gear}</button><claude-share class="share"></claude-share><h1 class="logo" aria-label="ヨイトビ"><span>ヨ</span><span>イ</span><span>ト</span><span>ビ</span></h1><p class="tag">落ちたら終わりの夜祭り障害走</p><div class="sp"></div>
    <div class="menu"><button class="btn main" data-a="go">${first ? 'はじめる' : '宵に挑む'}</button><button class="btn ${all ? '' : 'off'}" data-a="grand">通し宵<small>${save.grand ? '最速 ' + save.grand.toFixed(1) + '秒' : all ? '五つを一息に' : '全踏破で開く'}</small></button><button class="btn" data-a="end">果てなし<small>${save.end.day === String(today()) ? '今日 ' + save.end.d + 'm' : '毎日かわる道'}</small></button><button class="btn" data-a="shop">お面屋<small>金平糖 ${save.kon}</small></button></div>`);
    on(s, '[data-a]', b => { const a = b.dataset.a; if (a === 'go') first ? go.start(0) : go.select(); else if (a === 'grand') all ? go.grand() : toast('五つの宵をすべて踏破すると挑めます'); else if (a === 'end') go.endless(); else if (a === 'shop') go.shop(); else settings(); }); show('title');
  }
  function select() {
    const s = el('select', `<div class="bar"><button class="back" aria-label="もどる">${ic.back}</button><h2>どの宵へ</h2>${kon()}</div><div class="list">${STAGES.map((q, i) => { const b = save.best[q.id], lock = i >= save.open, m = b && MED[b.m]; return `<button class="night${lock ? ' lock' : ''}" data-i="${i}" style="--a:${COL[i][0]};--c:${COL[i][1]}"><span class="no">${q.no}</span><span class="t"><h3>${q.n}</h3><p>${lock ? '前の宵を渡ると開く' : b && b.t ? '最速 ' + b.t.toFixed(2) + '秒' : save.prog[q.id] ? '最高到達 ' + save.prog[q.id] + '%' : q.sub}</p></span><span class="m ${m ? m[1] : 'non'}">${m ? m[0] : ''}</span></button>`; }).join('')}</div>`, 'dim');
    on(s, '.back', () => go.title()); on(s, '.night', b => { const i = +b.dataset.i; if (i >= save.open) toast(`「${STAGES[i - 1].n}」を渡ると開きます`); else go.start(i); }); show('select');
  }
  function intro(c, i, grand) {
    const names = [...new Set(c.secs.map(q => q.key))].filter(k => k !== 'goal').map(k => `<li>${OBST[k].n}</li>`).join('');
    const s = el('intro', `<div class="card"><p class="lead">${grand ? '通し宵　' : ''}第${c.no}の宵</p><h2>${c.name}</h2><p class="lead">${STAGES[i].sub}。制限時間 ${c.limit}秒</p><ul class="route">${names}</ul>${i === 0 && !save.best.s1 ? '<div class="tipbox"><b>遊び方</b>左を押している間、走ります。右で跳びます。水に落ちるか、時間が切れたら、そこまで。</div>' : `<div class="row"><span>松<b>${PAR[i][0]}秒</b></span><span>竹<b>${PAR[i][1]}秒</b></span><span>梅<b>踏破</b></span></div>`}<button class="btn main" data-a="go">挑む</button>${grand ? '' : '<button class="btn" data-a="back">もどる</button>'}</div>`, 'dim');
    on(s, '[data-a=go]', () => go.ready()); on(s, '[data-a=back]', () => go.select()); show('intro');
  }
  function out(d) {
    const s = el('over', `<div class="card"><h2>${d.head}</h2><p class="lead">${d.where}</p>${d.endless ? `<div class="big">${d.dist}<small>m</small></div>${d.rec ? '<span class="new">自己ベスト</span>' : `<p class="lead">自己ベスト ${save.end.best}m</p>`}` : `<div class="barp"><i style="width:${d.pct}%"></i></div><p class="lead">${d.pct}% まで到達${d.best ? (d.pct > d.best ? '　最高到達を更新' : `　最高 ${d.best}%`) : ''}</p>`}<div class="tipbox"><b>竹じいのひとこと</b>${d.tip}</div><button class="btn main" data-a="re">${d.grand ? '一の宵からもう一度' : 'もう一度'}</button><div class="two"><button class="btn" data-a="cp" ${d.cp ? '' : 'hidden'}>稽古でつづき</button><button class="btn" data-a="back"${d.cp ? '' : ' style="grid-column:1/-1"'}>やめる</button></div></div>`, 'out');
    on(s, '[data-a=re]', () => go.retry()); on(s, '[data-a=cp]', () => go.practice()); on(s, '[data-a=back]', () => go.quit()); show('over');
  }
  function clear(d) {
    const m = MED[d.m]; const s = el('over', `<div class="card"><div class="seal m ${m[1]}"${d.m === 'keiko' ? ' style="background:#9c8a78;font-size:34px!important"' : ''}>${m[0]}</div><h2>${d.head}</h2><div class="big">${d.t.toFixed(2)}<small>秒</small></div>${d.rec ? `<span class="new">新記録${d.diff ? ' −' + d.diff.toFixed(2) + '秒' : ''}</span>` : ''}<div class="row"><span>金平糖<b>＋${d.kon}</b></span>${d.next !== null && d.m !== 'keiko' ? `<span>${d.next[0]}まで<b>あと ${d.next[1].toFixed(2)}秒</b></span>` : ''}</div>${d.note ? `<div class="tipbox">${d.note}</div>` : ''}<button class="btn main" data-a="next">${d.nextLabel}</button><div class="two"><button class="btn" data-a="re">もう一度</button><button class="btn" data-a="back">宵をえらぶ</button></div></div>`, 'out');
    if (d.grand) s.querySelector('.two').remove(); on(s, '[data-a=next]', () => d.go()); on(s, '[data-a=re]', () => go.retry()); on(s, '[data-a=back]', () => go.quit()); show('over');
  }
  function shop() {
    const cell = (q, kind) => { const own = save.own.includes(q.id), sel = save.look[kind] === q.id; return `<button class="it${sel ? ' sel' : ''}${own ? '' : ' no'}" data-k="${kind}" data-id="${q.id}">${kind === 'mask' ? `<b>${q.n}</b>` : `<i style="background:${q.a};--h2:${q.b}"></i>`}<span>${own ? (kind === 'mask' ? 'お面' : q.n) : q.cost < 0 ? '通し宵' : q.cost + '粒'}</span></button>`; };
    const s = el('shop', `<div class="bar"><button class="back" aria-label="もどる">${ic.back}</button><h2>お面屋</h2>${kon()}</div><div class="shop"><h3>お面</h3><div class="grid">${MASKS.map(q => cell(q, 'mask')).join('')}</div><h3>法被</h3><div class="grid" style="margin:0">${HAPPI.map(q => cell(q, 'happi')).join('')}</div></div>`);
    on(s, '.back', () => go.title()); on(s, '.it', b => { const k = b.dataset.k, id = b.dataset.id, q = (k === 'mask' ? MASKS : HAPPI).find(x => x.id === id); if (!save.own.includes(id)) { if (q.cost < 0) return toast('通し宵を踏破した者だけがもらえるお面です'); if (save.kon < q.cost) return toast(`あと ${q.cost - save.kon}粒。コースの金平糖を集めよう`); save.kon -= q.cost; save.own.push(id); S.play('coin'); } save.look[k] = id; store(); go.look(); shop(); }); show('shop');
  }
  const SETS = [['bgm', 'お囃子(音楽)'], ['sfx', '効果音'], ['voice', '実況の読み上げ', '端末の音声で読み上げます'], ['vib', '振動', '対応している端末だけ'], ['ghost', '最速の自分の影を表示'], ['swap', '左右のボタンを入れ替える']];
  const setHtml = () => SETS.map(([k, n, d]) => `<button class="set${save.set[k] ? ' on' : ''}" data-s="${k}" aria-pressed="${!!save.set[k]}"><span>${n}${d ? `<small>${d}</small>` : ''}</span><i></i></button>`).join('');
  const bindSet = s => on(s, '.set', b => { const k = b.dataset.s, v = save.set[k] = !save.set[k]; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); store(); apply(); });
  function apply() { S.set('bgm', save.set.bgm); S.set('sfx', save.set.sfx); Y.talk.voice = save.set.voice; document.body.classList.toggle('swap', save.set.swap); labels(); }
  function settings() { const s = el('setting', `<div class="card"><h2>設定</h2>${setHtml()}<button class="btn main" data-a="ok">とじる</button></div>`, 'dim'); bindSet(s); on(s, '[data-a=ok]', () => title()); show('setting'); }
  function pause(prac) { const s = el('paused', `<div class="card"><h2>ひとやすみ</h2>${setHtml()}<button class="btn main" data-a="on">つづける</button><div class="two"><button class="btn" data-a="re">最初から</button><button class="btn" data-a="back">やめる</button></div></div>`, 'dim'); bindSet(s); on(s, '[data-a=on]', () => go.resume()); on(s, '[data-a=re]', () => go.retry()); on(s, '[data-a=back]', () => go.quit()); show('paused'); void prac; }
  function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 2400); }

  /* ---- HUD ---- */
  let sayT = 0, sayP = 0, hintT = 0, lab = ['走る', '跳ぶ']; const talkEl = $('talk'), hintEl = $('hint');
  function say(k, pr) { const l = Y.talk.pick(k); if (!l || (sayT > 0 && (pr || 0) < sayP)) return; sayT = 2.3; sayP = pr || 0; $('who').textContent = l[0]; $('say').textContent = l[1]; talkEl.className = 'on' + (l[0][0] === '解' ? ' b' : ''); Y.talk.speak(l[1], l[0], sayP >= 2); }
  function hint(k) { const o = OBST[k]; hintEl.children[0].textContent = o.n; hintEl.children[1].textContent = o.h; hintEl.classList.add('on'); hintT = 3.4; }
  function labels(a, b) { if (a) lab = [a, b]; const s = save.set.swap; const L = s ? lab[1] : lab[0], R = s ? lab[0] : lab[1]; if ($('kL').textContent !== L) $('kL').textContent = L; if ($('kR').textContent !== R) $('kR').textContent = R; }
  function tick(dt) { if (sayT > 0 && (sayT -= dt) <= 0) talkEl.classList.remove('on'); if (hintT > 0 && (hintT -= dt) <= 0) hintEl.classList.remove('on'); }
  function clearHud() { sayT = 0; hintT = 0; talkEl.classList.remove('on'); hintEl.classList.remove('on'); $('fx').innerHTML = ''; $('gauge').className = ''; $('lean').className = ''; }
  function ticks(c) { $('prog').hidden = !!c.endless; $('score').hidden = !c.endless; if (c.endless) return; $('ticks').innerHTML = c.secs.slice(1).map(s => `<i style="left:${s.x / c.goal.x * 100}%"></i>`).join('') + c.parts.filter(q => q.t === 'cp').map(q => `<i class="cp" style="left:${q.x / c.goal.x * 100}%"></i>`).join(''); }
  function pop(t, x, y, cls) { const old = $('fx').children; for (const o of [...old]) if (o.dataset.t > performance.now() - 450) o.style.marginTop = (parseFloat(o.style.marginTop || 0) - 46) + 'px'; else o.remove(); const d = document.createElement('div'); d.dataset.t = performance.now(); d.className = 'pop ' + (cls || ''); d.textContent = t; const w = innerWidth; d.style.left = Math.max(80, Math.min(w - 80, x)) + 'px'; d.style.top = Math.max(150, y) + 'px'; $('fx').append(d); setTimeout(() => d.remove(), 850); }
  function count(t, cls) { $('count').innerHTML = t ? `<b class="${cls || ''}">${t}</b>` : ''; }
  function flash(c, o) { const f = $('flash'); f.style.background = c || '#fff'; if (f.animate) f.animate([{ opacity: o || 0.7 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }); }
  Y.ui = { $, save, store, ghosts, PAR, MED, medal, today, show, title, select, intro, out, clear, shop, pause, toast, apply, say, hint, labels, tick, clearHud, ticks, pop, count, flash, set go(o) { go = o; }, get go_() { return go; }, hide() { show(''); }, get talking() { return sayT > 0; } };
})(window);
