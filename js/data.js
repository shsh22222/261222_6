/* もふもふオープン: キャラクター・ステージ・パドル・セリフのデータ */
(function (root) {
  'use strict';

  /* 能力: speed=足の速さ, pow=打球の速さ, win=ためのたまりやすさ, gauge=ゲージのたまりやすさ */
  const CHARS = {
    ham: { name: 'ハムまる', kind: 'ハムスター', color: '#f2a65a', me: { speed: 5.1, pow: 1, win: 1, gauge: 1 }, special: 'cannon', spName: 'ほっぺキャノン', spDesc: 'ほっぺに球をためて、ポンッと撃つ。とにかく速い', trait: 'なんでもできる、ほっぺの勇者', bars: [3, 3, 3] },
    usa: { name: 'ぴょんこ', kind: 'うさぎ', color: '#ff9ec4', me: { speed: 6.2, pow: 0.94, win: 0.97, gauge: 1 }, special: 'curve', spName: 'みみみみカーブ', spDesc: '耳をブンッと回して、球を大きく曲げる', trait: 'コートをぴょんぴょん。足がとても速い', bars: [5, 2, 3] },
    pen: { name: 'ペンすけ', kind: 'ペンギン', color: '#4f7fd9', me: { speed: 4.7, pow: 1, win: 1.16, gauge: 1 }, special: 'ice', spName: 'つるつるアイス', spDesc: '落ちた場所から床が凍って、相手がすべる', trait: 'よちよちだけど、力をためるのが早い', bars: [2, 3, 5] },
    kero: { name: 'ケロっち', kind: 'かえる', color: '#69c25a', me: { speed: 5.5, pow: 0.98, win: 1, gauge: 1.2 }, special: 'stop', spName: 'ベロンストップ', spDesc: '長い舌で球を空中にピタッと止める', trait: '気分屋。ひっさつゲージがたまりやすい', bars: [4, 3, 3] },
    neko: { name: 'にゃんごろ', kind: 'ねこ', color: '#8b8fa8', me: { speed: 5.6, pow: 1.02, win: 1.02, gauge: 1.05 }, special: 'decoy', spName: 'ねこだまし', spDesc: 'にせものの球が4つ混ざる。どれが本物?', trait: '本気を出すのは気が向いたときだけ', bars: [4, 3, 3] },
    pan: { name: 'ぱんぱん', kind: 'パンダ', color: '#5b5f73', me: { speed: 4.7, pow: 1.16, win: 1.06, gauge: 1 }, special: 'tornado', spName: 'ごろごろトルネード', spDesc: 'でんぐり返しの勢いで、うずを起こす', trait: 'のんびり屋のパワータイプ', bars: [2, 5, 4] },
    shiba: { name: 'しばたろう', kind: 'しばいぬ', color: '#e08a3c', me: { speed: 5.7, pow: 1.12, win: 0.95, gauge: 1.05 }, special: 'fire', spName: 'わんわんファイア', spDesc: 'うれしすぎて、球が燃える', trait: '投げた球は、かならず取ってくる', bars: [4, 4, 2] },
    hiyo: { name: 'ひよこ大王', kind: 'ひよこ', color: '#ffd23e', me: { speed: 5, pow: 1.2, win: 1.1, gauge: 1.1 }, special: 'meteor', spName: 'ドスンメテオ', spDesc: '空の上まで打ち上げて、まっすぐ落とす', trait: '観客のひよこ全員のあこがれ', bars: [3, 5, 4] }
  };

  /* 相手の型(大会の作戦とヒント。ダブルスの相手・味方の性格にも使う) */
  const STYLE = {
    usa: { type: 'うしろの番人', axis: 'foot', D: 15, speed: 4.6,
      ai: { rush: 0.05, dink: 0.15, lob: 0.05, aggro: 0.35, counter: 0, wild: 0.05 },
      hint: 'うしろで待つタイプ。深く返して前へ出たら、短い球で走らせよう',
      lose: '打ち合いにつき合ったかも。短い球を混ぜて、前へ走らせよう',
      pair: '下がり気味。あなたが前に出て、決め役になろう' },
    pen: { type: 'ディンク職人', axis: 'dink', D: 30, speed: 4.8,
      ai: { react: 0.2, err: 0.035, pop: 0.08, def: 0.5, rush: 1, dink: 0.95, aggro: 0.6, lob: 0.03, sp: 11, counter: 0.75, wild: 0 },
      hint: 'ネット前のディンク職人。低い球は青の「落」で返し、浮くまで待とう',
      lose: '低い球の強打は、胸の高さに届いて反撃されます。青の「落」で返そう',
      pair: 'キッチンラインから動かない。真ん中をあけがち' },
    kero: { type: 'ロブ魔', axis: 'attack', D: 40, speed: 5,
      ai: { react: 0.2, err: 0.035, pop: 0.075, def: 0.5, rush: 0.95, dink: 0.6, lob: 0.6, aggro: 0.5, sp: 12.2, counter: 0.75, wild: 0 },
      hint: 'ロブが大好き。上がったら下がって追いつき、赤の「強」でたたこう',
      lose: 'ロブは高いうちにスマッシュ。甘いディンクを減らすと、上げられません',
      pair: '困るとすぐロブ。味方は下がる準備をする' },
    neko: { type: 'ネット前の早打ち', axis: 'guard', D: 55, speed: 5.3,
      ai: { react: 0.15, err: 0.025, pop: 0.06, def: 0.62, rush: 1, dink: 0.7, lob: 0.05, aggro: 0.95, sp: 13.4, counter: 0.9, wild: 0 },
      hint: '胸の高さへ返すと、ねこパンチが飛んでくる。足元へ沈めよう',
      lose: '速い球に速い球で返すと、相手の思うつぼ。青の「落」で沈めよう',
      pair: '浮いた球には必ず手を出す。たまに寝ている' },
    pan: { type: 'とにかく強打', axis: 'attack', D: 65, speed: 5,
      ai: { react: 0.14, err: 0.025, pop: 0.06, def: 0.66, rush: 0.75, dink: 0.05, lob: 0.02, aggro: 1, sp: 15.8, counter: 0.9, wild: 0.28 },
      hint: '何でも強打。長い球も多いので、「×」のゾーンが出たら打たずに見送ろう',
      lose: '打たなくていい球がありました。「×」のゾーンは、手を出さずに見送ろう',
      pair: '3球目も強打。味方は浮いた返球をねらう' },
    shiba: { type: 'ポーチ好き', axis: 'foot', D: 80, speed: 5.8,
      ai: { rush: 1, dink: 0.55, lob: 0.06, place: 0.8, counter: 0.7, wild: 0.05 },
      hint: 'どの球も取りにくる。走りだした逆へ打てば、間に合わない',
      lose: '同じ方向へ続けて打ったかも。しばたろうが走った逆をねらおう',
      pair: '真ん中は全部取りに行く。出たら味方が反対側をうめる' },
    hiyo: { type: '作戦を変える王', axis: 'third', D: 95, speed: 6,
      ai: { rush: 1, dink: 0.6, lob: 0.14, counter: 0.75, wild: 0.05 },
      phase: [[0, 'pen'], [5, 'pan'], [9, 'hiyo']], // 多いほうの得点がこの点に来たら、その相手の ai の dink/lob/aggro/wild/rush に切りかえる
      hint: '5点でディンクから強打へ変わる。相手が変えたら、こちらも変えよう',
      lose: '作戦が変わったのに、同じ打ち方だったかも。球の高さで選び直そう',
      pair: '何でもできる。大きいので真ん中は安心' },
    ham: { type: 'あなたの相棒', axis: 'third', D: 30, // 自分が別のキャラを使うときの相手・味方
      ai: { react: 0.25, err: 0.07, pop: 0.11, def: 0.35, rush: 0.8, dink: 0.6, lob: 0.08, aggro: 0.6, sp: 11, counter: 0.5, wild: 0.1 },
      hint: '何でもひととおり。3球目をやわらかく落として、前へ出よう',
      lose: '3球目が浮いたかも。ちょこんと落とせば、前へ出る時間ができます',
      pair: '平均的。あなたの動きに合わせて横へ動く' }
  };

  /* シングルスの大会。上から順に戦う */
  const LADDER = [
    { foe: 'usa', stage: 'meadow', target: 5, tempo: 0.84, prize: 60, speed: 4.6,
      ai: { react: 0.34, err: 0.11, pop: 0.16, aggro: 0.35, place: 0.2, def: 0.16, sp: 10.2, dink: 0.45, lob: 0.06, judge: 0.45, spDef: 0.6, gauge: 0.5, rush: 0.5 },
      intro: 'あたしの耳、レーダーなの。<br>キミの足音、もう聞こえてるよ?', win: 'あはは! 負けたのに楽しい!<br>いっしょに行こ!', lose: 'ぴょーん! あたしの勝ちっ' },
    { foe: 'pen', stage: 'ice', target: 5, tempo: 0.9, prize: 70, speed: 4.6,
      ai: { react: 0.28, err: 0.08, pop: 0.12, aggro: 0.45, place: 0.3, def: 0.28, sp: 11, dink: 0.7, lob: 0.08, judge: 0.55, spDef: 0.8, gauge: 0.8, rush: 0.7 },
      intro: 'ぼく、鳥だけど飛べないんだ。<br>でも球はよく飛ぶよ。', win: 'つるっ…。すべったんじゃなくて、<br>おじぎだよ。', lose: 'よちよちって言ったの、だれ?' },
    { foe: 'kero', stage: 'pond', target: 7, tempo: 0.97, prize: 90, speed: 5,
      ai: { react: 0.23, err: 0.058, pop: 0.092, aggro: 0.6, place: 0.45, def: 0.4, sp: 12.2, dink: 0.5, lob: 0.24, judge: 0.65, spDef: 1.1, gauge: 1, rush: 0.75 },
      intro: 'ケロ。今日は雨だから本気。<br>晴れの日は、ひるね。', win: 'ケロケロ…。くやしいから、<br>歌います。', lose: '合唱の練習に戻るケロ〜' },
    { foe: 'neko', stage: 'roof', target: 7, tempo: 1.03, prize: 110, speed: 5.3,
      ai: { react: 0.18, err: 0.042, pop: 0.07, aggro: 0.75, place: 0.6, def: 0.52, sp: 13.4, dink: 0.6, lob: 0.14, judge: 0.75, spDef: 1.5, gauge: 1.2, rush: 0.85 },
      intro: 'ボール…?<br>……(おしりをフリフリしている)', win: 'べつに。最初から<br>箱に入りたかっただけだし。', lose: 'ふぁ〜。もう寝ていい?' },
    { foe: 'pan', stage: 'bamboo', target: 7, tempo: 1.08, prize: 130, speed: 5.3,
      ai: { react: 0.14, err: 0.03, pop: 0.05, aggro: 0.88, place: 0.7, def: 0.63, sp: 14.6, dink: 0.55, lob: 0.12, judge: 0.85, spDef: 1.9, gauge: 1.35, rush: 0.9 },
      intro: 'ぼくね、白黒はっきり<br>つけるタイプなの。', win: '負けちゃった。<br>…もう一回ころがっていい?', lose: 'ごろん。勝っちゃった〜' },
    { foe: 'shiba', stage: 'festival', target: 9, tempo: 1.13, prize: 160, speed: 5.8,
      ai: { react: 0.1, err: 0.02, pop: 0.036, aggro: 0.95, place: 0.8, def: 0.72, sp: 15.6, dink: 0.5, lob: 0.12, judge: 0.9, spDef: 2.2, gauge: 1.5, rush: 0.92 },
      intro: 'ボール!? ボールだ!!<br>投げて!! はやく投げて!!!', win: 'たのしかった!! もう一回!!!<br>もう一回!!!!!', lose: '取ってきたよ!! ほめて!!!' },
    { foe: 'hiyo', stage: 'sky', target: 11, tempo: 1.18, prize: 300, speed: 6, big: 1.7,
      ai: { react: 0.07, err: 0.013, pop: 0.026, aggro: 1, place: 0.88, def: 0.8, sp: 16.6, dink: 0.5, lob: 0.14, judge: 0.95, spDef: 2.5, gauge: 1.7, rush: 0.95 },
      intro: 'ピヨ。<br><small>(通訳: よくぞここまで来た、小さき者よ)</small>', win: 'ピヨ…ピヨピヨ。<br><small>(通訳: 感動した。乗せてあげる)</small>', lose: 'ピヨ!<br><small>(通訳: また来てね)</small>' }
  ];

  /* 性格(STYLE)に、上に行くほど強くなる値を重ねる。place=左右への散らし speed=足 def=飛びつき */
  const RISE = { place: [0.45, 0.55, 0.6, 0.68, 0.74, 0.8, 0.86], speed: [4.9, 5.4, 5.7, 5.9, 5.8, 6.2, 6.2], def: [0.25, 0.55, 0.62, 0.68, 0.7, 0.72, 0.74], pop: [0.13, 0.06, 0.055, 0.045, 0.045, 0.036, 0.034], err: [0.09, 0.03, 0.028, 0.022, 0.024, 0.02, 0.018], tempo: [0.88, 0.94, 0.99, 1.03, 1.07, 1.1, 1.13] };
  LADDER.forEach((m, i) => { const s = STYLE[m.foe]; Object.assign(m.ai, s.ai); for (const k of ['place', 'def', 'pop', 'err']) m.ai[k] = RISE[k][i]; m.speed = RISE.speed[i]; m.tempo = RISE.tempo[i]; });

  /* ダブルスの大会。foe=ペアの1人目(ひっさつを使い、勝つと仲間になる) w=相方 lv=[相手, 味方]。hint と lose は、ダブルスの動き方を1つずつ */
  const CUP = [
    { foe: 'usa', w: 'kero', name: 'ジャンプコンビ', lv: ['3.0', '3.5'], target: 7, tempo: 0.86, err: 1.35, foeG: 0.6, prize: 70,
      hint: '打ったら、味方と横に並んで前へ。2人でキッチンの線まで出たペアが強い', lose: '1人だけ下がっていませんでしたか。足あとの所へ、味方と並んで動こう' },
    { foe: 'pen', w: 'pan', name: '白黒コンビ', lv: ['3.5', '3.5'], target: 7, tempo: 0.9, err: 1.25, foeG: 0.8, prize: 80,
      hint: '低い球は青の「落」で返し、浮くまで待つ。先に強打した方が苦しくなる', lose: '低い球の強打は、前にいる2人の打ちごろです。青の「落」でつなごう' },
    { foe: 'kero', w: 'pen', name: '水辺コンビ', lv: ['3.5', '3.5'], target: 7, tempo: 0.95, err: 1.0, foeG: 1, prize: 100,
      hint: 'ロブが上がったら、2人とも下がる。追いつけたら赤の「強」でスマッシュ', lose: 'ロブのあと、1人が前に残るとすき間ができます。下がるときも2人で' },
    { foe: 'neko', w: 'shiba', name: 'いぬねこコンビ', lv: ['4.0', '4.0'], target: 9, tempo: 0.97, err: 1.65, foeG: 1.1, prize: 120,
      hint: '胸の高さは早打ちの的。足元へ沈めて、浮いたら真ん中へ', lose: '相手が前にいるときの速い球は、すぐ返ってきます。足元へ沈めよう' },
    { foe: 'pan', w: 'neko', name: 'おひるねコンビ', lv: ['4.0', '4.0'], target: 9, tempo: 1.03, err: 0.95, foeG: 1.2, prize: 140,
      hint: '強打は長くなりがち。「×」のゾーンは打たずに見送ろう', lose: '打たなくていい球がありました。「×」のゾーンは、手を出さずに見送ろう' },
    { foe: 'shiba', w: 'usa', name: 'かけっこコンビ', lv: ['4.5', '4.5'], target: 9, tempo: 1.05, err: 1.25, foeG: 1.35, prize: 170,
      hint: '真ん中の球へ飛び出してくる。出てきたら、あいた外側をねらおう', lose: '真ん中へ集めすぎたかも。しばたろうが動いた逆をねらおう' },
    { foe: 'hiyo', w: 'pen', name: '鳥の王さまコンビ', lv: ['4.5', '4.5'], target: 11, tempo: 1.08, err: 1, foeG: 1.5, prize: 320,
      hint: 'すきが少ない2人。真ん中へ低く集めて、浮くまでがまんしよう', lose: 'ラリーはできています。攻めるのは、ネットより高い球だけにしてみよう' }
  ];
  CUP.forEach((m, i) => Object.assign(m, { stage: LADDER[i].stage, intro: LADDER[i].intro, win: LADDER[i].win, lose2: LADDER[i].lose }));

  /* 打ち分けの4つのボタン。c=色 k=一文字 n=名前 */
  const KEYS = { drive: { c: '#e0264b', k: '強', n: 'ドライブ' }, dink: { c: '#1d74dd', k: '落', n: 'ドロップ' }, slice: { c: '#0f8a52', k: '深', n: 'スライス' }, lob: { c: '#ffc21a', k: '高', n: 'ロブ', ink: '#3a2430' } };

  /* 試合の設定(画面とテストで同じものを使う) */
  const LV = { '3.0': { tempo: 0.86, err: 1.25, prize: 45 }, '3.5': { tempo: 0.92, err: 1.3, prize: 65 }, '4.0': { tempo: 0.98, err: 1.3, prize: 90 }, '4.5': { tempo: 1.03, err: 1.35, prize: 130 } };
  const NATURE = { ham: {}, usa: { rush: 0.35, atk: 0.85 }, pen: { atk: 0.75 }, kero: { lob: 0.45 }, neko: { atk: 1.25 }, pan: { drive: 0.45, atk: 1.6, wild: 0.4 }, shiba: { poach: 0.5, atk: 1.05 }, hiyo: { atk: 1.05, poach: 0.15 } }; // 性格を、ダブルスの頭脳の値に直したもの
  /* 味方のとくぎ(大会だけ)。v の値は duo.js が使う */
  const SKILL = {
    ham: { n: 'なんでも相棒', d: '少しずつ、なんでも手伝う', v: { run: 0.4, cheer: 3 } }, usa: { n: 'ロブはまかせて', d: '高い球は、走って取る', v: { run: 1.2, back: 1 } },
    pen: { n: 'おちつきディンク', d: '落とす球が、浮きにくい', v: { calm: 1 } }, kero: { n: 'おうえん合唱', d: '打つたび、あなたのゲージ増', v: { cheer: 7 } },
    neko: { n: 'ねこのひと刺し', d: '浮いた球を、よく決める', v: { finish: 0.35 } }, pan: { n: 'どすこいスマッシュ', d: '相手を後ろへ押しこむ', v: { heavy: 1, finish: 0.25 } },
    shiba: { n: '真ん中パトロール', d: '真ん中へ、よく飛び出す', v: { run: 0.6 } }, hiyo: { n: '王さまの一撃', d: '守って、自分で決める', v: { poach: 0.35, finish: 0.25 } }
  };
  /* 大会のメダル: 1つめ=勝つ 2つめ=お題 3つめ=2周目で勝つ。f は試合エンジンを見て判定する */
  const sm = s => s.pts.filter(p => !p.winner && p.last && !p.last.i && p.last.id === 'smash').length;
  const TASK = [['「ナイス判断」を5回', s => s.stats.chance >= 5], ['「ナイス判断」を10回', s => s.stats.chance >= 10], ['自分のスマッシュで2点', s => sm(s) >= 2], ['「うらをかいた!」を3回', s => s.stats.trick >= 3], ['アウトの球を2回見送る', s => s.pts.filter(p => p.left).length >= 2], ['「読まれた!」を1回まで', s => s.stats.readBy < 2], ['ひっさつを使わずに勝つ', s => !s.stats.special]];
  const MEDAL = (i, s, lap) => 1 | (TASK[i][1](s) ? 2 : 0) | (lap ? 4 : 0);
  /* 味方との絆。1勝で2、負けても1たまる。ハート1つごとに、はじめのゲージが10増える */
  const HEART = [2, 5, 9, 14, 20], heart = n => HEART.filter(k => (n || 0) >= k).length;
  const BOND = {
    ham: ['となり、あいてる?', 'ほっぺ、半分ずつね。', '迷ったら真ん中、まかせて。', '目が合ったら、もう走ってる。', '世界一のとなりは、ここだよ。'],
    usa: ['足音、おぼえたよ!', '後ろは見なくていいからね。', 'キミが前に出る音、好き。', '耳をすませば、もう分かる。', 'どこまでも、並んで走ろ!'],
    pen: ['…よろしく。', '真ん中、ぼくが見る。', 'すべったら、笑っていいよ。', '寒い日は、くっつこう。', 'きみとなら、飛べる気がする。'],
    kero: ['ケロ。悪くない。', '今日は、きみの歌。', '雨でも来てくれたケロ?', '晴れでも、起きてるケロ。', '合唱より、ふたりがいい。'],
    neko: ['…べつに。', '寝てたの、見てた?', '箱、半分あけとく。', '起きる理由が、できた。', 'となり、いていいよ。'],
    pan: ['ごろん。よろしくね。', '笹、食べる?', '強く打っても、怒らないね。', '白黒つけなくて、いい日もある。', 'いっしょに、ころがろう。'],
    shiba: ['投げて!! 取るから!!', 'となり!! うれしい!!', '呼んだ!? 呼んだよね!?', 'まってた!! ずっと!!', 'ずっと味方!!! ずっと!!!'],
    hiyo: ['ピヨ。(よきにはからえ)', 'ピヨ。(となりを許す)', 'ピ…。(王も、緊張する)', 'ピヨピヨ。(頼りにしている)', 'ピヨ!(そなたこそ王の友)']
  };
  /* 試合の中ごろ、相手ペアのかけ合い。[相手が負けているとき, 勝っているとき] = [話す子, セリフ] */
  const CHAT = [
    [['kero', 'ケロ…。ぴょんこ、跳びすぎ。'], ['usa', 'ケロっち、息ぴったり!']], [['pan', 'ペンすけ、白旗はまだだよ。'], ['pen', 'ぱんぱん、黒星はつけさせない。']],
    [['pen', 'ケロっち、歌えば落ちつくよ。'], ['kero', '今日のペンすけ、すべってないケロ。']], [['neko', '…ちょっとだけ、本気出す。'], ['shiba', 'にゃんごろが起きてる!! うれしい!!']],
    [['neko', 'ぱんぱん、お昼寝にはまだ早い。'], ['pan', '勝ったら、いっしょにお昼寝ね。']], [['usa', 'しばたろう、深呼吸! 深呼吸!'], ['shiba', 'ぴょんこ速い!! ぼくも速い!!']],
    [['pen', '王さま、ぼくが前に出ます。'], ['hiyo', 'ピヨ。(ペンすけ、よい働き)']]
  ];
  /* 味方と組んだときの、コンビの名前 */
  const duoName = (a, b) => { const m = CUP.find(q => (q.foe === a && q.w === b) || (q.foe === b && q.w === a)); return m ? m.name : null; };
  const duoOpts = (lv, o) => Object.assign({ tempo: LV[lv].tempo, foeErr: LV[lv].err, lv: [null, lv, lv, lv] }, o);
  /* 大会(ダブルス)の設定。side=本式のサイドアウト制 */
  function cupOpts(i, lap, help, side, o) {
    const m = CUP[i], up = lv => (lap ? { '3.0': '3.5', '3.5': '4.0', '4.0': '4.5', '4.5': '4.5' }[lv] : lv), [f, p] = m.lv.map(up);
    return Object.assign({ mode: 'duo', fun: true, loose: 0.8, rally: !side, target: side ? Math.min(m.target, 7) : m.target, tempo: m.tempo * (lap ? 1.05 : 1) * (1 - help * 0.025), foeErr: m.err * (lap ? 0.92 : 1) * (1 + help * 0.12), foeG: m.foeG * 0.7 * (1 - help * 0.12), lv: [null, f, p, f] }, o);
  }
  /* 大会の顔ぶれ。相方が自分や味方と重なったら、別の子が入る。pal=味方。null なら選べる子がいないので助っ人 */
  const pals = (i, me, chars) => chars.filter(k => k !== me && k !== CUP[i].foe);
  function cast(i, me, chars, pal) {
    const m = CUP[i], ok = pals(i, me, chars), mate = ok.includes(pal) ? pal : ok[0] || ['pen', 'usa', 'kero'].find(k => k !== me && k !== m.foe), w = [m.w, 'kero', 'pan', 'usa', 'neko', 'ham', 'pen', 'shiba'].find(k => ![me, mate, m.foe].includes(k));
    return { mate, foes: [m.foe, w], name: w === m.w ? m.name : `${CHARS[m.foe].name}と${CHARS[w].name}`, helper: !ok.length };
  }
  /* lap=何周目か help=負けが続いたときの手かげん(0〜4) */
  function soloOpts(i, lap, help, o) {
    const m = LADDER[i], ai = Object.assign({}, m.ai);
    if (lap) { ai.err *= 0.7; ai.pop *= 0.75; ai.def = Math.min(0.88, ai.def + 0.12); ai.react *= 0.75; ai.place = Math.min(1, ai.place + 0.15); ai.sp *= 1.06; }
    if (help) { ai.err += help * 0.02; ai.pop += help * 0.03; ai.def *= 1 - help * 0.09; ai.place *= 1 - help * 0.08; }
    return Object.assign({ mode: 'match', target: m.target, tempo: m.tempo * (lap ? 1.05 : 1) * (1 - help * 0.025), solo: { ai, speed: m.speed } }, o);
  }

  /* ステージの色。court=コート, kitchen=キッチン, out=コートの外, ground=遠くの地面, sky=[上,下] */
  const STAGES = {
    dojo: { name: 'もふもふ道場', court: '#3f78c0', kitchen: '#ffc9a8', out: '#cfd99a', ground: '#b98a56', sky: ['#ffd9b0', '#fff6e4'], light: '#fff2dc', amb: 1.2, sun: 1.55, stand: '#c98f56', stand2: '#a9713f', chick: '#ffe680' },
    meadow: { name: 'ぽかぽか原っぱ', court: '#3f8fe0', kitchen: '#ffb3c7', out: '#7fd069', ground: '#a4e07f', sky: ['#7fd4ff', '#e6fbff'], light: '#fff6e0', amb: 1.15, sun: 1.7, stand: '#ffffff', stand2: '#ffd46b', chick: '#ffe066' },
    ice: { name: 'こおりの海', court: '#5a6fe0', kitchen: '#a8f0ff', out: '#dff4ff', ground: '#bfe6fb', sky: ['#6fb6f2', '#f3fbff'], light: '#f2f8ff', amb: 1.25, sun: 1.5, stand: '#9fd8f5', stand2: '#ffffff', chick: '#ffe680' },
    pond: { name: 'あめあめ池', court: '#8a5bd1', kitchen: '#ffd98a', out: '#5fb8a4', ground: '#3f9d95', sky: ['#5c8fb0', '#b9dfe0'], light: '#eaf6ff', amb: 1.3, sun: 1.1, stand: '#8fd18a', stand2: '#5fae6b', chick: '#ffe680', fx: 'rain' },
    roof: { name: 'まんげつ屋根', court: '#2fa08f', kitchen: '#ff8f7a', out: '#4a4f8c', ground: '#343a72', sky: ['#1c1f52', '#5a4f9e'], light: '#f1f0ff', amb: 1.6, sun: 1.5, stand: '#6a5fb0', stand2: '#ffc857', chick: '#ffe680', night: true, fx: 'star' },
    bamboo: { name: 'さらさら竹林', court: '#e2694f', kitchen: '#fff0c2', out: '#8cc66a', ground: '#5f9f55', sky: ['#a6e3b5', '#f3ffe0'], light: '#fffbe0', amb: 1.15, sun: 1.6, stand: '#e8d39a', stand2: '#7a9f4a', chick: '#ffe066', fx: 'leaf' },
    festival: { name: '夕やけ夏まつり', court: '#c9405c', kitchen: '#ffd257', out: '#6b3f7f', ground: '#4d2f68', sky: ['#ff7a59', '#ffd28a'], light: '#ffe2c0', amb: 1.2, sun: 1.45, stand: '#ff9f5a', stand2: '#ffffff', chick: '#ffe680', fx: 'firework' },
    sky: { name: '雲の上のお城', court: '#4aa8e8', kitchen: '#ffe27a', out: '#fff3fa', ground: '#ffd9ec', sky: ['#8f9bff', '#ffd6ee'], light: '#fff4f8', amb: 1.25, sun: 1.5, stand: '#ffffff', stand2: '#ffb6d9', chick: '#ffe066', fx: 'spark' }
  };

  const PADDLES = [
    { id: 'std', name: 'ふつうのパドル', desc: 'くせのない優等生', price: 0, color: '#ff5d73', mod: {}, snd: 'pop' },
    { id: 'paw', name: 'にくきゅうパドル', desc: '当たると「ぷにっ」と鳴る。力が早くたまる', price: 120, color: '#ffb7c9', mod: { win: 1.1 }, snd: 'puni' },
    { id: 'flower', name: 'おはなパドル', desc: '打つと花びらが舞う。ゲージがたまりやすい', price: 180, color: '#ffffff', mod: { gauge: 1.25 }, snd: 'bell' },
    { id: 'fan', name: 'うちわ', desc: '軽くて、足まで速くなる', price: 220, color: '#5ec8f2', mod: { speed: 1.12 }, snd: 'fan' },
    { id: 'pan', name: 'フライパン', desc: '「カーン!」重いけれど威力は抜群', price: 300, color: '#4a4d5c', mod: { pow: 1.16, speed: 0.95 }, snd: 'pan' },
    { id: 'piano', name: 'けんばんパドル', desc: 'ラリーがそのまま曲になる', price: 380, color: '#ffffff', mod: { win: 1.05, gauge: 1.1 }, snd: 'piano' },
    { id: 'star', name: 'ほしのステッキ', desc: '全部ちょっとずつ強い、あこがれの一本', price: 700, color: '#ffd23e', mod: { win: 1.08, pow: 1.08, speed: 1.06, gauge: 1.15 }, snd: 'bell' }
  ];

  const AWARDS = [
    { id: 'first', name: 'はじめの一勝', desc: '試合に1回勝つ', star: 30 },
    { id: 'dive', name: 'おなかスライディング', desc: '飛びついて返したラリーで得点する', star: 30 },
    { id: 'smash50', name: 'ドッカーン', desc: 'スマッシュを通算50本打つ', star: 100 },
    { id: 'kitchen', name: 'ボレーは線の外で', desc: 'キッチンでボレーして反則になる', star: 10 },
    { id: 'r12', name: 'アツアツラリー', desc: 'ラリーを12回つなぐ', star: 40 },
    { id: 'r25', name: 'もうペア組みなよ', desc: 'ラリーを25回つなぐ', star: 120 },
    { id: 'c5', name: 'ノリノリ', desc: 'フルパワーを5回連続で決める', star: 50 },
    { id: 'c12', name: 'メトロノーム', desc: 'フルパワーを12回連続で決める', star: 150 },
    { id: 'zero', name: 'おとなげない', desc: '1点も取られずに勝つ', star: 100 },
    { id: 'come', name: 'ねばりのほっぺ', desc: '相手のマッチポイントから逆転勝ち', star: 120 },
    { id: 'sp', name: 'ひっさつ!', desc: 'ひっさつショットで得点する', star: 30 },
    { id: 'e50', name: 'むげんの入口', desc: 'むげんラリーで50点', star: 60 },
    { id: 'e150', name: 'むげんの住人', desc: 'むげんラリーで150点', star: 200 },
    { id: 'golden', name: 'ゴールデンピックル', desc: 'ダブルスの11点の試合を11-0で勝つ', star: 200 },
    { id: 'leave10', name: '手を出さない勇気', desc: 'アウトの球を通算10回見送る', star: 80 },
    { id: 'clean10', name: '線の番人', desc: 'ダブルス10試合、続けてキッチン違反なし', star: 100 },
    { id: 'ref', name: 'カメ審判の後継ぎ', desc: 'ルール判定の30問をすべて身につける', star: 300 },
    { id: 'dojo', name: '道場の名札', desc: '練習15種すべてでレベル1に合格', star: 150 },
    { id: 'king', name: 'もふもふチャンピオン', desc: 'ひよこ大王に勝つ', star: 300 },
    { id: 'all', name: 'みんなともだち', desc: '2周目のひよこ大王にも勝つ', star: 500 }
  ];

  /* 実況インコ「ピーちゃん」のセリフ */
  const TALK = {
    start: ['実況はインコのピーちゃんです! ピーちゃん、かしこい!', 'もふもふオープン、開幕! 会場のもふもふ度は120%!', '選手入場! どっちもかわいい! 判定できません!'],
    serve: ['いざ、サーブ!', 'しっぽに力が入ります!', 'ひよこたちが息をのんだ! ピ…!'],
    perfect: ['いい音ーっ! ポコンいただきました!', 'フルパワー! 毛並みまでツヤツヤだ!', '吸いつくようなパドルさばき!'],
    smash: ['決まったーっ! スマーッシュ!', 'ドッカーン! ひよこが3羽ころがった!', 'これは取れない! かわいい顔してえげつない!'],
    dive: ['飛びついたーっ! おなかで滑った!', '取った! 毛が3本抜けた!', 'あきらめない! しっぽまで伸ばした!'],
    knock: ['押された! すごい重さです!', '相手がずるずる下がった! チャンス!'],
    kitchenMe: ['キッチン違反! 入るのは自由、ボレーは線の外で!', 'キッチンでボレーは反則です。カメ審判、見てました!'],
    twobounce: ['弾む前に打ちました! サーブとリターンは、1回弾んでからです!', 'ツーバウンド違反! 球より先に、気持ちが前へ出ました!'],
    kitchen: ['相手がキッチン違反! 勢いあまりました!'],
    net: ['ネット! おしい! しっぽ1本ぶん!', 'ネットにもふっと吸いこまれた!'],
    out: ['アウトー! 元気がよすぎた!', 'アウト! 球は旅に出ました!'],
    winner: ['抜けたーっ! お見事!', 'ナイスコース! そこには誰もいない!', '置いてきた! 見事に置いてきた!'],
    lost: ['ああっ、届かない! でも走る姿がかわいい!', '取られた! 切りかえていこう!', '惜しい! 耳は反応していた!'],
    r8: ['ラリーが続くーっ!', 'もう息ぴったりです! 敵同士です!'],
    r12d: ['12回目! もう誰も止まらない!', '4匹とも、しっぽまで集中しています!', 'アツアツラリー! 会場が息をのんだ!'],
    r12: ['アツアツラリー! 取った方のゲージが満タンになります!', '12回目! もう誰も止まらない!'],
    r20: ['まだ続く! ピーちゃん、のどカラカラ!', 'もうおともだちでは!?'],
    special: ['出たーっ! ひっさつショット!'],
    lob: ['高ーい! 雲にさわった!', 'ふわ〜っと上げた! 太陽がまぶしい!'],
    dink: ['ディンク! いちばん取りにくい所に置いた!', 'そ〜っとキッチンへ! ドロボウの足どり!'],
    match: ['マッチポイント! ひよこ、全員立ちあがった!'],
    deuce: ['追いつきました! 2点差がつくまで続きます!', '同点! 心臓まで、もふもふです!'],
    bowl: ['すっぽり! ど真ん中!']
  };

  const api = { CHAT, TASK, MEDAL, HEART, heart, BOND, duoName, SKILL, CUP, cupOpts, cast, pals, KEYS, LV, NATURE, duoOpts, soloOpts, STYLE, CHARS, LADDER, STAGES, PADDLES, AWARDS, TALK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MOFU = root.MOFU || {}).data = api;
})(typeof window !== 'undefined' ? window : globalThis);
