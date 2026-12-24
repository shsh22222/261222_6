/* 日替わり走の配置点検: 400日ぶんを作り、道が水面に沈まないこと・高すぎないことを確かめ、うち12日はボットに走らせる */
const path = require('path'); require(path.join(__dirname, '../js/sim.js')); require(path.join(__dirname, '../js/gym.js')); require(path.join(__dirname, '../js/course.js')); const C = globalThis.YOI.course, { play } = require('./human.js');
let bad = 0, lo = 99, hi = 0, keys = {}; for (let k = 0; k < 400; k++) { const c = C.endless(20260101 + k * 7); let a = 99, b = 0; for (const q of c.parts) if (q.t === 'plat') { a = Math.min(a, q.y); b = Math.max(b, q.y); } if (a < 2.4 || b > 60) { bad++; console.log('×', c.seed, a.toFixed(1), b.toFixed(1)); } lo = Math.min(lo, a); hi = Math.max(hi, b); c.secs.slice(0, 40).forEach(s => { keys[s.key] = (keys[s.key] || 0) + 1; }); }
console.log('400日ぶん 足場の高さ', lo.toFixed(1) + '〜' + hi.toFixed(1), '異常', bad, '/ 種類', Object.keys(keys).length, '最少', Math.min(...Object.values(keys)));
if (process.argv[2] === undefined) process.exit(bad ? 1 : 0);
/* node kagetobi/tests/days.js 0〜3 → 4つに分けてボットの走りも見る */
for (let d = +process.argv[2]; d < 12; d += 4) { const c = C.endless(20261224 + d, 30), L = [], t = Date.now(); for (let k = 0; k < 4; k++) { const s = play(c, k + 1, 0.04); L.push(Math.floor(s.p.x) + (c.secs[s.sec] || {}).key + (s.over === 'time' ? '(時間)' : '')); } if (!L.some(q => parseInt(q) > 120)) { bad++; console.log('× 全員が序盤で脱落', c.seed); } console.log(c.seed, L.join(' '), Date.now() - t + 'ms'); }
process.exit(bad ? 1 : 0);
