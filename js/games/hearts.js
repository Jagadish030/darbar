/* Hearts — 4 players, passing, shoot the moon */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  const pts = (c) => (c.s === 'H' ? 1 : c.s === 'S' && c.r === 12 ? 13 : 0);
  const isQS = (c) => c.s === 'S' && c.r === 12;
  const DIRS = [1, 3, 2, 0];
  const DIRN = { 1: 'left', 3: 'right', 2: 'across', 0: 'hold' };

  function startHand(st) {
    st.handNo++;
    const deck = CR.makeDeck();
    st.hands = [[], [], [], []];
    for (let k = 0; k < 13; k++) for (let s = 0; s < 4; s++) st.hands[s].push(deck.pop());
    st.dir = DIRS[(st.handNo - 1) % 4];
    st.passSel = [null, null, null, null];
    st.trick = []; st.played = []; st.won = [[], [], [], []]; st.taken = [0, 0, 0, 0];
    st.broken = false; st.first = true;
    st.result = null;
    CR.ev(st, 'deal');
    if (st.dir) st.phase = 'pass';
    else startPlay(st);
  }
  function startPlay(st) {
    st.phase = 'play';
    st.turn = st.hands.findIndex((h) => h.some((c) => c.s === 'C' && c.r === 2));
  }
  function legal(st, s) {
    const h = st.hands[s];
    if (!st.trick.length) {
      if (st.first) return h.filter((c) => c.s === 'C' && c.r === 2);
      const nonH = h.filter((c) => c.s !== 'H');
      return st.broken || !nonH.length ? h.slice() : nonH;
    }
    let l = T.legal(h, st.trick);
    if (st.first && l.length === h.length) {
      const clean = l.filter((c) => !pts(c));
      if (clean.length) l = clean;
    }
    return l;
  }
  function endHand(st) {
    const moon = st.taken.findIndex((t) => t === 26);
    const add = moon >= 0 ? st.taken.map((_, s) => (s === moon ? 0 : 26)) : st.taken.slice();
    add.forEach((a, s) => (st.score[s] += a));
    const lim = +st.o.target;
    const over = st.score.some((x) => x >= lim);
    const low = Math.min(...st.score);
    const best = st.score.map((x, s) => (x === low ? s : -1)).filter((s) => s >= 0);
    st.result = {
      title: over ? best.map((s) => st.names[s]).join(' & ') + ' win' + (best.length > 1 ? '' : 's') + ' the game' : moon >= 0 ? st.names[moon] + ' shot the moon!' : 'Hand ' + st.handNo + ' complete',
      sub: over ? 'Lowest score wins' : 'Next pass: ' + DIRN[DIRS[st.handNo % 4]],
      winners: over ? best : [add.indexOf(Math.min(...add))],
      head: ['Player', 'This hand', 'Total'],
      rows: st.names.map((nm, s) => [nm, add[s], st.score[s]]),
    };
    st.phase = over ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: st.result.winners[0] });
  }
  const game = {
    id: 'hearts', name: 'Hearts', full: 'Hearts', tag: 'Avoid hearts and the Queen of Spades',
    min: 4, max: 4, def: 4, art: ['12S', '1H', '13H', '2C'],
    options: [{ k: 'target', l: 'Game ends at', c: [[50, '50'], [100, '100']], d: 100 }],
    rules: 'Avoid points: each heart is 1 point, the Queen of Spades is 13. Before each hand pass three cards (left, right, across, then no pass). The 2 of Clubs leads the first trick; no points may be played on the first trick unless you have nothing else. Follow suit if you can. Hearts cannot be led until a heart has been played. Take all 26 points and you shoot the moon: everyone else gets 26. When someone reaches the limit, the lowest score wins.',
    setup(o, seats) {
      const st = { n: 4, o, names: seats.map((s) => s.name), score: [0, 0, 0, 0], handNo: 0, ev: [] };
      startHand(st);
      return st;
    },
    next(st) { startHand(st); },
    turn(st) {
      if (st.phase === 'pass') return [0, 1, 2, 3].filter((s) => !st.passSel[s]);
      return st.phase === 'play' ? [st.turn] : [];
    },
    act(st, s, a) {
      if (st.phase === 'pass') {
        if (a.type !== 'pass' || !a.uids || a.uids.length !== 3) return 'Choose three cards to pass';
        if (st.passSel[s]) return 'Already passed';
        if (!a.uids.every((u) => st.hands[s].some((c) => c.u === u)) || new Set(a.uids).size !== 3) return 'Invalid cards';
        st.passSel[s] = a.uids.slice();
        if (st.passSel.every(Boolean)) {
          const moving = st.passSel.map((uids, p) => uids.map((u) => CR.take(st.hands[p], u)));
          moving.forEach((cards, p) => st.hands[(p + st.dir) % 4].push(...cards));
          st.received = moving.map((_, p) => moving[(p - st.dir + 4) % 4].map((c) => c.u));
          CR.ev(st, 'deal');
          startPlay(st);
        }
        return null;
      }
      if (st.phase !== 'play' || s !== st.turn) return 'Not your turn';
      const c = legal(st, s).find((x) => x.u === a.u);
      if (!c) return 'That card is not allowed now';
      CR.take(st.hands[s], a.u);
      st.trick.push({ seat: s, card: c });
      if (c.s === 'H' && !st.broken) { st.broken = true; CR.toast(st, 'Hearts broken'); }
      CR.ev(st, 'play', { seat: s });
      if (st.trick.length === 4) { st.phase = 'collect'; st.wait = 1000; }
      else st.turn = (s + 1) % 4;
      return null;
    },
    tick(st) {
      const w = st.trick[T.winner(st.trick, null)].seat;
      const p = CR.sum(st.trick, (x) => pts(x.card));
      st.taken[w] += p;
      if (st.trick.some((x) => isQS(x.card))) CR.toast(st, st.names[w] + ' takes the Queen of Spades', 'bad');
      st.trick.forEach((x) => { st.won[w].push(x.card); st.played.push(x.card); });
      st.trick = []; st.first = false;
      st.turn = w; st.phase = 'play';
      CR.ev(st, 'collect', { seat: w });
      if (!st.hands[0].length) endHand(st);
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const v = {
        phase: st.phase, me: seat, n: 4, turn: st.turn, dir: st.dir,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(CR.sortHand(h, { suitOrder: { C: 0, D: 1, S: 2, H: 3 } })) : CR.hidAll(h))),
        trick: st.trick.map((p) => ({ seat: p.seat, card: CR.vis(p.card) })),
        trickWin: st.phase === 'collect' ? st.trick[T.winner(st.trick, null)].seat : -1,
        won: st.won.map(CR.hidAll), played: CR.visAll(st.played),
        passed: seat >= 0 ? !!st.passSel[seat] : false, received: seat >= 0 && st.received && st.handNo && st.phase === 'play' && st.hands[seat].length >= 12 ? st.received[seat] : null,
        players: st.names.map((_, s) => ({ score: st.score[s], sub: st.phase === 'pass' ? (st.passSel[s] ? 'Passed' : 'Choosing…') : 'Taken ' + st.taken[s] })),
        hud: [['Pass', DIRN[st.dir]], ['Hearts', st.broken ? 'Broken' : 'Closed']],
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'play' && st.turn === seat) v.legal = legal(st, seat).map((c) => c.u);
      return v;
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me];
      if (v.phase === 'pass') {
        const count = {};
        hand.forEach((c) => (count[c.s] = (count[c.s] || 0) + 1));
        const hasLowSpades = hand.filter((c) => c.s === 'S' && c.r < 12 && c.r !== 1).length >= 3;
        const danger = (c) => {
          if (isQS(c)) return hasLowSpades && lvl === 'hard' ? 20 : 100;
          if (c.s === 'S' && (c.r === 1 || c.r === 13)) return hasLowSpades ? 10 : 80;
          let d = CR.hi(c.r) * (c.s === 'H' ? 3 : 2);
          if (count[c.s] <= 2 && c.s !== 'S') d += 15;
          return d;
        };
        return { type: 'pass', uids: hand.slice().sort((a, b) => danger(b) - danger(a)).slice(0, 3).map((c) => c.u) };
      }
      const leg = hand.filter((c) => v.legal.includes(c.u));
      const hv = (c) => CR.hi(c.r);
      const by = (f) => leg.slice().sort(f)[0];
      if (!v.trick.length) {
        const qsOut = v.played.some(isQS) || hand.some(isQS);
        const safe = leg.filter((c) => !(c.s === 'S' && c.r >= 12 && !qsOut) && !isQS(c));
        const pool = safe.length ? safe : leg;
        const nonH = pool.filter((c) => c.s !== 'H');
        return { type: 'play', u: (nonH.length ? nonH : pool).sort((a, b) => hv(a) - hv(b))[0].u };
      }
      const led = v.trick[0].card.s;
      const winC = v.trick[T.winner(v.trick, null)].card;
      const follow = leg[0].s === led;
      const trickPts = CR.sum(v.trick, (x) => pts(x.card));
      if (follow) {
        const under = leg.filter((c) => hv(c) < hv(winC));
        if (under.length) return { type: 'play', u: under.sort((a, b) => hv(b) - hv(a))[0].u };
        if (v.trick.length === 3 && trickPts === 0) {
          const nq = leg.filter((c) => !isQS(c));
          return { type: 'play', u: (nq.length ? nq : leg).sort((a, b) => hv(b) - hv(a))[0].u };
        }
        const nq = leg.filter((c) => !isQS(c));
        return { type: 'play', u: (nq.length ? nq : leg).sort((a, b) => hv(a) - hv(b))[0].u };
      }
      const qs = leg.find(isQS);
      if (qs) return { type: 'play', u: qs.u };
      const big = leg.find((c) => c.s === 'S' && c.r >= 13);
      if (big && lvl !== 'easy') return { type: 'play', u: big.u };
      const hearts = leg.filter((c) => c.s === 'H');
      if (hearts.length) return { type: 'play', u: hearts.sort((a, b) => hv(b) - hv(a))[0].u };
      return { type: 'play', u: by((a, b) => hv(b) - hv(a)).u };
    },
    ui: {
      layout(v, ctx) {
        const l = T.layout(v, ctx, { select: v.phase === 'pass' });
        l.piles.forEach((p) => {
          if (p.id === 'hand' + v.me && v.phase === 'pass') { p.selectable = true; p.tap = !v.passed; }
          if (p.id === 'hand' + v.me && v.received) p.markUids = v.received;
        });
        return l;
      },
      status(v, ctx) {
        if (v.me < 0) return 'Watching';
        if (v.phase === 'pass') return v.passed ? 'Waiting for others to pass…' : 'Choose 3 cards to pass ' + DIRN[v.dir] + ' (' + ctx.sel.size + '/3)';
        if (v.phase === 'play' && v.turn === v.me) return 'Your turn · play a card';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (pile !== 'hand' + v.me) return null;
        if (v.phase === 'pass' && !v.passed) {
          if (ctx.sel.has(u)) ctx.sel.delete(u);
          else if (ctx.sel.size < 3) ctx.sel.add(u);
          return { redraw: true };
        }
        if (v.phase === 'play' && v.turn === v.me && v.legal && v.legal.includes(u)) return { action: { type: 'play', u } };
        return null;
      },
      tapPile() { return null; },
      buttons(v, ctx) {
        if (v.phase === 'pass' && !v.passed) return [{ label: 'Pass ' + DIRN[v.dir], primary: true, disabled: ctx.sel.size !== 3, make: () => ({ type: 'pass', uids: [...ctx.sel] }), clear: true }];
        return [];
      },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
