/* ライバルの走りを作る。人間らしいボットを本物の物理で走らせ、狙った速さの走りを10Hzで記録して js/rivals.js に書く。
   node kagetobi/tests/rivals.js 会場番号  → tests/.rec<番号>.json / 引数なし → 5会場ぶんをまとめて js/rivals.js */
const path = require('path'), fs = require('fs'); require(path.join(__dirname, '../js/sim.js')); require(path.join(__dirname, '../js/gym.js')); require(path.join(__dirname, '../js/course.js'));
const C = globalThis.YOI.course, { play } = require('./human.js'), MODES = 'ground,air,swing,chime,bamboo,kite,ride,slide,mortar,climb,bitten,wall,warp'.split(','), HZ = 10, tmp = n => path.join(__dirname, `.rec${n}.json`);
function record(c, seed, sig, lazy) {
  const F = []; const snap = s => { const p = s.p, a = p.mode === 'swing' ? s.d[p.on].a : p.a; F.push([p.x, p.y, MODES.indexOf(p.mode), a, (p.side === 1 || p.i % 2) ? 1 : 0]); };
  const s = play(c, seed, sig, { lazy, bonus: seed % 3 === 0, rec: s => { while (F.length <= s.t * HZ) snap(s); } }); snap(s); return { s, F };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function pack(F) { const b = Buffer.alloc(F.length * 4); let x = F[0][0], y = F[0][1]; F.forEach((f, i) => { const dx = clamp(Math.round((f[0] - x) / 0.012), -100, 155), dy = clamp(Math.round((f[1] - y) / 0.018), -127, 127); x += dx * 0.012; y += dy * 0.018; b[i * 4] = dx + 100; b[i * 4 + 1] = dy + 128; b[i * 4 + 2] = f[2] * 2 + f[4]; b[i * 4 + 3] = clamp(Math.round(f[3] * 80), -127, 127) + 128; }); return b.toString('base64'); }
if (process.argv[2]) {
  const n = +process.argv[2], c = C.stage(n - 1), pool = [], falls = [];
  for (let k = 0; k < 130; k++) { const lazy = (k % 13) / 13 * 1.9, sig = 0.02 + (k % 5) * 0.017, r = record(c, 900 + k, sig, lazy); if (r.s.over === 'clear') pool.push({ t: r.s.time(), F: r.F }); else if (r.s.over !== 'time') { const u = r.s.p.x / c.goal.x; if (u > 0.35 && u < 0.95) falls.push({ t: r.s.t, x: r.s.p.x, F: r.F, u }); } }
  pool.sort((a, b) => a.t - b.t); const lo = pool[0].t, out = []; for (const d of [0, 1.2, 2.4, 3.8, 5.4, 7.2, 9.4, 12]) { const q = pool.reduce((a, b) => Math.abs(b.t - lo - d) < Math.abs(a.t - lo - d) ? b : a); if (!out.includes(q)) out.push(q); }
  falls.sort((a, b) => b.u - a.u); for (const q of [falls[0], falls[falls.length >> 1]]) if (q && !out.includes(q)) out.push(q);
  fs.writeFileSync(tmp(n), JSON.stringify(out.map(q => ({ t: +q.t.toFixed(2), x: q.x ? +q.x.toFixed(1) : 0, o: [+q.F[0][0].toFixed(2), +q.F[0][1].toFixed(2)], d: pack(q.F) })))); console.log(c.name, '完走', pool.length, '落下', falls.length, out.map(q => q.t.toFixed(1) + (q.x ? '×' : '')).join(' '));
} else {
  const D = [1, 2, 3, 4, 5].map(n => JSON.parse(fs.readFileSync(tmp(n)))); const src = fs.readFileSync(path.join(__dirname, 'rivals.tpl.js'), 'utf8').replace('/*DATA*/', D.map(v => '    [\n' + v.map(q => '      ' + JSON.stringify(q)).join(',\n') + '\n    ]').join(',\n')); fs.writeFileSync(path.join(__dirname, '../js/rivals.js'), src); [1, 2, 3, 4, 5].forEach(n => fs.unlinkSync(tmp(n))); console.log('js/rivals.js', (src.length / 1024).toFixed(0) + 'KB');
}
