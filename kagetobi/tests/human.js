/* 人間らしいボット: 先読みはするが、押すタイミングがずれ、反応も遅れる。区間ごとの落ちやすさを測る。
   node kagetobi/tests/human.js 会場番号1〜5 または 本戦s1〜s4・裏本戦s5〜s8 [回数] [ずれの秒数] */
const path = require('path'); require(path.join(__dirname, '../js/sim.js')); require(path.join(__dirname, '../js/gym.js')); require(path.join(__dirname, '../js/course.js'));
const m1 = v => v - Math.floor(v); const { Sim, DT, lionShut, ballZ, corks, beamX, targetY } = globalThis.YOI.sim, C = globalThis.YOI.course;
function play(course, seed, sig, opt) {
  opt = opt || {}; const lazy = opt.lazy || 0; let rest = 0, wait = 0, restUntil = -1, wasAir = false, thrown = -1;
  const r = C.rng(seed), N = () => (r() + r() + r() - 1.5) * 1.15 * sig * 1.6, s = new Sim(course), q = []; const airPlan = () => { let best = -1, br = 9; for (const rel of [9, 0.15, 0.3, 0.45, 0.6, 0.8, 1]) { const v = lands(0, rel); if (v > best + 0.03) { best = v; br = rel; } } offFrom = br < 9 ? s.t + br + N() : -1; offTo = s.t + 2.4; }; let jUntil = -1, jAt = -1, offFrom = -1, offTo = -1, think = 0, react = [], tapAt = -1, side = 1, lastMode = '', mark = 0, planNow = false;
  const lands = (hold, rel) => { const c = s.clone(); let k = 0; const x0 = c.p.x; for (; k < 260 && !c.over; k++) { const t = k * DT; c.step(!(t > rel), t < hold); if (c.ev.some(e => e.e === 'drum')) return Math.min(1, (1.4 - Math.abs(c.p.x - c.parts[c.p.on < 0 ? 0 : c.p.on].x)) / 0.9); c.ev.length = 0; if (k > 12 && c.p.mode !== 'air') break; } if (c.over || c.p.mode === 'air') return -1; if (c.p.mode !== 'ground') return c.p.mode === 'climb' ? 0.25 : c.p.mode === 'bitten' ? 0.05 : 1; const w = c.parts[c.p.on], a = w.x0 !== undefined ? w.x0 : w.x - w.r, b = w.x0 !== undefined ? w.x1 : w.x + w.r; if (c.p.x - x0 < 1) return -1; return Math.min(1, Math.min(c.p.x - a, b - c.p.x) / 1.1) + (w.t === 'plat' ? 0.05 : 0); };
  while (!s.over) {
    const p = s.p, t = s.t; let run = true, jump = false; if (planNow) { planNow = false; airPlan(); } const mk = p.mode + (p.mode === 'cliff' || p.mode === 'pipe' ? p.i : ''); if (mk !== lastMode) { lastMode = mk; mark = t; tapAt = -1; }
    react.push([p.a, p.av]); if (react.length > 20) react.shift();
    const tg = s.parts.findIndex((h, i) => h.t === 'target' && !s.d[i].hit && h.x > p.x + 0.5 && h.x < p.x + 13 && (h.open || opt.bonus)), sc = s.parts.find(h => h.t === 'scan' && p.x > h.x0 - 1 && p.x < h.x1);
    if (p.mode === 'ground') {
      if (wasAir) { wasAir = false; if (lazy && s.parts[p.on].t === 'plat' && r() < 0.6) restUntil = t + r() * lazy; }
      const w = s.parts[p.on], end = w.x1 !== undefined ? w.x1 : w.x + w.r, d = end - p.x; let wait = false;
      for (const h of s.parts) { const hx = h.x; if (hx === undefined || hx < p.x - 0.5 || hx > p.x + 3.2) continue; if (h.t === 'lion') { const e = (hx + 1 - p.x) / 7; if (hx - p.x > 0.5 && (lionShut(h, t) || lionShut(h, t + e * 0.5) || lionShut(h, t + e + 0.12))) wait = true; } if (h.t === 'kendama') { const e = (hx - p.x) / 7; if (hx - p.x > 0.85 && hx - p.x < 2.4 && (Math.abs(ballZ(h, t + e)) < 1.35 || Math.abs(ballZ(h, t + e + 0.1)) < 1.35)) wait = true; } }
      for (const h of s.parts) if (h.t === 'fan' && h.up && h.x0 > p.x - 0.2 && h.x0 - p.x < 1.6) { const u = m1(t / h.T + h.ph); if (u > h.duty * 0.35 && u < 0.97) wait = true; }
      for (const h of s.parts) if (h.t === 'cork' && h.x > p.x && h.x - h.range < p.x) for (const cx of corks(h, t, [])) { const dx = cx - p.x; if (dx > 0 && dx < (h.v + p.vx) * 0.2 && t > jAt + 0.5 && d > 5) { jAt = t + N(); jUntil = jAt + 0.2; } }
      if (course.rest && s.d.length && p.cap > p.grip + 1.5 && w.t === 'plat' && !w.goal && p.x > w.x0 + 1.2) wait = true; // 3rd は足場で握力を戻す
      if (sc) { const bx = beamX(sc, t); if (bx !== null && bx > p.x - 0.5 && bx - p.x < 3.7 + N() * 14) wait = true; }
      if (tg >= 0 && s.parts[tg].open && !wait && t > jAt + 0.9 && s.parts[tg].x - p.x < 6.4) { jAt = t + Math.max(0, N()); jUntil = jAt + 0.24; thrown = -1; offFrom = -1; }
      else if (tg >= 0 && s.parts[tg].open && s.parts[tg].x - p.x < 12) { think = Math.max(think, t + 0.05); if (d < 0.35) think = t; }
      else if (t < restUntil && d > 1.2 && w.t === 'plat' && !w.goal) wait = true;
      if (t > think && !(tg >= 0 && s.parts[tg].open) && t > jAt + 0.3 && !w.goal && d < (wait ? 0 : Math.max(0.35, p.vx * 0.09))) { // ふちで跳び方を決める
        const next = s.findTop(end + 0.6, p.y + 0.1, p.y - 0.1), foot = s.parts.some(h => (h.t === 'sori' || h.t === 'log' || h.t === 'rope' || h.t === 'salmon' || h.t === 'spider' && h.up) && Math.abs((h.x0 !== undefined ? h.x0 : h.x) - end) < 1.6); if (next < 0 && !foot) { let best = -1, bh = 0, br = 9; for (const hold of [0.02, 0.08, 0.16, 0.28, 0.5]) for (const rel of [9, 0.25, 0.42]) { const v = lands(hold, rel); if (v > best + 0.02) { best = v; bh = hold; br = rel; } } if (best > 0.15 || (w.t === 'poi' && best > 0)) { jAt = t + Math.max(0, 0.02 + N() * 0.7); jUntil = jAt + Math.max(0.035, bh + N() * 0.6); offFrom = br < 9 ? jAt + br + N() : -1; offTo = jAt + 1.4; } else { think = t + 0.08; if (d < 0.9 && w.t !== 'poi') wait = true; } } }
      run = !wait && !(d < 0.35 && t < think); jump = t >= jAt && t < jUntil;
    } else if (p.mode === 'air' || p.mode === 'climb') { wasAir = true; jump = t >= jAt && t < jUntil; if (tg >= 0 && p.mode === 'air' && p.coy <= 0) { const e = p.y + 1.15 - targetY(s.parts[tg], t + 0.05); if (Math.abs(e) < 0.6 && t > thrown + 0.4 && t > jAt + 0.2) { thrown = t + Math.max(0, N() * 0.5); jUntil = t; jump = false; } if (thrown > 0 && t >= thrown && t < thrown + 0.06) jump = true; } if (offFrom > 0 && t > offFrom && t < offTo) run = false; for (const h of s.parts) if (h.t === 'drum' && Math.abs(h.x - p.x) < 1.4 && p.vy < 0 && p.y > h.y && (p.y - h.y) / -p.vy < 0.07 && (Math.floor(seed + h.x) % 3)) jump = !s.pj || jump; const k = s.parts.find(h => h.t === 'koi' && h.x1 > p.x); void k; }
    else if (p.mode === 'swing') { const d = s.d[p.on]; if (tapAt < 0 && d.w > 0.3 && d.a > 0.5) tapAt = t + 0.03 + N(); jump = tapAt > 0 && t >= tapAt; if (d.w < -0.2) tapAt = -1; }
    else if (p.mode === 'wall') { const w = s.parts[p.on]; if (tapAt < 0 && w.x1 - p.x < 2) tapAt = t + 0.1 + N(); jump = tapAt > 0 && t >= tapAt; }
    else if (p.mode === 'chime') { const b = s.parts[p.on].beat; if (tapAt < 0 || t > tapAt + 0.12) { if (p.ph < b * 0.6) tapAt = t + (b - p.ph) + N() * 0.9; } jump = t >= tapAt && t < tapAt + 0.06; run = false; }
    else if (p.mode === 'bamboo') { const g = s.d[p.on]; const warn = g.t !== 0 && g.t > -0.75 + 0.24; if (warn) { run = jump = true; tapAt = t + 0.15; } else { if (t > tapAt) { side = p.side === 1 ? -1 : 1; if (r() < 0.02) side = -side; tapAt = t + 0.15 + Math.abs(N()) * 0.5; mark = t; } run = side < 0 && t < mark + 0.07; jump = side > 0 && t < mark + 0.07; } }
    else if (p.mode === 'ride') { const o = react[0]; run = o[0] + o[1] * 0.42 < 0.06; }
    else if (p.mode === 'kite') { const w = s.parts[p.on]; let want = (w.lo + w.hi) / 2 - 0.5; for (const h of s.parts) if (h.t === 'smoke' && h.x > p.x - 1 && h.x < p.x + 6) want = h.y > (w.lo + w.hi) / 2 + 0.8 ? w.lo + 0.7 : w.hi - 1.3; if (w.x1 - p.x < 5) want = w.y1 + 2; jump = p.y + p.vy * 0.25 < want + N() * 6; }
    else if (p.mode === 'slide') { const w = s.parts[p.on]; if (tapAt < 0 && w.x1 - p.x < p.av * 0.18) tapAt = t + 0.07 + N(); jump = tapAt > 0 && t >= tapAt; }
    else if (p.mode === 'mortar') { const f = s.parts[p.on].fuse; if (tapAt < 0) tapAt = t + f + N(); jump = t >= tapAt; run = jump; }
    else if (/^(hop|quad|log|sori|back|salmon|spider|lift|cliff|fbar|pipe|rope|btn)$/.test(p.mode)) { // 本戦の仕掛け
      const q0 = s.parts[p.mode === 'hop' ? p.to : p.on], hit = () => t >= tapAt && t < tapAt + 0.06; run = false;
      if (p.mode === 'hop' && q0.t === 'quad' || p.mode === 'quad') { const sd = p.mode === 'hop' ? s.quadSide(q0, p.ni) : p.side; if (tapAt < 0) tapAt = p.mode === 'hop' ? t + (1 - p.mt) * p.ht + N() : t + 0.03 + Math.abs(N()); if (hit()) sd < 0 ? run = true : jump = true; }
      else if (p.mode === 'log') { const d = s.d[p.on], b = d.k < q0.bumps.length ? q0.x0 + (q0.x1 - q0.x0) * q0.bumps[d.k] : 1e9, eta = (b - d.x) / Math.max(2, d.v); if (tapAt < 0 && eta < 0.45) tapAt = t + 0.15 + N() * 1.5; if (d.k !== side) { if (tapAt > 0 && t > tapAt + 0.1) tapAt = -1; side = d.k; } run = true; jump = tapAt > 0 && t >= tapAt; }
      else if (p.mode === 'sori') { run = true; if (!p.side) { if (tapAt < 0 && p.av < 2.6 && p.av > 0) tapAt = t + 0.06 + N(); jump = tapAt > 0 && hit(); if (p.av < -1) tapAt = -1; } else tapAt = -1; }
      else if (p.mode === 'salmon') { if (p.want > 0) tapAt = -1; else { if (tapAt < 0) { tapAt = t + 0.06; mark = tapAt + 0.34 + 0.16 + N(); } jump = t >= tapAt && t < mark; if (t > mark + 0.05) tapAt = -1; } }
      else if (p.mode === 'spider' || p.mode === 'rope' || (p.mode === 'cliff' && p.i === 0)) {
        if (p.mode === 'rope') { if (p.grip < 16 && !rest) rest = 1; if (rest && p.grip > 42) { rest = 0; tapAt = t + 0.03; } } else rest = 0;
        const iv = (opt.iv || 0.18) * (p.mode === 'cliff' ? 1.15 : 1); if (rest) run = jump = true; else { // 片方を押したまま、もう片方を押してから離す(綱と棚は1つずつ)
          if (tapAt < 0 || t >= tapAt) { const o = side; side = p.side === 1 ? -1 : 1; if (sig && r() < sig * 0.5) side = -side; tapAt = t + iv + N() * 0.7; mark = o === side ? t + 0.03 : t; if (o === side) wait = 1; else wait = 0; }
          const on = t >= mark && (t < tapAt - 0.03 || p.mode === 'spider'), lap = p.mode === 'spider' && !wait && t < mark + 0.05; run = side < 0 && on || lap; jump = side > 0 && on || lap; } }
      else if (p.mode === 'lift') { const d = s.d[p.on], f = opt.hz || 6.5; jump = (t * f) % 1 < 0.5; run = d.top > 0 && d.top < 1; }
      else if (p.mode === 'cliff' || p.mode === 'fbar' || p.mode === 'pipe') { if (p.mode === 'pipe' && p.i === 0) { run = true; tapAt = -1; } else { const T = p.mode === 'cliff' ? 1.15 : p.mode === 'fbar' ? 1 : 1.05; if (tapAt < 0 || t > tapAt + 0.1) { let k = Math.ceil((p.mt + 0.12) / T - 0.2); tapAt = t + (k + 0.2) * T - p.mt + N(); } jump = hit() && !(p.want > 0); } }
      else if (p.mode === 'btn') jump = t > mark + 0.25;
    }
    if (opt.rec) opt.rec(s, run, jump); s.step(run, jump); for (const e of s.ev) if (/^(drum|letgo|launch|koijump|top|bump|spit|kick)$/.test(e.e) && s.p.mode === 'air') planNow = true; s.ev.length = 0;
  }
  return s;
}
module.exports = { play };
if (require.main === module) {
  const hs = process.argv[2][0] === 's', i = +process.argv[2].replace('s', '') - 1, n = +(process.argv[3] || 60), sig = +(process.argv[4] || 0.05), opt = { iv: +process.argv[5] || 0, hz: +process.argv[6] || 0, lazy: +process.argv[7] || 0 }, c = hs ? C.honsen(i) : C.stage(i), out = {}, seen = {}; let ok = 0, ts = [];
  for (let k = 0; k < n; k++) { const s = play(c, k + 1, sig, opt); for (let j = 0; j <= s.sec; j++) seen[j] = (seen[j] || 0) + 1; if (s.over === 'clear') { ok++; ts.push(s.time()); } else { const w = s.sec + (s.over === 'time' ? 't' : ''); out[w] = (out[w] || 0) + 1; } }
  ts.sort((a, b) => a - b); console.log(c.name, 'ずれ' + sig, '踏破', ok + '/' + n, ts.length ? '時間 ' + ts[0].toFixed(1) + '〜' + ts[ts.length >> 1].toFixed(1) + '〜' + ts[ts.length - 1].toFixed(1) : '', Object.entries(out).map(([k, v]) => (c.secs[parseInt(k)] || { key: '始' }).key + (/t/.test(k) ? '(時間)' : '') + ' ' + v + '/' + seen[parseInt(k)]).join(', '));
}
