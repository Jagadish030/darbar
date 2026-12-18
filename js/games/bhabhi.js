/* Bhabhi (Get Away) — get rid of your cards; last one holding cards is the Bhabhi */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  function deal(st) {
    st.round++;
    const n = st.n;
    const deck = CR.makeDeck({ decks: n > 6 ? 2 : 1 });
    st.hands = Array.from({ length: n }, () => []);
    let s = CR.rint(n);
    while (deck.length) { st.hands[s].push(deck.pop()); s = (s + 1) % n; }
    st.safe = Array(n).fill(false);
    st.finishOrder = [];
    st.trick = []; st.discard = []; st.played = [];
    st.turn = st.hands.findIndex((h) => h.some((c) => c.s === 'S' && c.r === 1));
    st.firstLead = true;
    st.phase = 'play';
    st.result = null;
    st.thulla = null;
    CR.ev(st, 'deal');
  }
  const has = (st, s) => st.hands[s].length > 0;
  function inPlay(st) { const a = []; for (let s = 0; s < st.n; s++) if (!st.safe[s]) a.push(s); return a; }
  function legal(st, s) {
    const h = st.hands[s];
    if (!st.trick.length) return st.firstLead ? h.filter((c) => c.s === 'S' && c.r === 1) : h.slice();
    return T.legal(h, st.trick);
  }
  function markSafe(st) {
    for (let s = 0; s < st.n; s++) if (!st.safe[s] && !has(st, s)) { st.safe[s] = true; st.finishOrder.push(s); CR.toast(st, st.names[s] + ' got away!', 'gold'); }
  }
  function checkEnd(st) {
    const left = inPlay(st);
    if (left.length <= 1) {
      const b = left[0];
      if (b != null) st.count[b]++;
      st.result = {
        title: b != null ? st.names[b] + ' is the Bhabhi!' : 'Everyone got away',
        sub: 'Round ' + st.round,
        winners: st.finishOrder.slice(0, 1),
        head: ['Player', 'Finished', 'Times Bhabhi'],
        rows: st.names.map((nm, s) => [nm, s === b ? 'Bhabhi' : '#' + (st.finishOrder.indexOf(s) + 1), st.count[s]]),
      };
      st.phase = +st.o.rounds && st.round >= +st.o.rounds ? 'gameOver' : 'roundEnd';
      if (st.phase === 'gameOver') {
        const min = Math.min(...st.count);
        st.result.title = st.names.filter((_, s) => st.count[s] === min).join(' & ') + ' win' + (st.count.filter((c) => c === min).length > 1 ? '' : 's');
        st.result.sub = 'Fewest times Bhabhi';
      }
      CR.ev(st, 'win', { seat: st.finishOrder[0] });
      return true;
    }
    return false;
  }
  const game = {
    id: 'bhabhi', name: 'Bhabhi', full: 'Bhabhi (Get Away)', tag: 'Shed your cards · last one is the Bhabhi',
    min: 3, max: 8, def: 5, art: ['1S', '13S', '7H', '9D'],
    options: [{ k: 'rounds', l: 'Rounds', c: [[0, 'Endless'], [3, '3'], [5, '5'], [10, '10']], d: 5 }],
    rules: 'All cards are dealt. The Ace of Spades leads. Follow suit when you can. If everyone follows, the trick is thrown away and the highest card leads next. If someone cannot follow, they play any card (a thulla) and the trick stops: whoever played the highest card of the led suit picks up all the cards and leads. Empty your hand to get away. The last player left holding cards is the Bhabhi.',
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), count: Array(n).fill(0), round: 0, ev: [] };
      deal(st);
      return st;
    },
    next(st) { deal(st); },
    turn(st) { return st.phase === 'play' ? [st.turn] : []; },
    act(st, s, a) {
      if (st.phase !== 'play' || s !== st.turn) return 'Not your turn';
      const c = legal(st, s).find((x) => x.u === a.u);
      if (!c) return st.firstLead ? 'Lead the Ace of Spades' : 'You must follow suit';
      CR.take(st.hands[s], a.u);
      st.trick.push({ seat: s, card: c });
      st.firstLead = false;
      CR.ev(st, 'play', { seat: s });
      const led = st.trick[0].card.s;
      if (c.s !== led) {
        st.thulla = s;
        CR.toast(st, st.names[s] + ' plays a thulla!', 'bad');
        st.phase = 'collect'; st.wait = 1200;
        return null;
      }
      // whoever is still holding cards (or played this trick) and has not played yet
      const playedSeats = new Set(st.trick.map((p) => p.seat));
      const nxt = CR.nextSeat(st.n, s, (x) => !st.safe[x] && !playedSeats.has(x) && has(st, x));
      if (nxt < 0) { st.phase = 'collect'; st.wait = 900; }
      else st.turn = nxt;
      return null;
    },
    tick(st) {
      const led = st.trick[0].card.s;
      const follow = st.trick.filter((p) => p.card.s === led);
      const top = follow.sort((a, b) => CR.hi(b.card.r) - CR.hi(a.card.r))[0].seat;
      if (st.thulla != null) {
        st.trick.forEach((p) => st.hands[top].push(p.card));
        CR.toast(st, st.names[top] + ' picks up ' + st.trick.length + ' cards');
        CR.ev(st, 'collect', { seat: top });
      } else {
        st.trick.forEach((p) => { st.discard.push(p.card); st.played.push(p.card); });
        CR.ev(st, 'collect', { seat: -1 });
      }
      st.trick = []; st.thulla = null;
      markSafe(st);
      st.phase = 'play';
      if (checkEnd(st)) return;
      st.turn = has(st, top) ? top : CR.nextSeat(st.n, top, (x) => !st.safe[x] && has(st, x));
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const v = {
        phase: st.phase, me: seat, n: st.n, turn: st.turn,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(CR.sortHand(h)) : CR.hidAll(h))),
        trick: st.trick.map((p) => ({ seat: p.seat, card: CR.vis(p.card) })),
        trickWin: -1, discard: CR.hidAll(st.discard), played: CR.visAll(st.played),
        players: st.names.map((_, s) => ({ score: st.count[s] ? '×' + st.count[s] : '', sub: st.safe[s] ? 'Got away' : st.hands[s].length + ' cards', dim: st.safe[s] })),
        hud: [['Round', st.round + (+st.o.rounds ? '/' + st.o.rounds : '')], ['Left', inPlay(st).length]],
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'play' && st.turn === seat) v.legal = legal(st, seat).map((c) => c.u);
      return v;
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me];
      const leg = hand.filter((c) => v.legal.includes(c.u));
      const hv = (c) => CR.hi(c.r);
      if (!v.trick.length) {
        const by = {};
        hand.forEach((c) => (by[c.s] = by[c.s] || []).push(c));
        // lead from a suit many cards of which are still out there (others likely to follow)
        const outCount = (s) => 13 - v.played.filter((c) => c.s === s).length - (by[s] || []).length;
        const pool = leg.slice().sort((a, b) => outCount(b.s) - outCount(a.s) || hv(b) - hv(a));
        return { type: 'play', u: (lvl === 'easy' ? CR.pick(leg) : pool[0]).u };
      }
      const led = v.trick[0].card.s;
      if (leg[0].s !== led) {
        // thulla: dump the highest card
        return { type: 'play', u: leg.sort((a, b) => hv(b) - hv(a))[0].u };
      }
      const top = Math.max(...v.trick.filter((p) => p.card.s === led).map((p) => hv(p.card)));
      const under = leg.filter((c) => hv(c) < top);
      if (under.length) return { type: 'play', u: under.sort((a, b) => hv(b) - hv(a))[0].u };
      return { type: 'play', u: leg.sort((a, b) => (lvl === 'hard' ? hv(b) - hv(a) : hv(a) - hv(b)))[0].u };
    },
    ui: {
      layout(v, ctx) { return T.layout(v, ctx); },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.phase === 'play' && v.turn === v.me) return v.legal && v.legal.length && v.trick.length && v.hands[v.me].find((c) => c.u === v.legal[0]).s !== v.trick[0].card.s ? 'No cards of that suit — play a thulla!' : 'Your turn · play a card';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (pile === 'hand' + v.me && v.phase === 'play' && v.turn === v.me && v.legal && v.legal.includes(u)) return { action: { type: 'play', u } };
        return null;
      },
      tapPile() { return null; },
      buttons() { return []; },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
