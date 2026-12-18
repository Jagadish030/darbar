/* Court Piece (Rang) — 4 players, partners, trump called on 5 cards */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  const team = (s) => s % 2;

  function startHand(st) {
    st.handNo++;
    st.dealer = (st.dealer + 1) % 4;
    const deck = CR.makeDeck();
    st.hands = [[], [], [], []];
    for (let k = 0; k < 5; k++) for (let s = 0; s < 4; s++) st.hands[s].push(deck.pop());
    st.deck = deck;
    st.caller = (st.dealer + 1) % 4;
    st.trump = null;
    st.trick = []; st.played = [];
    st.won = [[], [], [], []];
    st.tricks = [0, 0];
    st.streak = [0, 0];
    st.phase = 'trump';
    st.turn = st.caller;
    st.result = null;
    CR.ev(st, 'deal');
  }
  function endHand(st, w) {
    const loser = 1 - w;
    const kot = st.tricks[loser] === 0;
    const pts = kot ? 2 : 1;
    st.score[w] += pts;
    const over = st.score[w] >= +st.o.target;
    const nm = (t) => st.names[t] + ' & ' + st.names[t + 2];
    st.result = {
      title: nm(w) + (kot ? ' win a KOT!' : ' win the hand'),
      sub: 'Tricks ' + st.tricks[w] + '–' + st.tricks[loser] + (kot ? ' · Kot counts double' : ''),
      winners: [w, w + 2], head: ['Team', 'Tricks', 'Hands'],
      rows: [[nm(0), st.tricks[0], st.score[0]], [nm(1), st.tricks[1], st.score[1]]],
    };
    if (over) { st.result.title = nm(w) + ' win the game'; st.phase = 'gameOver'; }
    else st.phase = 'roundEnd';
    CR.ev(st, 'win', { seat: w });
  }
  const game = {
    id: 'courtpiece', name: 'Court Piece', full: 'Court Piece (Rang)', tag: 'Partners · call trump on five cards',
    min: 4, max: 4, def: 4, teams: true, art: ['13H', '12H', '11H', '1H'],
    options: [{ k: 'target', l: 'Hands to win', c: [[3, '3'], [5, '5'], [7, '7'], [11, '11']], d: 5 }],
    rules: 'Two teams of two; partners sit opposite. After five cards are dealt, the player after the dealer picks the trump suit, then everyone gets eight more. Follow suit if you can; otherwise play any card, including a trump. Highest trump wins, else highest card of the suit led. The first team to win seven tricks takes the hand. Winning 7–0 is a Kot and counts double.',
    setup(o, seats) {
      const st = { n: 4, o, names: seats.map((s) => s.name), score: [0, 0], dealer: CR.rint(4), handNo: 0, ev: [] };
      startHand(st);
      return st;
    },
    next(st) { startHand(st); },
    turn(st) { return st.phase === 'trump' || st.phase === 'play' ? [st.turn] : []; },
    legal(st, s) { return T.legal(st.hands[s], st.trick); },
    act(st, s, a) {
      if (s !== st.turn) return 'Not your turn';
      if (st.phase === 'trump') {
        if (a.type !== 'trump' || !CR.SUITS.includes(a.suit)) return 'Choose a trump suit';
        st.trump = a.suit;
        CR.toast(st, st.names[s] + ' picks ' + CR.SUIT_NAME[a.suit] + ' as trump', 'gold');
        for (let k = 0; k < 8; k++) for (let p = 0; p < 4; p++) st.hands[(st.caller + p) % 4].push(st.deck.pop());
        st.phase = 'play';
        st.turn = st.caller;
        CR.ev(st, 'deal');
        return null;
      }
      if (st.phase !== 'play' || a.type !== 'play') return 'Not now';
      const leg = T.legal(st.hands[s], st.trick);
      const c = leg.find((x) => x.u === a.u);
      if (!c) return 'You must follow suit';
      CR.take(st.hands[s], a.u);
      st.trick.push({ seat: s, card: c });
      CR.ev(st, 'play', { seat: s });
      if (st.trick.length === 4) { st.phase = 'collect'; st.wait = 1000; }
      else st.turn = (s + 1) % 4;
      return null;
    },
    tick(st) {
      const w = st.trick[T.winner(st.trick, st.trump)].seat;
      st.trick.forEach((p) => { st.won[w].push(p.card); st.played.push(p.card); });
      st.trick = [];
      st.tricks[team(w)]++;
      CR.ev(st, 'collect', { seat: w });
      st.turn = w;
      st.phase = 'play';
      if (st.tricks[team(w)] >= 7) endHand(st, team(w));
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const v = {
        phase: st.phase, me: seat, n: 4, turn: st.turn, trump: st.trump, caller: st.caller,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(CR.sortHand(h)) : CR.hidAll(h))),
        trick: st.trick.map((p) => ({ seat: p.seat, card: CR.vis(p.card) })),
        trickWin: st.phase === 'collect' ? st.trick[T.winner(st.trick, st.trump)].seat : -1,
        won: st.won.map(CR.hidAll), played: CR.visAll(st.played), tricks: st.tricks.slice(), score: st.score.slice(),
        players: st.names.map((_, s) => ({ sub: (s === st.caller ? 'Trump caller · ' : '') + 'Won ' + st.won[s].length / 4, dealer: s === st.dealer, team: team(s) })),
        hud: T.teamHud({ me: seat }, [['Tricks', st.tricks], ['Hands', st.score]]).concat([['Trump', st.trump ? CR.SUIT_CHAR[st.trump] : '—']]),
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'play' && st.turn === seat) v.legal = T.legal(st.hands[seat], st.trick).map((c) => c.u);
      return v;
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me];
      if (v.phase === 'trump') {
        const sc = {};
        for (const s of CR.SUITS) sc[s] = hand.filter((c) => c.s === s).reduce((t, c) => t + 2 + Math.max(0, CR.hi(c.r) - 10), 0);
        return { type: 'trump', suit: CR.SUITS.slice().sort((a, b) => sc[b] - sc[a])[0] };
      }
      const leg = hand.filter((c) => v.legal.includes(c.u));
      const c = T.choose({ hand, trick: v.trick, legal: leg, trump: v.trump, partner: (me + 2) % 4, seat: me, played: v.played, lastToPlay: v.trick.length === 3, level: lvl });
      return { type: 'play', u: c.u };
    },
    ui: {
      layout(v, ctx) { return T.layout(v, ctx); },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.phase === 'trump' && v.turn === v.me) return 'Choose trump from your first five cards';
        if (v.phase === 'play' && v.turn === v.me) return 'Your turn · play a card';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (pile === 'hand' + v.me && v.phase === 'play' && v.turn === v.me && v.legal && v.legal.includes(u)) return { action: { type: 'play', u } };
        return null;
      },
      tapPile() { return null; },
      buttons(v) {
        if (v.phase === 'trump' && v.turn === v.me) return CR.SUITS.map((s) => ({ label: CR.SUIT_CHAR[s] + ' ' + CR.SUIT_NAME[s], suit: s, act: { type: 'trump', suit: s } }));
        return [];
      },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
