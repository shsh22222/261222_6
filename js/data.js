/* もふもふオープン: キャラクター・ステージ・パドル・セリフのデータ */
(function (root) {
  'use strict';

  /* 能力: speed=足の速さ, pow=打球の速さ, win=タイミング判定の広さ, gauge=ゲージのたまりやすさ */
  const CHARS = {
    ham: { name: 'ハムまる', kind: 'ハムスター', color: '#f2a65a', me: { speed: 5.1, pow: 1, win: 1, gauge: 1 }, special: 'cannon', spName: 'ほっぺキャノン', spDesc: 'ほっぺに球をためて、ポンッと撃つ。とにかく速い', trait: 'なんでもできる、ほっぺの勇者', bars: [3, 3, 3] },
    usa: { name: 'ぴょんこ', kind: 'うさぎ', color: '#ff9ec4', me: { speed: 6.2, pow: 0.94, win: 0.97, gauge: 1 }, special: 'curve', spName: 'みみみみカーブ', spDesc: '耳をブンッと回して、球を大きく曲げる', trait: 'コートをぴょんぴょん。足がとても速い', bars: [5, 2, 3] },
    pen: { name: 'ペンすけ', kind: 'ペンギン', color: '#4f7fd9', me: { speed: 4.7, pow: 1, win: 1.16, gauge: 1 }, special: 'ice', spName: 'つるつるアイス', spDesc: '落ちた場所から床が凍って、あいてがすべる', trait: 'よちよちだけど、タイミングが合わせやすい', bars: [2, 3, 5] },
    kero: { name: 'ケロっち', kind: 'かえる', color: '#69c25a', me: { speed: 5.5, pow: 0.98, win: 1, gauge: 1.2 }, special: 'stop', spName: 'ベロンストップ', spDesc: '長い舌で球を空中にピタッと止める', trait: '気分屋。ひっさつゲージがたまりやすい', bars: [4, 3, 3] },
    neko: { name: 'にゃんごろ', kind: 'ねこ', color: '#8b8fa8', me: { speed: 5.6, pow: 1.02, win: 1.02, gauge: 1.05 }, special: 'decoy', spName: 'ねこだまし', spDesc: 'にせものの球が4つ混ざる。どれが本物?', trait: '本気を出すのは気が向いたときだけ', bars: [4, 3, 3] },
    pan: { name: 'ぱんぱん', kind: 'パンダ', color: '#5b5f73', me: { speed: 4.7, pow: 1.16, win: 1.06, gauge: 1 }, special: 'tornado', spName: 'ごろごろトルネード', spDesc: 'でんぐり返しの勢いで、うずを起こす', trait: 'のんびり屋のパワータイプ', bars: [2, 5, 4] },
    shiba: { name: 'しばたろう', kind: 'しばいぬ', color: '#e08a3c', me: { speed: 5.7, pow: 1.12, win: 0.95, gauge: 1.05 }, special: 'fire', spName: 'わんわんファイア', spDesc: 'うれしすぎて、球が燃える', trait: '投げた球は、かならず取ってくる', bars: [4, 4, 2] },
    hiyo: { name: 'ひよこ大王', kind: 'ひよこ', color: '#ffd23e', me: { speed: 5, pow: 1.2, win: 1.1, gauge: 1.1 }, special: 'meteor', spName: 'ドスンメテオ', spDesc: '空の上まで打ち上げて、まっすぐ落とす', trait: '観客のひよこ全員のあこがれ', bars: [3, 5, 4] }
  };

  /* 大会。上から順に戦う */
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

  /* ステージの色。court=コート, kitchen=キッチン, out=コートの外, ground=遠くの地面, sky=[上,下] */
  const STAGES = {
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
    { id: 'paw', name: 'にくきゅうパドル', desc: '当たると「ぷにっ」と鳴る。判定が広い', price: 120, color: '#ffb7c9', mod: { win: 1.1 }, snd: 'puni' },
    { id: 'flower', name: 'おはなパドル', desc: '打つと花びらが舞う。ゲージがたまりやすい', price: 180, color: '#ffffff', mod: { gauge: 1.25 }, snd: 'bell' },
    { id: 'fan', name: 'うちわ', desc: '軽くて、足まで速くなる', price: 220, color: '#5ec8f2', mod: { speed: 1.12 }, snd: 'fan' },
    { id: 'pan', name: 'フライパン', desc: '「カーン!」重いけど威力はばつぐん', price: 300, color: '#4a4d5c', mod: { pow: 1.16, speed: 0.95 }, snd: 'pan' },
    { id: 'piano', name: 'けんばんパドル', desc: 'ラリーがそのまま曲になる', price: 380, color: '#ffffff', mod: { win: 1.05, gauge: 1.1 }, snd: 'piano' },
    { id: 'star', name: 'ほしのステッキ', desc: '全部ちょっとずつ強い、あこがれの一本', price: 700, color: '#ffd23e', mod: { win: 1.08, pow: 1.08, speed: 1.06, gauge: 1.15 }, snd: 'bell' }
  ];

  const AWARDS = [
    { id: 'first', name: 'はじめの一勝', desc: '試合に1回勝つ', star: 30 },
    { id: 'face', name: 'ごめんねっ', desc: '顔面ヒットで得点する', star: 30 },
    { id: 'face10', name: 'ほんとにごめんね', desc: '顔面ヒットを通算10回', star: 100 },
    { id: 'kitchen', name: 'ここは入っちゃダメ', desc: 'キッチン違反をしてしまう', star: 10 },
    { id: 'r12', name: 'アツアツのふたり', desc: 'ラリーを12回つなぐ', star: 40 },
    { id: 'r25', name: 'もう結婚しなよ', desc: 'ラリーを25回つなぐ', star: 120 },
    { id: 'c5', name: 'ノリノリ', desc: 'ジャストを5回連続で決める', star: 50 },
    { id: 'c12', name: 'メトロノーム', desc: 'ジャストを12回連続で決める', star: 150 },
    { id: 'zero', name: 'おとなげない', desc: '1点も取られずに勝つ', star: 100 },
    { id: 'come', name: 'ねばりのほっぺ', desc: 'あいてのマッチポイントから逆転勝ち', star: 120 },
    { id: 'sp', name: 'ひっさつ!', desc: 'ひっさつショットで得点する', star: 30 },
    { id: 'e50', name: 'むげんの入口', desc: 'むげんラリーで50点', star: 60 },
    { id: 'e150', name: 'むげんの住人', desc: 'むげんラリーで150点', star: 200 },
    { id: 'king', name: 'もふもふチャンピオン', desc: 'ひよこ大王に勝つ', star: 300 },
    { id: 'all', name: 'みんなともだち', desc: '2周目のひよこ大王にも勝つ', star: 500 }
  ];

  /* 実況インコ「ピーちゃん」のセリフ */
  const TALK = {
    start: ['実況はわたくし、インコのピーちゃんです! ピーちゃん、かしこい!', 'さあ始まりました、もふもふオープン! 会場のもふもふ度は120%!', '選手入場! どっちもかわいい! 判定できません!'],
    serve: ['いざ、サーブ!', 'しっぽに力が入ります!', 'ひよこたちが息をのんだ! ピ…!'],
    perfect: ['いい音ーっ! ポコンいただきました!', 'ジャスト! 毛並みまでツヤツヤだ!', '吸いつくような肉球さばき!'],
    smash: ['決まったーっ! スマーッシュ!', 'ドッカーン! ひよこが3羽ころがった!', 'これは取れない! かわいい顔してえげつない!'],
    face: ['顔面ーっ! 顔面です! でもルール上は得点です!', 'もふっ! いい音がしました! 顔から!', 'ほっぺで受けた! ピックルボールでは失点です!'],
    faceMe: ['あーっと、顔で行った! 気持ちは伝わった!', 'ナイス顔面! でも失点です!'],
    kitchenMe: ['キッチン違反! ピンクの場所では、バウンドを待ちましょう!', 'キッチンでノーバウンドはダメ! 審判のカメさんは見ています!'],
    kitchen: ['おっと、あいてがキッチン違反! うっかりさん!'],
    net: ['ネット! おしい! しっぽ1本ぶん!', 'ネットにもふっと吸いこまれた!'],
    out: ['アウトー! 元気がよすぎた!', 'アウト! 球は旅に出ました!'],
    winner: ['抜けたーっ! お見事!', 'ナイスコース! そこには誰もいない!', '置いてきた! 見事に置いてきた!'],
    lost: ['ああっ、届かない! でも走る姿がかわいい!', '取られた! 切りかえていこう!', '惜しい! 耳は反応していた!'],
    r8: ['ラリーが続くーっ!', 'もう息ぴったりです! 敵同士です!'],
    r12: ['アツアツラリー! 次の得点は2点だーっ!'],
    r20: ['まだ続く! ピーちゃん、のどカラカラ!', 'もうおともだちでは!?'],
    whiff: ['空振り! いい風が来ました!', 'ブンッ! すずしい!'],
    special: ['出たーっ! ひっさつショット!'],
    lob: ['高ーい! 雲にさわった!', 'ふわ〜っと上げた! 太陽がまぶしい!'],
    dink: ['ちょこん! いやらしい! かわいくて、いやらしい!', 'そ〜っとキッチンへ! ドロボウの足どり!'],
    match: ['マッチポイント! ひよこ、全員立ちあがった!'],
    deuce: ['追いついた! デュースです! 心臓に毛が生えてる!'],
    bowl: ['すっぽり! ど真ん中!']
  };

  const api = { CHARS, LADDER, STAGES, PADDLES, AWARDS, TALK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MOFU = root.MOFU || {}).data = api;
})(typeof window !== 'undefined' ? window : globalThis);
