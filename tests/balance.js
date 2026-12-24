/* 強さの確認。node tests/balance.js [試合数] [cup|side|duo|ladder] [番号|強さ]。cup=大会(ダブルス) side=大会のサイドアウト制 ladder=シングルス。main.js と同じ設定で、腕前ごとの勝率と試合時間を出す */
'use strict';
const { play, LEVEL } = require('./bot.js'), D = require('../js/data.js'), N = +process.argv[2] || 20, what = process.argv[3] || 'cup', only = process.argv[4];
const row = (name, mk) => {
  let out = String(name).padEnd(6); for (const lv of Object.keys(LEVEL)) {
    let mine = 0, all = 0, sp = 0, w = 0, t = 0, n = 0, r = 0, q3 = 0, h = 0, dive = 0, run = 0; const why = {}; for (let k = 0; k < N; k++) { const g = play(mk(k), lv, k * 31 + 5); const s = g.sim; if (!g.over) out += ' !終わらない'; if (s.score[0] > s.score[1]) w++; t += g.t; q3 += s.stats.perfect; h += s.stats.hits; sp += s.stats.special; mine += s.log.filter(e => e.i === 0).length; all += s.log.filter(e => e.side === 0).length; dive += s.stats.dive; run += s.stats.run; for (const e of s.pts) { n++; r += e.rally; const key = (e.winner ? '失' : '得') + e.reason; why[key] = (why[key] || 0) + 1; } }
    out += ` | ${lv} ${Math.round(w / N * 100)}% ${(r / n).toFixed(1)}打 ${Math.round(t / N)}秒 満${Math.round(q3 / h * 100)}% 飛${(dive / n).toFixed(1)} 走${Math.round(run / n)}m 自分${Math.round(mine / all * 100)}% 必${(sp / N).toFixed(1)}`; if (process.argv[5]) out += ' ' + Object.entries(why).sort((a, b) => b[1] - a[1]).map(e => e[0] + Math.round(e[1] / n * 100)).join(' ') + '\n';
  } console.log(out);
};
const { duoOpts, soloOpts } = D;
if (what === 'cup' || what === 'side') D.CUP.forEach((m, i) => { if (only === undefined || +only === i) row(m.foe, k => { const c = D.cast(i, 'ham', ['ham', 'usa', 'pen', 'kero', 'neko', 'pan', 'shiba'].slice(0, i + 1)); return D.cupOpts(i, 0, 0, what === 'side', { me: D.CHARS.ham.me, first: k % 2, special: ['cannon', D.CHARS[m.foe].special], skill: D.SKILL[c.mate].v, style: ['ham', c.foes[0], c.mate, c.foes[1]].map(q => D.NATURE[q]) }); }); });
else if (what === 'ladder') D.LADDER.forEach((m, i) => { if (only === undefined || +only === i) row(m.foe, k => soloOpts(i, 0, 0, { me: D.CHARS.ham.me, first: k % 2, special: ['cannon', D.CHARS[m.foe].special] })); });
else Object.keys(D.LV).forEach(lv => { if (only === undefined || only === lv) { const ids = Object.keys(D.NATURE); row(lv, k => duoOpts(lv, { target: 7, first: k % 2, me: D.CHARS.ham.me, style: [{}, D.NATURE[ids[k % 8]], D.NATURE.pen, D.NATURE[ids[(k * 3 + 2) % 8]]] })); } });
