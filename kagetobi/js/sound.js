/* カゲトビ: 音。曲も効果音もその場で合成する(曲はこのゲームのための書き下ろし) */
(function (root) {
  'use strict';
  const Y = root.YOI; let ac = null, pmp, out, mus, sfx, noise, rev, cur = null, step = 0, next = 0, timer = 0, heat = 0, last = 0, rise = 0, thin = 0; const S = { bgm: true, sfx: true };
  const YO = [0, 2, 5, 7, 9], MI = [0, 1, 5, 7, 8], NI = [0, 3, 5, 7, 10];
  /* 旋律は「音階の何番目か」。16分音符で並べる。. は休み、- はのばす */
  // don ka clap sub は x=鳴る、hat は x=閉 o=開。bass は小節ごとの音階番号
  const KU=[0,2,3,7,8],SONG={
    title:{bpm:96,root:62,sc:NI,a:'0..2..4---3-....1..3..2---0-....',b:'5..4..2---4-....3..1..2-------..',bass:'00332140',don:'x.........x.....',ka:'...x..........x.',clap:'........x.......',hat:'..x.',sub:'x.....x...x.....'},
    unga:{bpm:116,root:60,sc:YO,a:'0..2..4-3.0.1---..4.5.3.1-2-....',b:'7-.5.6.4..6.5---3-.5.4.2..1.3---',bass:'00231323',don:'x...x...x...x..x',ka:'..x..x....x..x..',clap:'....x...',hat:'..x.',sub:'..x...x.'},
    okujo:{bpm:124,root:64,sc:NI,a:'5.5.3..4.2-..3..0..2..4-3..1.3..',b:'7..7.5-.6..4.3-.2.4.3.5-7-4-5-..',bass:'00142213',don:'x...x...x...x.x.',ka:'...x..x....x..x.',clap:'....x...',hat:'x.o.',sub:'..x..xx.'},
    kojo:{bpm:132,root:57,sc:MI,a:'0.02..4-..3.1.0.0.02..3-4-..1-..',b:'5--4--3-2--3--1-5--4--3-4---7-6-',bass:'00004213',don:'x..x......x..x..',ka:'......x........x',clap:'....x.......x..x',hat:'x.xxx.xo',sub:'x..x..x...x..x..'},
    keikoku:{bpm:104,root:60,sc:KU,a:'0---2---4-------3---1---2-------',b:'7-----5-4---....6---5---3---4---',bass:'00442243',don:'x.........x.....',ka:'...x.......x..x.',clap:'........x.......',hat:'....x..x',sub:'x.......x.x.....'},
    dome:{bpm:148,root:57,sc:NI,a:'0..2..4-5.4.3...5..4..3-2.3.4-..',b:'7-7.9-6.7--5..8-9-7.8-5.4.6.7---',bass:'00412413',don:'x...x...x...x.xx',ka:'..x..x..x.x..x.x',clap:'....x...',hat:'xxox',sub:'..xx'},
    /* lead: f=笛だけ s=三味線だけ。q は四つの旋律を順に引く */
    hon1:{lead:'f',bpm:126,root:62,sc:YO,a:'0.2.4.5-4.2.0---2.4.5.7-5.4.2---',b:'7-.7.5.4-.5.7---9-.9.7.5-.4.5---',bass:'00334411',don:'x..x..x.x..x..x.',ka:'..x...x...x...xx',clap:'....x.......x...',hat:'x.xo',sub:'..x...x.'},
    hon2:{lead:'s',bpm:144,root:59,sc:NI,a:'0.00..3-2.0.4---0.00..5-4.3.2---',b:'7.7.5.4.5-..7.9-7.5.4.3.4-..2---',bass:'00441133',don:'x...x.x.x...x.xx',ka:'..x....x..x....x',clap:'....x.......x..x',hat:'xxxo',sub:'x..x..x.x..x..x.'},
    hon3:{bpm:72,root:55,sc:MI,a:'0-------3-------2-------------..',b:'5-------4-------3-------1-----..',bass:'00002200',don:'x...............',ka:'..........x.....',clap:'................',hat:'....',sub:'x.........x.....'},
    hon4:{bpm:160,root:57,sc:NI,a:'0.0.3.0.4.0.3.2.0.0.5.0.4.3.2.4.',b:'7.7.9.7.8.7.5.4.5.5.7.5.9.8.7---',bass:'00223344',don:'x.x.x.x.x.x.x.xx',ka:'.x.x.x.x.x.x.x.x',clap:'....x.......x...',hat:'xxxx',sub:'x...x.x.x...x.x.'},
    hon5:{lead:'f',bpm:84,root:62,sc:MI,a:'0-----1---4-----3-----1-0-......',b:'5-----4---3-----4---3-1-------..',bass:'00110033',don:'x...............',ka:'................',clap:'................',hat:'....',sub:'x.......x.......'},
    hon6:{bpm:58,root:55,sc:KU,a:'0-------2---3-------2-------....',b:'5-------4-------3---2-------....',bass:'00220033',don:'................',ka:'................',clap:'................',hat:'....',sub:'x...............'},
    hon7:{bpm:150,root:57,sc:YO,a:'0.2.4.2.5.4.2.0.0.2.4.5.7.5.4.2.',b:'7.7.5.7.9.7.5.4.5.5.4.5.7.9.7---',bass:'00334455',don:'x..x..x.x..x..x.',ka:'.x..x..x.x..x..x',clap:'....x.......x...',hat:'xxxo',sub:'x..x..x.x..x..x.'},
    hon8:{bpm:168,root:57,sc:NI,a:'',b:'',bass:'00334411',don:'x..x..x.x..x..xx',ka:'..x..x...x..x.x.',clap:'....x.......x...',hat:'xxxo',sub:'x.x...x.x..x..x.'}};
  SONG.hon8.q=[1,2,3,4].map(i=>SONG['hon'+i].a);
  function init() {
    if (ac) { if (ac.state !== 'running') ac.resume(); return; } const C = root.AudioContext || root.webkitAudioContext; if (!C) return; try { ac = new C(); } catch (e) { return; }
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; lim.connect(ac.destination); out = ac.createGain(); out.gain.value = 0.85; out.connect(lim); mus = ac.createGain(); mus.gain.value = S.bgm ? 0.8 : 0; mus.connect(out); pmp = ac.createGain(); pmp.connect(mus); sfx = ac.createGain(); sfx.gain.value = S.sfx ? 0.9 : 0; sfx.connect(out);
    const n = ac.sampleRate * 2, b = noise = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const rl = ac.sampleRate * 1.3, rb = ac.createBuffer(2, rl, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = rb.getChannelData(c); for (let i = 0; i < rl; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 2.8); } const cv = ac.createConvolver(); cv.buffer = rb; rev = ac.createGain(); rev.gain.value = 0.22; rev.connect(cv); cv.connect(out); ac.resume(); timer = setInterval(sched, 60);
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function env(g, t, a, p, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function osc(type, f, t, a, p, d, bus, f2, wet) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d * 0.7); env(g, t, a, p, d); o.connect(g); g.connect(bus); if (wet) g.connect(rev); o.start(t); o.stop(t + a + d + 0.05); return o; }
  function nz(type, f, q, t, a, p, d, bus, f2, wet) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + a + d); b.Q.value = q; env(g, t, a, p, d); s.connect(b); b.connect(g); g.connect(bus); if (wet) g.connect(rev); s.start(t, Math.random()); s.stop(t + a + d + 0.05); }
  const don = (t, v, bus, f) => { osc('sine', f || 118, t, 0.003, v, 0.34, bus, (f || 118) * 0.45); nz('lowpass', 900, 0.7, t, 0.002, v * 0.5, 0.05, bus); };
  const ka = (t, v, bus) => { nz('bandpass', 2300, 3, t, 0.001, v, 0.05, bus); osc('square', 820, t, 0.001, v * 0.18, 0.03, bus); };
  const kane = (t, v, bus) => { osc('square', 2093, t, 0.001, v * 0.13, 0.16, bus); osc('sine', 3170, t, 0.001, v * 0.2, 0.22, bus); };
  const fue = (m, t, d, v, bus) => { const o = osc('triangle', hz(m), t, 0.03, v, d, bus, 0, 1), l = ac.createOscillator(), g = ac.createGain(); l.frequency.value = 5.6; g.gain.value = hz(m) * 0.012; l.connect(g); g.connect(o.frequency); l.start(t + 0.08); l.stop(t + d + 0.1); osc('sine', hz(m + 12), t, 0.03, v * 0.25, d, bus); nz('bandpass', hz(m + 12), 5, t, 0.01, v * 0.35, d * 0.6, bus); };
  const shami = (m, t, v, bus) => { osc('sawtooth', hz(m) * 1.012, t, 0.002, v, 0.2, bus, hz(m)); osc('square', hz(m), t, 0.002, v * 0.4, 0.34, bus); nz('bandpass', 1800, 2, t, 0.001, v * 0.9, 0.025, bus); };
  const deg = (s, k) => s.root + s.sc[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5);
  function sched(){
    if(!cur||!S.bgm||!ac||ac.state!=='running')return;
    const s=SONG[cur],d=15/((s.bpm+Math.min(42,rise*6))*(last?last>1?1.156:1.0875:1+heat*.09)),tr=(last?2:0)+Math.min(7,rise),now=ac.currentTime,slow=s.bpm<110;
    if(next<now){const k=next<now-1?0:Math.ceil((now-next)/d);step+=k;next=k?next+k*d:now+.05;}
    for(;next<now+.2;step++,next+=d){
    const t=next,i=step%16,bar=(step>>4)%8,ph=bar>>1,l=s.q?s.q[ph]:ph===2?s.b:s.a,c=last>1||thin>1?'.':l[step%32],b=+s.bass[bar],m=deg(s,b)+tr,at=k=>s[k][i%s[k].length],h=at('hat');
    if(at('don')==='x'){don(t,i%8?.36:.5,mus,i%8?150:112);osc('triangle',480,t,.001,.24,.06,mus,170);pmp.gain.setTargetAtTime(.45,t,.004);pmp.gain.setTargetAtTime(1,t+.05,d*.9);}
    if(at('ka')==='x')ka(t,.13,mus);
    if(at('clap')==='x'){nz('bandpass',1500,1.2,t,.001,.3,.03,mus);nz('bandpass',1900,1,t+.014,.002,.34,.14,mus,1300);}
    if(h!=='.'||heat>.6)nz('highpass',7000,.7,t,.001,h==='o'?.12:h==='x'?.08:.05,h==='o'?.16:.04,mus);
    if(at('sub')==='x'){osc('sine',hz(m-24),t,.008,.24,d*2.4,pmp);osc('square',hz(m-12),t,.004,.06,d*2,pmp);}
    if(!thin&&(slow?i%8===4:i%2===0))shami(deg(s,b+[0,2,4,2,3,2,4,5][i>>1])-12+tr,t,.05,pmp);
    if(c>='0'&&c<='9'){let n=1;while(l[(step+n)%32]==='-'&&n<8)n++;const u=deg(s,+c)+12+tr;if(s.lead?s.lead==='f':(ph===3)===!!(step>>7&1))fue(u,t,d*(n+.8),.17,pmp);else shami(u,t,.17,pmp);}
    }}
  const T = () => ac.currentTime;
  const FX = {
    tap: () => { ka(T(), 0.4, sfx); }, ok: () => { const t = T(); ka(t, 0.4, sfx); don(t + 0.05, 0.5, sfx); }, jump: () => { const t = T(); osc('triangle', 280, t, 0.004, 0.24, 0.16, sfx, 620); nz('highpass', 1500, 0.6, t, 0.004, 0.1, 0.09, sfx); }, land: v => { const t = T(); osc('sine', 130, t, 0.002, clampv(v), 0.09, sfx, 60); nz('lowpass', 700, 0.6, t, 0.001, clampv(v) * 0.6, 0.05, sfx); }, step: () => { nz('bandpass', 420 + Math.random() * 240, 2, T(), 0.001, 0.36, 0.035, sfx); },
    drum: b => { const t = T(); don(t, 1.1, sfx, b ? 96 : 120); if (b) { don(t + 0.07, 0.9, sfx, 84); kane(t, 0.8, sfx); osc('triangle', 392, t, 0.004, 0.2, 0.34, sfx, 1174, 1); } }, tear: () => { nz('highpass', 2200, 0.8, T(), 0.004, 0.3, 0.22, sfx, 900); }, grab: () => { const t = T(); nz('bandpass', 1200, 2, t, 0.001, 0.4, 0.05, sfx); osc('sine', 240, t, 0.002, 0.25, 0.08, sfx, 170); }, letgo: g => { const t = T(); nz('bandpass', 700, 1.2, t, 0.04, 0.26, 0.2, sfx, 2200); if (g) [0, 4, 7].forEach((k, i) => osc('triangle', hz(79 + k), t + i * 0.045, 0.004, 0.17, 0.2, sfx, 0, 1)); },
    chime: a => { const t = T(), m = 74 + YO[a.i % 5] + 12 * Math.floor(a.i / 5); osc('sine', hz(m), t, 0.002, 0.34, 1.1, sfx, 0, 1); osc('sine', hz(m) * 2.76, t, 0.002, 0.12, 0.6, sfx, 0, 1); if (a.best) osc('sine', hz(m + 7), t + 0.05, 0.002, 0.16, 0.8, sfx, 0, 1); }, clank: () => { const t = T(); osc('square', 310, t, 0.001, 0.16, 0.12, sfx, 220); osc('square', 443, t, 0.001, 0.1, 0.1, sfx); }, climb: s => { const t = T(); osc('triangle', s > 0 ? 520 : 440, t, 0.001, 0.26, 0.06, sfx, 330); ka(t, 0.2, sfx); }, slipstep: () => { nz('bandpass', 1500, 3, T(), 0.004, 0.26, 0.14, sfx, 600); },
    gustwarn: () => { const t = T(); osc('square', 660, t, 0.004, 0.13, 0.1, sfx); osc('square', 660, t + 0.16, 0.004, 0.13, 0.1, sfx); nz('bandpass', 400, 1, t, 0.6, 0.35, 0.3, sfx, 1200); }, gust: () => { nz('bandpass', 900, 0.8, T(), 0.1, 0.8, 0.9, sfx, 500, 1); }, held: () => { [0, 5].forEach((k, i) => osc('triangle', hz(76 + k), T() + i * 0.07, 0.004, 0.2, 0.2, sfx, 0, 1)); }, bite: () => { const t = T(); ka(t, 1.1, sfx); ka(t + 0.05, 0.9, sfx); osc('sawtooth', 170, t, 0.004, 0.24, 0.3, sfx, 70); }, lion: () => { ka(T(), 0.25, sfx); }, spit: () => { osc('triangle', 180, T(), 0.004, 0.35, 0.2, sfx, 600); }, bonk: () => { const t = T(); osc('sine', 210, t, 0.001, 0.8, 0.25, sfx, 80); osc('triangle', 900, t, 0.001, 0.25, 0.08, sfx, 500); }, pop: () => { const t = T(); osc('sine', 700, t, 0.001, 0.5, 0.07, sfx, 180); nz('lowpass', 1400, 1, t, 0.001, 0.4, 0.06, sfx); }, smoke: () => { nz('lowpass', 1600, 0.6, T(), 0.004, 0.8, 0.4, sfx, 160); }, tick: k => { const t = T(); don(t, 0.8, sfx, 150 + k * 40); osc('square', 700 + k * 180, t, 0.002, 0.13, 0.08, sfx); }, launch: g => { const t = T(); nz('lowpass', 2600, 0.5, t, 0.004, 1.2, 0.55, sfx, 120, 1); osc('sine', 300, t, 0.01, 0.35, 0.9, sfx, 1700, 1); if (g) kane(t, 1, sfx); },
    star: k => { const t = T(), m = 84 + YO[k % 5]; osc('sine', hz(m), t, 0.002, 0.2, 0.18, sfx); osc('sine', hz(m + 7), t + 0.055, 0.002, 0.2, 0.3, sfx, 0, 1); }, cp: () => { [0, 7, 12].forEach((k, i) => osc('triangle', hz(72 + k), T() + i * 0.08, 0.004, 0.24, 0.35, sfx, 0, 1)); }, slide: () => { nz('bandpass', 500, 0.8, T(), 0.2, 0.3, 1.6, sfx, 2400); }, splash: () => { const t = T(); nz('lowpass', 3200, 0.5, t, 0.004, 1.2, 0.9, sfx, 260, 1); osc('sine', 190, t, 0.004, 0.6, 0.3, sfx, 45); for (let i = 0; i < 5; i++) osc('sine', 300 + Math.random() * 500, t + 0.25 + i * 0.09, 0.002, 0.08, 0.08, sfx, 1100); }, ukemi: () => { const t = T(); nz('bandpass', 700, 1, t, 0.02, 0.5, 0.2, sfx, 1600); osc('triangle', 520, t + 0.12, 0.003, 0.24, 0.16, sfx, 1040, 1); }, dash: () => { nz('bandpass', 900, 1, T(), 0.01, 0.6, 0.22, sfx, 3400); }, kifull: () => { [0, 5, 7, 12].forEach((k, i) => osc('sine', hz(76 + k), T() + i * 0.05, 0.004, 0.2, 0.4, sfx, 0, 1)); }, flow: n => { const t = T(), m = 74 + NI[n % 5] + 12 * Math.min(2, Math.floor(n / 5)); osc('triangle', hz(m), t, 0.003, 0.24, 0.24, sfx, 0, 1); osc('sine', hz(m + 12), t + 0.04, 0.003, 0.12, 0.3, sfx, 0, 1); }, pass: up => { const t = T(); osc('triangle', up ? 520 : 440, t, 0.004, 0.24, 0.12, sfx, up ? 784 : 294); ka(t, 0.3, sfx); }, door: () => { const t = T(); nz('lowpass', 900, 0.7, t, 0.004, 0.3, 0.12, sfx, 300); }, poof: () => { nz('lowpass', 900, 0.5, T(), 0.05, 0.8, 0.8, sfx, 200, 1); },
    cheer: v => { const t = T(); v = v || 1; for (const f of [700, 1150, 1750]) nz('bandpass', f, 1.2, t, 0.18, 0.2 * v, 1 + v * 0.7, sfx, f * 1.15, 1); for (let i = 0; i < 5 * v; i++) osc('sawtooth', 330 + Math.random() * 300, t + Math.random() * 0.3, 0.05, 0.014, 0.4, sfx, 520 + Math.random() * 260); }, aww: () => { const t = T(); for (const f of [420, 640, 900]) nz('bandpass', f, 2.4, t, 0.12, 0.3, 1.1, sfx, f * 0.6, 1); }, bell: () => { const t = T(); for (const [f, v, d] of [[98, 0.8, 5], [196, 0.45, 4], [271, 0.3, 3], [412, 0.22, 2.2], [623, 0.14, 1.4]]) osc('sine', f, t, 0.004, v, d, sfx, 0, 1); don(t, 1, sfx); }, work: b => { const t = T(); nz('lowpass', 700, 0.5, t, 0.004, b ? 0.4 : 0.16, 0.9, sfx, 90, 1); if (b) nz('highpass', 4000, 0.5, t + 0.35, 0.1, 0.05, 0.8, sfx); }, low: () => { osc('square', 880, T(), 0.002, 0.1, 0.07, sfx); }, count: k => { const t = T(); don(t, 1, sfx, k ? 120 : 90); if (!k) { kane(t, 1, sfx); don(t + 0.06, 0.8, sfx, 80); } else ka(t, 0.4, sfx); }, stamp: () => { don(T(), 1.2, sfx, 80); }, clear: () => { [0, 2, 4, 7, 9, 12].forEach((k, i) => { osc('triangle', hz(69 + k), T() + i * 0.09, 0.004, 0.24, 0.5, sfx, 0, 1); }); }, coin: () => { osc('sine', 1318, T(), 0.002, 0.2, 0.2, sfx, 0, 1); osc('sine', 1975, T() + 0.06, 0.002, 0.2, 0.3, sfx, 0, 1); }
  };
  Object.assign(FX,{
    pip(k){const t=T(),f=k===2?1568:k===1?1318:1046;osc('sine',f,t,.002,.42,k===2?.6:.13,sfx,0,1);osc('square',f*2,t,.002,.05,k===2?.4:.06,sfx);},
    buzzer(){const t=T();[['sawtooth',185,.34],['sawtooth',233,.26],['square',92,.3]].forEach(([w,f,v])=>{const o=ac.createOscillator(),g=ac.createGain();o.type=w;o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.setValueAtTime(v,t+.9);g.gain.exponentialRampToValueAtTime(.0001,t+1.2);o.connect(g);g.connect(sfx);o.start(t);o.stop(t+1.25);});},
    /* 綱を引く音。高く登るほど音階が上がり、急ぎすぎると息だけの弱い音になる */
    pull(a){const t=T();if(a.k<.99){nz('bandpass',350,1.2,t,.01,.25,.07,sfx);return;}nz('bandpass',700,1.4,t,.008,.5,.07,sfx,1500);const n=a.n||0;osc('triangle',hz(57+NI[n%5]+12*Math.floor(n/5)),t,.003,a.r?.3:.2,.12,sfx);if(a.r)don(t,.5,sfx,140);},
    drop(){const t=T();nz('bandpass',2400,1.2,t,.01,.7,.35,sfx,500);osc('sawtooth',300,t,.01,.12,.3,sfx,120);},
    heart(){const t=T();osc('sine',150,t,.004,.9,.1,sfx,70);osc('sine',120,t+.13,.004,.5,.1,sfx,60);},
    full(){const t=T();osc('sine',1760,t,.002,.3,.06,sfx);osc('sine',2637,t+.03,.002,.16,.1,sfx);},
    lap(n){const t=T(),b=69+Math.min(12,n);[0,4,7,12].forEach((k,i)=>osc('triangle',hz(b+k),t+i*.06,.004,.24,.4,sfx,0,1));kane(t,1,sfx);don(t,.9,sfx,96);},
    thunder(){const t=T();nz('highpass',2600,.6,t,.002,.35,.09,sfx,1200);nz('lowpass',420,.6,t+.06,.05,.9,1.5,sfx,70,1);osc('sine',62,t+.06,.05,.4,1.1,sfx,34);},
    lights(){const t=T();for(let i=0;i<7;i++){ka(t+i*.05,.3,sfx);osc('triangle',hz(62+i*3),t+i*.05,.002,.14,.12,sfx);}},
    push(){const t=T();ka(t,.9,sfx);don(t+.02,1.1,sfx,70);[0,4,7,12].forEach((k,i)=>osc('triangle',hz(74+k),t+.05+i*.03,.003,.24,.9,sfx,0,1));},
    rung(b){const t=T();osc('square',b?740:620,t,.001,.2,.05,sfx,300);osc('sine',b?1480:1240,t,.001,.24,.3,sfx,0,1);nz('bandpass',2600,2,t,.001,.45,.04,sfx);don(t,.5,sfx,120);},
    heave(h){const t=T();osc('sawtooth',90+h*70,t,.004,.2,.1,sfx,70+h*60);nz('bandpass',600+h*500,2,t,.002,.34,.07,sfx);},
    hook(){const t=T();nz('bandpass',900,1.5,t,.004,.6,.18,sfx,3800);osc('triangle',420,t,.002,.2,.14,sfx,1300);osc('sine',2630,t+.16,.001,.2,.22,sfx,0,1);ka(t+.16,.4,sfx);},
    reel(){const t=T();osc('sawtooth',240,t,.03,.08,.34,sfx,620);for(let i=0;i<6;i++)nz('bandpass',1500+i*240,3,t+i*.045,.001,.5,.03,sfx);},
    wall(s){const t=T();nz('bandpass',s>0?1250:950,2,t,.001,.42,.045,sfx);osc('triangle',s>0?520:440,t,.001,.22,.07,sfx,260);},
    scan(v){const t=T(),p=.03+.05*(v||0);osc('sawtooth',330,t,.12,p,.4,sfx,350);osc('sawtooth',337,t,.12,p,.4,sfx,343);nz('bandpass',2400,4,t,.12,p*2,.3,sfx,1500);},
    spot(){const t=T();ka(t,.9,sfx);[1245,932,932].forEach((f,i)=>osc('square',f,t+i*.11,.002,.15,.1,sfx,f*.94));},
    shuri(){const t=T();for(let i=0;i<4;i++)nz('bandpass',3600-i*420,2.5,t+i*.045,.01,.6-i*.07,.06,sfx);},
    stick(){const t=T();nz('bandpass',2600,1,t,.001,.6,.03,sfx);osc('triangle',620,t,.001,.45,.08,sfx,300);osc('sine',1870,t,.001,.14,.2,sfx,1790);},
    kawari(){const t=T();nz('lowpass',2600,.6,t,.003,.8,.5,sfx,300,1);osc('sine',1100,t,.01,.2,.22,sfx,330);[0,7,12].forEach((k,i)=>osc('triangle',hz(74+k),t+.42+i*.05,.003,.2,.3,sfx,0,1));},
    drone(v){const t=T(),p=.02+.04*(v||0);osc('sawtooth',415,t,.14,p,.4,sfx,425);osc('square',423,t,.14,p*.6,.4,sfx,417);nz('bandpass',1900,1.5,t,.14,p*1.5,.35,sfx);},
    crack(){const t=T();[0,.05,.13].forEach(k=>nz('highpass',3200,1,t+k,.001,.34,.025,sfx));osc('triangle',1500,t,.001,.14,.05,sfx,900);},
    ice(){const t=T();nz('highpass',2600,.8,t,.002,.4,.16,sfx,5200);osc('triangle',900,t,.001,.4,.06,sfx,380);for(let i=0;i<5;i++)osc('sine',2300+Math.random()*2400,t+.03+i*.05,.001,.13,.16,sfx,0,i%2);}
    });
  const clampv = v => Math.min(0.55, 0.12 + (v || 0) * 0.024);
  Object.assign(S, {
    init, play(k, a) { if (!ac || ac.state !== 'running' || !S.sfx) return; try { FX[k] && FX[k](a); } catch (e) { S.err = k + ': ' + e.message; /* 音が出なくても遊べる */ } },
    music(k) { if (cur === k) return; cur = k; step = 0; if (ac) next = ac.currentTime + 0.12; }, heat(v) { heat = v; }, last(v) { last = v; }, rise(v) { rise = v; }, thin(v) { thin = v; }, set(k, v) { S[k] = v; if (ac) (k === 'bgm' ? mus : sfx).gain.setTargetAtTime(v ? (k === 'bgm' ? 0.8 : 0.9) : 0, ac.currentTime, 0.05); }, duck(on) { if (ac && S.bgm) mus.gain.setTargetAtTime(on ? 0.25 : 0.8, ac.currentTime, 0.08); }, sleep(on) { if (ac) on ? ac.suspend() : ac.resume(); }, node: () => out, names: () => Object.keys(FX)
  });
  Y.sound = S;
})(window);
