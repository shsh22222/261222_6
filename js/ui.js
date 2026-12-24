/* もふもふオープン: メニュー画面・HUD・保存 */
(function (root) {
  'use strict';
  const M = root.MOFU, D = M.data, S = M.sound;
  const $ = id => document.getElementById(id);
  const KEY = 'mofu-open-v1';
  const save = Object.assign({ star: 0, paddles: ['std'], paddle: 'std', char: 'ham', chars: ['ham'], step: 0, lap: 0, awards: [], best: 0, lost: 0, taught: false, bgm: true, se: true, vib: true, calm: false, hint: true, tot: { win: 0, rally: 0, perfect: 0, face: 0, games: 0 } }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  save.tot = Object.assign({ win: 0, rally: 0, perfect: 0, face: 0, games: 0 }, save.tot);
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 保存できない環境でも遊べる */ } };
  if (!('calm' in save) || (save.calm === false && root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches && !save.calmSet)) save.calm = true;
  const apply = () => { S.on.bgm = save.bgm; S.on.se = save.se; S.apply(); M.calm = save.calm; };

  const UI = { save, store, apply, on: {}, faces: {}, pads: {} };
  const go = (name, ...a) => UI.on[name] && UI.on[name](...a);
  const face = (id, ex) => (UI.faces[id] || {})[ex || 'normal'] || '';
  const star = '<i class="star"></i>';
  const BACK = '<button class="round" data-go="home" aria-label="もどる"><svg viewBox="0 0 24 24"><path d="M14.5 5 8 12l6.5 7"/></svg></button>';
  const tint = c => `color-mix(in srgb, ${c} 45%, #fff)`;

  const SCREENS = {
    title: () => `<div class="top"><claude-share></claude-share><span class="chip">${star}${save.star}</span></div>
      <h1 class="logo"><span data-t="もふもふ">もふもふ</span><span data-t="オープン">オープン</span></h1><div class="sp"></div>
      <div class="menu"><button class="btn main" data-go="ladder">大会にでる</button>
      <button class="btn blue" data-go="endless">むげんラリー${save.best ? `<small>ベスト ${save.best}</small>` : ''}</button>
      <div class="row"><button class="btn" data-go="chars">なかま</button><button class="btn" data-go="shop">パドル</button></div>
      <div class="row"><button class="btn" data-go="lesson">れんしゅう</button><button class="btn" data-go="awards">きろく</button><button class="btn" data-go="settings">せってい</button></div></div>`,
    ladder: () => {
      const n = D.LADDER.length;
      return `<div class="head">${BACK}<h2>${save.lap ? `${save.lap + 1}周目の大会` : 'もふもふオープン'}</h2><span class="chip">${star}${save.star}</span></div><div class="list">` +
        D.LADDER.map((m, i) => { const c = D.CHARS[m.foe], done = i < save.step, now = i === save.step, lock = i > save.step && !save.chars.includes(m.foe);
          return `<button class="card ${now ? 'now' : ''} ${lock ? 'lock' : ''}" style="--c:${tint(c.color)}" ${done || now ? `data-go="vs" data-a="${i}"` : 'disabled'}><img src="${face(m.foe, done ? 'happy' : 'normal')}" alt=""><span class="t"><h3>${lock ? '???' : c.name}</h3><p>${i === n - 1 ? '決勝' : `${i + 1}回戦`}・${D.STAGES[m.stage].name}<br>${m.target}点先取</p></span><span class="tag">${done ? 'クリア' : now ? 'たたかう' : 'まだ'}</span></button>`; }).join('') + '</div>';
    },
    chars: a => {
      const id = a || save.char, c = D.CHARS[id], has = save.chars.includes(id);
      return `<div class="head">${BACK}<h2>なかま</h2><span class="chip" style="padding-left:14px">${save.chars.length} / 8</span></div><div class="list">
        <div class="big" style="--c:${tint(c.color)}"><img src="${face(id, has ? 'happy' : 'normal')}" alt="" ${has ? '' : 'style="filter:brightness(0);opacity:.2"'}><h3>${has ? c.name : '???'}</h3>
        <div class="in">${has ? c.trait : '大会で勝つと、なかまになる'}<div class="bar"><span>足の速さ</span><i style="--v:${c.bars[0]}"></i></div><div class="bar"><span>パワー</span><i style="--v:${c.bars[1]}"></i></div><div class="bar"><span>合わせやすさ</span><i style="--v:${c.bars[2]}"></i></div></div>
        <div class="in"><b>${has ? c.spName : 'ひっさつ ???'}</b><br>${has ? c.spDesc : 'なかまになるまでのお楽しみ'}</div></div>
        <div class="grid">${Object.keys(D.CHARS).map(k => `<button class="cell ${k === id ? 'sel' : ''} ${save.chars.includes(k) ? '' : 'lock'}" data-go="pickChar" data-a="${k}" aria-label="${save.chars.includes(k) ? D.CHARS[k].name : 'まだいない'}"><img src="${face(k)}" alt=""></button>`).join('')}</div></div>`;
    },
    shop: () => `<div class="head">${BACK}<h2>パドル</h2><span class="chip">${star}${save.star}</span></div><div class="list">` +
      D.PADDLES.map(p => { const own = save.paddles.includes(p.id), sel = save.paddle === p.id; return `<button class="card pad ${sel ? 'sel' : ''}" data-go="paddle" data-a="${p.id}"><img src="${UI.pads[p.id]}" alt=""><span class="t"><h3>${p.name}</h3><p>${p.desc}</p></span><span class="tag" style="background:${sel ? 'var(--pink);color:#fff' : own ? 'var(--soft)' : save.star >= p.price ? 'var(--sun)' : 'var(--soft)'}">${sel ? '装備中' : own ? '持つ' : star + p.price}</span></button>`; }).join('') + '</div>',
    awards: () => `<div class="head">${BACK}<h2>きろく</h2><span class="chip" style="padding-left:14px">${save.awards.length} / ${D.AWARDS.length}</span></div><div class="list">
      <div class="stat">${[['勝った数', save.tot.win], ['最長ラリー', save.tot.rally], ['むげん最高', save.best], ['ジャスト', save.tot.perfect], ['顔面ヒット', save.tot.face], ['遊んだ数', save.tot.games]].map(q => `<div><b>${q[1]}</b>${q[0]}</div>`).join('')}</div>
      ${D.AWARDS.map(a => `<div class="card aw ${save.awards.includes(a.id) ? 'done' : ''}"><i class="star"></i><span class="t"><h3>${a.name}</h3><p>${a.desc}</p></span><span class="tag">${star}${a.star}</span></div>`).join('')}</div>`,
    settings: a => `<div class="head">${BACK}<h2>せってい</h2></div><div class="list">${[['bgm', '音楽'], ['se', '効果音'], ['vib', '振動(対応する機種だけ)'], ['hint', '打ち方のヒントを出す'], ['calm', '画面のゆれをひかえめにする']].map(q => `<button class="sw" data-go="toggle" data-a="${q[0]}" aria-pressed="${!!save[q[0]]}"><span>${q[1]}</span><i></i></button>`).join('')}
      <button class="btn ${a === 'ask' ? 'main' : ''}" data-go="${a === 'ask' ? 'wipe' : 'askWipe'}" style="font-size:16px;min-height:52px;margin-top:10px">${a === 'ask' ? '本当に全部消す' : 'データを最初からにする'}</button></div>`,
    vs: i => { const m = D.LADDER[i], c = D.CHARS[m.foe]; return `<div class="bub"><h3 style="color:color-mix(in srgb, ${c.color} 62%, #3a2430)">${c.name}</h3><p>${m.intro}</p><p class="info">ひっさつ「${c.spName}」<br>${c.spDesc}</p></div><button class="btn main" data-go="match" data-a="${i}">しょうぶ!</button><button class="btn" data-go="ladder">やめておく</button>`; },
    pause: () => `<div class="box"><h2 style="font:400 26px/1.2 var(--pop);text-align:center">ひとやすみ</h2><button class="btn main" data-go="resume">つづける</button><div class="row"><button class="btn" data-go="toggle" data-a="bgm">音楽 ${save.bgm ? 'オン' : 'オフ'}</button><button class="btn" data-go="toggle" data-a="se">効果音 ${save.se ? 'オン' : 'オフ'}</button></div><button class="btn" data-go="quit">試合をやめる</button></div>`,
    result: r => `<div class="ttl" data-t="${r.title}" style="--tc:${r.win ? 'var(--pink)' : '#4b7fd6'}">${r.title}</div>
      <div class="box">${r.line ? `<p style="text-align:center;font-size:17px;font-weight:800">${r.line}</p>` : ''}<div class="stat">${r.stats.map(q => `<div><b>${q[1]}</b>${q[0]}</div>`).join('')}</div>
      <div class="gain">${star}+${r.star}</div>${r.join ? `<div class="new"><img src="${face(r.join, 'happy')}" alt=""><span><b style="font:400 18px/1.3 var(--pop)">${D.CHARS[r.join].name}がなかまになった!</b><br><small>「なかま」からえらべます</small></span></div>` : ''}${r.note ? `<p style="font-size:14px;text-align:center">${r.note}</p>` : ''}
      <button class="btn main" data-go="${r.next[1]}" data-a="${r.next[2] === undefined ? '' : r.next[2]}">${r.next[0]}</button><button class="btn" data-go="home">タイトルへ</button></div>`,
    end: () => `<div class="bub"><h3>もふもふチャンピオン!</h3><p>こうして${D.CHARS[save.char].name}は、<br>世界一ふわふわな場所で、<br>すやすや眠りました。</p><p class="info">大会の2周目に出られるようになりました。<br>みんな、もっと強くなって待っています。</p></div><button class="btn main" data-go="home">おしまい</button>`
  };
  UI.show = (name, arg) => {
    document.querySelectorAll('.scr').forEach(e => { if (e.id === 'load') e.remove(); else e.classList.remove('on'); });
    if (!name) { UI.cur = null; return; }
    let e = $(name); if (!e) { e = document.createElement('section'); e.id = name; e.className = 'scr' + (['ladder', 'chars', 'shop', 'awards', 'settings'].includes(name) ? ' sheet' : ''); $('ui').append(e); }
    const l = e.querySelector('.list'), keep = UI.cur === name && l ? l.scrollTop : 0;
    e.innerHTML = SCREENS[name](arg); e.classList.add('on'); UI.cur = name; UI.arg = arg;
    const nl = e.querySelector('.list'); if (nl) { nl.scrollTop = keep; if (name === 'ladder') { const n = nl.querySelector('.now'); if (n) nl.scrollTop = n.offsetTop - nl.offsetTop - 110; } }
  };
  $('ui').addEventListener('click', ev => { const b = ev.target.closest('[data-go]'); if (!b) return; S.unlock(); S.fx(b.dataset.go === 'home' ? 'back' : 'ui'); go(b.dataset.go, b.dataset.a); });

  /* ---- 文字のポップ ---- */
  const pool = []; let pi = 0;
  UI.pop = (t, x, y, o) => {
    o = o || {};
    if (pool.length < 10) { const d = document.createElement('div'); d.className = 'f'; d.innerHTML = '<span></span>'; $('fx').append(d); pool.push(d); }
    const d = pool[pi++ % pool.length], s = document.createElement('span'); s.textContent = s.dataset.t = t; d.replaceChildren(s);
    const size = Math.min(o.size || 34, (innerWidth * 0.92) / Math.max(3, t.length)), half = (size * t.length) / 2 + 8;
    d.style.cssText = `--s:${size}px;--c:${o.color || '#fff'};--k:${o.edge || '#3a2430'};--d:${o.d || 0.8}s;--r:${o.r === undefined ? -6 : o.r}deg;transform:translate(${Math.max(half, Math.min(innerWidth - half, x))}px,${Math.max(140, y)}px)`;
  };
  UI.banner = (t, o) => UI.pop(t, innerWidth / 2, innerHeight * 0.42, Object.assign({ size: 62, d: 1.3 }, o));
  UI.clearFx = () => pool.forEach(d => d.replaceChildren());
  UI.flash = (c, v) => { const f = $('flash'); if (M.calm) return; f.style.background = c; f.animate([{ opacity: v || 0.6 }, { opacity: 0 }], { duration: 260 }); };
  UI.cut = (side, id) => { const c = D.CHARS[id], e = $('cut'); e.hidden = false; e.className = side ? 'foe' : ''; e.style.setProperty('--c', c.color); const [img, sm, b] = [e.querySelector('img'), e.querySelector('small'), e.querySelector('b')]; img.src = face(id, 'star'); sm.textContent = c.name; b.textContent = c.spName; b.style.fontSize = `${Math.min(46, (Math.min(innerWidth, 620) * 0.52) / c.spName.length)}px`; e.querySelectorAll('.band,img').forEach(x => { x.style.animation = 'none'; void x.offsetWidth; x.style.animation = ''; }); clearTimeout(UI.cutT); UI.cutT = setTimeout(() => (e.hidden = true), 820); };

  let lastTalk = 0; const used = {};
  UI.talk = (k, force) => {
    const now = performance.now(), L = D.TALK[k]; if (!L || (!force && now - lastTalk < 1500)) return; lastTalk = now;
    let i = Math.floor(Math.random() * L.length); if (L.length > 1 && used[k] === i) i = (i + 1) % L.length; used[k] = i;
    $('talkT').textContent = L[i]; $('talk').classList.add('on'); clearTimeout(UI.talkTm); UI.talkTm = setTimeout(() => $('talk').classList.remove('on'), 3000);
  };
  UI.tip = h => { $('tip').innerHTML = h ? `<div>${h}</div>` : ''; };

  const toasts = []; let busy = false;
  const toastEl = document.createElement('div'); toastEl.id = 'toast'; toastEl.setAttribute('role', 'status'); document.body.append(toastEl);
  UI.quiet = v => { UI.hush = v; if (!v) nextToast(); }; // 試合中は実績の通知をためておく
  function nextToast() { if (busy || UI.hush || !toasts.length) return; busy = true; toastEl.innerHTML = toasts.shift(); toastEl.classList.add('on'); S.fx('unlock'); setTimeout(() => toastEl.classList.remove('on'), 2300); setTimeout(() => { busy = false; nextToast(); }, 2700); }
  UI.award = id => { if (save.awards.includes(id)) return; const a = D.AWARDS.find(q => q.id === id); save.awards.push(id); save.star += a.star; store(); toasts.push(`${star}<span><b>${a.name}</b>${a.desc} (+${a.star})</span>`); nextToast(); };

  /* ---- HUD ---- */
  UI.hud = (mode, me, foe, target) => {
    const h = $('hud'); h.hidden = !mode; document.body.className = mode || ''; if (!mode) return;
    $('hMe').src = face(me); $('hMe').style.setProperty('--c', tint(D.CHARS[me].color)); $('hFoe').src = face(foe); $('hFoe').style.setProperty('--c', tint(D.CHARS[foe].color));
    $('spImg').src = face(me, 'star'); $('talkImg').src = face('inko', 'happy'); $('hTarget').textContent = target; $('talk').classList.remove('on'); UI.tip(''); UI.last = {};
  };
  const put = (id, v) => { const L = UI.last; if (L[id] === v) return false; const first = L[id] === undefined; L[id] = v; $(id).textContent = v; return !first; };
  const bump = e => { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };
  UI.tick = (sim, char) => {
    if (sim.mode === 'match') { if (put('sMe', sim.score[0])) bump($('sMe')); if (put('sFoe', sim.score[1])) bump($('sFoe')); if (UI.last.sv !== sim.server) { UI.last.sv = sim.server; $('hServe').style.transform = `translateX(${sim.server ? 22 : -22}px)`; } }
    if (sim.mode === 'endless') { if (put('sMe', sim.points)) bump($('sMe')); put('hTarget', `のこり${sim.lives}回`); }
    const g = Math.round(sim.gauge[0]); if (UI.last.g !== g) { UI.last.g = g; $('gMe').style.strokeDasharray = `${g * 2.765} 400`; }
    const f = Math.round(sim.gauge[1]); if (UI.last.f !== f) { UI.last.f = f; $('gFoe').style.strokeDasharray = `${f * 1.131} 200`; }
    const st = sim.armed[0] ? 'arm' : g >= 100 ? 'full' : ''; if (UI.last.st !== st) { UI.last.st = st; $('spB').className = st; $('spT').textContent = st === 'arm' ? 'つぎに出る!' : st === 'full' ? 'タップ!' : 'ひっさつ'; }
    const r = sim.state === 'rally' ? sim.rally : 0; if (UI.last.r !== r) { UI.last.r = r; const e = $('rally'); e.classList.toggle('on', r > 2); e.classList.toggle('hot', r >= 12); if (r) { e.firstElementChild.textContent = r; if (r > 2) bump(e); } }
  };
  UI.$ = $; UI.face = face; M.ui = UI;
})(window);
