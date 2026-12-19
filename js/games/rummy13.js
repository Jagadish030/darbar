/* 13 Card Indian Rummy — Points / Pool / Deals */
(function (G) {
  const CR = G.CR, M = CR.Melds;
  const RU = { openPile: (...a) => openPile(...a), showHistory: (...a) => showHistory(...a) };
  const val = (c) => (c.s === 'J' ? 0 : c.r === 1 || c.r >= 10 ? 10 : c.r);
  const jok = (wr) => (c) => c.s === 'J' || c.r === wr;
  const opt = (wr, soft) => ({ isJoker: jok(wr), aceHigh: true, value: val, rummyRule: true, cap: 80, soft });
  const active = (st, s) => !st.out[s] && !st.dropped[s];
  const pens = (o) => (o.mode === 'pool' && +o.pool >= 201 ? [25, 50] : [20, 40]);

  /* jokers that the solver left over (worth 0) go into groups they keep valid */
  function fitJokers(groups, left, o) {
    if (!left.length) return groups;
    if (left.length >= 3) { groups.push(left.slice()); return groups; }
    const pures = () => groups.filter((g) => M.classify(g, o) === 'pure').length;
    for (const c of left) {
      let t = groups.find((g) => { const k = M.classify(g, o); return k && k !== 'pure' && M.classify(g.concat([c]), o); });
      if (!t && pures() > 1) t = groups.find((g) => M.classify(g, o) === 'pure' && M.classify(g.concat([c]), o));
      if (!t) return null;
      t.push(c);
    }
    return groups;
  }
  /* a legal declaration for exactly these 13 cards, however the player grouped them, or null */
  function arrange(cards, wr) {
    const o = opt(wr, false);
    const r = M.solve(cards, o, 80000);
    if (r.score !== 0 || r.pure < 1 || r.seqs < 2) return null;
    const g = fitJokers(r.groups.map((x) => x.slice()), r.rest, o);
    if (!g) return null;
    let pure = 0, seqs = 0;
    for (const x of g) { const k = M.classify(x, o); if (!k) return null; if (k === 'pure') pure++; if (k !== 'set') seqs++; }
    return pure >= 1 && seqs >= 2 ? g : null;
  }
  /* points for a hand exactly as the player grouped it: with no pure sequence every card counts,
     with a pure but no second sequence everything except the pure run counts, otherwise only loose cards.
     Jokers (printed and wild) are always worth 0. */
  function handPoints(groups, wr) {
    const o = opt(wr);
    const kinds = groups.map((g) => (g.length >= 3 ? M.classify(g, o) : null));
    let pure = 0, seqs = 0;
    kinds.forEach((k) => { if (k === 'pure') { pure++; seqs++; } else if (k === 'seq') seqs++; });
    let pts = 0;
    groups.forEach((g, i) => {
      const k = kinds[i];
      const counts = !pure ? true : seqs < 2 ? k !== 'pure' : !k;
      if (counts) pts += CR.sum(g, (c) => (o.isJoker(c) ? 0 : val(c)));
    });
    return { pts: Math.min(80, pts), pure, seqs };
  }
  function checkGroups(groups, wr) {
    const o = opt(wr);
    let pure = 0, seqs = 0;
    for (const g of groups) { const k = M.classify(g, o); if (!k) return false; if (k === 'pure') pure++; if (k !== 'set') seqs++; }
    return pure >= 1 && seqs >= 2;
  }

  function deal(st) {
    const n = st.n;
    st.round++;
    const live = st.out.filter((x) => !x).length;
    const decks = st.o.decks === 'auto' ? (live <= 2 ? 1 : live <= 6 ? 2 : 3) : +st.o.decks;
    const deck = CR.makeDeck({ decks, jokers: +st.o.jokers ? 1 : 0 });
    st.dealer = CR.nextSeat(n, st.dealer, (s) => !st.out[s]);
    st.hands = Array.from({ length: n }, () => []);
    for (let i = 0; i < 13; i++) for (let s = 0; s < n; s++) if (!st.out[s]) st.hands[s].push(deck.pop());
    st.wild = deck.pop();
    st.wildRank = st.wild.s === 'J' ? 1 : st.wild.r;
    st.discard = [deck.pop()];
    st.dby = {};
    st.stock = deck;
    st.dropped = Array(n).fill(false);
    st.pen = Array(n).fill(null);
    st.drew = Array(n).fill(false);
    st.picks = Array.from({ length: n }, () => []);
    st.finish = null;
    st.result = null;
    st.shown = null; st.subm = null; st.alarm = 0; st.winner = -1; st.winGroups = null;
    st.turn = CR.nextSeat(n, st.dealer, (s) => !st.out[s]);
    st.phase = 'draw';
    CR.ev(st, 'deal');
  }

  function advance(st) {
    const alive = [];
    for (let s = 0; s < st.n; s++) if (active(st, s)) alive.push(s);
    if (alive.length <= 1) return endRound(st, alive[0]);
    st.turn = CR.nextSeat(st.n, st.turn, (s) => active(st, s));
    st.phase = 'draw';
  }

  function endRound(st, winner, groups) {
    const n = st.n, pts = Array(n).fill(null), why = Array(n).fill('');
    st.phase = 'scoring';
    for (let s = 0; s < n; s++) {
      if (st.out[s]) continue;
      if (s === winner) pts[s] = 0;
      else if (st.pen[s] != null) pts[s] = st.pen[s];
      else {
        const auto = M.solve(st.hands[s], opt(st.wildRank, false), 15000);
        let p = Math.min(80, Math.round(auto.score)), pure = auto.pure, seqs = auto.seqs;
        const mine = st.subm && st.subm[s];
        if (mine) { const hp = handPoints(mine, st.wildRank); if (hp.pts < p) { p = hp.pts; pure = hp.pure; seqs = hp.seqs; } }
        pts[s] = p;
        why[s] = p === 0 ? '' : !pure ? 'no pure sequence, all cards count' : seqs < 2 ? 'no second sequence' : '';
      }
    }
    const o = st.o;
    let over = false, champ = winner;
    if (o.mode === 'points') {
      let won = 0;
      for (let s = 0; s < n; s++) if (pts[s] != null && s !== winner) { st.chips[s] -= pts[s]; won += pts[s]; }
      st.chips[winner] += won;
    } else {
      for (let s = 0; s < n; s++) if (pts[s] != null) st.total[s] += pts[s];
      if (o.mode === 'pool') {
        for (let s = 0; s < n; s++) if (!st.out[s] && st.total[s] >= +o.pool) st.out[s] = true;
        const left = [];
        for (let s = 0; s < n; s++) if (!st.out[s]) left.push(s);
        if (left.length <= 1) {
          over = true;
          champ = left.length ? left[0] : st.total.indexOf(Math.min(...st.total));
        }
      } else if (st.round >= +o.deals) {
        over = true;
        champ = st.total.indexOf(Math.min(...st.total));
      }
    }
    const rows = [];
    for (let s = 0; s < n; s++) {
      const note = s === winner ? 'Declared' : st.out[s] && pts[s] == null ? 'Eliminated' : st.pen[s] === 80 ? 'Wrong show' : st.pen[s] != null ? 'Dropped' : '';
      rows.push([st.names[s] + (note ? ' · ' + note : '') + (why[s] ? ' · ' + why[s] : ''), pts[s] == null ? '—' : pts[s], o.mode === 'points' ? (st.chips[s] >= 0 ? '+' : '') + st.chips[s] : st.total[s] + (o.mode === 'pool' && st.out[s] ? ' ✕' : '')]);
    }
    st.result = {
      title: over ? st.names[champ] + ' wins the game' : st.names[winner] + ' wins the deal',
      sub: o.mode === 'pool' ? 'Pool ' + o.pool + ' · players reaching ' + o.pool + ' are out' : o.mode === 'deals' ? 'Deal ' + st.round + ' of ' + o.deals : 'Points rummy · 1 chip per point',
      head: ['Player', 'Points', o.mode === 'points' ? 'Chips' : 'Total'],
      rows,
      winners: [over ? champ : winner],
      show: groups ? { name: st.names[winner], groups: groups.map((g) => g.map(CR.vis)) } : null,
    };
    st.phase = over ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: over ? champ : winner });
  }

  /* after a valid declare everyone else gets a short window to arrange their cards for the count */
  function startShowing(st, winner, groups) {
    const pending = [];
    for (let s = 0; s < st.n; s++) if (s !== winner && active(st, s)) pending.push(s);
    if (!pending.length) return endRound(st, winner, groups);
    st.phase = 'showing';
    st.winner = winner; st.winGroups = groups;
    st.shown = Array(st.n).fill(true);
    pending.forEach((s) => (st.shown[s] = false));
    st.subm = Array(st.n).fill(null);
    const ms = (+st.o.showTime || 45) * 1000;
    st.alarm = Date.now() + ms; st.alarmTotal = ms;
    CR.ev(st, 'show', { seat: winner });
  }
  function reshuffle(st) {
    const top = st.discard.pop();
    st.stock = CR.shuffle(st.discard);
    st.discard = [top];
    CR.ev(st, 'shuffle');
    CR.toast(st, 'Stock reshuffled');
  }

  const game = {
    id: 'rummy13', name: 'Rummy', full: '13 Card Rummy', tag: 'Indian rummy · Points, Pool, Deals',
    min: 2, max: 6, def: 4, art: ['1S', '2S', '3S', '0J'],
    options: [
      { k: 'mode', l: 'Format', c: [['pool', 'Pool'], ['points', 'Points'], ['deals', 'Deals']], d: 'pool' },
      { k: 'pool', l: 'Pool score', c: [[61, '61'], [101, '101'], [151, '151'], [201, '201'], [251, '251'], [301, '301']], d: 101, when: { mode: 'pool' } },
      { k: 'deals', l: 'Number of deals', c: [[2, '2'], [3, '3'], [6, '6']], d: 2, when: { mode: 'deals' } },
      { k: 'decks', l: 'Decks', c: [['auto', 'Auto'], [1, '1'], [2, '2'], [3, '3']], d: 'auto' },
      { k: 'jokers', l: 'Printed jokers', c: [[1, 'On'], [0, 'Off']], d: 1 },
      { k: 'showTime', l: 'Time to arrange after a declare', c: [[30, '30 s'], [45, '45 s'], [60, '1 min']], d: 45 },
    ],
    rules: 'Make 13 cards into valid groups. You need at least two sequences, and one of them must be pure (no joker). The cut card under the stock is the wild joker: every card of that rank is wild, as are printed jokers. On your turn take a card from the stock or the open pile, then discard. To finish, select your 14th card and tap Declare. Card points: A, K, Q, J, 10 = 10; others face value; max 80. Drop before drawing = 20 (25 in Pool 201+), after = 40 (50). Wrong declaration = 80.',
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), total: Array(n).fill(0), chips: Array(n).fill(0), out: Array(n).fill(false), round: 0, dealer: CR.rint(n), ev: [] };
      deal(st);
      return st;
    },
    next(st) { deal(st); },
    turn(st) {
      if (st.phase === 'showing') { const t = []; for (let s = 0; s < st.n; s++) if (!st.shown[s]) t.push(s); return t; }
      return st.phase === 'draw' || st.phase === 'discard' ? [st.turn] : [];
    },
    tick(st) { if (st.phase === 'showing') { st.alarm = 0; endRound(st, st.winner, st.winGroups); } },
    act(st, seat, a) {
      if (a && a.type === 'arrange') {
        if (st.phase !== 'showing') return 'Nothing to arrange right now';
        if (st.shown[seat]) return null;
        const h = st.hands[seat], by = {};
        h.forEach((c) => (by[c.u] = c));
        const used = new Set();
        const groups = (a.groups || []).map((g) => (g || []).map((u) => by[u]).filter((c) => c && !used.has(c.u) && used.add(c.u))).filter((g) => g.length);
        const left = h.filter((c) => !used.has(c.u));
        if (left.length) groups.push(left);
        st.subm[seat] = groups;
        if (a.final) {
          st.shown[seat] = true;
          if (st.shown.every(Boolean)) { st.alarm = 0; endRound(st, st.winner, st.winGroups); }
        }
        return null;
      }
      if (seat !== st.turn || (st.phase !== 'draw' && st.phase !== 'discard')) return 'Not your turn';
      const h = st.hands[seat];
      const isJ = jok(st.wildRank);
      if (a.type === 'draw') {
        if (st.phase !== 'draw') return 'You already picked a card';
        let c;
        if (a.from === 'discard') {
          const top = st.discard[st.discard.length - 1];
          if (!top) return 'Open pile is empty';
          if (isJ(top) && st.discard.length > 1) return 'You cannot pick a joker from the open pile';
          c = st.discard.pop();
          st.picks[seat].push(CR.vis(c));
        } else {
          if (!st.stock.length) reshuffle(st);
          c = st.stock.pop();
        }
        h.push(c);
        st.drew[seat] = true;
        st.phase = 'discard';
        CR.ev(st, 'draw', { seat });
        return null;
      }
      if (a.type === 'drop') {
        if (st.phase !== 'draw') return 'You can only drop before picking a card';
        const p = pens(st.o);
        st.pen[seat] = st.drew[seat] ? p[1] : p[0];
        st.dropped[seat] = true;
        CR.toast(st, st.names[seat] + ' dropped (' + st.pen[seat] + ')');
        advance(st);
        return null;
      }
      if (a.type === 'discard') {
        if (st.phase !== 'discard') return 'Pick a card first';
        const c = CR.take(h, a.u);
        if (!c) return 'Card not in hand';
        st.discard.push(c);
        st.dby[c.u] = seat;
        CR.ev(st, 'play', { seat });
        advance(st);
        return null;
      }
      if (a.type === 'declare') {
        if (st.phase !== 'discard') return 'Pick a card first';
        const fi = CR.findIdx(h, a.u);
        if (fi < 0) return 'Card not in hand';
        const rest = h.filter((c) => c.u !== a.u);
        const groups = (a.groups || []).map((g) => g.map((u) => rest.find((c) => c.u === u)).filter(Boolean));
        const flat = groups.flat();
        let good = flat.length === 13 && new Set(flat.map((c) => c.u)).size === 13 && checkGroups(groups, st.wildRank) ? groups : null;
        // the cards decide, not how they happen to be grouped on screen
        if (!good) good = arrange(rest, st.wildRank);
        if (good) {
          st.finish = h.splice(fi, 1)[0];
          CR.toast(st, st.names[seat] + ' declared!', 'gold');
          startShowing(st, seat, good);
        } else {
          const c = h.splice(fi, 1)[0];
          st.discard.push(c);
          st.dby[c.u] = seat;
          st.pen[seat] = 80;
          st.dropped[seat] = true;
          CR.toast(st, st.names[seat] + ' made a wrong show (80)', 'bad');
          advance(st);
        }
        return null;
      }
      return 'Unknown move';
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const o = st.o;
      return {
        phase: st.phase, turn: st.turn, me: seat, n: st.n, round: st.round, mode: o.mode,
        wild: CR.vis(st.wild), wildRank: st.wildRank,
        stock: CR.hidAll(st.stock), discard: CR.visAll(st.discard), dby: st.discard.map((c) => (st.dby && st.dby[c.u] != null ? st.dby[c.u] : -1)), finish: st.finish ? CR.vis(st.finish) : null,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(h) : CR.hidAll(h))),
        picks: st.picks,
        players: st.names.map((_, s) => ({
          score: o.mode === 'points' ? (st.chips[s] >= 0 ? '+' : '') + st.chips[s] : st.total[s] + (o.mode === 'pool' ? '/' + o.pool : ''),
          status: st.out[s] ? 'Out' : st.dropped[s] ? (st.pen[s] === 80 ? 'Wrong show' : 'Dropped') : '',
          dealer: s === st.dealer, dim: st.out[s] || st.dropped[s],
        })),
        hud: [['Joker', CR.cardName(st.wild.s === 'J' ? { r: 1, s: 'S' } : st.wild).replace(/[♠♥♦♣]/, '') + 's'], [o.mode === 'pool' ? 'Pool' : o.mode === 'deals' ? 'Deal' : 'Points', o.mode === 'pool' ? o.pool : o.mode === 'deals' ? st.round + '/' + o.deals : 'Deal ' + st.round]],
        result: end ? st.result : null,
        showing: st.phase === 'showing' ? { winner: st.winner, name: st.names[st.winner], groups: st.winGroups.map((g) => CR.visAll(g)), done: st.shown.slice() } : null,
      };
    },
    bot(v, lvl) {
      if (v.phase === 'showing') return { type: 'arrange', final: true, groups: bestCards(v.hands[v.me], v.wildRank).map((g) => g.map((c) => c.u)) };
      const me = v.me, hand = v.hands[me];
      const so = opt(v.wildRank, true);
      const isJ = jok(v.wildRank);
      const nextS = (() => { for (let k = 1; k < v.n; k++) { const s = (me + k) % v.n; if (!v.players[s].dim) return s; } return -1; })();
      const danger = (c) => {
        if (lvl !== 'hard' || nextS < 0) return 0;
        let d = 0;
        for (const p of v.picks[nextS] || []) if (p.r === c.r || (p.s === c.s && Math.abs(p.r - c.r) <= 2)) d += 3;
        return d;
      };
      const evalDiscards = (cards) => cards.map((c) => ({ c, sc: M.solve(cards.filter((x) => x !== c), so, 2500).score + danger(c) - (isJ(c) ? -50 : 0) }))
        .sort((a, b) => a.sc - b.sc);
      if (v.phase === 'draw') {
        const top = v.discard[v.discard.length - 1];
        if (top && !(isJ(top) && v.discard.length > 1)) {
          const cur = M.solve(hand, so, 3000).score;
          const withTop = hand.concat([top]);
          const best = evalDiscards(withTop).find((x) => x.c !== top);
          const gain = cur - best.sc;
          const want = isJ(top) ? 1 : lvl === 'easy' ? 9 : lvl === 'hard' ? 2.5 : 4;
          if (gain >= want && !(lvl === 'easy' && CR.rng() < 0.35)) return { type: 'draw', from: 'discard' };
        }
        return { type: 'draw', from: 'stock' };
      }
      // discard phase: try to declare
      const ranked = evalDiscards(hand);
      if (ranked[0].sc < 6) {
        for (const cand of ranked.slice(0, 4)) {
          const groups = arrange(hand.filter((c) => c !== cand.c), v.wildRank);
          if (groups) return { type: 'declare', u: cand.c.u, groups: groups.map((g) => g.map((c) => c.u)) };
        }
      }
      let choice = ranked[0].c;
      if (lvl === 'easy' && CR.rng() < 0.3) choice = CR.pick(ranked.slice(0, 4)).c;
      if (isJ(choice)) choice = (ranked.find((x) => !isJ(x.c)) || ranked[0]).c;
      return { type: 'discard', u: choice.u };
    },
    ui: {
      layout(v, ctx) {
        const piles = [];
        const L = ctx.local;
        const mine = v.me >= 0 ? v.hands[v.me] : null;
        const myTurn = v.turn === v.me && (v.phase === 'draw' || v.phase === 'discard');
        if (v.showing) {
          const o = opt(v.wildRank);
          const gs = v.showing.groups;
          piles.push({ id: 'show', cards: gs.flat(), x: 0.5, y: 0.45, kind: 'fanH', scale: 0.62, sp: 0.34, maxW: 0.9, z: 6,
            groups: gs.map((g) => { const k = M.classify(g, o); return { n: g.length, text: k === 'pure' ? 'Pure ✓' : k === 'seq' ? 'Seq ✓' : k === 'set' ? 'Set ✓' : '', cls: 'ok' }; }) });
          if (v.finish) piles.push({ id: 'finish', cards: [v.finish], x: 0.5, y: 0.29, kind: 'stack', scale: 0.62, z: 4 });
        }
        if (!v.showing) piles.push({ id: 'wild', cards: [v.wild], x: 0.36, y: 0.43, kind: 'stack', angle: 90, scale: 0.86, z: 3 });
        if (!v.showing) piles.push({ id: 'stock', cards: v.stock, x: 0.4, y: 0.43, kind: 'stack', scale: 0.92, z: 4, tap: myTurn && v.phase === 'draw', glow: myTurn && v.phase === 'draw', label: v.stock.length + '' });
        if (!v.showing) piles.push(...RU.openPile(v, ctx, { x: 0.645, y: 0.43, tap: myTurn && v.phase === 'draw' }));
        if (!v.showing && (v.finish || (myTurn && v.phase === 'discard'))) piles.push({ id: 'finish', cards: v.finish ? [v.finish] : [], x: 0.5, y: 0.62, kind: 'stack', scale: 0.8, slot: 'Finish', z: 4, tap: myTurn, drop: myTurn && v.phase === 'discard' });
        v.hands.forEach((h, s) => {
          if (s === v.me || !h.length) return;
          if (v.showing && s === v.showing.winner) return; // their cards are laid out face up in the middle
          piles.push(CR.L.oppHand(ctx, s, h, v.phase === 'roundEnd' || v.phase === 'gameOver' ? { scale: 0.5, sp: 0.3, maxW: 0.36 } : null));
        });
        if (mine) {
          const o = opt(v.wildRank);
          const by = {};
          mine.forEach((c) => (by[c.u] = c));
          const flat = handOrder(L, mine, (h) => initOrder(h, v.wildRank), (ord, fresh, LL) => placeDrawn(ord, fresh, LL, mine, v.wildRank)).map((u) => by[u]);
          const segs = segment(flat, (cs) => M.classify(cs, o), true);
          const meta = segs.map((g) => {
            const pts = CR.sum(g.cards, (c) => (o.isJoker(c) ? 0 : val(c)));
            const k = g.kind;
            // a would-be set with a suit repeated (two decks) is not a set: say why
            const nat = g.cards.filter((c) => !o.isJoker(c));
            const dupSet = !k && g.cards.length >= 3 && g.cards.length <= 4 && nat.length >= 2 && nat.every((c) => c.r === nat[0].r) && new Set(nat.map((c) => c.s)).size < nat.length;
            return { n: g.cards.length, text: k === 'pure' ? 'Pure ✓' : k === 'seq' ? 'Seq ✓' : k === 'set' ? 'Set ✓' : dupSet ? 'Same suit twice' : pts ? pts + ' pts' : '', cls: k ? 'ok' : 'bad' };
          });
          piles.push(CR.L.myHand(ctx, v.me, flat, { groups: meta, reorder: true, sp: 0.36 }));
        }
        return { piles, spawn: { x: 0.4, y: 0.43 } };
      },
      status(v, ctx) {
        if (v.showing) {
          if (v.me < 0) return '{s}s · ' + v.showing.name + ' declared · others arranging';
          if (v.me === v.showing.winner) return '{s}s · You declared! Others are arranging';
          if (v.showing.done[v.me]) return '{s}s · Done · waiting for the others';
          return '{s}s · ' + v.showing.name + ' declared · arrange, then tap Done';
        }
        if (v.me < 0) return 'Watching';
        if (v.turn !== v.me) return '';
        if (v.phase === 'draw') return 'Your turn · take from the stock or the open pile';
        if (v.phase === 'discard') return 'Select a card to discard, or Declare to finish';
        return '';
      },
      tapCard(v, u, ctx, pileId) {
        if (pileId === 'discardOld') { RU.showHistory(v); return null; }
        if (pileId === 'stock' || pileId === 'discard') return game.ui.tapPile(v, pileId, ctx);
        if (pileId === 'hand' + v.me) { toggle(ctx.sel, u); return { redraw: true }; }
        if (pileId === 'finish') return game.ui.tapPile(v, 'finish', ctx);
        return null;
      },
      tapPile(v, id, ctx) {
        const myTurn = v.turn === v.me;
        if (!myTurn) return null;
        if (v.phase === 'draw' && (id === 'stock' || id === 'discard')) return { action: { type: 'draw', from: id } };
        if (id === 'discardOld') { RU.showHistory(v); return null; }
        if (v.phase === 'discard' && id === 'discard' && ctx.sel.size === 1) return { action: { type: 'discard', u: [...ctx.sel][0] }, clear: true };
        if (v.phase === 'discard' && id === 'finish' && ctx.sel.size === 1) return declareAct(v, ctx);
        return null;
      },
      buttons(v, ctx) {
        const b = [];
        if (v.me < 0 || !v.hands[v.me]) return b;
        const myTurn = v.turn === v.me;
        b.push({ label: 'Sort', fn: () => { sortGroups(v, ctx); } });
        b.push({ label: 'Auto', hint: true, fn: () => { autoGroups(v, ctx); } });
        if (v.showing) {
          if (v.me !== v.showing.winner && !v.showing.done[v.me]) b.push({ label: 'Done', primary: true, make: () => arrangeAct(v, ctx, true) });
          return b;
        }
        if (v.discard.length > 1) b.push({ label: 'Discards', fn: () => RU.showHistory(v) });
        if (myTurn && v.phase === 'draw') b.push({ label: 'Drop', danger: true, confirm: 'Drop this deal?', act: { type: 'drop' } });
        if (myTurn && v.phase === 'discard' && ctx.sel.size === 1) {
          b.push({ label: 'Discard', primary: true, act: { type: 'discard', u: [...ctx.sel][0] }, clear: true });
          const fin = [...ctx.sel][0];
          b.push({ label: 'Declare', gold: true, confirm: declareWarn(v, fin), make: () => declareAct(v, ctx, fin).action, clear: true });
        }
        return b;
      },
      reorder(v, u, toIdx, ctx) { reorderIn(ctx.local, u, toIdx); },
      // just before the arrange window closes, hand in whatever is on screen
      autoAct(v, ctx, left) {
        if (!v.showing || v.me < 0 || v.showing.done[v.me] || left > 1600) return null;
        const key = 'sent' + v.round;
        if (ctx.local[key]) return null;
        ctx.local[key] = true;
        return arrangeAct(v, ctx, false);
      },
      /* a hand card dragged onto the table: drop it on the open pile, or on Finish to declare */
      dropCard(v, u, to, ctx) {
        if (v.turn !== v.me || v.phase !== 'discard') return null;
        if (to === 'finish') return { confirm: declareWarn(v, u), label: 'Declare', action: declareAct(v, ctx, u).action };
        return { action: { type: 'discard', u } };
      },
      dropHint(v) { return v.turn === v.me && v.phase === 'discard' ? 'discard' : null; },
    },
  };

  function toggle(set, u) { if (set.has(u)) set.delete(u); else set.add(u); }
  /* your hand is one row, in the order you put it. The game never asks you to "group":
     it reads the row and finds the best sets and sequences in it, left to right. */
  function handOrder(L, hand, init, place) {
    const have = new Set(hand.map((c) => c.u));
    if (!L.order) L.order = L.groups ? L.groups.flat() : init ? init(hand) : CR.sortHand(hand).map((c) => c.u);
    delete L.groups;
    let o = L.order.filter((u) => have.has(u));
    const seen = new Set(o);
    const fresh = hand.filter((c) => !seen.has(c.u));
    if (fresh.length) o = place ? place(o, fresh, L) : o.concat(fresh.map((c) => c.u));
    return (L.order = o);
  }
  /* how good a row looks: cards covered by melds, minus loose points */
  function rowScore(row, o) {
    let sc = 0;
    for (const g of segment(row, (cs) => M.classify(cs, o), true)) sc += g.kind ? g.cards.length * 100 + (g.kind === 'pure' ? 6 : g.kind === 'seq' ? 3 : 0) : -CR.sum(g.cards, (c) => (o.isJoker(c) ? 0 : val(c)));
    return sc;
  }
  /* a card you draw: if you have not rearranged by hand, the hand re-sorts (pure, sequence, set);
     if you have, the card slips into the spot where it fits best and nothing else moves */
  function placeDrawn(order, fresh, L, hand, wr) {
    const o = opt(wr), by = {};
    hand.forEach((c) => (by[c.u] = c));
    if (!L.manual) return sortCards(hand, wr).flatMap((g) => orderGroup(g, o).map((c) => c.u));
    let row = order.slice();
    for (const c of fresh) {
      let best = row.length, bs = -1e9;
      for (let i = 0; i <= row.length; i++) {
        const t = row.slice(0, i).concat([c.u], row.slice(i));
        // among equally good spots, sit next to a card of the same suit and the nearest rank
        const nb = by[row[i - 1]], na = by[row[i]];
        const near = (x) => (x && x.s === c.s ? 1 / (1 + Math.abs(x.r - c.r)) : 0) + (x && x.r === c.r ? 0.5 : 0);
        const sc = rowScore(t.map((u) => by[u]), o) + 0.4 * Math.max(near(nb), near(na)) + (nb && nb.s === c.s && nb.r < c.r ? 0.05 : 0);
        if (sc > bs) { bs = sc; best = i; }
      }
      row.splice(best, 0, c.u);
      // the run it joined reads low to high again, jokers in the gaps
      let at = 0;
      for (const g of segment(row.map((u) => by[u]), (cs) => M.classify(cs, o), true)) {
        const n = g.cards.length;
        if (g.kind && g.kind !== 'set' && g.cards.some((x) => x.u === c.u)) { row.splice(at, n, ...orderGroup(g.cards, o).map((x) => x.u)); break; }
        at += n;
      }
    }
    return row;
  }
  /* split a row into groups without reordering it: cover as many cards as possible with valid melds,
     prefer one long run to two short ones, and (rummy) make sure a pure + a second sequence show up */
  function segment(cards, kindOf, rule) {
    const n = cards.length, NEG = -1e9;
    const kind = {};
    for (let i = 0; i < n; i++) for (let j = i + 3; j <= n; j++) kind[i * 32 + j] = kindOf(cards.slice(i, j));
    const dp = Array.from({ length: n + 1 }, () => new Array(6).fill(NEG));
    const bk = Array.from({ length: n + 1 }, () => new Array(6).fill(null));
    dp[0][0] = 0;
    const relax = (j, st, sc, b) => { if (sc > dp[j][st]) { dp[j][st] = sc; bk[j][st] = b; } };
    for (let i = 0; i < n; i++)
      for (let st = 0; st < 6; st++) {
        const cur = dp[i][st];
        if (cur === NEG) continue;
        relax(i + 1, st, cur - 1, { i, st, k: null });
        const p = Math.floor(st / 3), q = st % 3;
        for (let j = i + 3; j <= n; j++) {
          const k = kind[i * 32 + j];
          if (!k) continue;
          const np = Math.min(1, p + (k === 'pure' ? 1 : 0)), nq = Math.min(2, q + (k === 'set' ? 0 : 1));
          relax(j, np * 3 + nq, cur + (j - i) * 100 - 1, { i, st, k });
        }
      }
    let best = 0, bs = NEG;
    for (let st = 0; st < 6; st++) {
      if (dp[n][st] === NEG) continue;
      const sc = dp[n][st] + (rule && st >= 5 ? 50 : 0);
      if (sc > bs) { bs = sc; best = st; }
    }
    const segs = [];
    for (let j = n, st = best; j > 0; ) { const b = bk[j][st]; segs.unshift({ cards: cards.slice(b.i, j), kind: b.k }); j = b.i; st = b.st; }
    // loose cards next to each other read as one group
    const out = [];
    for (const g of segs) {
      const last = out[out.length - 1];
      if (!g.kind && last && !last.kind) last.cards = last.cards.concat(g.cards);
      else out.push({ cards: g.cards.slice(), kind: g.kind });
    }
    // keep a would-be set (same rank, 3+ cards) apart from the loose cards around it, so its label can explain
    const res = [];
    for (const g of out) {
      if (g.kind) { res.push(g); continue; }
      let cur = [];
      const flush = () => { if (cur.length) res.push({ cards: cur, kind: null }); cur = []; };
      for (let i = 0; i < g.cards.length; ) {
        let j = i;
        while (j < g.cards.length && g.cards[j].r === g.cards[i].r && g.cards[j].s !== 'J') j++;
        if (j - i >= 3) { flush(); res.push({ cards: g.cards.slice(i, j), kind: null }); i = j; }
        else { cur.push(g.cards[i]); i++; }
      }
      flush();
    }
    // merge plain loose neighbours back together
    const fin = [];
    for (const g of res) {
      const last = fin[fin.length - 1];
      const sameRank = (cs) => cs.length >= 3 && cs.every((c) => c.r === cs[0].r && c.s !== 'J');
      if (!g.kind && last && !last.kind && !sameRank(g.cards) && !sameRank(last.cards)) last.cards = last.cards.concat(g.cards);
      else fin.push(g);
    }
    return fin;
  }
  function initOrder(hand, wr) {
    const o = opt(wr);
    return sortCards(hand, wr).flatMap((g) => orderGroup(g, o).map((c) => c.u));
  }
  /* tidy a hand: jokers (printed and wild) move to the groups they complete, and a stray card that
     spoils a group is set aside. Looks two moves ahead, so "drop the stray, slot the joker" is found. */
  function fitWilds(groups, o) {
    const val1 = (g) => { if (g.length < 3) return 0; const k = M.classify(g, o); return k ? g.length * 10 + (k === 'pure' ? 4 : 0) : 0; };
    const worth = (gs) => gs.reduce((t, g) => t + val1(g), 0) - gs.filter((g) => g.length).length * 0.1;
    const moves = (gs) => {
      const out = [];
      gs.forEach((g, gi) => g.forEach((c) => {
        if (o.isJoker(c)) gs.forEach((_, hi) => { if (hi !== gi) out.push([c.u, gi, hi]); });
        if (g.length > 1) out.push([c.u, gi, -1]); // set aside on its own
      }));
      return out;
    };
    const apply = (gs, [u, gi, hi]) => {
      const t = gs.map((x) => x.slice());
      const ci = t[gi].findIndex((c) => c.u === u);
      if (ci < 0) return null;
      const [c] = t[gi].splice(ci, 1);
      if (hi < 0) t.push([c]); else t[hi].push(c);
      return t.filter((g) => g.length);
    };
    for (let round = 0; round < 8; round++) {
      const base = worth(groups);
      let best = null, bestW = base + 0.05;
      const m1 = moves(groups);
      for (const m of m1) { const t = apply(groups, m); if (t) { const w = worth(t); if (w > bestW) { bestW = w; best = t; } } }
      if (!best)
        for (const m of m1) {
          const t = apply(groups, m);
          if (!t) continue;
          for (const m2 of moves(t)) { const t2 = apply(t, m2); if (t2) { const w = worth(t2); if (w > bestW) { bestW = w; best = t2; } } }
        }
      if (!best) break;
      groups = best;
    }
    // loose singles go to the end, together
    const whole = groups.filter((g) => g.length > 1 || val1(g)), loose = groups.filter((g) => g.length === 1).flat();
    return loose.length ? whole.concat([CR.sortHand(loose)]) : whole;
  }
  /* show a group in playing order: runs low to high, jokers standing in the gaps */
  function orderGroup(g, o) {
    const k = M.classify(g, o);
    if (k === 'set' || !k) return CR.sortHand(g.filter((c) => !o.isJoker(c))).concat(g.filter((c) => o.isJoker(c)));
    const nat = k === 'pure' ? g.slice() : g.filter((c) => !o.isJoker(c));
    const jk = k === 'pure' ? [] : g.filter((c) => o.isJoker(c));
    const hiA = nat.some((c) => c.r === 1) && nat.some((c) => c.r >= 10);
    const rk = (c) => (hiA && c.r === 1 ? 14 : c.r);
    nat.sort((a, b) => rk(a) - rk(b));
    const out = [];
    nat.forEach((c, i) => {
      if (i) for (let gap = rk(c) - rk(nat[i - 1]) - 1; gap > 0 && jk.length; gap--) out.push(jk.shift());
      out.push(c);
    });
    // nothing comes after an ace: spare jokers go on the low end
    if (jk.length && nat.length && rk(nat[nat.length - 1]) >= 14) return jk.concat(out);
    return out.concat(jk);
  }
  function setGroups(ctx, groups, o) {
    ctx.local.order = groups.filter((g) => g.length).flatMap((g) => orderGroup(g, o).map((c) => c.u));
    delete ctx.local.groups;
    ctx.local.manual = false;
    ctx.sel.clear();
  }
  /* Sort: the layout a player would make. Pure sequences first, then sequences with a joker, then sets,
     then the loose cards by suit. Jokers go where they save the most points. */
  const kindRank = (g, o) => { const k = M.classify(g, o); return k === 'pure' ? 0 : k === 'seq' ? 1 : k === 'set' ? 2 : 3; };
  function sortCards(hand, wr) {
    const o = opt(wr);
    const r = M.solve(hand, Object.assign({}, opt(wr, false), { display: true }), 60000);
    let groups = r.groups.map((g) => g.slice());
    const jk = r.rest.filter((c) => o.isJoker(c));
    let loose = r.rest.filter((c) => !o.isJoker(c));
    if (jk.length) {
      const fitted = fitJokers(groups.map((g) => g.slice()), jk, o);
      if (fitted) groups = fitted; else loose = loose.concat(jk);
    }
    groups.sort((a, b) => kindRank(a, o) - kindRank(b, o) || CR.sum(b, (c) => (o.isJoker(c) ? 0 : val(c))) - CR.sum(a, (c) => (o.isJoker(c) ? 0 : val(c))));
    const by = {};
    CR.sortHand(loose).forEach((c) => (by[c.s] = by[c.s] || []).push(c));
    return groups.concat(['S', 'H', 'C', 'D', 'J'].filter((s) => by[s]).map((s) => by[s]));
  }
  /* Auto: the best arrangement there is. With a complete hand that is exactly the winning layout,
     with the card to throw set aside on the right. */
  function bestCards(hand, wr) {
    const o = opt(wr);
    if (hand.length === 13) { const g = arrange(hand, wr); if (g) return g.sort((a, b) => kindRank(a, o) - kindRank(b, o)); }
    if (hand.length === 14) {
      // the likeliest card to throw is one the best layout leaves loose; try those first
      const r0 = M.solve(hand, opt(wr, false), 30000);
      const loose = new Set(r0.rest.map((c) => c.u));
      const order = hand.slice().sort((a, b) => (loose.has(b.u) - loose.has(a.u)) || (o.isJoker(a) ? -99 : val(a)) - (o.isJoker(b) ? -99 : val(b))).reverse().sort((a, b) => loose.has(b.u) - loose.has(a.u));
      for (const c of order) { const g = arrange(hand.filter((x) => x !== c), wr); if (g) return g.sort((a, b) => kindRank(a, o) - kindRank(b, o)).concat([[c]]); }
    }
    return sortCards(hand, wr);
  }
  function sortGroups(v, ctx) { setGroups(ctx, sortCards(v.hands[v.me], v.wildRank), opt(v.wildRank)); }
  function autoGroups(v, ctx) { setGroups(ctx, bestCards(v.hands[v.me], v.wildRank), opt(v.wildRank)); }
  let warnKey = '', warnText = '';
  function declareWarn(v, fin) {
    const hand = v.hands[v.me];
    const key = hand.map((c) => c.u).join(',') + '|' + fin;
    if (key !== warnKey) {
      warnKey = key;
      const ok = arrange(hand.filter((c) => c.u !== fin), v.wildRank);
      warnText = ok ? 'Your hand is complete. Declare and finish with the selected card?' : 'These 13 cards are not a complete hand yet. A wrong show costs 80 points. Declare anyway?';
    }
    return warnText;
  }
  function arrangeAct(v, ctx, final) {
    const hand = v.hands[v.me], by = {};
    hand.forEach((c) => (by[c.u] = c));
    const row = handOrder(ctx.local, hand, (h) => initOrder(h, v.wildRank)).map((u) => by[u]);
    const o = opt(v.wildRank);
    return { type: 'arrange', final, groups: segment(row, (cs) => M.classify(cs, o), true).map((g) => g.cards.map((c) => c.u)) };
  }
  function declareAct(v, ctx, fin) {
    if (fin == null) fin = [...ctx.sel][0];
    const hand = v.hands[v.me], by = {};
    hand.forEach((c) => (by[c.u] = c));
    const row = handOrder(ctx.local, hand, (h) => initOrder(h, v.wildRank)).filter((u) => u !== fin).map((u) => by[u]);
    const o = opt(v.wildRank);
    const groups = segment(row, (cs) => M.classify(cs, o), true).map((g) => g.cards.map((c) => c.u));
    return { action: { type: 'declare', u: fin, groups }, clear: true };
  }
  function reorderIn(L, u, toIdx) {
    if (!L.order && L.groups) L.order = L.groups.flat();
    if (!L.order) return;
    const o = L.order.filter((x) => x !== u);
    if (o.length === L.order.length) return;
    o.splice(Math.max(0, Math.min(o.length, toIdx)), 0, u);
    L.order = o;
    L.manual = true;
  }
  /* the open pile: the last few throws fanned so you can read them, older ones squared up beneath */
  function openPile(v, ctx, o) {
    const D = v.discard, k = Math.min(4, D.length);
    const sp = 0.27, sc = 0.92, step = ctx.cwN * sc * sp;
    const cx = o.x - ((k - 1) * step) / 2;
    const out = [];
    if (D.length > k) out.push({ id: 'discardOld', cards: D.slice(0, D.length - k), x: o.x - (k - 1) * step, y: o.y, kind: 'stack', scale: sc, z: 3 });
    out.push({ id: 'discard', cards: D.slice(D.length - k), x: cx, y: o.y, kind: 'fanH', sp, maxW: 0.4, scale: sc, z: 4, tap: o.tap, glow: o.tap ? 'top' : false, slot: true, drop: true });
    return out;
  }
  function showHistory(v) {
    const by = {};
    v.discard.forEach((c, i) => { const s = v.dby ? v.dby[i] : -1; (by[s] = by[s] || []).push(c); });
    const names = (CR.App && CR.App.gs && CR.App.gs.meta && CR.App.gs.meta.names) || [];
    const nm = (s) => (s < 0 ? 'Opening card' : (names[s] && names[s].name) || 'Player ' + (s + 1));
    const order = Object.keys(by).map(Number).sort((a, b) => a - b);
    const top = v.discard[v.discard.length - 1];
    const rows = order.map((s) => `<div class="hrow"><div class="hn">${nm(s)}${s === v.me ? ' (you)' : ''}</div><div class="hc">${by[s].map((c) => CR.miniCard(c.r + c.s).replace('class="card mini"', 'class="card mini' + (c === top ? ' top' : '') + '"')).join('')}</div></div>`).join('');
    const picks = (v.picks || []).map((p, s) => (p && p.length ? `<div class="hrow"><div class="hn">${nm(s)} picked up</div><div class="hc">${p.map((c) => CR.miniCard(c.r + c.s)).join('')}</div></div>` : '')).join('');
    CR.App.sheet(`<h2>Open pile</h2><p class="lead">Every card thrown this deal, oldest first. The card with the gold edge is on top.</p><div class="history">${rows}</div>${picks ? '<h3 class="hsub">Taken from the pile</h3><div class="history">' + picks + '</div>' : ''}`);
  }
  CR.RummyUI = { handOrder, segment, reorderIn, toggle, openPile, showHistory };
  game._test = { placeDrawn, rowScore, handPoints, arrangeAct, arrange, sortGroups, autoGroups, fitWilds, orderGroup, segment, initOrder, handOrder, reorderIn, declareAct, opt };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
