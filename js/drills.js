/* もふもふオープン: 道場の練習。ショット8種は本物の試合エンジンに1球ずつ出し、動き方5種は場面を見て判断する。
   s=左右(±1) lv=1〜3 r=乱数。座標は x=右 z=手前。r(a,b) は a〜b の乱数 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, T = node ? require('./tactics.js') : root.MOFU.tactics;
  const LINE = T.C.LINE, NET2 = [[-1.05, -LINE], [1.05, -LINE]], K = 2.13;
  const pickW = (a, u) => { let s = 0; for (const x of a) { s += x.w; if (u < s) return x; } return a[a.length - 1]; };
  const best = (r, n) => r.light && (n ? r.light.best[0] === r.id : r.light.best.includes(r.id)) && r.inn;
  /* make → Duo.drill に渡す配置と球。ok(r, lv, manual) → 合格か。ng(r) → うまくいかなかった理由(1つだけ) */
  const SHOTS = [
    { id: 'thirddrop', name: '3球目ドロップ', sub: '落として、前に出る時間を作る', sk: 'third', point: '球の山のてっぺんは、ネットより手前',
      how: 'タップで、キッチンへふわっと', up: ['相手の胸より低く届けば成功', 'もっと低く。ネットの高さより下へ', '速いリターンを低く落とす'],
      make: (lv, s, r) => ({ me: [s * 1.3, 6.95], mate: [-s * 1.7, 6.95], foes: NET2, shot: 3, from: [-s * 1.2, 0.8, -6.9], to: [s * r(0.3, 2.2), r(5.0, 5.9)], T: [1.45, 1.3, 1.15][lv - 1], margin: 0.2 }),
      ok: (r, lv) => r.inn && r.arr <= [1.0, 0.85, 0.75][lv - 1] && r.id === 'drop' },
    { id: 'thirdread', name: '3球目、どっち?', sub: '落とすか、打つかを見分ける', sk: 'third', point: '打つ前に、相手2人の足を見る',
      how: '2人とも前ならタップ、浅い球や遅れた人がいればフリック', up: ['どちらかに当てはまれば成功', 'いちばんよい方を選ぶ', 'ドロップは低さも見る'],
      make: (lv, s, r) => { const m = pickW([{ w: 0.4, foes: NET2, z: [5.3, 5.9], T: 1.35, note: '相手が2人とも前。深い球' }, { w: 0.3, foes: NET2, z: [3.0, 3.5], T: 1.35, note: 'リターンが浅い' }, { w: 0.3, foes: [[-1.05, -LINE], [1.2, -4.9]], z: [4.8, 5.3], T: 1.15, note: '相手の1人が遅れている' }], r(0, 1));
        return { me: [s * 1.3, 6.95], mate: [-s * 1.7, 6.95], foes: m.foes, shot: 3, from: [-s * 1.2, 0.8, -6.9], to: [s * r(0.5, 2), r(m.z[0], m.z[1])], T: m.T, margin: 0.2, note: m.note }; },
      ok: (r, lv) => best(r, lv > 1) && (lv < 3 || r.id !== 'drop' || r.arr <= 0.85) },
    { id: 'return', name: '深いリターンで前へ', sub: '返したら、すぐキッチンの手前まで', sk: 'third', point: '相手が打つ瞬間、もう止まっている',
      how: '下フリックで、ゆっくり深く', up: ['4.6mより奥へ', '5.2mより奥へ', '深く返して、線の前で止まる'],
      make: (lv, s, r) => ({ me: [s * 1.7, 7.3], mate: [-s * 1.2, LINE], foes: [[-1.7, -6.95], [1.3, -6.95]], shot: 2, from: [-s * 1.3, 0.8, -6.6], to: [s * r(0.7, 2.4), r(4.9, 5.7)], T: [1.3, 1.2, 1.1][lv - 1], margin: 0.25 }),
      ok: (r, lv, man) => r.inn && -r.land.z >= [4.6, 5.2, 5.2][lv - 1] && (!man || lv < 2 || r.me.z <= [9, 3.8, 3.1][lv - 1]) },
    { id: 'crossdink', name: '斜めのディンク', sub: 'ネットの低い真ん中を通して対角へ', sk: 'soft', point: '球が来る前に1歩動き、体の前で打つ',
      how: '画面の反対側をタップすると、斜めへ', up: ['キッチンに入れば成功', '斜めへ、ネットより低く', '浮いた球が混ざる。それは打つ'],
      make: (lv, s, r) => { const up = lv === 3 && r(0, 1) < 0.25; return { me: [s * 1.3, LINE], mate: [-s * 0.95, LINE], foes: NET2, shot: 7, from: [-s * 1.4, 0.45, -1.9], to: up ? [s * r(0.8, 1.8), r(3.4, 4.2)] : [s * r(0.8, [1.6, 2.1, 2.5][lv - 1]), r(1.0, 1.7)], T: up ? 1.25 : [1.0, 0.92, 0.86][lv - 1], margin: up ? 0.7 : 0.12 }; },
      ok: (r, lv) => r.inn && (lv === 3 && r.light && r.light.color === 'green' ? r.id === 'speedup' || r.id === 'smash' : r.id === 'dink' && -r.land.z <= K + 0.12 && (lv < 2 || (r.arr <= 0.85 && r.land.x * r.x < 0))) },
    { id: 'reset', name: '足元のリセット', sub: '速い球の勢いを消して立て直す', sk: 'soft', point: '振らずに、当てるだけ',
      how: 'タップ。強く返さない', up: ['ゆるめの球を、キッチンへ', '低く落とす', '速い球を低く落とす'],
      make: (lv, s, r) => ({ me: [s * 1.3, 4.6], mate: [-s * 1.3, 4.6], foes: NET2, shot: 5, from: [-s * 1.0, 1.15, -2.3], to: [s * 1.3 + r(-0.5, 0.5), r(4.7, 5.3)], v: [9, 11, 13][lv - 1], margin: 0.05 }),
      ok: (r, lv) => r.inn && ['reset', 'dink', 'drop'].includes(r.id) && r.arr <= [1.05, 0.9, 0.8][lv - 1] },
    { id: 'signal', name: '待つ球、打つ球', sub: '打点の高さで、攻めどきを見分ける', sk: 'attack', point: '打点はネットより上? 下?',
      how: 'ネットより低ければタップ、胸より上ならフリック', up: ['輪の色と文字つき', '輪の色だけ', '輪は白だけ'],
      make: (lv, s, r) => { const m = pickW([{ w: 0.4, z: [1.0, 1.4], T: 0.88, g: 0.1 }, { w: 0.25, z: [1.8, 2.1], T: 0.92, g: 0.12 }, { w: 0.35, z: [3.6, 4.4], T: 1.3, g: 0.75 }], r(0, 1)); return { me: [s * 1.1, LINE], mate: [-s * 1.1, LINE], foes: NET2, shot: 9, from: [-s * 1.2, 0.45, -1.9], to: [s * r(0.5, 1.7), r(m.z[0], m.z[1])], T: m.T, margin: m.g }; },
      ok: (r, lv) => best(r, lv > 1) },
    { id: 'counter', name: 'ブロックと見送り', sub: '速い球を止める。長い球には手を出さない', sk: 'eye', point: 'パドルは胸の前に。胸より高い速い球は疑う',
      how: '低い球はタップで止め、胸の高さは上フリックで小さく。長い球は見送る', up: ['返れば成功。長い球は見送る', '浮かせずに返す', '高い球は押し返し、低い球は落とす'],
      make: (lv, s, r) => { const u = r(0, 1), out = u < 0.35, mid = u > 0.75; return { me: [s * 1.1, LINE], mate: [-s * 1.1, LINE], foes: NET2, shot: 10, from: [-s * 1.05, out ? 1.05 : 0.95, -2.2], to: [mid ? s * r(0.1, 0.4) : s * 1.1 + r(-0.4, 0.4), out ? r(8.2, 9.4) : r(4.6, 5.6)], v: [10, 11.5, 13][lv - 1], margin: out ? 0.35 : 0.08 }; },
      ok: (r, lv) => (r.out ? r.left : r.inn && (lv < 2 || r.arr <= 1.05 || (r.id === 'counter' && r.light.color === 'green'))) },
    { id: 'lob', name: 'ロブを追う・たたく', sub: '浅いロブは打ち、深いロブは立て直す', sk: 'attack', point: '後ろ向きに走らず、体を回して下がる',
      how: '高いうちに打てるなら上フリック。間に合わなければ、はずませてタップ', up: ['返れば成功', '浅い球だけスマッシュ', '深い球は低く落とす'],
      make: (lv, s, r) => { const deep = r(0, 1) < 0.45; return { me: [s * 1.1, LINE], mate: [-s * 1.1, LINE], foes: NET2, shot: 8, from: [-s * 1.2, 0.45, -2.0], to: [s * r(0.4, 1.8), deep ? r(5.4, 6.1) : r(3.6, 4.4)], T: deep ? 1.75 : 1.5, margin: 0.7, lob: true }; },
      ok: (r, lv) => r.inn && (lv < 2 || (r.light && r.light.id === 'smash' ? r.id === 'smash' : r.id !== 'smash' && (lv < 3 || r.arr <= 1.05))) }
  ];
  /* 1球の結果につける一言 */
  function shotWord(d, r, ok, man) {
    if (ok) return r.left ? '見送って正解。アウトです' : r.q === 3 ? 'ジャスト。その形です' : '合格です。その調子';
    if (r.reason === 'kitchen') return '線の内側でボレーしました。1回はずませましょう'; if (r.reason === 'twobounce') return '3球目までは、はずんでから打ちます';
    if (!r.hit) return r.out ? 'アウトの球でした。見送れば正解です' : '届く球でした。輪が重なる少し前に打ちましょう';
    if (r.out) return 'アウトになる球でした。手を出さなければ1点です';
    if (r.why === 'early') return '少し早く打っています。輪が重なるまで待ちましょう'; if (r.why === 'late') return '少し遅れました。相手が打ったら、すぐ構えましょう';
    if (r.light && r.light.avoid.includes(r.id)) return r.light.color === 'red' ? '低い球です。強く打たず、タップで落としましょう' : r.light.color === 'green' ? '打てる高さでした。上フリックで攻めましょう' : `ここは別の球を。${r.light.why}`;
    if (d.sk === 'third' && d.id !== 'return' && r.id !== 'drop' && r.light && r.light.best[0] === 'drop') return '相手は2人とも前。キッチンへ落としましょう';
    if (!r.inn) return '選び方はよいです。打点をもう少しそろえましょう';
    if (d.id === 'return') return -r.land.z < 5 ? 'もう少し奥へ。下フリックなら深く入ります' : man ? '深さは合格。打ったらすぐ前へ出ましょう' : 'もう少し奥へ';
    if (r.arr > 0.85) return '高く届きました。相手に打たれる高さです'; return d.how;
  }

  /* 動き方。場面は dojo.js が作る */
  const MOVES = [
    { id: 'stand', name: 'どこに立つ?', sub: '味方・相手・球を見て、立つ場所をタップ', sk: 'foot', n: 6, how: 'コートの中の、立ちたい場所をタップ', point: '2人は「ひも」でつながっているつもりで動く' },
    { id: 'split', name: '打つ瞬間に、ぴたっ', sub: '前へ進み、相手が打つ瞬間に止まる', sk: 'foot', n: 8, how: '押している間は前へ。離すと止まる(スプリットステップ)', point: '線に着く前でも、相手が打つ時は止まる' },
    { id: 'go', name: '進む? 止まる?', sub: '自分の球の沈み方で決める', sk: 'foot', n: 8, how: '沈んだら押して前へ。浮いたら、押さずに待つ', point: '打って終わりにせず、球の高さを見てから足を出す' },
    { id: 'eye', name: '打つ? 見送る?', sub: 'アウトの球に手を出さない', sk: 'eye', n: 8, how: '球が止まったら「打つ」「見送る」を選ぶ', point: '胸より高い速い球は、たいていアウト' },
    { id: 'call', name: 'マイ! ユア!', sub: '真ん中の球を、先に声で決める', sk: 'foot', n: 8, how: '真ん中に来たら「マイ」か「ユア」', point: 'ゆるい球はフォアが真ん中の人、速い球は打った相手の斜め向かい' }
  ];
  /* 「どこに立つ?」の場面。答えは tactics.ideal から出す */
  function standScene(k, s, r) {
    const LN = LINE, P = [
      () => ({ q: 'あなたの味方がサーブ。あなたは?', c: { phase: 'serve', sv: { x: s } }, me: s < 0 ? 'right' : 'left', foes: [[-s * 1.6, -7.2], [s * 1.2, -LN]], ball: [s * 1.3, 0.8, 6.7] }),
      () => ({ q: '味方がリターンを打つところ。あなたは?', c: { phase: 'receive', sv: { x: s } }, me: s < 0 ? 'right' : 'left', foes: [[-s * 1.3, -7], [s * 1.6, -7]], ball: [-s * 1.3, 0.8, -6.6] }),
      () => ({ q: '低く沈むドロップが打てた。どこまで進む?', c: { phase: 'ours', cx: -s * 1.2, cz: -2.2, arr: 0.6, t: 1.4, left: { x: -1.4, z: 5.2 }, right: { x: 1.4, z: 5.2 } }, me: s < 0 ? 'left' : 'right', foes: NET2, ball: [-s * 0.6, 0.35, -1.6], note: '球は低い' }),
      () => ({ q: '返球が高く浮いた。相手が打ってくる。どこで守る?', c: { phase: 'ours', cx: -s * 1.2, cz: -2.3, arr: 1.4, t: 0.8, left: { x: -1.4, z: 5.4 }, right: { x: 1.4, z: 5.4 } }, me: s < 0 ? 'left' : 'right', foes: NET2, ball: [-s * 1.1, 1.6, -2.0], note: '球は高い' }),
      () => ({ q: '相手が右はしから打ってくる。2人でどう寄る?'.replace('右', s > 0 ? '右' : '左'), c: { phase: 'ours', cx: s * 2.5, cz: -2.3, arr: 0.6, t: 1, left: { x: -1.1, z: LN }, right: { x: 1.1, z: LN } }, me: s < 0 ? 'right' : 'left', foes: [[s * 2.4, -LN], [s * 0.3, -LN]], ball: [s * 2.4, 0.5, -1.9] }),
      () => ({ q: '味方がサイドラインの外まで出された。あなたは?', c: { phase: 'theirs', hitX: -s * 3.0, hitZ: 2.0, hitter: s < 0 ? 'right' : 'left', shot: 8 }, me: s < 0 ? 'left' : 'right', foes: NET2, ball: [-s * 3.1, 0.5, 1.6] }),
      () => ({ q: '味方がロブを追って下がった。あなたは?', c: { phase: 'theirs', hitX: -s * 1.6, hitZ: 6.4, hitter: s < 0 ? 'right' : 'left', lob: true, shot: 9 }, me: s < 0 ? 'left' : 'right', foes: NET2, ball: [-s * 1.6, 1.2, 6.0] }),
      () => ({ q: '味方がネット前で打つ。あなたの立つ場所は?', c: { phase: 'theirs', hitX: -s * 1.2, hitZ: LN, hitter: s < 0 ? 'right' : 'left', shot: 8 }, me: s < 0 ? 'left' : 'right', foes: NET2, ball: [-s * 1.2, 0.5, 1.9] })
    ][k % 8](), id = T.ideal(P.c), o = P.me === 'left' ? 'right' : 'left';
    return Object.assign(P, { spot: id[P.me], mate: id[o], why: id.why });
  }
  const STAND_N = 8;
  /* 真ん中の球はだれの球か(約束の一例)。m={bx, v, x:自分のx, hx:打った相手のx} 2人とも右利き */
  function owner(m) { if (Math.abs(m.bx) > 0.6) return m.bx * m.x > 0 ? 'me' : 'mate'; if (m.v >= 9) return m.x * m.hx < 0 ? 'me' : 'mate'; return m.x < 0 ? 'me' : 'mate'; }

  /* コートで意識すること(1枚だけ)。技能ごと */
  const CARDS = {
    rule: ['ボレーのあと、つま先が線に触れていないか見る', 'スコアは「自分・相手・サーバー番号」の順で、言い終えてから打つ'],
    third: ['3球目は強さより、相手のキッチンに落ちるかで決める', 'リターンは深くゆっくり。打ったら、すぐ前へ'],
    soft: ['ひざより低い球は、やさしく返して次を待つ', '足元に来た速い球は、振らずに当てるだけ'],
    attack: ['ネットより高い球だけを打つ。ねらうのは足元か真ん中', '浅いロブは、高いうちに足元か真ん中へ'],
    eye: ['胸より高い速い球は、手を出さずに見送る', '味方の球が長いと思ったら、落ちる前に「アウト」と声をかける'],
    foot: ['相手が打つ瞬間に、両足で止まる', '味方が横へ動いたら、自分も同じ側へ半歩寄る', '試合の前に「真ん中はどっち?」と決めておく']
  };
  const api = { SHOTS, MOVES, shotWord, standScene, STAND_N, owner, CARDS };
  if (node) module.exports = api; else root.MOFU.drills = api;
})(typeof window !== 'undefined' ? window : globalThis);
