/* Judgement (Kachuful) — bid the exact number of tricks; cards per round shrink, trump rotates */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  const TRUMPS = ['S', 'D', 'C', 'H']; // Ka-Chu-Fu-L: Kaali, Chukat, Fuli, Laal
  const hi = (c) => CR.hi(c.r);

  function plan(o, n) {
    const top = Math.min(+o.max, Math.floor(52 / n));
    const down = [];
    for (let k = top; k >= 1; k--) down.push(k);
    if (o.shape === 'updown') { const up = down.slice(0, -1).reverse(); return down.concat(up); }
    return down;
  }
  function startRound(st) {
    st.round++;
    st.dealer = (st.dealer + 1) % st.n;
    st.cards = st.plan[st.round - 1];
    st.trump = TRUMPS[(st.round - 1) % 4];
    const deck = CR.makeDeck();
    st.hands = Array.from({ length: st.n }, () => []);
    for (let k = 0; k < st.cards; k++) for (let s = 0; s < st.n; s++) st.hands[s].push(deck.pop());
    st.bids = new Array(st.n).fill(null);
    st.tricks = new Array(st.n).fill(0);
    st.trick = []; st.played = []; st.won = Array.from({ length: st.n }, () => []);
    st.turn = (st.dealer + 1) % st.n;
    st.phase = 'bid';
    st.result = null;
    CR.ev(st, 'deal');
  }
  // the dealer bids last and may not make the total equal the number of tricks
  function forbidden(st, s) {
    if (s !== st.dealer) return -1;
    const sum = st.bids.reduce((t, b, i) => t + (i === s || b == null ? 0 : b), 0);
    const f = st.cards - sum;
    return f >= 0 ? f : -1;
  }
  function endRound(st) {
    const pts = st.bids.map((b, s) => (st.tricks[s] === b ? 10 + b : 0));
    pts.forEach((p, s) => (st.score[s] += p));
    const over = st.round >= st.plan.length;
    const best = Math.max(...st.score);
    const winners = over ? st.score.map((x, s) => (x === best ? s : -1)).filter((s) => s >= 0) : pts.map((p, s) => (p > 0 ? s : -1)).filter((s) => s >= 0);
    st.result = {
      title: over ? winners.map((s) => st.names[s]).join(' & ') + (winners.length > 1 ? ' win!' : ' wins!') : 'Round ' + st.round + ' · ' + st.cards + ' card' + (st.cards > 1 ? 's' : ''),
      sub: over ? 'Final scores' : 'Exact call scores 10 + call. Anything else scores 0.',
      winners,
      head: ['Player', 'Call', 'Won', 'Round', 'Total'],
      rows: st.names.map((n, s) => [n, st.bids[s], st.tricks[s], pts[s] ? '+' + pts[s] : '0', st.score[s]]),
    };
    st.phase = over ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: winners[0] != null ? winners[0] : 0, small: !over });
  }
  const game = {
    id: 'judgement', name: 'Judgement', full: 'Judgement (Kachuful)', tag: 'Call exactly · trump rotates each round',
    min: 3, max: 7, def: 4, art: ['13H', '1C', '12S', '11D'],
    options: [
      { k: 'max', l: 'Start with', c: [[5, '5 cards'], [7, '7 cards'], [8, '8 cards'], [10, '10 cards']], d: 7 },
      { k: 'shape', l: 'Rounds', c: [['down', 'Count down'], ['updown', 'Down & back up']], d: 'down' },
    ],
    rules: 'Each round everyone gets the same number of cards, starting high and dropping by one each round. Trump rotates: Spades, Diamonds, Clubs, Hearts (Ka-Chu-Fu-L). Before play, each player calls exactly how many tricks they will take; the dealer calls last and may not make the calls add up to the number of tricks, so someone always misses. Follow suit if you can, otherwise play anything; the highest trump, or the highest card of the suit led, wins. Hit your call exactly to score 10 plus your call; miss by any amount and score nothing. Highest total at the end wins.',
    tutorial: [
      { t: 'The goal', d: 'Predict exactly how many tricks you will win — not one more, not one less.' },
      { t: 'Shrinking hands', d: 'The first round deals many cards; each round deals one fewer, down to a single card.' },
      { t: 'Rotating trump', d: 'Trump changes every round: Spades, Diamonds, Clubs, Hearts — then again. Kaali, Chukat, Fuli, Laal.' },
      { t: 'The dealer\'s catch', d: 'The dealer calls last and cannot make the total equal the number of tricks. Someone will always miss!' },
      { t: 'Playing', d: 'Follow the suit led if you can. If not, play anything — a trump wins the trick.' },
      { t: 'Scoring', d: 'Exactly right: 10 + your call. Wrong by any amount: 0. Calling zero and taking zero is worth 10.' },
    ],
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), score: new Array(n).fill(0), dealer: CR.rint(n), round: 0, ev: [] };
      st.plan = plan(o, n);
      startRound(st);
      return st;
    },
    next(st) { startRound(st); },
    turn(st) { return st.phase === 'bid' || st.phase === 'play' ? [st.turn] : []; },
    act(st, s, a) {
      if (s !== st.turn) return 'Not your turn';
      if (st.phase === 'bid') {
        const b = Math.floor(+a.v);
        if (a.type !== 'bid' || !(b >= 0 && b <= st.cards)) return 'Call 0–' + st.cards;
        if (b === forbidden(st, s)) return 'The dealer can\'t call ' + b + ' — the total can\'t equal ' + st.cards;
        st.bids[s] = b;
        CR.ev(st, 'chip', { seat: s });
        if (st.bids.every((x) => x != null)) { st.phase = 'play'; st.turn = (st.dealer + 1) % st.n; }
        else st.turn = (s + 1) % st.n;
        return null;
      }
      if (st.phase !== 'play') return 'Not now';
      const c = T.legal(st.hands[s], st.trick).find((x) => x.u === a.u);
      if (!c) return 'Follow suit';
      CR.take(st.hands[s], a.u);
      st.trick.push({ seat: s, card: c });
      CR.ev(st, 'play', { seat: s });
      if (st.trick.length === st.n) { st.phase = 'collect'; st.wait = 1000; }
      else st.turn = (s + 1) % st.n;
      return null;
    },
    tick(st) {
      const w = st.trick[T.winner(st.trick, st.trump)].seat;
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
      const totalBid = st.bids.reduce((t, b) => t + (b || 0), 0);
      const v = {
        phase: st.phase, me: seat, n: st.n, turn: st.turn, bids: st.bids.slice(), tricks: st.tricks.slice(), cards: st.cards, trump: st.trump, dealer: st.dealer,
        forbidden: seat >= 0 ? forbidden(st, seat) : -1,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(CR.sortHand(h, { suitOrder: { S: 0, H: 1, C: 2, D: 3 } })) : CR.hidAll(h))),
        trick: st.trick.map((p) => ({ seat: p.seat, card: CR.vis(p.card) })),
        trickWin: st.phase === 'collect' ? st.trick[T.winner(st.trick, st.trump)].seat : -1,
        won: st.won.map(CR.hidAll), played: CR.visAll(st.played),
        players: st.names.map((_, s) => ({ sub: st.bids[s] == null ? '' : 'Call ' + st.bids[s] + ' · Won ' + st.tricks[s], dealer: s === st.dealer, score: st.score[s] })),
        hud: [['Round', st.round + '/' + st.plan.length], ['Trump', CR.SUIT_CHAR[st.trump]], ['Calls', totalBid + ' of ' + st.cards], ['Total', st.score[me]]],
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'play' && st.turn === seat) v.legal = T.legal(st.hands[seat], st.trick).map((c) => c.u);
      return v;
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me], tr = v.trump;
      if (v.phase === 'bid') {
        let est = 0;
        const by = {};
        hand.forEach((c) => (by[c.s] = by[c.s] || []).push(hi(c)));
        const few = v.cards <= 3;
        for (const s of CR.SUITS) {
          const cs = by[s] || [], len = cs.length;
          if (s === tr) est += cs.filter((r) => r >= (few ? 12 : 13)).length + cs.filter((r) => r === 12 && !few).length * 0.5 + Math.max(0, len - (few ? 1 : 3)) * 0.6;
          else {
            if (cs.includes(14)) est += few ? 0.85 : len <= 4 ? 0.9 : 0.6;
            if (cs.includes(13) && len >= 2 && !few) est += 0.5;
          }
        }
        est *= Math.min(1, 0.55 + v.cards / 14);
        let b = Math.max(0, Math.min(v.cards, Math.round(est + (lvl === 'easy' ? (CR.rng() - 0.5) * 1.6 : 0))));
        if (b === v.forbidden) b = est - b > 0 || b === 0 ? b + 1 : b - 1;
        b = Math.max(0, Math.min(v.cards, b));
        if (b === v.forbidden) b = b > 0 ? b - 1 : b + 1;
        return { type: 'bid', v: b };
      }
      const leg = hand.filter((c) => v.legal.includes(c.u));
      const need = v.bids[me] - v.tricks[me];
      const rv = (c) => hi(c);
      if (need <= 0 && lvl !== 'easy') {
        // already have enough: try to lose
        const hv = (c) => hi(c) + (c.s === tr ? 20 : 0);
        if (!v.trick.length) return { type: 'play', u: leg.slice().sort((a, b) => hv(a) - hv(b))[0].u };
        const losers = leg.filter((c) => T.winner(v.trick.concat([{ card: c }]), tr, rv) !== v.trick.length);
        if (losers.length) return { type: 'play', u: losers.sort((a, b) => hv(b) - hv(a))[0].u };
        return { type: 'play', u: leg.slice().sort((a, b) => hv(a) - hv(b))[0].u };
      }
      const c = T.choose({ hand, trick: v.trick, legal: leg, trump: tr, partner: null, seat: me, played: v.played, lastToPlay: v.trick.length === v.n - 1, level: lvl });
      return { type: 'play', u: c.u };
    },
    ui: {
      layout(v, ctx) { return T.layout(v, ctx); },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.turn !== v.me) return '';
        if (v.phase === 'bid') return v.forbidden >= 0 ? 'You deal: you can\'t call ' + v.forbidden : 'How many tricks will you take, exactly?';
        if (v.phase === 'play') return 'Your turn · need ' + Math.max(0, v.bids[v.me] - v.tricks[v.me]) + ' more';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (pile === 'hand' + v.me && v.phase === 'play' && v.turn === v.me && v.legal) return v.legal.includes(u) ? { action: { type: 'play', u } } : { shake: u };
        return null;
      },
      tapPile() { return null; },
      buttons(v) {
        if (v.phase !== 'bid' || v.turn !== v.me) return [];
        const out = [];
        for (let b = 0; b <= v.cards; b++) if (b !== v.forbidden) out.push({ label: String(b), primary: b === 0 ? false : false, act: { type: 'bid', v: b } });
        if (out.length > 9) return [{ slider: { min: 0, max: v.cards, step: 1, value: Math.min(2, v.cards) }, label: 'Call', gold: true, make: (x) => ({ type: 'bid', v: x }) }];
        return out;
      },
      describe(a) { return a.type === 'bid' ? 'Call ' + a.v : null; },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
