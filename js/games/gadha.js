/* Gadha Chor — pair off your cards; whoever is left with the odd Queen is the Gadha */
(function (G) {
  const CR = G.CR;
  const WORD = 'GADHA';
  function deal(st) {
    st.round++;
    const n = st.n;
    const deck = CR.makeDeck().filter((c) => !(c.s === 'C' && c.r === 12));
    CR.shuffle(deck);
    st.hands = Array.from({ length: n }, () => []);
    let s = CR.rint(n);
    while (deck.length) { st.hands[s].push(deck.pop()); s = (s + 1) % n; }
    st.pairs = [];
    st.safe = Array(n).fill(false);
    st.order = [];
    st.lastPick = null;
    st.phase = 'pairs';
    st.wait = 1500;
    st.turn = CR.rint(n);
    st.result = null;
    CR.ev(st, 'deal');
  }
  function stripPairs(st, s) {
    const h = st.hands[s];
    const by = {};
    h.forEach((c) => (by[c.r] = by[c.r] || []).push(c));
    let found = 0;
    for (const r in by) {
      const cs = by[r];
      while (cs.length >= 2) {
        const a = cs.pop(), b = cs.pop();
        CR.take(h, a.u); CR.take(h, b.u);
        st.pairs.push(a, b);
        found++;
      }
    }
    return found;
  }
  const inGame = (st) => { const a = []; for (let s = 0; s < st.n; s++) if (!st.safe[s]) a.push(s); return a; };
  function markSafe(st) {
    for (let s = 0; s < st.n; s++) if (!st.safe[s] && st.hands[s].length === 0) { st.safe[s] = true; st.order.push(s); CR.toast(st, st.names[s] + ' is safe!', 'gold'); }
    const left = inGame(st);
    if (left.length <= 1) {
      const g = left[0];
      st.letters[g]++;
      const word = WORD.slice(0, st.letters[g]);
      const over = st.letters[g] >= WORD.length;
      st.result = {
        title: over ? st.names[g] + ' is the GADHA!' : st.names[g] + ' holds the Queen — ' + word,
        sub: over ? 'Game over · ' + st.names[st.order[0]] + ' finished first' : 'Spell GADHA and you lose the game',
        winners: [st.order[0]],
        head: ['Player', 'Letters'],
        rows: st.names.map((nm, s) => [nm, WORD.slice(0, st.letters[s]) || '—']),
      };
      st.phase = over ? 'gameOver' : 'roundEnd';
      CR.ev(st, 'win', { seat: st.order[0] });
      return true;
    }
    return false;
  }
  function target(st, s) { return CR.nextSeat(st.n, s, (x) => !st.safe[x] && x !== s); }
  const game = {
    id: 'gadha', name: 'Gadha', full: 'Gadha Chor', tag: 'Draw, pair off, dodge the Queen',
    min: 2, max: 8, def: 5, art: ['12S', '12H', '12D'],
    options: [],
    rules: 'One Queen is taken out, so one Queen is left without a partner. All cards are dealt and everyone throws away their pairs. On your turn draw one face-down card from the next player. If it makes a pair, the pair is thrown away. Empty your hand and you are safe. The last player holding the lone Queen gets a letter — spell GADHA and you are the Gadha.',
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), letters: Array(n).fill(0), round: 0, ev: [] };
      deal(st);
      return st;
    },
    next(st) { deal(st); },
    tick(st) {
      if (st.phase === 'pairs') {
        for (let s = 0; s < st.n; s++) stripPairs(st, s);
        CR.ev(st, 'collect', { seat: -1 });
        st.phase = 'pick';
        if (markSafe(st)) return;
        if (st.safe[st.turn]) st.turn = CR.nextSeat(st.n, st.turn, (x) => !st.safe[x]);
        return;
      }
      if (st.phase === 'match') {
        const s = st.turn;
        if (stripPairs(st, s)) CR.ev(st, 'collect', { seat: -1 });
        st.phase = 'pick';
        if (markSafe(st)) return;
        st.turn = CR.nextSeat(st.n, s, (x) => !st.safe[x]);
      }
    },
    turn(st) { return st.phase === 'pick' ? [st.turn] : []; },
    act(st, s, a) {
      if (a.type === 'shuffle') {
        if (st.safe[s]) return 'You are safe';
        CR.shuffle(st.hands[s]);
        CR.ev(st, 'shuffle');
        return null;
      }
      if (st.phase !== 'pick' || s !== st.turn) return 'Not your turn';
      const t = target(st, s);
      if (t < 0) return 'Nobody to draw from';
      const c = CR.take(st.hands[t], a.u);
      if (!c) return 'Pick one of their cards';
      st.hands[s].push(c);
      st.lastPick = { from: t, to: s, u: c.u };
      CR.ev(st, 'draw', { seat: s });
      const pairs = st.hands[s].some((x) => x !== c && x.r === c.r);
      st.phase = 'match';
      st.wait = pairs ? 900 : 350;
      return null;
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      return {
        phase: st.phase, me: seat, n: st.n, turn: st.turn, target: st.phase === 'pick' ? target(st, st.turn) : -1,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(s === seat ? h : CR.sortHand(h)) : CR.hidAll(h))),
        pairs: CR.visAll(st.pairs), safe: st.safe.slice(), lastPick: st.lastPick,
        players: st.names.map((_, s) => ({ score: WORD.slice(0, st.letters[s]), sub: st.safe[s] ? 'Safe' : st.hands[s].length + ' cards', dim: st.safe[s] })),
        hud: [['Round', st.round], ['Playing', inGame(st).length]],
        result: end ? st.result : null,
      };
    },
    bot(v) {
      const h = v.hands[v.target];
      return { type: 'pick', u: CR.pick(h).u };
    },
    ui: {
      layout(v, ctx) {
        const piles = [];
        v.hands.forEach((h, s) => {
          if (!h.length) return;
          if (s === v.me) piles.push(CR.L.myHand(ctx, s, h, { selectable: false, sp: 0.4, reorder: true, markUids: v.lastPick && v.lastPick.to === s ? [v.lastPick.u] : null }));
          else {
            const isT = v.turn === v.me && v.target === s && v.phase === 'pick';
            piles.push(CR.L.oppHand(ctx, s, h, isT ? { scale: 0.72, sp: 0.42, maxW: 0.5, tap: true, glow: true, z: 30, x: Math.min(0.78, Math.max(0.22, CR.toward(ctx.spot(s), 0.38).x)), y: CR.toward(ctx.spot(s), 0.38).y, angle: 0 } : null));
          }
        });
        piles.push({ id: 'pairs', cards: v.pairs, x: 0.5, y: 0.47, kind: 'stack', scale: 0.62, z: 2, messy: true });
        return { piles, spawn: { x: 0.5, y: 0.45 } };
      },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.safe && v.safe[v.me]) return 'You are safe!';
        if (v.phase === 'pick' && v.turn === v.me) return 'Draw a card from ' + 'the highlighted hand';
        if (v.phase === 'pick' && v.target === v.me) return 'They are drawing from your hand…';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (v.phase === 'pick' && v.turn === v.me && pile === 'hand' + v.target) return { action: { type: 'pick', u } };
        return null;
      },
      tapPile() { return null; },
      buttons(v) {
        if (v.me < 0 || (v.safe && v.safe[v.me])) return [];
        return [{ label: 'Shuffle my hand', act: { type: 'shuffle' } }];
      },
      reorder(v, u, toIdx, ctx) {},
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
