/* Spades — partnerships, bids, nil, bags */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  const team = (s) => s % 2;
  function startHand(st) {
    st.handNo++;
    st.dealer = (st.dealer + 1) % 4;
    const deck = CR.makeDeck();
    st.hands = [[], [], [], []];
    for (let k = 0; k < 13; k++) for (let s = 0; s < 4; s++) st.hands[s].push(deck.pop());
    st.bids = [null, null, null, null];
    st.tricks = [0, 0, 0, 0];
    st.trick = []; st.played = []; st.won = [[], [], [], []];
    st.broken = false;
    st.turn = (st.dealer + 1) % 4;
    st.phase = 'bid';
    st.result = null;
    CR.ev(st, 'deal');
  }
  function legal(st, s) {
    const h = st.hands[s];
    if (!st.trick.length) {
      const non = h.filter((c) => c.s !== 'S');
      return st.broken || !non.length ? h.slice() : non;
    }
    return T.legal(h, st.trick);
  }
  function endHand(st) {
    const add = [0, 0], notes = ['', ''];
    for (const t of [0, 1]) {
      const seats = [t, t + 2];
      let bid = 0, got = 0, bags = 0;
      for (const s of seats) {
        if (st.bids[s] === 0) {
          if (st.tricks[s] === 0) { add[t] += 100; notes[t] += 'Nil made '; } else { add[t] -= 100; bags += st.tricks[s]; notes[t] += 'Nil failed '; }
        } else { bid += st.bids[s]; got += st.tricks[s]; }
      }
      if (bid > 0) {
        if (got >= bid) { add[t] += bid * 10 + (got - bid); bags += got - bid; } else add[t] -= bid * 10;
      }
      st.bags[t] += bags;
      if (st.bags[t] >= 10) { st.bags[t] -= 10; add[t] -= 100; notes[t] += '10 bags −100'; }
      st.score[t] += add[t];
    }
    const lim = +st.o.target;
    let over = -1;
    if (st.score[0] >= lim || st.score[1] >= lim) over = st.score[0] >= st.score[1] ? 0 : 1;
    if (st.score[0] <= -200) over = 1;
    if (st.score[1] <= -200) over = 0;
    const nm = (t) => st.names[t] + ' & ' + st.names[t + 2];
    st.result = {
      title: over >= 0 ? nm(over) + ' win the game' : 'Hand ' + st.handNo + ' complete',
      sub: 'Game to ' + lim,
      winners: over >= 0 ? [over, over + 2] : add[0] >= add[1] ? [0, 2] : [1, 3],
      head: ['Team', 'Bid', 'Won', 'Hand', 'Total', 'Bags'],
      rows: [0, 1].map((t) => [nm(t) + (notes[t] ? ' · ' + notes[t].trim() : ''), [t, t + 2].map((s) => (st.bids[s] === 0 ? 'Nil' : st.bids[s])).join('+'), st.tricks[t] + st.tricks[t + 2], (add[t] >= 0 ? '+' : '') + add[t], st.score[t], st.bags[t]]),
    };
    st.phase = over >= 0 ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: st.result.winners[0] });
  }
  const game = {
    id: 'spades', name: 'Spades', full: 'Spades', tag: 'Partners · bid your tricks, spades trump',
    min: 4, max: 4, def: 4, teams: true, art: ['1S', '13S', '12S', '11S'],
    options: [{ k: 'target', l: 'Game to', c: [[200, '200'], [300, '300'], [500, '500']], d: 300 }],
    rules: 'Partners sit opposite. Each player bids how many tricks they will win (Nil = zero). Spades are always trump and cannot be led until broken. Make your team bid to score 10 per trick bid plus 1 per extra trick (a bag); miss and lose 10 per trick bid. Nil scores ±100. Ten bags cost 100 points.',
    setup(o, seats) {
      const st = { n: 4, o, names: seats.map((s) => s.name), score: [0, 0], bags: [0, 0], dealer: CR.rint(4), handNo: 0, ev: [] };
      startHand(st);
      return st;
    },
    next(st) { startHand(st); },
    turn(st) { return st.phase === 'bid' || st.phase === 'play' ? [st.turn] : []; },
    act(st, s, a) {
      if (s !== st.turn) return 'Not your turn';
      if (st.phase === 'bid') {
        const b = Math.floor(+a.v);
        if (a.type !== 'bid' || !(b >= 0 && b <= 13)) return 'Bid 0–13';
        st.bids[s] = b;
        CR.ev(st, 'chip', { seat: s });
        if (st.bids.every((x) => x != null)) { st.phase = 'play'; st.turn = (st.dealer + 1) % 4; }
        else st.turn = (s + 1) % 4;
        return null;
      }
      if (st.phase !== 'play') return 'Not now';
      const c = legal(st, s).find((x) => x.u === a.u);
      if (!c) return 'That card is not allowed now';
      CR.take(st.hands[s], a.u);
      st.trick.push({ seat: s, card: c });
      if (c.s === 'S' && !st.broken) { st.broken = true; CR.toast(st, 'Spades broken'); }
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
      if (!st.hands[0].length) endHand(st);
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const tb = (t) => [t, t + 2].reduce((x, s) => x + (st.bids[s] || 0), 0);
      const v = {
        phase: st.phase, me: seat, n: 4, turn: st.turn, bids: st.bids.slice(), tricks: st.tricks.slice(),
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(CR.sortHand(h, { suitOrder: { S: 0, H: 1, C: 2, D: 3 } })) : CR.hidAll(h))),
        trick: st.trick.map((p) => ({ seat: p.seat, card: CR.vis(p.card) })),
        trickWin: st.phase === 'collect' ? st.trick[T.winner(st.trick, 'S')].seat : -1,
        won: st.won.map(CR.hidAll), played: CR.visAll(st.played),
        players: st.names.map((_, s) => ({ sub: st.bids[s] == null ? '' : (st.bids[s] === 0 ? 'Nil' : 'Bid ' + st.bids[s]) + ' · Won ' + st.tricks[s], dealer: s === st.dealer, team: team(s) })),
        hud: T.teamHud({ me: seat }, [['Score', st.score], ['Bid', [tb(0), tb(1)]]]),
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'play' && st.turn === seat) v.legal = legal(st, seat).map((c) => c.u);
      return v;
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me];
      if (v.phase === 'bid') {
        let est = 0;
        const by = {};
        hand.forEach((c) => (by[c.s] = by[c.s] || []).push(c));
        for (const s of CR.SUITS) {
          const cs = (by[s] || []).map((c) => CR.hi(c.r));
          const len = cs.length;
          if (s === 'S') {
            est += cs.filter((r) => r >= 12).length * 0.9 + Math.max(0, len - 3) * 0.8;
          } else {
            if (cs.includes(14)) est += len <= 5 ? 1 : 0.6;
            if (cs.includes(13) && len >= 2) est += len <= 4 ? 0.8 : 0.4;
            if (len <= 1 && (by.S || []).length >= 3) est += 0.6;
          }
        }
        let b = Math.round(est + (lvl === 'hard' ? 0 : lvl === 'easy' ? (CR.rng() - 0.5) * 2 : 0));
        if (b <= 0 && !(by.S || []).some((c) => CR.hi(c.r) >= 11) && lvl !== 'easy') b = 0;
        else b = Math.max(1, b);
        return { type: 'bid', v: Math.min(13, b) };
      }
      const leg = hand.filter((c) => v.legal.includes(c.u));
      const partner = (me + 2) % 4;
      if (v.bids[me] === 0 && v.tricks[me] === 0) {
        // play to lose every trick
        const hv = (c) => CR.hi(c.r) + (c.s === 'S' ? 20 : 0);
        if (!v.trick.length) return { type: 'play', u: leg.sort((a, b) => hv(a) - hv(b))[0].u };
        const w = v.trick[T.winner(v.trick, 'S')].card;
        const losers = leg.filter((c) => T.winner(v.trick.concat([{ card: c }]), 'S') !== v.trick.length);
        if (losers.length) return { type: 'play', u: losers.sort((a, b) => hv(b) - hv(a))[0].u };
        return { type: 'play', u: leg.sort((a, b) => hv(a) - hv(b))[0].u };
      }
      const teamBid = (v.bids[me] || 0) + (v.bids[partner] || 0);
      const teamGot = v.tricks[me] + v.tricks[partner];
      const partnerNil = v.bids[partner] === 0;
      const c = T.choose({ hand, trick: v.trick, legal: leg, trump: 'S', partner: partnerNil ? null : partner, seat: me, played: v.played, lastToPlay: v.trick.length === 3, level: lvl, pts: () => (teamGot < teamBid ? 0 : 0) });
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
        if (pile === 'hand' + v.me && v.phase === 'play' && v.turn === v.me && v.legal && v.legal.includes(u)) return { action: { type: 'play', u } };
        return null;
      },
      tapPile() { return null; },
      buttons(v) {
        if (v.phase === 'bid' && v.turn === v.me) return [{ label: 'Nil', act: { type: 'bid', v: 0 } }, { slider: { min: 1, max: 13, step: 1, value: 3 }, label: 'Bid', gold: true, make: (x) => ({ type: 'bid', v: x }) }];
        return [];
      },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
