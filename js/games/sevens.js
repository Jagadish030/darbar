/* Satte pe Satta (Sevens) — build the suits out from the sevens */
(function (G) {
  const CR = G.CR;
  const val = (c) => (c.r === 1 ? 1 : c.r >= 11 ? 10 : c.r);
  function deal(st) {
    st.round++;
    const n = st.n;
    const deck = CR.makeDeck();
    st.hands = Array.from({ length: n }, () => []);
    let s = CR.rint(n);
    while (deck.length) { st.hands[s].push(deck.pop()); s = (s + 1) % n; }
    st.rows = {};
    for (const su of CR.SUITS) st.rows[su] = [];
    st.done = Array(n).fill(false); st.order = [];
    st.turn = st.hands.findIndex((h) => h.some((c) => c.s === 'H' && c.r === 7));
    st.first = true;
    st.phase = 'play';
    st.result = null;
    st.passes = Array(n).fill(0);
    CR.ev(st, 'deal');
  }
  function canPlay(st, c) {
    if (st.first) return c.s === 'H' && c.r === 7;
    const row = st.rows[c.s];
    if (!row.length) return c.r === 7;
    const lo = Math.min(...row.map((x) => x.r)), hi = Math.max(...row.map((x) => x.r));
    return c.r === lo - 1 || c.r === hi + 1;
  }
  const legal = (st, s) => st.hands[s].filter((c) => canPlay(st, c));
  function endRound(st) {
    const pts = st.hands.map((h) => CR.sum(h, val));
    pts.forEach((p, s) => (st.score[s] += p));
    const lim = +st.o.target;
    const over = lim > 0 && st.score.some((x) => x >= lim);
    const low = Math.min(...st.score);
    const w = st.order[0];
    st.result = {
      title: over ? st.names[st.score.indexOf(low)] + ' wins the game' : st.names[w] + ' went out first',
      sub: lim ? 'Lowest total wins when someone reaches ' + lim : 'Points are the cards left in hand',
      winners: over ? [st.score.indexOf(low)] : [w],
      head: ['Player', 'Left in hand', 'Total'],
      rows: st.names.map((nm, s) => [nm, pts[s], st.score[s]]),
    };
    st.phase = over ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: st.result.winners[0] });
  }
  const game = {
    id: 'sevens', name: 'Satte pe Satta', full: 'Satte pe Satta (Sevens)', tag: 'Build out from the sevens',
    min: 2, max: 8, def: 4, art: ['7H', '7S', '7D', '7C'],
    options: [{ k: 'target', l: 'Game ends at', c: [[0, 'Single round'], [50, '50 points'], [100, '100 points']], d: 100 }],
    rules: 'All cards are dealt. The 7 of Hearts starts. On your turn play a 7 to open a new suit, or a card next to the end of an open suit (6 or 8, then 5 or 9, up to A and K). If you can play you must; if not, you pass. First to empty their hand wins the round; everyone else scores the cards left in hand (A = 1, face cards = 10). Lowest total wins.',
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), score: Array(n).fill(0), round: 0, ev: [] };
      deal(st);
      return st;
    },
    next(st) { deal(st); },
    turn(st) { return st.phase === 'play' ? [st.turn] : []; },
    act(st, s, a) {
      if (st.phase !== 'play' || s !== st.turn) return 'Not your turn';
      const leg = legal(st, s);
      if (a.type === 'pass') {
        if (leg.length) return 'You have a card you can play';
        st.passes[s]++;
        CR.ev(st, 'pass', { seat: s });
        CR.toast(st, st.names[s] + ' passes');
      } else if (a.type === 'play') {
        const c = leg.find((x) => x.u === a.u);
        if (!c) return 'That card does not fit yet';
        CR.take(st.hands[s], a.u);
        st.rows[c.s].push(c);
        st.first = false;
        CR.ev(st, 'play', { seat: s });
        if (!st.hands[s].length) { st.done[s] = true; st.order.push(s); return endRound(st), null; }
      } else return 'Unknown move';
      st.turn = CR.nextSeat(st.n, s, (x) => !st.done[x]);
      return null;
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const rows = {};
      for (const su of CR.SUITS) rows[su] = CR.visAll(st.rows[su].slice().sort((a, b) => a.r - b.r));
      const v = {
        phase: st.phase, me: seat, n: st.n, turn: st.turn, rows,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(CR.sortHand(h, { rankVal: (r) => r })) : CR.hidAll(h))),
        counts: st.hands.map((h) => h.length),
        players: st.names.map((_, s) => ({ score: st.score[s], sub: st.hands[s].length + ' cards' + (st.passes[s] ? ' · passed ' + st.passes[s] : '') })),
        hud: [['Round', st.round], ['Lowest', Math.min(...st.score)]],
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'play' && st.turn === seat) v.legal = legal(st, seat).map((c) => c.u);
      return v;
    },
    bot(v, lvl) {
      const hand = v.hands[v.me];
      const leg = hand.filter((c) => v.legal.includes(c.u));
      if (!leg.length) return { type: 'pass' };
      if (lvl === 'easy') return { type: 'play', u: CR.pick(leg).u };
      // prefer cards that open the way to more of my own cards; hold sevens that only help others
      const score = (c) => {
        let mine = 0;
        const dir = c.r === 7 ? 0 : c.r < 7 ? -1 : 1;
        for (const x of hand) {
          if (x.s !== c.s || x === c) continue;
          if (dir === 0) mine += 1;
          else if ((dir < 0 && x.r < c.r) || (dir > 0 && x.r > c.r)) mine += 1;
        }
        let sc = mine * 3;
        if (c.r === 7 && mine === 0) sc -= lvl === 'hard' ? 6 : 2;
        if (c.r === 1 || c.r === 13) sc += 2; // ends: nobody gains
        return sc + Math.abs(c.r - 7) * 0.2;
      };
      return { type: 'play', u: leg.sort((a, b) => score(b) - score(a))[0].u };
    },
    ui: {
      layout(v, ctx) {
        const piles = [];
        v.hands.forEach((h, s) => {
          if (s === v.me) {
            const myTurn = v.turn === v.me && v.phase === 'play';
            const L = new Set(v.legal || []);
            piles.push(CR.L.myHand(ctx, s, h, { tap: myTurn, dimUids: myTurn ? h.filter((c) => !L.has(c.u)).map((c) => c.u) : null, sp: 0.42 }));
          } else if (h.length) piles.push(CR.L.oppHand(ctx, s, h, { scale: 0.42 }));
        });
        const order = ['S', 'H', 'C', 'D'];
        order.forEach((su, i) => {
          const row = v.rows[su];
          const y = 0.28 + i * 0.105;
          if (!row.length) { piles.push({ id: 'row' + su, cards: [], x: 0.5, y, kind: 'stack', scale: 0.56, slot: CR.SUIT_CHAR[su], z: 3 }); return; }
          // position by rank so the 7 always sits in the middle column
          const lo = row[0].r;
          const step = 0.43 * 0.56 * (ctx.cwN || 0.15);
          const cx = 0.5 + ((lo + row.length - 1) / 2 - 7) * step;
          piles.push({ id: 'row' + su, cards: row, x: cx, y, kind: 'fanH', sp: 0.43, scale: 0.56, z: 3 + i, maxW: 0.98 });
        });
        return { piles, spawn: { x: 0.5, y: 0.45 } };
      },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.phase === 'play' && v.turn === v.me) return v.legal && v.legal.length ? 'Your turn · play a card that fits' : 'Nothing fits — you must pass';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (pile === 'hand' + v.me && v.turn === v.me && v.legal && v.legal.includes(u)) return { action: { type: 'play', u } };
        return null;
      },
      tapPile() { return null; },
      buttons(v) {
        if (v.phase === 'play' && v.turn === v.me && v.legal && !v.legal.length) return [{ label: 'Pass', primary: true, act: { type: 'pass' } }];
        return [];
      },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
