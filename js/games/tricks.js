/* Shared trick-taking helpers + a reasonable card-play bot */
(function (G) {
  const CR = G.CR;
  const T = {};
  T.rv = (c) => CR.hi(c.r); // default rank value, ace high
  T.legal = function (hand, trick, extra) {
    if (!trick.length) return extra && extra.lead ? hand.filter(extra.lead) : hand.slice();
    const led = trick[0].card.s;
    const f = hand.filter((c) => c.s === led);
    return f.length ? f : hand.slice();
  };
  T.winner = function (trick, trump, rv) {
    rv = rv || T.rv;
    let w = 0;
    for (let i = 1; i < trick.length; i++) {
      const a = trick[w].card, b = trick[i].card;
      if (b.s === a.s) { if (rv(b) > rv(a)) w = i; }
      else if (trump && b.s === trump) w = i;
    }
    return w;
  };
  /* Generic bot. o: {hand, trick, legal, trump, rv, pts(card), partner(seat)|null, seat, n, played:[cards], lastToPlay, avoid} */
  T.choose = function (o) {
    const rv = o.rv || T.rv, pts = o.pts || (() => 0), legal = o.legal;
    const cost = (c) => rv(c) + pts(c) * 6 + (o.trump && c.s === o.trump ? 20 : 0);
    const low = (arr) => arr.slice().sort((a, b) => cost(a) - cost(b))[0];
    const high = (arr) => arr.slice().sort((a, b) => rv(b) - rv(a))[0];
    const played = o.played || [];
    const isBoss = (c) => {
      // no higher card of that suit is still unseen (not played, not in my hand)
      const higherLeft = [];
      for (let r = 1; r <= 13; r++) {
        const x = { r, s: c.s };
        if (rv(x) <= rv(c)) continue;
        if (o.ranks && !o.ranks.includes(r)) continue;
        const gone = played.some((p) => p.s === c.s && p.r === r) || o.hand.some((p) => p.s === c.s && p.r === r);
        if (!gone) higherLeft.push(r);
      }
      return higherLeft.length === 0;
    };
    if (!o.trick.length) {
      const nonT = legal.filter((c) => c.s !== o.trump);
      const bosses = (o.level === 'easy' ? [] : nonT.filter(isBoss));
      if (bosses.length) return high(bosses);
      if (o.level === 'hard' && o.trump) {
        const tr = legal.filter((c) => c.s === o.trump);
        if (tr.length >= 4 && tr.some(isBoss)) return high(tr);
      }
      // lead low from the longest non-trump suit
      const pool = nonT.length ? nonT : legal;
      const bySuit = {};
      pool.forEach((c) => (bySuit[c.s] = bySuit[c.s] || []).push(c));
      const longest = Object.values(bySuit).sort((a, b) => b.length - a.length)[0];
      return low(longest);
    }
    const w = T.winner(o.trick, o.trump, rv);
    const wc = o.trick[w].card;
    const partnerWinning = o.partner != null && o.trick[w].seat === o.partner;
    const beats = legal.filter((c) => {
      const t = o.trick.concat([{ card: c }]);
      return T.winner(t, o.trump, rv) === t.length - 1;
    });
    if (partnerWinning) {
      // partner has it: dump points if safe, else play low
      if (o.lastToPlay || isBoss(wc)) {
        const ptsCards = legal.filter((c) => pts(c) > 0 && !(o.trump && c.s === o.trump));
        if (ptsCards.length) return ptsCards.sort((a, b) => pts(b) - pts(a))[0];
      }
      return low(legal);
    }
    if (beats.length) {
      const trickPts = CR.sum(o.trick, (p) => pts(p.card));
      if (o.lastToPlay) return low(beats);
      const sameSuit = beats.filter((c) => c.s === o.trick[0].card.s);
      if (sameSuit.length) {
        const top = high(sameSuit);
        if (isBoss(top) || o.level === 'easy') return top;
        return trickPts > 0 || CR.rng() < 0.5 ? top : low(legal);
      }
      // must trump to win
      if (trickPts > 0 || o.level !== 'easy' || CR.rng() < 0.6) return low(beats);
    }
    return low(legal);
  };
  CR.Tricks = T;
})(typeof window !== 'undefined' ? window : globalThis);

/* Shared layout for trick games */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  T.layout = function (v, ctx, o) {
    o = o || {};
    const piles = [];
    const legalSet = v.legal ? new Set(v.legal) : null;
    v.hands.forEach((h, s) => {
      if (!h) return;
      if (s === v.me) {
        const myTurn = v.turn === v.me && v.phase === 'play';
        piles.push(CR.L.myHand(ctx, s, h, { selectable: !!o.select, tap: myTurn, dimUids: myTurn && legalSet ? h.filter((c) => !legalSet.has(c.u)).map((c) => c.u) : null, sp: 0.46 }));
      } else if (h.length) piles.push(CR.L.oppHand(ctx, s, h));
    });
    (v.trick || []).forEach((p, i) => {
      const q = CR.L.trickSpot(ctx, p.seat);
      piles.push({ id: 'trick' + p.seat, cards: [p.card], x: q.x, y: q.y, kind: 'stack', angle: ((p.card.u * 37) % 15) - 7, scale: 0.9, z: 20 + i, glow: v.trickWin === p.seat });
    });
    if (v.won) v.won.forEach((w, s) => { if (w && w.length) piles.push(CR.L.wonPile(ctx, s, w)); });
    if (v.discard) piles.push({ id: 'discard', cards: v.discard, x: 0.5, y: 0.45, kind: 'stack', scale: 0.5, z: 1, angle: 12, faceDown: true });
    return { piles, spawn: { x: 0.5, y: 0.45 }, sink: { x: 0.5, y: 0.45 } };
  };
  T.teamHud = function (v, labels) {
    const me = v.me < 0 ? 0 : v.me;
    const us = me % 2, them = 1 - us;
    return labels.map(([k, arr], i) => [i === 0 ? k + ' us·them' : k, arr[us] + ' · ' + arr[them]]);
  };
})(typeof window !== 'undefined' ? window : globalThis);
