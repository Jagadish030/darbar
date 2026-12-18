/* Callbreak — 4 players, spades always trump, bid your tricks, must beat when you can */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  const hi = (c) => CR.hi(c.r);

  function startRound(st) {
    st.round++;
    st.dealer = (st.dealer + 1) % 4;
    const deck = CR.makeDeck();
    st.hands = [[], [], [], []];
    for (let k = 0; k < 13; k++) for (let s = 0; s < 4; s++) st.hands[s].push(deck.pop());
    st.bids = [null, null, null, null];
    st.tricks = [0, 0, 0, 0];
    st.trick = []; st.played = []; st.won = [[], [], [], []];
    st.turn = (st.dealer + 1) % 4;
    st.phase = 'bid';
    st.result = null;
    CR.ev(st, 'deal');
  }
  /* follow suit and beat the best card if you can; if void, trump (and over-trump) when possible */
  function legal(st, s) {
    const h = st.hands[s];
    if (!st.trick.length) return h.slice();
    const led = st.trick[0].card.s;
    const w = st.trick[T.winner(st.trick, 'S')].card;
    const follow = h.filter((c) => c.s === led);
    if (follow.length) {
      if (w.s === led) { const up = follow.filter((c) => hi(c) > hi(w)); return up.length ? up : follow; }
      return follow;
    }
    const tr = h.filter((c) => c.s === 'S');
    if (tr.length) {
      if (w.s === 'S') { const up = tr.filter((c) => hi(c) > hi(w)); return up.length ? up : h.slice(); }
      return tr;
    }
    return h.slice();
  }
  const fmtPts = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, '');
  function endRound(st) {
    const pts = st.bids.map((b, s) => (st.tricks[s] >= b ? b + (st.tricks[s] - b) / 10 : -b));
    pts.forEach((p, s) => { st.score[s] = Math.round((st.score[s] + p) * 10) / 10; st.history[s].push(p); });
    const over = st.round >= +st.o.rounds;
    const best = Math.max(...st.score);
    const winners = over ? st.score.map((x, s) => (x === best ? s : -1)).filter((s) => s >= 0) : [pts.indexOf(Math.max(...pts))];
    st.result = {
      title: over ? winners.map((s) => st.names[s]).join(' & ') + ' win' + (winners.length > 1 ? '' : 's') + '!' : 'Round ' + st.round + ' of ' + st.o.rounds,
      sub: over ? 'Final scores after ' + st.round + ' rounds' : 'Made your call? +bid (+0.1 a trick over). Missed it? −bid.',
      winners,
      head: ['Player', 'Bid', 'Won', 'Round', 'Total'],
      rows: st.names.map((n, s) => [n, st.bids[s], st.tricks[s], (pts[s] > 0 ? '+' : '') + fmtPts(pts[s]), fmtPts(st.score[s])]),
    };
    st.phase = over ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: winners[0] });
  }
  const game = {
    id: 'callbreak', name: 'Callbreak', full: 'Callbreak', tag: 'Call your tricks · spades always trump',
    min: 4, max: 4, def: 4, art: ['1S', '13S', '1H', '12D'],
    options: [{ k: 'rounds', l: 'Rounds', c: [[3, '3'], [5, '5'], [10, '10']], d: 5 }],
    rules: 'Four players, thirteen cards each, spades are always trump. Before play, everyone calls how many tricks they will win (1 to 8). You must follow suit and must play a higher card than the best one on the table if you can. If you have none of the suit led, you must play a spade (beating any spade already played, if you can). Make your call and score your call plus 0.1 for every extra trick; fall short and lose your call. Highest total after the last round wins.',
    tutorial: [
      { t: 'The goal', d: 'Win exactly the number of tricks you call — or a few more. Four players, everyone for themselves.' },
      { t: 'Spades rule', d: 'Spades are always trump. A spade beats any card of another suit.' },
      { t: 'Calling', d: 'Look at your hand and call 1 to 8. Count your Aces, Kings with company, and long spades.' },
      { t: 'Playing', d: 'Follow the suit that was led. If you can beat the best card on the table, you must.' },
      { t: 'No cards of that suit?', d: 'You must play a spade, and beat any spade already played if you can. With no spades, play anything.' },
      { t: 'Scoring', d: 'Make your call: +call, plus 0.1 per extra trick. Miss it: −call. After the last round, highest total wins.' },
    ],
    setup(o, seats) {
      const st = { n: 4, o, names: seats.map((s) => s.name), score: [0, 0, 0, 0], history: [[], [], [], []], dealer: CR.rint(4), round: 0, ev: [] };
      startRound(st);
      return st;
    },
    next(st) { startRound(st); },
    turn(st) { return st.phase === 'bid' || st.phase === 'play' ? [st.turn] : []; },
    act(st, s, a) {
      if (s !== st.turn) return 'Not your turn';
      if (st.phase === 'bid') {
        const b = Math.floor(+a.v);
        if (a.type !== 'bid' || !(b >= 1 && b <= 8)) return 'Call 1–8';
        st.bids[s] = b;
        CR.ev(st, 'chip', { seat: s });
        if (st.bids.every((x) => x != null)) { st.phase = 'play'; st.turn = (st.dealer + 1) % 4; }
        else st.turn = (s + 1) % 4;
        return null;
      }
      if (st.phase !== 'play') return 'Not now';
      const c = legal(st, s).find((x) => x.u === a.u);
      if (!c) return st.trick.length ? 'Follow suit, and beat the best card if you can' : 'Not allowed';
      CR.take(st.hands[s], a.u);
      st.trick.push({ seat: s, card: c });
      CR.ev(st, 'play', { seat: s });
      if (st.trick.length === 4) { st.phase = 'collect'; st.wait = 1000; }
      else st.turn = (s + 1) % 4;
      return null;
    },
    tick(st) {
      const w = st.trick[T.winner(st.trick, 'S')].seat;
      st.tricks[w]++;
      st.trick.forEach((x) => { st.won[w].push(x.card); st.played.push(x.card); });
      st.trick = [];
      st.turn = w; st.phase = 'play';
      CR.ev(st, 'collect', { seat: w });
      if (!st.hands[0].length) endRound(st);
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const me = seat < 0 ? 0 : seat;
      const v = {
        phase: st.phase, me: seat, n: 4, turn: st.turn, bids: st.bids.slice(), tricks: st.tricks.slice(),
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(CR.sortHand(h, { suitOrder: { S: 0, H: 1, C: 2, D: 3 } })) : CR.hidAll(h))),
        trick: st.trick.map((p) => ({ seat: p.seat, card: CR.vis(p.card) })),
        trickWin: st.phase === 'collect' ? st.trick[T.winner(st.trick, 'S')].seat : -1,
        won: st.won.map(CR.hidAll), played: CR.visAll(st.played),
        players: st.names.map((_, s) => ({ sub: st.bids[s] == null ? '' : 'Call ' + st.bids[s] + ' · Won ' + st.tricks[s], dealer: s === st.dealer, score: fmtPts(st.score[s]), status: st.bids[s] != null && st.tricks[s] >= st.bids[s] && st.phase !== 'bid' ? 'Made' : '' })),
        hud: [['Round', st.round + '/' + st.o.rounds], ['Your total', fmtPts(st.score[me])], ['Trump', '♠']],
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'play' && st.turn === seat) v.legal = legal(st, seat).map((c) => c.u);
      return v;
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me];
      if (v.phase === 'bid') {
        const by = {};
        hand.forEach((c) => (by[c.s] = by[c.s] || []).push(hi(c)));
        let est = 0;
        for (const s of CR.SUITS) {
          const cs = by[s] || [], len = cs.length;
          if (s === 'S') est += cs.filter((r) => r >= 13).length + cs.filter((r) => r === 12).length * 0.6 + Math.max(0, len - 3) * 0.75;
          else {
            if (cs.includes(14)) est += len <= 5 ? 1 : 0.7;
            if (cs.includes(13) && len >= 2 && len <= 5) est += 0.75;
            if (len <= 1 && (by.S || []).length >= 3) est += 0.5;
          }
        }
        let b = Math.round(est + (lvl === 'easy' ? (CR.rng() - 0.5) * 2 : lvl === 'hard' ? -0.2 : 0));
        return { type: 'bid', v: Math.max(1, Math.min(8, b)) };
      }
      const leg = hand.filter((c) => v.legal.includes(c.u));
      const need = v.bids[me] - v.tricks[me];
      // once the call is made, try to avoid winning more than needed only on easy; otherwise keep taking tricks (0.1 each)
      const c = T.choose({ hand, trick: v.trick, legal: leg, trump: 'S', partner: null, seat: me, played: v.played, lastToPlay: v.trick.length === 3, level: need <= 0 && lvl === 'easy' ? 'easy' : lvl });
      return { type: 'play', u: c.u };
    },
    ui: {
      layout(v, ctx) { return T.layout(v, ctx); },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.turn !== v.me) return '';
        if (v.phase === 'bid') return 'How many tricks will you win?';
        if (v.phase === 'play') return 'Your turn · play a card';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (pile === 'hand' + v.me && v.phase === 'play' && v.turn === v.me && v.legal) {
          if (v.legal.includes(u)) return { action: { type: 'play', u } };
          return { shake: u };
        }
        return null;
      },
      tapPile() { return null; },
      buttons(v) {
        if (v.phase === 'bid' && v.turn === v.me) return [{ slider: { min: 1, max: 8, step: 1, value: 3 }, label: 'Call', gold: true, make: (x) => ({ type: 'bid', v: x }) }];
        return [];
      },
      describe(a) { return a.type === 'bid' ? 'Call ' + a.v : null; },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
