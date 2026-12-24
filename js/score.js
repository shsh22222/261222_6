/* もふもふオープン: 得点とサーブ順
   選手番号: 0=自分, 2=味方 (チーム0) / 1, 3=相手 (チーム1)。チームは 番号 % 2。
   「右」は、それぞれのチームがネットを向いたときの右(偶数コート)。 */
(function (root) {
  'use strict';
  class Score {
    /* o: {doubles, rally, target, cap, first(先にサーブするチーム), even:[チーム0の開始時に右の選手, チーム1の〃]} */
    constructor(o) {
      o = o || {};
      this.doubles = !!o.doubles; this.rally = !!o.rally; this.target = o.target || 11; this.cap = o.cap || 0;
      this.pts = [0, 0]; this.team = o.first || 0;
      this.even = o.even ? o.even.slice() : [0, 1]; // 得点が偶数のとき右に立つ選手
      this.sn = this.doubles && !this.rally ? 2 : 1; // ダブルスの最初のチームだけ、2人目から始まる(0-0-2)
      this.srv = this.rightOf(this.team);
    }
    mate(p) { return this.doubles ? (p + 2) % 4 : p; }
    isRight(p) { const t = p % 2, ev = this.pts[t] % 2 === 0; return this.doubles ? ev === (p === this.even[t]) : this.pts[this.team] % 2 === 0; }
    rightOf(t) { return this.doubles ? (this.pts[t] % 2 === 0 ? this.even[t] : this.mate(this.even[t])) : t; }
    /* レシーバーは対角の選手: サーバーが右なら、相手の右 */
    get recv() { const o = 1 - this.team; if (!this.doubles) return o; const r = this.rightOf(o); return this.isRight(this.srv) ? r : this.mate(r); }
    /* ラリーの勝者を渡す。戻り値: {point:得点したチーム|-1, sideout, second} */
    win(t) {
      const res = { point: -1, sideout: false, second: false };
      if (t === this.team) { this.pts[t]++; res.point = t; } // 得点すると左右が入れかわり、同じ人がつづけてサーブ
      else if (this.rally) { this.pts[t]++; res.point = t; this.turn(t); res.sideout = true; }
      else if (this.doubles && this.sn === 1) { this.sn = 2; this.srv = this.mate(this.srv); res.second = true; }
      else { this.turn(t); res.sideout = true; }
      return res;
    }
    turn(t) { this.team = t; this.sn = 1; this.srv = this.rightOf(t); if (this.rally && this.doubles && this.pts[t] % 2) this.srv = this.mate(this.srv); }
    /* コール: サーブ側の得点 - 相手の得点 - (ダブルスのサイドアウト制なら)何人目か */
    call(team) { const t = team === undefined ? this.team : team, a = [this.pts[t], this.pts[1 - t]]; if (this.doubles && !this.rally) a.push(this.sn); return a.join('-'); }
    over() { const [a, b] = this.pts, m = Math.max(a, b); return m >= this.target && (Math.abs(a - b) >= 2 || (this.cap && m >= this.cap)); }
    /* 次のラリーを取れば終わるチーム。なければ -1 */
    match() { for (const t of [0, 1]) { if (!this.rally && t !== this.team) continue; const s = this.pts[t] + 1, o = this.pts[1 - t]; if (s >= this.target && (s - o >= 2 || (this.cap && s >= this.cap))) return t; } return -1; }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { Score };
  else (root.MOFU = root.MOFU || {}).Score = Score;
})(typeof window !== 'undefined' ? window : globalThis);
