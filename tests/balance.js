/* 難易度の確認: ボット3段階 × 大会7戦。対戦カードごとに別プロセスで並列に走らせる。
   使い方: node tests/balance.js [試合数] [v] */
'use strict';
const { play } = require('./bot.js'); const D = require('../js/data.js');
const { fork } = require('child_process');
const N = +process.argv[2] || 60, V = process.argv[3] === 'v', only = process.argv[4];
const LV = [['はじめて', 0.115, 0.15], ['ふつう', 0.07, 0.6], ['じょうず', 0.042, 0.9]];
function card(i) {
  const m = D.LADDER[i], row = [], det = [];
  for (const [nm, sg, sm] of LV) {
    let w = 0, r = 0, n = 0, hot = 0, tm = 0, reasons = {}, sc = [0, 0];
    for (let k = 0; k < N; k++) {
      const l = play({ target: m.target, tempo: m.tempo, ai: m.ai, foe: { speed: m.speed }, me: D.CHARS.ham.me, special: ['cannon', D.CHARS[m.foe].special] }, sg, sm, k * 77 + i);
      if (!l.over) det.push('終わらない試合: ' + m.foe + ' ' + nm);
      const s = l.sim.score; sc[0] += s[0] / N; sc[1] += s[1] / N; if (s[0] > s[1]) w++;
      l.rallies.forEach(x => { r += x; n++; if (x >= 12) hot++; }); tm += l.time;
      for (const q in l.reasons) reasons[q] = (reasons[q] || 0) + l.reasons[q];
    }
    row.push(`${nm} 勝率${Math.round(w / N * 100)}% ${sc.map(x => x.toFixed(1)).join('-')} ラリー${(r / n).toFixed(1)} アツ${Math.round(hot / n * 100)}% ${Math.round(tm / N)}秒`);
    if (V) det.push('   ' + nm + ' ' + Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([a, b]) => a + '=' + Math.round(b / n * 100) + '%').join(' '));
  }
  return m.foe.padEnd(6) + row.join(' | ') + (det.length ? '\n' + det.join('\n') : '');
}
if (only !== undefined) process.send(card(+only));
else {
  const out = [];
  let left = D.LADDER.length;
  D.LADDER.forEach((_, i) => fork(__filename, [N, V ? 'v' : '-', i]).on('message', t => { out[i] = t; if (!--left) console.log(out.join('\n')); }));
}
