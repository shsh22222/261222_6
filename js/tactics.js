/* もふもふオープン: ダブルス戦術(立ち位置・おすすめショット・AIの腕前)
   描画もDOMも使わない。js/ にそのまま置ける形(ブラウザ: window.MOFU.tactics / Node: require)。
   座標は「自分たちが手前 z>0」。敵ペアに使うときは (x,z) → (-x,-z) にして呼び、返り値も同じ変換で戻す。 */
(function (root) {
  'use strict';
  const C = { W: 3.05, L: 6.7, K: 2.13, POST: 3.35, LINE: 2.45, BACK: 6.95, G: 9.8, R: 0.12 };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
  const netH = x => 0.864 + 0.05 * Math.min(1, Math.abs(x) / C.W); // 公式の高さ: 中央34in / サイドライン36in

  /* ---- 1. 立ち位置 ---- */
  /* 横: 相手の打点 (cx,cz) に対し、深さ z に並ぶ2人の x。係数は cover.js の「いちばん間に合わない球を最小にする」計算から */
  function pairX(cx, cz, z) {
    const deep = cz < -4;
    const gap = clamp(2.1 + 0.33 * (z - C.LINE) + (deep ? 0.3 : 0), 2.1, 3.5);
    const mid = clamp(cx * clamp((deep ? 0.2 : 0.28) - 0.1 * (z - C.LINE), 0, 0.28), -0.7, 0.7);
    return { left: mid - gap / 2, right: mid + gap / 2, mid, gap };
  }
  /* 真ん中の担当: 球から見て斜め向かいの人。球が中央(±0.6)ならフォアが真ん中に来る人(右利き同士なら左の人)。
     own = 担当, line = この x より担当側の球は全部担当が取る(ペアの間の60%まで) */
  function middle(cx, p, foreLeft) {
    const own = Math.abs(cx) < 0.6 ? (foreLeft === false ? 'right' : 'left') : cx > 0 ? 'left' : 'right';
    return { own, line: own === 'left' ? p.left + p.gap * 0.6 : p.right - p.gap * 0.6 };
  }
  /* 自分たちの打球の「届く高さ」 arr(相手がノーバウンドで触れる所での最高点)→ 信号 */
  /* シングルスの戻る場所: 相手の打点 (cx,cz) と、自分のコートの真ん中の奥を結ぶ線の上。z=居たい深さ */
  const cover = (cx, cz, z) => ({ x: clamp(cx * (C.L - z) / (C.L + Math.abs(cz)), -1.6, 1.6), z });
  const threat = arr => (arr <= 0.75 ? 'green' : arr <= 1.0 ? 'yellow' : 'red');
  /* 次に相手が打つ瞬間までに居たい深さ。z=今の深さ, t=相手が打つまでの秒, spd=m/s */
  function advance(z, arr, t, spd) {
    const th = threat(arr), run = Math.max(0, t - 0.25) * spd; // 最後の0.25秒は止まる(スプリットステップ)
    const want = th === 'green' ? C.LINE : th === 'yellow' ? Math.max(C.LINE, Math.min(z, 4.3)) : z < 3 ? (t > 0.7 ? 3.6 : z) : Math.min(Math.max(z, 5.6), 6.6);
    return { want, z: z + clamp(want - z, -run, run), th };
  }
  /* 本体。c = { phase, serving, cx, cz, arr, t, spd, me:{x,z}, mate:{x,z}, sv:{x}, hitX, hitZ, hitter, lob, foreLeft }
     phase: serve | receive | ours(自分たちが打った直後。相手の打点 cx,cz を予測) | theirs(相手が打った直後。hitter = 取る人)
     返り値: left / right の {x,z} と mid(真ん中の担当)。セリフの理由 why つき */
  function ideal(c) {
    const spd = c.spd || 3.8, out = {};
    if (c.phase === 'serve') { // サーブ側は2人ともベースラインの後ろ。3球目はバウンドさせるため前に出ない
      const s = Math.sign(c.sv.x) || 1; // サーバーの側
      const S = { x: s * 1.3, z: C.BACK }, P = { x: -s * 1.7, z: C.BACK };
      return { left: s < 0 ? S : P, right: s < 0 ? P : S, mid: 'left', why: 'リターンが弾むまで、2人とも線の後ろ' };
    }
    if (c.phase === 'receive') { // レシーバーは深く、味方はすでにキッチン線
      const s = Math.sign(c.sv.x) || 1; // レシーバーの側(手前から見た左右)
      const S = { x: s * 1.7, z: 7.3 }, P = { x: -s * 1.2, z: C.LINE };
      return { left: s < 0 ? S : P, right: s < 0 ? P : S, mid: s < 0 ? 'right' : 'left', why: '味方は先に前。レシーバーは深く構える' };
    }
    if (c.phase === 'ours') {
      const h = c.lob === 'deep' ? { want: C.LINE, th: 'green' } : null; // 深いロブが抜けたら、そのまま線を取る
      const z = p => (h ? p.z + clamp(C.LINE - p.z, -1, 1) * Math.min(Math.abs(C.LINE - p.z), Math.max(0, c.t - 0.25) * spd) : advance(p.z, c.arr, c.t, spd).z);
      let zl = z(c.left), zr = z(c.right);
      const th = threat(c.arr);
      if (Math.abs(zl - zr) > 1.2 && th !== 'green') { const f = Math.max(zl, zr) - 1.2; zl = Math.max(zl, f); zr = Math.max(zr, f); } // 前後にずれすぎない(穴ができる)
      const p = pairX(c.cx, c.cz, (zl + zr) / 2), m = middle(c.cx, p, c.foreLeft);
      return { left: { x: p.left, z: zl }, right: { x: p.right, z: zr }, mid: m.own, line: m.line, th,
        why: h ? 'ロブが抜けた。2人で線を取る' : th === 'green' ? 'いい球。2人で線まで' : th === 'yellow' ? '半分まで出て、相手が打つ瞬間に止まる' : '浮いた。下がって低く構える' };
    }
    // theirs: 1人が取りに行き、もう1人は「ひも」でつながる
    const H = { x: c.hitX, z: c.hitZ }, hl = c.hitter === 'left', dir = hl ? 1 : -1; // 味方のいる向き
    let M;
    if (c.lob) { // ロブで下げられた: 味方も一緒に下がり、頭上を越された側があくので入れ替わる
      const cross = hl ? H.x > 0.3 : H.x < -0.3; // 取る人が反対側まで走った
      M = { x: cross ? -dir * 1.5 : dir * 1.6, z: clamp(H.z - 0.8, C.LINE, 6.2) };
      return { left: hl !== cross ? H : M, right: hl !== cross ? M : H, swap: cross, mid: hl ? 'right' : 'left', why: cross ? '交代! 2人とも下がる' : '1人だけ前に残らない' };
    }
    const wide = Math.max(0, Math.abs(H.x) - 2.0) * (Math.sign(H.x) === -dir ? 1 : 0); // 外へ出された量
    const gap = Math.min(3.0, 2.3 + 0.5 * wide);
    M = { x: clamp(H.x + dir * gap, -2.2, 2.2), z: H.z < 3.2 ? C.LINE : clamp(H.z - (c.shot === 3 ? 0.3 : 0.6), C.LINE, C.BACK) };
    return { left: hl ? H : M, right: hl ? M : H, mid: hl ? 'right' : 'left', why: wide > 0.4 ? '味方が外へ。真ん中を閉じる' : 'ひもでつながって、一緒に寄る' };
  }
  /* 立ち位置の点数(相手が打つ瞬間に測る): 前後60・左右25・止まっている15。70以上=よい */
  function posScore(p, q, speed) {
    const dz = Math.abs(p.z - q.z), dx = Math.abs(p.x - q.x);
    return Math.round(60 * clamp(1 - Math.max(0, dz - 0.4) / 2.0, 0, 1) + 25 * clamp(1 - Math.max(0, dx - 0.4) / 1.4, 0, 1) + 15 * clamp(1 - Math.max(0, speed - 0.8) / 2.2, 0, 1));
  }

  /* ---- 2. おすすめのショット(上から順に、最初に当てはまった行) ----
     c = { shot(何打目), x,y,z(打点), v(来る球の速さ m/s), vol(ノーバウンド), margin(余裕秒), foes:[{x,z},{x,z}], mate:{x,z}, lead(相手が打つまで動ける秒, アーニー用), foeAt:{x,y}(相手の打点) }
     返り値 {id, color, best:[...], avoid:[...], aim, why} */
  function light(c) {
    if (c.solo) return lightS(c);
    const near = c.z <= 3.1, trans = c.z > 3.1 && c.z <= 5.2, back = c.z > 5.2, sx = Math.sign(c.x) || 1;
    const fz = c.foes.map(f => -f.z), deepF = Math.max(...fz), up = fz.every(z => z < 3.0);
    const xs = c.foes.map(f => f.x).sort((a, b) => a - b), gap = xs[1] - xs[0];
    const col = c.y < 0.6 ? 'red' : c.y < 0.95 ? 'yellow' : 'green';
    const r = (id, color, best, avoid, aim, why) => ({ id, color, best, avoid, aim, why });
    const loose = c.margin === undefined ? 0.3 : c.margin, cross = -sx * 1.7;
    // 支柱の外を通せるか(ネット面での x が 3.47 を超える)
    const tx = sx * 2.5, tz = -4.6, xc = c.x + (tx - c.x) * c.z / (c.z - tz);
    if (!c.vol && Math.abs(c.x) > C.POST && Math.abs(xc) > C.POST + 0.12) return r('atp', 'green', ['atp'], ['lob', 'dink'], { x: tx, z: tz }, '支柱の外からなら、低いまま入れられる');
    if (c.lead !== undefined && near && c.foeAt && Math.sign(c.foeAt.x) === sx && Math.abs(c.foeAt.x) > 2.0 && c.foeAt.y < 0.5 && Math.abs(c.x) > 1.6 && c.lead > 0.5) return r('erne', 'yellow', ['erne', 'dink'], [], { x: sx * 1.5, z: -3.5 }, '相手が線ぞいに落とすと読めた時だけ、外へ');
    if (c.shot === 2) return r('return', 'yellow', ['deep'], ['dink', 'angle'], { x: 0, z: -5.7 }, '深く、ゆっくり。前に出る時間をつくる');
    if (c.y > 1.45 && c.z < 5.2 && loose >= 0) return r('smash', 'green', ['smash'], ['dink', 'line'], gap > 2.7 ? { x: (xs[0] + xs[1]) / 2, z: -4.8 } : { x: c.foes[fz[0] >= fz[1] ? 0 : 1].x, z: -Math.min(5.5, deepF + 0.6) }, '足元か真ん中へ。線ぎりぎりはいらない');
    if (c.y > 1.45) return r('overback', 'yellow', ['drop', 'lob'], ['smash'], { x: 0, z: -1.4 }, '下がりながらは強打しない');
    if (loose < -0.05) return r('late', 'red', near ? ['reset', 'lob'] : ['reset', 'lob'], ['drive', 'speedup'], { x: 0, z: -1.5 }, '体勢がくずれた。高めにつないで時間をつくる');
    if (c.shot === 3 || (back && up)) {
      const late = deepF > 3.3; // リターンした人がまだ前に着いていない
      if (c.y >= 0.7 && c.z < 5.6) return r('third-short', 'green', ['drive', 'drop'], ['lob'], { x: gap > 2.4 ? (xs[0] + xs[1]) / 2 : xs[0], z: -5.4 }, 'リターンが浅い。前に入って打つ');
      if (late && c.y >= 0.6) return r('third-late', 'yellow', ['drive', 'drop'], ['lob'], { x: c.foes[fz[0] >= fz[1] ? 0 : 1].x, z: -Math.min(6.0, deepF + 0.8) }, '前に出てくる人の足元へ');
      return r('third-drop', c.y < 0.45 ? 'red' : 'yellow', ['drop'], ['drive', 'lob'].slice(0, c.y < 0.6 || c.z > 6.9 ? 2 : 1), { x: cross * 0.6, z: -1.5 }, '2人とも前にいる。キッチンへ落として前へ');
    }
    if (back) return r('back', 'yellow', deepF > 4.5 ? ['drive', 'deep'] : ['drop', 'drive'], ['lob'], { x: c.foes[fz[0] >= fz[1] ? 0 : 1].x, z: -5.6 }, '下がっている人の方へ深く');
    if (trans) {
      if (col === 'red') return r('trans-red', 'red', ['reset'], ['drive', 'speedup'], { x: cross * 0.4, z: -1.4 }, '足元の球は、力を抜いてキッチンへ');
      if (col === 'yellow') return r('trans-yellow', 'yellow', ['reset', deepF > 3.3 ? 'drive' : 'drop'], ['lob'], { x: 0, z: -1.6 }, 'まず落とす。前へ出てから攻める');
      return r('trans-green', 'green', ['drive'], ['lob', 'dink'], { x: gap > 2.6 ? (xs[0] + xs[1]) / 2 : c.foes[0].x, z: -4.6 }, '胸の高さ。足元か真ん中へ、打ったら前へ');
    }
    // ここからネット前
    if (c.vol && c.v > 10) return col === 'green' ? r('counter', 'green', ['counter'], ['lob', 'bigswing'], { x: (xs[0] + xs[1]) / 2, z: -4.2 }, '小さく、押し返すだけで足元へ')
      : r('block', col, ['reset'], ['drive', 'bigswing'], { x: 0, z: -1.5 }, '速くて低い球。当てるだけでキッチンへ');
    if (deepF > 3.8 && col !== 'red') return r('keepback', 'green', ['deep'], ['dink', 'lob'], { x: c.foes[fz[0] >= fz[1] ? 0 : 1].x, z: -Math.min(6.1, deepF + 0.7) }, '下がっている人を、前に出さない');
    if (col === 'red') return r('net-red', 'red', ['dink'], ['speedup', 'drive'], Math.abs(c.x) > 2.3 ? { x: cross, z: -1.1 } : { x: cross, z: -1.4 }, Math.abs(c.x) > 2.3 ? '外に出された。斜めへ高めに、戻る時間を' : 'ひざ下の球。斜めへディンク');
    if (col === 'yellow') {
      const open = gap > 2.8 || deepF > 2.95 || (c.foeMoving || 0) > 1.2; // 攻めてよい理由が1つあるか
      if (open && loose > 0.2 && !c.behind) return r('net-yellow-go', 'yellow', ['speedup', 'dink'], ['lob'], gap > 2.8 ? { x: (xs[0] + xs[1]) / 2, z: -4.6 } : { x: c.foes[0].x + 0.25, z: -4.0 }, '相手の形がくずれた時だけ速く');
      if (up && Math.max(...fz) < 2.55 && loose > 0.35 && c.y < 0.9) return r('net-yellow', 'yellow', ['dink', 'lob'], ['speedup'], { x: cross, z: -1.5 }, '待つ。相手が前のめりならロブも');
      return r('net-yellow', 'yellow', ['dink'], ['speedup'], { x: cross, z: -1.7 }, '待つ。斜め前の足元へディンク');
    }
    return r('net-green', 'green', ['speedup'], ['dink', 'lob'], gap > 2.6 ? { x: (xs[0] + xs[1]) / 2, z: -4.8 } : { x: c.foes[0].x + 0.25, z: -4.0 }, 'ネットより上。足元か真ん中へ打つ');
  }
  /* 打った後の採点: 選択(色どおりか)と出来(届く高さ)を分ける。上達の助言は「選択」を先に見る */
  const ALIAS = { drive: ['drive', 'deep'], speedup: ['speedup', 'drive', 'deep'], counter: ['counter', 'speedup'], deep: ['deep', 'drive'], lob: ['lob'] };
  function grade(l, kind, arr, inn) {
    const ks = ALIAS[kind] || [kind], choice = ks.includes(l.best[0]) ? 2 : l.best.some(k => ks.includes(k)) ? 1 : l.avoid.includes(kind) ? -1 : 0;
    const soft = ['drop', 'dink', 'reset'].includes(kind);
    return { choice, made: !inn ? -1 : soft ? (arr <= 0.75 ? 2 : arr <= 1.0 ? 1 : 0) : 1 };
  }

  /* シングルス: 相手の位置を見て選ぶ。f=相手 {x,z}(相手は z<0) */
  function lightS(c) {
    const f = c.foes[0], fz = -f.z, near = c.z <= 3.4, sx = Math.sign(c.x) || 1, open = Math.abs(f.x) < 0.4 ? -sx : -Math.sign(f.x), loose = c.margin === undefined ? 0.3 : c.margin;
    const col = c.y < 0.6 ? 'red' : c.y < 0.95 ? 'yellow' : 'green', r = (id, color, best, avoid, x, z, why) => ({ id, color, best, avoid, aim: { x, z }, why });
    if (c.shot === 2) return r('return', 'yellow', ['deep'], ['dink'], open * 1.2, -5.8, '深く返して、前へ出る時間をつくる');
    if (c.y > 1.45 && c.z < 5.2 && loose >= -0.05) return r('smash', 'green', ['smash'], ['dink', 'lob'], open * 2, -4.8, '浮いた球。相手のいない方へたたく');
    if (loose < -0.05) return r('late', 'red', ['lob', 'deep'], ['drive', 'speedup'], 0, -5.8, '体勢がくずれた。高く深く返して、戻る時間をつくる');
    if (fz < 3.6) { // 相手が前にいる
      if (col === 'red') return r('s-low', 'red', near ? ['dink', 'lob'] : ['drop', 'lob'], ['drive', 'speedup'], open * 1.8, -1.5, '低い球。足元へやさしく落とす');
      if (near) return col === 'green' ? r('s-net', 'green', ['speedup'], ['dink', 'lob'], open * 2.2, -4.5, '高い球。空いた側へ速く') : r('s-dink', 'yellow', ['dink', 'lob'], ['speedup'], open * 1.9, -1.5, 'まだ低い。落として、浮くのを待つ');
      return Math.abs(f.x) > 0.8 ? r('s-pass', 'green', ['drive', 'lob'], ['deep'], open * 2.5, -5, '相手が片側に寄った。空いた側を抜く') : r('s-lob', 'yellow', ['lob', 'drop', 'drive'], ['deep'], open * 1.4, -5.9, '相手は真ん中で前。頭の上を越すか、足元へ');
    }
    if (near) return col === 'red' ? r('s-short', 'yellow', ['dink'], ['lob', 'drive'], open * 2, -1.3, '相手はうしろ。短く落として走らせる') : r('s-away', 'green', ['speedup', 'dink'], ['lob'], open * 2.4, -4.8, '相手はうしろ。空いた側へ打つか、短く落とす');
    if (c.z < 5.2 && col === 'green') return r('s-mid', 'green', ['drive'], ['lob'], open * 2.3, -5.2, '胸の高さ。空いた側へ打って、前へ');
    return col === 'red' ? r('s-deep', 'red', ['deep'], ['drive', 'dink'], open * 1.2, -5.8, '低い球。深いスライスで立て直す') : r('s-rally', 'yellow', ['drive', 'deep'], ['lob'], open * 2.2, -5.6, '空いた側へ深く。相手を走らせる');
  }

  /* 4つのボタン(drive=ドライブ / dink=ドロップ / slice=スライス / lob=ロブ)を、場面でショット名に読みかえる。
     avoid の angle・line・bigswing は説明文用で、判定には使わない */
  function kindOf(input, c) {
    if (input === 'lob') return 'lob'; if (input === 'slice') return 'deep';
    if (input === 'dink') return c.z > 5.2 ? 'drop' : c.z > 3.1 || (c.vol && c.v > 10) ? 'reset' : 'dink';
    if (c.shot > 2 && c.y > 1.45 && c.z < 5.2) return 'smash';
    return c.z > 3.1 || c.shot === 2 ? 'drive' : c.vol && c.v > 10 ? 'counter' : 'speedup';
  }
  /* ショット名 → 押すボタン */
  const BTN = { smash: 'drive', drive: 'drive', speedup: 'drive', counter: 'drive', atp: 'drive', erne: 'drive', drop: 'dink', dink: 'dink', reset: 'dink', deep: 'slice', lob: 'lob' };

  /* ---- 3. AIの腕前。率は1打あたり。確率は推定値(合計の結果だけ levels.js で実データに合わせた) ---- */
  const LEVELS = {
    '3.0': { dig: 0.5, serveMiss: .08, retMiss: .10, retDeep: .30, third: { drop: .20, drive: .65, lob: .15 }, dropMiss: .25, dropFloat: .36, driveMiss: .17, dinkMiss: .07, dinkFloat: .16, resetMiss: .22, resetFloat: .38, atkMiss: .17, atkRed: .35, atkYellow: .20, atkGreen: .60, react: .40, spd: 3.2, split: .25, posErr: .70, lag: .50, gap: .10, rushBad: .50, leaveOut: .35, dir: [.35, .15, .50], sp: 10.5 },
    '3.5': { dig: 0.6, serveMiss: .06, retMiss: .08, retDeep: .45, third: { drop: .42, drive: .48, lob: .10 }, dropMiss: .20, dropFloat: .28, driveMiss: .15, dinkMiss: .05, dinkFloat: .11, resetMiss: .20, resetFloat: .28, atkMiss: .15, atkRed: .20, atkYellow: .16, atkGreen: .72, react: .33, spd: 3.5, split: .50, posErr: .45, lag: .30, gap: .05, rushBad: .30, leaveOut: .55, dir: [.50, .22, .28], sp: 12 },
    '4.0': { dig: 0.7, serveMiss: .04, retMiss: .05, retDeep: .60, third: { drop: .60, drive: .36, lob: .04 }, dropMiss: .16, dropFloat: .20, driveMiss: .13, dinkMiss: .038, dinkFloat: .07, resetMiss: .15, resetFloat: .19, atkMiss: .11, atkRed: .08, atkYellow: .22, atkGreen: .86, react: .28, spd: 3.8, split: .80, posErr: .25, lag: .15, gap: .02, rushBad: .12, leaveOut: .75, dir: [.58, .28, .14], sp: 13.5 },
    '4.5': { dig: 0.78, serveMiss: .03, retMiss: .035, retDeep: .75, third: { drop: .58, drive: .40, lob: .02 }, dropMiss: .13, dropFloat: .15, driveMiss: .11, dinkMiss: .03, dinkFloat: .05, resetMiss: .12, resetFloat: .14, atkMiss: .10, atkRed: .03, atkYellow: .30, atkGreen: .94, react: .24, spd: 4.1, split: .95, posErr: .15, lag: .08, gap: .005, rushBad: .05, leaveOut: .88, dir: [.52, .34, .14], sp: 15 }
  }; // dir = ディンクの行き先 [斜め, 真ん中, 正面]。3球目のミス率は、深いリターンの後 ×1.6 / 浅いと ×0.8 で使う

  const api = { C, netH, cover, pairX, middle, threat, advance, ideal, posScore, light, kindOf, BTN, grade, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MOFU = root.MOFU || {}).tactics = api;
})(typeof window !== 'undefined' ? window : globalThis);
