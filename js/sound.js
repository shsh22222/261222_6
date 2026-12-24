/* もふもふオープン: 効果音とBGM。音声ファイルは使わず、すべてその場で合成する */
(function (root) {
  'use strict';
  const M = (root.MOFU = root.MOFU || {});
  let ac = null, master, music, sfx, noiseBuf, song = null, timer = null, next = 0, step = 0, chordNow = [0, 4, 7], keyNow = 60;
  const S = { on: { bgm: true, se: true }, heat: 0, fast: 1 };
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);

  S.unlock = () => {
    if (!ac) {
      const C = root.AudioContext || root.webkitAudioContext; if (!C) return;
      try { ac = new C({ latencyHint: 'interactive' }); } catch (e) { return; }
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ac.destination);
      master = ac.createGain(); master.gain.value = 0.9; master.connect(comp);
      music = ac.createGain(); sfx = ac.createGain(); music.connect(master); sfx.connect(master); S.apply();
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
    if (song && !timer) startLoop();
  };
  S.apply = () => { if (!ac) return; music.gain.setTargetAtTime(S.on.bgm ? 0.34 : 0, ac.currentTime, 0.05); sfx.gain.setTargetAtTime(S.on.se ? 0.85 : 0, ac.currentTime, 0.02); };
  S.sleep = v => { if (ac) { if (v) ac.suspend().catch(() => {}); else ac.resume().catch(() => {}); } };

  function tone(o) { // {f, f2, t, d, v, type, to, a}
    const t = o.t || ac.currentTime, g = ac.createGain(), s = ac.createOscillator();
    s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.sweep || o.d));
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v, t + (o.a || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    s.connect(g); g.connect(o.to || sfx); s.start(t); s.stop(t + o.d + 0.03);
  }
  function noise(o) { // {t, d, v, f, q, type, f2, to}
    const t = o.t || ac.currentTime, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true; b.type = o.type || 'bandpass'; b.frequency.setValueAtTime(o.f, t); if (o.f2) b.frequency.exponentialRampToValueAtTime(o.f2, t + o.d); b.Q.value = o.q || 1;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v, t + (o.a || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    s.connect(b); b.connect(g); g.connect(o.to || sfx); s.start(t, Math.random() * 0.8); s.stop(t + o.d + 0.03);
  }
  const later = (t, fn) => fn(ac.currentTime + t);

  /* ラリーが続くほど、いまの和音にそって音が上がっていく */
  function rallyNote(n) { const i = Math.min(n, 17), c = chordNow; return keyNow + 12 + c[i % c.length] + 12 * Math.floor(i / c.length / 2); }
  const HIT = {
    pop(t, n, p) { tone({ f: hz(n) * 1.6, f2: hz(n), sweep: 0.03, d: 0.15, v: 0.5, t }); tone({ f: 1500, f2: 620, d: 0.035, v: 0.35, type: 'triangle', t }); },
    puni(t, n) { tone({ f: hz(n) * 0.7, f2: hz(n) * 1.5, sweep: 0.09, d: 0.17, v: 0.5, t }); tone({ f: 900, f2: 1500, d: 0.06, v: 0.16, type: 'triangle', t }); },
    bell(t, n) { tone({ f: hz(n + 12), d: 0.5, v: 0.26, t }); tone({ f: hz(n + 12) * 2.76, d: 0.22, v: 0.1, t }); tone({ f: 1300, f2: 700, d: 0.04, v: 0.25, type: 'triangle', t }); },
    fan(t, n) { noise({ f: 1600, f2: 500, d: 0.12, v: 0.4, t }); tone({ f: hz(n) * 1.3, f2: hz(n), d: 0.12, v: 0.4, t }); },
    pan(t, n) { for (const [m, v] of [[1, 0.26], [2.41, 0.17], [3.93, 0.11], [5.2, 0.07]]) tone({ f: hz(n) * m, d: 0.5, v, t, type: 'triangle' }); noise({ f: 4200, d: 0.03, v: 0.3, t }); },
    piano(t, n) { tone({ f: hz(n), d: 0.7, v: 0.36, type: 'triangle', t }); tone({ f: hz(n) * 2, d: 0.35, v: 0.13, t }); tone({ f: hz(n + 7), d: 0.4, v: 0.08, t }); }
  };
  const cheep = (t, f, v) => { tone({ f, f2: f * 1.45, sweep: 0.045, d: 0.06, v, t }); tone({ f: f * 1.4, f2: f * 0.95, sweep: 0.06, d: 0.08, v, t: t + 0.055 }); };
  const run = (notes, gap, d, v, type, base) => notes.forEach((n, i) => later(i * gap, t => tone({ f: hz((base || 72) + n), d, v, type: type || 'triangle', t })));

  const FX = {
    hit(o) { const n = rallyNote(o.rally || 0), t = ac.currentTime; (HIT[o.snd] || HIT.pop)(t, n); if (o.q === 3) { tone({ f: hz(n + 12), d: 0.32, v: 0.16, t: t + 0.03 }); tone({ f: hz(n + 19), d: 0.4, v: 0.12, t: t + 0.08 }); } if (o.big) FX.boom(); },
    boom() { tone({ f: 190, f2: 42, d: 0.34, v: 0.9 }); noise({ f: 900, f2: 180, d: 0.24, v: 0.55, q: 0.6 }); },
    bounce(o) { tone({ f: 520, f2: 330, d: 0.07, v: 0.22 * (o.v || 1), type: 'triangle' }); },
    net() { noise({ f: 700, f2: 260, d: 0.2, v: 0.5 }); tone({ f: 210, f2: 110, d: 0.18, v: 0.3 }); },
    whiff() { noise({ f: 700, f2: 2600, d: 0.16, v: 0.32, q: 2 }); },
    whistle() { for (const k of [0, 0.17]) later(k, t => { tone({ f: 2350, f2: 2500, d: k ? 0.3 : 0.12, v: 0.2, type: 'triangle', t }); tone({ f: 2420, d: k ? 0.3 : 0.12, v: 0.12, t }); }); },
    boing() { const t = ac.currentTime, s = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); s.frequency.setValueAtTime(230, t); s.frequency.exponentialRampToValueAtTime(420, t + 0.5); l.frequency.value = 17; lg.gain.value = 95; l.connect(lg); lg.connect(s.frequency); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); s.connect(g); g.connect(sfx); s.start(t); l.start(t); s.stop(t + 0.62); l.stop(t + 0.62); noise({ f: 420, d: 0.09, v: 0.6 }); },
    cheer(o) { const n = (o.n || 1) * 9; for (let i = 0; i < n; i++) later(Math.random() * (0.25 + 0.5 * (o.n || 1)), t => cheep(t, 2300 + Math.random() * 1500, 0.045)); noise({ f: 1300, d: 0.5 + 0.4 * (o.n || 1), v: 0.09, a: 0.12, q: 0.5 }); },
    aww() { for (let i = 0; i < 5; i++) later(i * 0.05, t => tone({ f: 2100 - i * 60, f2: 1300, d: 0.3, v: 0.05, t })); },
    gauge() { run([0, 4, 7, 12, 16, 19], 0.05, 0.25, 0.2, 'triangle', 76); },
    arm() { tone({ f: 300, f2: 1200, d: 0.3, v: 0.3, type: 'triangle' }); tone({ f: 600, f2: 2400, d: 0.3, v: 0.14 }); },
    charge() { tone({ f: 130, f2: 760, d: 0.7, v: 0.3, type: 'sawtooth', a: 0.2 }); noise({ f: 300, f2: 4200, d: 0.7, v: 0.25, a: 0.3 }); },
    special() { FX.boom(); run([12, 7, 19], 0.04, 0.35, 0.22, 'square', 60); noise({ f: 2600, f2: 400, d: 0.5, v: 0.4 }); },
    win() { run([0, 4, 7, 12], 0.075, 0.3, 0.26); }, lose() { run([7, 5, 3], 0.12, 0.3, 0.2, 'triangle', 64); },
    fanfare() { run([0, 0, 0, 0], 0.12, 0.16, 0.24, 'triangle', 67); later(0.5, () => run([4, 2, 4, 7, 12, 16, 12, 16, 19], 0.13, 0.42, 0.26, 'triangle', 67)); later(0.5, t => [48, 55, 60, 64].forEach(n => tone({ f: hz(n + 7), d: 1.7, v: 0.1, type: 'triangle', t, a: 0.05 }))); setTimeout(() => S.fx('cheer', { n: 3 }), 600); },
    defeat() { run([7, 4, 2, 0], 0.24, 0.5, 0.22, 'triangle', 62); },
    ui() { tone({ f: 740, f2: 1100, d: 0.08, v: 0.22, type: 'triangle' }); }, back() { tone({ f: 820, f2: 520, d: 0.09, v: 0.2, type: 'triangle' }); },
    star() { run([0, 7], 0.05, 0.2, 0.16, 'triangle', 84); }, unlock() { run([0, 4, 7, 11, 14, 19], 0.08, 0.5, 0.2, 'triangle', 72); },
    ice() { run([19, 14, 12, 7], 0.04, 0.4, 0.16, 'sine', 84); }, stop() { tone({ f: 1900, f2: 1900, d: 0.5, v: 0.13 }); tone({ f: 90, d: 0.5, v: 0.3, type: 'triangle' }); },
    plant() { tone({ f: 210, f2: 330, d: 0.1, v: 0.3, type: 'triangle' }); noise({ f: 500, f2: 1500, d: 0.1, v: 0.14 }); }, full() { tone({ f: hz(84), d: 0.16, v: 0.2, type: 'triangle' }); tone({ f: hz(91), d: 0.3, v: 0.18 }); },
    slam() { tone({ f: 260, f2: 60, d: 0.2, v: 0.65 }); noise({ f: 3200, f2: 500, d: 0.13, v: 0.5, q: 0.7 }); }, skid() { noise({ f: 2600, f2: 1500, d: 0.13, v: 0.17, q: 3 }); }, step() { noise({ f: 420, f2: 260, d: 0.04, v: 0.1 }); },
    rise() { tone({ f: 420, f2: 1500, d: 0.4, a: 0.25, v: 0.16, type: 'triangle' }); noise({ f: 900, f2: 4200, d: 0.4, a: 0.3, v: 0.12, q: 1.5 }); },
    slide() { noise({ f: 900, f2: 300, d: 0.4, v: 0.3 }); }, good() { run([12, 16, 19], 0.045, 0.22, 0.2, 'triangle', 72); },
    tick() { tone({ f: 1250, d: 0.04, v: 0.16, type: 'triangle' }); }
  };
  S.fx = (name, o) => { if (!ac || ac.state !== 'running' || !S.on.se) return; try { FX[name](o || {}); } catch (e) { /* 音が出せなくてもゲームは続ける */ } };

  /* ---- BGM ---- 8分音符×8を1小節とした8小節。数字は主音からの半音、-はのばし */
  const n_ = s => s.trim().split(/[\s|]+/).map(x => (x === '-' ? null : +x));
  const SONGS = {
    A: { mel: n_('7 - 4 7 12 - 7 - | 11 - 7 11 14 - 11 - | 12 - 9 12 16 - 14 12 | 9 - 12 - 17 16 14 12 | 16 - 14 16 19 - 16 - | 14 - 11 14 19 - 14 - | 17 16 14 12 9 12 14 16 | 14 - 11 - 12 - - -'), ch: [[0, 4, 7], [-5, 2, 7], [-3, 0, 4], [-7, 0, 5], [0, 4, 7], [-5, 2, 7], [-7, 0, 5], [-5, 2, 7]] },
    B: { mel: n_('9 - - 12 16 - 14 12 | 11 - - 14 19 - 16 14 | 16 - 11 - 7 - 11 14 | 12 - - 9 12 - 16 - | 17 - 14 - 9 - 14 17 | 16 14 11 - 14 - 17 16 | 16 - 12 - 7 - 12 16 | 12 - - - 19 - 16 -'), ch: [[-7, 0, 5], [-5, 2, 7], [-8, -1, 4], [-3, 0, 4], [-10, 2, 5], [-5, 2, 7], [0, 4, 7], [0, 4, 7]] },
    C: { mel: n_('12 - 12 15 - 12 10 - | 8 - 12 - 15 - 12 8 | 10 - 14 - 17 - 14 10 | 12 15 12 10 7 - 10 - | 19 - 19 17 - 15 12 - | 20 - 15 - 12 - 15 20 | 17 - 14 10 14 17 19 - | 12 - 7 - 12 - - -'), ch: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5], [0, 3, 7]] }
  };
  const TRACK = {
    title: ['A', 118, 60, 'kal'], menu: ['B', 104, 60, 'kal'], meadow: ['A', 134, 62, 'kal'], ice: ['B', 128, 65, 'bell'], pond: ['B', 138, 58, 'flute'], roof: ['C', 122, 57, 'flute'], bamboo: ['A', 140, 57, 'pluck'], festival: ['C', 146, 60, 'pluck'], sky: ['C', 154, 62, 'brass'], endless: ['A', 142, 64, 'pluck'], end: ['B', 92, 60, 'bell']
  };
  const LEAD = {
    kal(t, n, d) { tone({ f: hz(n + 12), d: 0.42, v: 0.3, t, to: music }); tone({ f: hz(n + 24), d: 0.14, v: 0.1, t, to: music }); },
    bell(t, n) { tone({ f: hz(n + 12), d: 0.75, v: 0.22, t, to: music }); tone({ f: hz(n + 12) * 3.01, d: 0.3, v: 0.05, t, to: music }); },
    flute(t, n) { tone({ f: hz(n + 12), d: 0.36, v: 0.26, a: 0.03, type: 'triangle', t, to: music }); },
    pluck(t, n) { tone({ f: hz(n + 12), d: 0.26, v: 0.2, type: 'square', t, to: music }); tone({ f: hz(n + 12), d: 0.34, v: 0.18, type: 'triangle', t, to: music }); },
    brass(t, n) { tone({ f: hz(n), d: 0.34, v: 0.15, a: 0.02, type: 'sawtooth', t, to: music }); tone({ f: hz(n + 12), d: 0.34, v: 0.2, a: 0.02, type: 'triangle', t, to: music }); }
  };
  function tick16(t, i) { // 16分音符ごと
    const T = TRACK[song], sg = SONGS[T[0]], bar = Math.floor(i / 16) % 8, s = i % 16, ch = sg.ch[bar], key = T[2], h = S.heat, loop = Math.floor(i / 128) % 2;
    if (s === 0) { chordNow = ch.map(x => ((x % 12) + 12) % 12).sort((a, b) => a - b); keyNow = key; }
    if (s % 2 === 0) { const n = sg.mel[bar * 8 + s / 2]; if (n !== null) { LEAD[T[3]](t, key + n - (loop && T[0] !== 'C' ? 0 : 0)); if (h > 2) tone({ f: hz(key + n + 24), d: 0.16, v: 0.07, type: 'triangle', t, to: music }); } }
    const b = key - 24 + ch[0]; if ([0, 6, 8, 14].includes(s)) tone({ f: hz(b + (s === 14 ? 12 : 0)), d: 0.24, v: 0.42, type: 'triangle', t, to: music });
    if (s === 4 || s === 12) ch.forEach(c => tone({ f: hz(key + c), d: 0.14, v: 0.085, type: 'triangle', t, to: music }));
    if (h > 0) { if (s % 8 === 0) tone({ f: 130, f2: 48, d: 0.16, v: 0.62, t, to: music }); if (s % 4 === 2) noise({ f: 8200, d: 0.035, v: 0.16, type: 'highpass', t, to: music }); if (s === 4 || s === 12) noise({ f: 1900, d: 0.1, v: 0.3, q: 0.8, t, to: music }); }
    if (h > 1) tone({ f: hz(key + 12 + ch[[0, 1, 2, 1][s % 4]] + (s % 8 > 3 ? 12 : 0)), d: 0.09, v: 0.075, type: 'square', t, to: music });
    if (h > 2 && s % 4 === 0) tone({ f: 150, f2: 52, d: 0.13, v: 0.45, t, to: music });
  }
  function startLoop() { if (!ac || timer) return; next = ac.currentTime + 0.06; step = 0; timer = setInterval(() => { if (!song || ac.state !== 'running') { next = ac.currentTime + 0.06; return; } if (next < ac.currentTime - 0.3) next = ac.currentTime + 0.03; while (next < ac.currentTime + 0.14) { if (S.on.bgm) tick16(next, step); next += 60 / (TRACK[song][1] * S.fast) / 4; step++; } }, 35); }
  S.play = name => { if (!TRACK[name]) name = 'menu'; if (song === name) return; song = name; step = 0; S.fast = 1; if (ac) { next = ac.currentTime + 0.08; startLoop(); } };
  S.stop = () => { song = null; };
  M.sound = S;
})(window);
