/* もふもふオープン: コーチ。1点ごとの理由・試合後の講評・段位・復習の時期。描画もDOMも使わない。
   判断(何を選んだか)と、出来(ため・飛びつき)を分けて見る。数字はどれもゲーム内の目安。 */
(function (root) {
  'use strict';
  const SOFT = ['drop', 'dink', 'reset'], pct = (k, n) => (n ? Math.round((k / n) * 100) : 0);

  /* ---- 1点ごとの理由(ダブルス)。上から見て最初に当てはまったものを出す。直前と同じものは飛ばす ----
     M=自分の最後の打球 F=相手の最後の打球 Z=ラリー最後の打球 f=相手が最後に打った瞬間の自分の足 */
  const REASONS = [
    ['L-two', c => !c.win && c.e.reason === 'twobounce', 'サーブとリターンは、1回弾んでから。弾む所の後ろで待ちましょう'],
    ['L-nvz', c => !c.win && c.e.reason === 'kitchen', 'つま先が線の内側でした。1回はずませれば、中でも打てます'],
    ['L-out', c => !c.win && c.M && c.M.out && c.M.vol && c.near, '見送ればアウトの球でした。肩より高い速い球は疑いましょう'],
    ['L-serve', c => !c.win && c.Z && c.Z.id === 'serve' && !c.Z.side, 'サーブはキッチンの線に触れてもアウトです。深めをねらいましょう'],
    ['L-low', c => !c.win && c.M && c.near && c.M.input === 'drive' && c.M.light.color === 'red', '低い球を強く打つと、相手の打ちごろに届きます。青の「落」で沈めましょう'],
    ['L-third', c => !c.win && c.M && c.M.n === 3 && c.hurt && c.M.id !== 'lob', '3球目が高く届きました。キッチンに落とせると、前へ出られます'],
    ['L-ret', c => !c.win && c.M && c.M.n === 2 && c.M.land && Math.abs(c.M.land.z) < 4.2, 'リターンが浅めでした。ゆっくり深く返すと、前に出る時間ができます'],
    ['L-lob', c => !c.win && c.M && c.M.id === 'lob' && c.F && c.F.id === 'smash', 'ロブが浅くて打たれました。もっと奥へ、高く上げましょう'],
    ['L-miss', c => !c.win && c.M && c.M === c.Z && c.M.grade && c.M.grade.choice > 0, '選んだ球は合っています。ためが足りませんでした。もっと早く構えましょう'],
    ['L-float', c => !c.win && c.M && c.hurt && SOFT.includes(c.M.id), '選び方は正解です。ためが足りずに浮きました。先に着いて、早く構えましょう'],
    ['L-gap', c => !c.win && c.e.mid, '真ん中を抜かれました。球の斜め向かいの人が取る、と決めておきましょう'],
    ['L-run', c => !c.win && c.manual && c.f && c.f.v > 1.2, '走りながら受けました。相手が打つ瞬間は、一度止まりましょう'],
    ['L-pair', c => !c.win && c.manual && c.f && c.f.n > 3 && c.f.dz > 1.8, '味方と前後にずれました。前へ出るのも下がるのも、2人いっしょです'],
    ['L-back', c => !c.win && c.manual && c.f && c.f.n === 2 && c.returned && c.f.z > 3.6, 'リターンのあと、後ろに残りました。打ったらすぐ前へ出ましょう'],
    ['W-leave', c => c.win && c.e.reason === 'out' && c.e.left, 'よく見送りました。打たないのも腕前です'],
    ['W-setup', c => c.win && c.M && c.near && ['smash', 'speedup', 'counter'].includes(c.M.id) && c.prev && SOFT.includes(c.prev.id), '低い球で浮かせて、高い球を打つ。お手本どおりの1点です'],
    ['W-third', c => c.win && c.mine.some(r => r.n === 3 && r.inn && r.arr <= 0.8 && SOFT.includes(r.id)), '3球目が低く届きました。だから前へ出られたのです'],
    ['W-high', c => c.win && c.M && c.near && c.M.light.color === 'green' && c.M.grade.choice === 2, '高い球を見のがしませんでした。待ったかいがありました'],
    ['W-reset', c => c.win && c.mine.some(r => r.id === 'reset' && r.inn && r.arr <= 0.85), '攻められても、やわらかく落として立て直せました'],
    ['W-long', c => c.win && c.e.rally >= 9 && (c.e.reason === 'net' || c.e.reason === 'out'), '先にミスしたのは相手です。つなぐのも立派な作戦です']
  ];
  function explain(e, foot, lastId, manual) {
    const L = e.shots || [], mine = L.filter(r => !r.i && r.id !== 'serve'), M = mine[mine.length - 1], F = L.filter(r => r.side).pop(), Z = L[L.length - 1];
    const c = { e, L, mine, M, F, Z, prev: mine[mine.length - 2], win: e.winner === 0, manual, f: foot[foot.length - 1], returned: mine.some(r => r.n === 2) };
    c.near = !!M && Z.n - M.n <= 2; // その点に直接つながった打球か
    c.hurt = c.near && M.arr > 1 && F && ['smash', 'speedup', 'counter', 'drive'].includes(F.id) && F.n === M.n + 1;
    const hit = REASONS.filter(r => { try { return r[1](c); } catch (x) { return false; } }), r = hit.find(q => q[0] !== lastId);
    return r ? { id: r[0], text: r[2] } : null;
  }

  /* ---- 1点ごとの理由(シングルス)。考え方は同じ ---- */
  const SOLO = [
    ['S-two', c => !c.win && c.e.reason === 'twobounce', 'サーブとリターンは、1回弾んでから。弾む所の後ろで待ちましょう'],
    ['S-nvz', c => !c.win && c.e.reason === 'kitchen', 'つま先が線の内側でした。1回はずませれば、中でも打てます'],
    ['S-out', c => !c.win && c.M && c.M.out && c.M.vol && c.near, '見送ればアウトの球でした。「×」のゾーンは、打たずに待ちましょう'],
    ['S-low', c => !c.win && c.M && c.near && c.M.input === 'drive' && c.M.light.color === 'red', '低い球を強く打つと、相手の打ちごろに届きます。青の「落」で沈めましょう'],
    ['S-lob', c => !c.win && c.M && c.M.id === 'lob' && c.F && c.F.id === 'smash', 'ロブが浅くて打たれました。早く構えると、奥まで届きます'],
    ['S-dive', c => !c.win && c.M && c.near && c.M.why === 'stretched', '飛びついた球は浮きます。打ったらすぐ、足あとの所へ戻りましょう'],
    ['S-weak', c => !c.win && c.M && c.near && c.M.c < 0.25, 'ためる前に打っています。先に着いて、早めにボタンを押しましょう'],
    ['S-far', c => !c.win && c.e.reason === 'winner' && c.f && Math.hypot(c.f.x - c.f.gx, c.f.z - c.f.gz) > 1.8, '空いた所を抜かれました。打ったら、足あとの所へ戻るのが先です'],
    ['S-run', c => !c.win && c.e.reason === 'winner' && c.f && c.f.v > 2.2, '走っている逆を打たれました。相手が打つ瞬間は、一度止まりましょう'],
    ['S-back', c => !c.win && c.F && c.F.id === 'dink' && c.e.reason === 'winner', '前へ落とされました。相手が低い姿勢なら、半歩前で待ちましょう'],
    ['V-leave', c => c.win && c.e.reason === 'out' && c.e.left, 'よく見送りました。打たないのも腕前です'],
    ['V-smash', c => c.win && c.Z && c.Z.id === 'smash', '浮いた球に、前へ出て追いつきました。その一歩が決め手です'],
    ['V-front', c => c.win && c.Z && !c.Z.side && SOFT.includes(c.Z.id) && c.e.reason === 'winner', '後ろの相手の前へ、ぽとり。いい打ち分けです'],
    ['V-open', c => c.win && c.Z && !c.Z.side && c.e.reason === 'winner' && c.Z.land && c.Z.pos && Math.abs(c.Z.land.x - c.Z.pos[1][0]) > 1.6, '相手のいない方へ打てました。位置を見てから打つと決まります'],
    ['V-force', c => c.win && c.prev && c.prev.c >= 0.85 && c.e.rally >= 5, '強い球で押して、次で決めました。攻めの形ができています']
  ];
  function solo(e, lastId, foot) {
    const L = e.shots || [], mine = L.filter(r => !r.i && r.id !== 'serve'), M = mine[mine.length - 1], F = L.filter(r => r.side).pop(), Z = L[L.length - 1], c = { e, L, mine, M, F, Z, prev: mine[mine.length - 2], win: e.winner === 0, f: foot && foot[foot.length - 1] };
    c.near = !!M && Z.n - M.n <= 1; const r = SOLO.filter(q => { try { return q[1](c); } catch (x) { return false; } }).find(q => q[0] !== lastId); return r ? { id: r[0], text: r[2] } : null;
  }

  /* ---- 試合後の講評。指標ごとの数え方は CALC、しきい値と文は METRICS ---- */
  const METRICS = [
    { id: 'red', name: '低い球をつないだ率', unit: '%', dir: 1, good: 88, bad: 70, n: 6, w: 10, drill: 'signal',
      calc: 'light().color が red の打球のうち、avoid 以外を選んだ割合',
      goodText: ['ひざ下の球をちゃんと我慢できています。失点がへる、いちばんの近道です。', '低い球は待つ、高い球を打つ。この使い分けができていました。'],
      badText: ['ひざより低い球を{x}回、強く打っています。低い球はディンクで待ちましょう。', '下から打つ速い球は、相手の胸に届きます。低い球は斜めへゆっくり。', '攻めた球の高さを見直しましょう。ネットより下なら、つなぐ番です。'] },
    { id: 'green', name: '高い球を打てた率', unit: '%', dir: 1, good: 75, bad: 50, n: 4, w: 6, drill: 'signal',
      calc: 'light().color が green の打球のうち、best[0] を選んだ割合',
      goodText: ['浮いた球を逃さず打てています。足元と真ん中へ打てばさらに決まります。', '高い球への反応が早い。決めどころがわかっています。'],
      badText: ['胸より高い球を{x}回、やさしく返しています。そこは足元へ打つ番です。', 'チャンスの球を見送りました。胸の高さに来たら、真ん中へ打ちましょう。'] },
    { id: 'pop', name: '浮かせた率', unit: '%', dir: -1, good: 12, bad: 28, n: 8, w: 9, drill: 'crossdink',
      calc: 'ディンク・ドロップ・リセットのうち、届く高さ arr > 1.0m の割合',
      goodText: ['やわらかい球が低く届いています。相手は攻めるきっかけがありません。', 'ディンクが浮いたのは{x}回だけ。安定しています。'],
      badText: ['ディンクが胸の高さまで浮いています。ネットの少し上を通しましょう。', '浮いた球から{y}点とられました。強さより、低く届くことを優先に。', '遠くへ落とすと浮きます。ネット寄りの、斜め前をねらいましょう。'] },
    { id: 'third', name: '3球目がきいた率', unit: '%', dir: 1, good: 55, bad: 35, n: 5, w: 9, drill: 'thirddrop',
      calc: '自分が打った3球目のうち、コートに入り arr <= 0.75m、または相手の返球が浮いた/ミスした割合',
      goodText: ['3球目で相手に攻めさせていません。前へ出る時間をつくれています。', '3球目の半分以上が合格です。次はドライブとの使い分けを。'],
      badText: ['3球目が浮いて打ちこまれています。ネットを越えてすぐ、キッチンの中へ落とす練習を。', '3球目のミスが{x}回。ネットの上に余裕をもって、山なりで大丈夫です。'] },
    { id: 'thirdpick', name: '3球目の選び方', unit: '%', dir: 1, good: 75, bad: 50, n: 5, w: 5, drill: 'thirdread',
      calc: '3球目で light().best に入る球を選んだ割合',
      goodText: ['3球目の判断が的確です。浅ければドライブ、深ければドロップですね。', '相手の位置を見て3球目を選べています。'],
      badText: ['相手が2人とも前なら、3球目はドロップが基本。遅れていれば足元へ。', '浅いリターンをドロップで返しています。前に入ってドライブも選べます。'] },
    { id: 'retdeep', name: '深いリターンの率', unit: '%', dir: 1, good: 60, bad: 35, n: 5, w: 7, drill: 'return',
      calc: '自分のリターンのうち、着地 |z| >= 5.2m(ベースラインから1.5m以内)の割合',
      goodText: ['リターンが深い。相手は後ろから3球目を打つしかありません。', '深いリターンで、前へ出る時間を自分でつくれています。'],
      badText: ['リターンが浅く、相手に前から打たれています。真ん中の奥をねらって。', 'リターンは速さより深さ。ゆっくり深くで、自分が前に出られます。'] },
    { id: 'retrun', name: 'リターン後に前へ着いた率', unit: '%', dir: 1, good: 75, bad: 50, n: 5, w: 8, drill: 'return',
      calc: '自分がリターンした後、相手が3球目を打つ瞬間に z <= 3.0m の割合',
      goodText: ['リターンの後、すぐ前に着いています。リターン側の得を生かせています。', '打ったら前へ、が身についています。'],
      badText: ['リターンの後、後ろに残っています。打ったらすぐキッチンの線まで。', '3球目を打たれた時、まだ途中でした。もっとゆっくり深く返すと間に合います。'] },
    { id: 'follow', name: 'いい3球目で前へ出た率', unit: '%', dir: 1, good: 70, bad: 40, n: 4, w: 7, drill: 'thirddrop',
      calc: '味方か自分の3・5球目が緑(arr <= 0.75)の後、相手が次に打つ瞬間に z が 1.2m 以上前へ動いた割合',
      goodText: ['いいドロップの後、迷わず前へ出ています。', '低く落ちたのを見てから前へ。判断が良いです。'],
      badText: ['いい3球目なのに後ろに残っています。低く落ちたら、2人で前へ。', 'ドロップは前へ出るための球です。打って終わりにせず、2歩出ましょう。'] },
    { id: 'split', name: '止まって構えた率', unit: '%', dir: 1, good: 70, bad: 45, n: 12, w: 8, drill: 'reset',
      calc: '相手が打つ瞬間の自分の速さが 0.8m/s 以下の割合',
      goodText: ['相手が打つ瞬間、足が止まっています。どちらへも動けるいい構えです。', 'スプリットステップの時機が合っています。'],
      badText: ['走りながら打たれています。線に着く前でも、相手が打つ時は止まって。', '前へ急ぎすぎです。相手のパドルが動いたら、その場で両足をそろえて。'] },
    { id: 'reset', name: '足元の球をつないだ率', unit: '%', dir: 1, good: 65, bad: 40, n: 3, w: 6, drill: 'reset',
      calc: 'light().id が trans-red / block の打球のうち、入って arr <= 0.85m の割合',
      goodText: ['攻められても、キッチンに落として立て直せています。', '速い球を当てるだけで返せています。守りが強いです。'],
      badText: ['足元の球を打ち返してミスしています。力を抜いて、キッチンへ落とす。', 'コートの途中でつかまっています。まず1球落として、それから前へ。'] },
    { id: 'pair', name: '味方とならんだ率', unit: '%', dir: 1, good: 80, bad: 60, n: 12, w: 7, drill: 'lob',
      calc: '相手が打つ瞬間、味方との前後の差が 1.5m 以下の割合(サーブ・リターン・3球目の瞬間は除く)',
      goodText: ['味方と横にならんで動けています。間を抜かれにくい形です。', '前に出るのも下がるのも、2人いっしょでした。'],
      badText: ['1人が前、1人が後ろの形が多いです。斜めのすき間をねらわれます。', '味方が下がったら、自分も下がる。ひもでつながっているつもりで。'] },
    { id: 'middle', name: '真ん中でとられた数', unit: '回', dir: -1, good: 1, bad: 3, n: 0, w: 8, drill: 'counter',
      calc: '2人の間(どちらからも 0.7m 以上内側)を抜けた失点と、2人とも動かなかった失点の合計',
      goodText: ['真ん中を抜かれていません。担当がはっきりしています。', '真ん中の球への声かけがきいています。'],
      badText: ['真ん中で{x}点とられました。球から遠い、斜め向かいの人が取ります。', '線ぎわを守りすぎです。相手の球の方へ、2人で半歩ずつ寄りましょう。'] },
    { id: 'dinkdir', name: 'ディンクの行き先', unit: '%', dir: 1, good: 70, bad: 45, n: 6, w: 4, drill: 'crossdink',
      calc: 'ディンクのうち、着地が斜め(打点と x の符号が逆で |x| >= 0.8)か真ん中(|x| < 0.8)の割合',
      goodText: ['ディンクは斜めと真ん中が中心。安全で、相手も動かせています。', '距離の長い斜めを使えています。ミスが少ないはずです。'],
      badText: ['正面へのディンクが多めです。距離の長い斜めなら、浮きにくくなります。', '同じ人にばかり返しています。斜めと真ん中をまぜましょう。'] },
    { id: 'leave', name: 'アウトを打った数', unit: '回', dir: -1, good: 1, bad: 3, n: 0, w: 5, drill: 'counter',
      calc: 'そのまま弾めばアウトだった球(predict の land が inCourt 外)をノーバウンドで打った数',
      goodText: ['アウトの球を見きわめています。肩より高い速い球は見送りですね。', '打たない判断で、点をかせぎました。'],
      badText: ['アウトになる球を{x}回打っています。肩より高い速い球は、よけましょう。', '強い球ほど見送る練習を。ネット前で肩より上を通る速い球は、たいていアウトです。'] }
  ];

  const FOOTWORK = ['retrun', 'follow', 'split', 'pair']; // 自分で動く操作のときだけ数える
  const rate = (a, ok) => ({ n: a.length, k: a.filter(ok).length, bad: a.filter(x => !ok(x)) });
  const CALC = {
    red: s => rate(s.me.filter(r => r.light.color === 'red'), r => r.grade.choice !== -1),
    green: s => rate(s.me.filter(r => r.light.color === 'green'), r => r.grade.choice === 2),
    pop: s => rate(s.me.filter(r => SOFT.includes(r.id)), r => !(r.inn && r.arr <= 1)),
    third: s => rate(s.me.filter(r => r.n === 3), r => r.inn && r.arr <= 0.85),
    thirdpick: s => rate(s.me.filter(r => r.n === 3), r => r.grade.choice >= 1),
    retdeep: s => rate(s.me.filter(r => r.n === 2), r => r.inn && Math.abs(r.land.z) >= 4.5),
    retrun: s => rate(s.foot.filter(f => f.n === 2 && f.mine), f => f.z <= 3),
    follow: s => rate(s.foot.filter(f => f.n >= 3 && f.th === 'green' && f.from > 3.4), f => f.from - f.z >= 1 || f.z < 2.9),
    split: s => rate(s.foot.filter(f => f.n >= 3), f => f.still),
    reset: s => rate(s.me.filter(r => r.light.id === 'trans-red' || r.light.id === 'block'), r => r.inn && r.arr <= 0.85),
    pair: s => rate(s.foot.filter(f => f.n > 3), f => f.dz <= 1.5),
    middle: s => ({ n: s.pts.length, k: s.pts.filter(e => e.winner && e.mid).length, bad: [] }),
    dinkdir: s => rate(s.me.filter(r => r.id === 'dink' && r.inn), r => Math.abs(r.land.x) < 0.8 || r.land.x * r.x < 0),
    leave: s => ({ n: s.me.length, k: s.me.filter(r => r.out && r.vol).length, bad: [] })
  };
  /* sim=終わった Duo。prev=前の試合の {id: 値} */
  function report(sim, prev, manual) {
    const s = { me: sim.log.filter(r => !r.i && r.id !== 'serve' && r.light), foot: sim.foot, pts: sim.pts }, rows = [], now = {};
    const lost = new Set(); sim.pts.filter(e => e.winner).forEach(e => (e.shots || []).slice(-5).forEach(r => lost.add(r)));
    for (const m of METRICS) {
      if (!manual && FOOTWORK.includes(m.id)) continue; const c = CALC[m.id](s); if (c.n < Math.max(1, m.n)) continue;
      const v = m.unit === '%' ? pct(c.k, c.n) : c.k, good = m.dir > 0 ? v >= m.good : v <= m.good, bad = m.dir > 0 ? v <= m.bad : v >= m.bad; now[m.id] = v;
      const cost = m.unit === '%' ? c.bad.filter(r => lost.has(r)).length : v, up = prev && prev[m.id] !== undefined ? (v - prev[m.id]) * m.dir : 0;
      rows.push({ m, v, n: c.n, miss: m.unit === '%' ? (m.id === 'pop' ? c.k : c.n - c.k) : v, good, bad, cost, up, far: ((m.good - v) * m.dir) / Math.abs(m.good - m.bad) });
    }
    if (s.me.length < 6 || !rows.length) return { few: true, rows, now };
    const say = (r, key) => { const t = r.m[key + 'Text'], ok = t.filter(x => !x.includes('{y}') && (r.miss > 0 || !x.includes('{x}'))); return ok[(sim.pts.length + r.n) % ok.length].replace('{x}', r.miss); };
    const G = rows.filter(r => r.good).sort((a, b) => b.up - a.up || b.m.w - a.m.w)[0] || rows.slice().sort((a, b) => a.far - b.far)[0];
    const rest = rows.filter(r => r !== G), B = rest.filter(r => r.bad).sort((a, b) => b.cost - a.cost || b.m.w - a.m.w)[0] || rest.filter(r => !r.good).sort((a, b) => b.far - a.far)[0];
    return { rows, now, good: G && { r: G, text: G.good ? say(G, 'good') : `「${G.m.name}」が、いちばんいい数字でした。その調子です` }, fix: B && { r: B, text: say(B, 'bad'), drill: B.m.drill } };
  }

  const RANKS = ['まだこれから', 'みならい', '初段', '二段', '三段', '名人'];
  function observe(m, ok, o) {
    m = m || { a: 0, b: 0, g: 0, n: 0, gap: 0, f: 0 }; const D = 0.96, w = o.w;
    m.a = m.a * D + (ok ? w : 0); m.b = m.b * D + (ok ? 0 : w); m.g = m.g * D + o.g * w; m.n = m.n * D + w;
    if (ok && w > 0) { m.gap = Math.max(m.gap, o.gap || 0); if (o.match) m.f++; }
    return m;
  }
  /* inMatch: 試合に出てくる技能(height, third, return, eye, kitchen, lob)か。ルールだけの技能は false */
  function rank(m, inMatch) {
    if (!m || m.n < 5) return 0;
    const p = m.a / (m.a + m.b), n = m.n, g = m.g / m.n, z = 1.28;          // 片側90%
    const low = (p + z * z / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n); // ウィルソン下限
    const s = Math.max(0, (low - g) / (1 - g));                              // まぐれ当たりを引く
    let r = s >= 0.72 ? 5 : s >= 0.58 ? 4 : s >= 0.42 ? 3 : s >= 0.22 ? 2 : 1;
    if (m.gap < 1 || (inMatch && m.f < 5)) r = Math.min(r, 2);               // 二段: 別の日にも正解 + 試合で5回
    if (m.gap < 5) r = Math.min(r, 3); if (m.gap < 12) r = Math.min(r, 4);   // 三段: 5日あけて正解 / 名人: 12日あけて正解
    return r;
  }
  /* ヒントの減らし方。h = {lv:2 ゾーンの色とボタンの光 / 1 ゾーンの色だけ / 0 しるしだけ, run:連続正解, bad:連続誤答} */
  const HINT_W = [1, 0.5, 0]; // 観測の重み。答えを見せた場面(lv2)は段位に数えない
  function fade(h, ok) {
    h = h || { lv: 2, run: 0, bad: 0 };
    if (ok) { h.bad = 0; if (++h.run >= 3 && h.lv > 0) { h.lv--; h.run = 0; } } else { h.run = 0; if (++h.bad >= 2 && h.lv < 2) { h.lv++; h.bad = 0; } }
    return h;
  }

  /* ---- 復習。q[id] = [箱0〜6, 次に出す日, 前に見た日, 見た回数, 間違えた回数] ---- */
  const GAP = [1, 1, 2, 5, 12, 28, 35]; // 上限35日 = 1年後に残したいときの最適間隔(5〜10%)に合わせた
  const today = t => { const d = new Date((t || Date.now()) - 4 * 36e5); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); }; // 午前4時で日付が変わる
  function review(s, ok, day, hinted) {
    if (!s) return ok ? [hinted ? 1 : 2, day + (hinted ? 1 : 2), day, 1, 0] : [0, day, day, 1, 1]; // 初めてで正解なら2日後
    const [box, due, seen, n, bad] = s, sameDay = seen === day;
    if (!ok) return [sameDay ? box : Math.max(0, box - 2), day, day, n + 1, bad + 1];  // 今日のうちに、3問あけてもう一度
    if (sameDay || hinted) return [box, Math.max(due, day + 1), day, n + 1, bad];      // 同じ日の正解では箱は上がらない。あした確かめる
    const nb = day >= due ? Math.min(6, box + 1) : box;                                // 期日より前の正解では上がらない
    return [nb, day + GAP[nb], day, n + 1, bad];
  }
  const over = (s, day) => (day - s[1] + 1) / GAP[s[0]];
  /* bank=[{id,sk}]、n=問題数、weak=いちばん段位の低い技能。期日の来た問題 → 新しい問題の順。同じ技能は続けない */
  function pick(bank, q, day, n, weak) {
    const due = bank.filter(b => q[b.id] && q[b.id][1] <= day).sort((x, y) => over(q[y.id], day) - over(q[x.id], day));
    const fresh = bank.filter(b => !q[b.id]).sort((x, y) => (x.sk === weak ? 0 : 1) - (y.sk === weak ? 0 : 1));
    const out = due.slice(0, n - (fresh.length ? 1 : 0)); while (out.length < n && fresh.length) out.push(fresh.shift());
    for (let i = 1; i < out.length; i++) if (out[i].sk === out[i - 1].sk) { const j = out.findIndex((o, k) => k > i && o.sk !== out[i - 1].sk); if (j > 0) [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }

  /* 段位の項目。inMatch=試合の中でも数えるもの */
  const SKILLS = { rule: ['ルール', false], third: ['3球目', true], soft: ['低い球をつなぐ', true], attack: ['高い球を打つ', true], eye: ['見送り', true], foot: ['立ち位置', false] };
  /* ダブルスの1打を、段位の「判断の正誤」に読みかえる。どちらとも言えない場面は null */
  function judge(r) {
    if (r.i || !r.light || r.id === 'serve') return null; if (r.out && r.vol) return ['eye', false]; if (r.margin < 0) return null;
    if (r.n === 3 && r.light.id === 'third-drop') return ['third', r.grade.choice > 0];
    if (r.light.color === 'red') return ['soft', r.grade.choice > 0]; if (r.light.color === 'green') return ['attack', r.grade.choice > 0]; return null;
  }
  const api = { REASONS, SOLO, explain, solo, METRICS, report, SKILLS, judge, RANKS, observe, rank, HINT_W, fade, GAP, today, review, pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MOFU = root.MOFU || {}).coach = api;
})(typeof window !== 'undefined' ? window : globalThis);
