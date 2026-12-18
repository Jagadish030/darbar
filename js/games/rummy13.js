/* 13 Card Indian Rummy — Points / Pool / Deals */
(function (G) {
  const CR = G.CR, M = CR.Melds;
  const val = (c) => (c.s === 'J' ? 0 : c.r === 1 || c.r >= 10 ? 10 : c.r);
  const jok = (wr) => (c) => c.s === 'J' || c.r === wr;
  const opt = (wr, soft) => ({ isJoker: jok(wr), aceHigh: true, value: val, rummyRule: true, cap: 80, soft });
  const active = (st, s) => !st.out[s] && !st.dropped[s];
  const pens = (o) => (o.mode === 'pool' && +o.pool >= 201 ? [25, 50] : [20, 40]);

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
    st.stock = deck;
    st.dropped = Array(n).fill(false);
    st.pen = Array(n).fill(null);
    st.drew = Array(n).fill(false);
    st.picks = Array.from({ length: n }, () => []);
    st.finish = null;
    st.result = null;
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
    const n = st.n, pts = Array(n).fill(null);
    for (let s = 0; s < n; s++) {
      if (st.out[s]) continue;
      if (s === winner) pts[s] = 0;
      else if (st.pen[s] != null) pts[s] = st.pen[s];
      else pts[s] = Math.min(80, Math.round(M.solve(st.hands[s], opt(st.wildRank, false), 15000).score));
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
      rows.push([st.names[s] + (note ? ' · ' + note : ''), pts[s] == null ? '—' : pts[s], o.mode === 'points' ? (st.chips[s] >= 0 ? '+' : '') + st.chips[s] : st.total[s] + (o.mode === 'pool' && st.out[s] ? ' ✕' : '')]);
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
    ],
    rules: 'Make 13 cards into valid groups. You need at least two sequences, and one of them must be pure (no joker). The cut card under the stock is the wild joker: every card of that rank is wild, as are printed jokers. On your turn take a card from the stock or the open pile, then discard. To finish, select your 14th card and tap Declare. Card points: A, K, Q, J, 10 = 10; others face value; max 80. Drop before drawing = 20 (25 in Pool 201+), after = 40 (50). Wrong declaration = 80.',
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), total: Array(n).fill(0), chips: Array(n).fill(0), out: Array(n).fill(false), round: 0, dealer: CR.rint(n), ev: [] };
      deal(st);
      return st;
    },
    next(st) { deal(st); },
    turn(st) { return st.phase === 'draw' || st.phase === 'discard' ? [st.turn] : []; },
    act(st, seat, a) {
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
        let ok = flat.length === 13 && new Set(flat.map((c) => c.u)).size === 13;
        let seqs = 0, pure = 0;
        if (ok)
          for (const g of groups) {
            const k = M.classify(g, opt(st.wildRank));
            if (!k) { ok = false; break; }
            if (k === 'pure') { pure++; seqs++; } else if (k === 'seq') seqs++;
          }
        if (ok && pure >= 1 && seqs >= 2) {
          st.finish = h.splice(fi, 1)[0];
          CR.toast(st, st.names[seat] + ' declared!', 'gold');
          endRound(st, seat, groups);
        } else {
          const c = h.splice(fi, 1)[0];
          st.discard.push(c);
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
        stock: CR.hidAll(st.stock), discard: CR.visAll(st.discard), finish: st.finish ? CR.vis(st.finish) : null,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(h) : CR.hidAll(h))),
        picks: st.picks,
        players: st.names.map((_, s) => ({
          score: o.mode === 'points' ? (st.chips[s] >= 0 ? '+' : '') + st.chips[s] : st.total[s] + (o.mode === 'pool' ? '/' + o.pool : ''),
          status: st.out[s] ? 'Out' : st.dropped[s] ? (st.pen[s] === 80 ? 'Wrong show' : 'Dropped') : '',
          dealer: s === st.dealer, dim: st.out[s] || st.dropped[s],
        })),
        hud: [['Joker', CR.cardName(st.wild.s === 'J' ? { r: 1, s: 'S' } : st.wild).replace(/[♠♥♦♣]/, '') + 's'], [o.mode === 'pool' ? 'Pool' : o.mode === 'deals' ? 'Deal' : 'Points', o.mode === 'pool' ? o.pool : o.mode === 'deals' ? st.round + '/' + o.deals : 'Deal ' + st.round]],
        result: end ? st.result : null,
      };
    },
    bot(v, lvl) {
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
          const rest = hand.filter((c) => c !== cand.c);
          const r = M.solve(rest, opt(v.wildRank, false), 40000);
          if (r.score === 0 && r.pure >= 1 && r.seqs >= 2) {
            const groups = r.groups.map((g) => g.slice());
            const left = r.rest;
            if (left.length) {
              if (left.length >= 3) groups.push(left);
              else {
                const fit = (g) => M.classify(g.concat(left), opt(v.wildRank)) && (M.classify(g, opt(v.wildRank)) !== 'pure' || r.groups.filter((x) => M.classify(x, opt(v.wildRank)) === 'pure').length > 1);
                const g = groups.find(fit);
                if (!g) continue;
                g.push(...left);
              }
            }
            return { type: 'declare', u: cand.c.u, groups: groups.map((g) => g.map((c) => c.u)) };
          }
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
        piles.push({ id: 'wild', cards: [v.wild], x: 0.36, y: 0.43, kind: 'stack', angle: 90, scale: 0.86, z: 3 });
        piles.push({ id: 'stock', cards: v.stock, x: 0.4, y: 0.43, kind: 'stack', scale: 0.92, z: 4, tap: myTurn && v.phase === 'draw', glow: myTurn && v.phase === 'draw', label: v.stock.length + '' });
        piles.push({ id: 'discard', cards: v.discard, x: 0.62, y: 0.43, kind: 'stack', scale: 0.92, z: 4, tap: myTurn && v.phase === 'draw', glow: myTurn && v.phase === 'draw', slot: true });
        if (v.finish || (myTurn && v.phase === 'discard')) piles.push({ id: 'finish', cards: v.finish ? [v.finish] : [], x: 0.5, y: 0.62, kind: 'stack', scale: 0.8, slot: 'Finish', z: 4, tap: myTurn });
        v.hands.forEach((h, s) => {
          if (s === v.me || !h.length) return;
          piles.push(CR.L.oppHand(ctx, s, h, v.phase === 'roundEnd' || v.phase === 'gameOver' ? { scale: 0.5, sp: 0.3, maxW: 0.36 } : null));
        });
        if (mine) {
          const G2 = rummyGroups(L, mine);
          const flat = G2.flat().map((u) => mine.find((c) => c.u === u));
          const o = opt(v.wildRank);
          const meta = G2.map((g) => {
            const cs = g.map((u) => mine.find((c) => c.u === u));
            const k = g.length >= 3 ? M.classify(cs, o) : null;
            const pts = CR.sum(cs, (c) => (o.isJoker(c) ? 0 : val(c)));
            return { n: g.length, text: k === 'pure' ? 'Pure ✓' : k === 'seq' ? 'Seq ✓' : k === 'set' ? 'Set ✓' : g.length > 1 ? pts + '' : '', cls: k ? 'ok' : 'bad' };
          });
          piles.push(CR.L.myHand(ctx, v.me, flat, { groups: meta, reorder: true, sp: 0.36 }));
        }
        return { piles, spawn: { x: 0.4, y: 0.43 } };
      },
      status(v, ctx) {
        if (v.me < 0) return 'Watching';
        if (v.turn !== v.me) return '';
        if (v.phase === 'draw') return 'Your turn · take from the stock or the open pile';
        if (v.phase === 'discard') return 'Select a card to discard, or Declare to finish';
        return '';
      },
      tapCard(v, u, ctx, pileId) {
        if (pileId === 'stock' || pileId === 'discard') return game.ui.tapPile(v, pileId, ctx);
        if (pileId === 'hand' + v.me) { toggle(ctx.sel, u); return { redraw: true }; }
        if (pileId === 'finish') return game.ui.tapPile(v, 'finish', ctx);
        return null;
      },
      tapPile(v, id, ctx) {
        const myTurn = v.turn === v.me;
        if (!myTurn) return null;
        if (v.phase === 'draw' && (id === 'stock' || id === 'discard')) return { action: { type: 'draw', from: id } };
        if (v.phase === 'discard' && id === 'discard' && ctx.sel.size === 1) return { action: { type: 'discard', u: [...ctx.sel][0] }, clear: true };
        if (v.phase === 'discard' && id === 'finish' && ctx.sel.size === 1) return declareAct(v, ctx);
        return null;
      },
      buttons(v, ctx) {
        const b = [];
        if (v.me < 0 || !v.hands[v.me]) return b;
        const myTurn = v.turn === v.me;
        if (ctx.sel.size >= 2) b.push({ label: 'Group', fn: () => { groupSel(ctx); } });
        if (ctx.sel.size >= 1 && ctx.local.groups && ctx.local.groups.length) b.push({ label: 'Ungroup', fn: () => { ungroupSel(ctx); } });
        b.push({ label: 'Sort', fn: () => { sortGroups(v, ctx); } });
        b.push({ label: 'Auto', hint: true, fn: () => { autoGroups(v, ctx); } });
        if (myTurn && v.phase === 'draw') b.push({ label: 'Drop', danger: true, confirm: 'Drop this deal?', act: { type: 'drop' } });
        if (myTurn && v.phase === 'discard' && ctx.sel.size === 1) {
          b.push({ label: 'Discard', primary: true, act: { type: 'discard', u: [...ctx.sel][0] }, clear: true });
          b.push({ label: 'Declare', gold: true, confirm: 'Declare with the selected card as your finish card?', make: () => declareAct(v, ctx).action, clear: true });
        }
        return b;
      },
      reorder(v, u, toIdx, ctx) { reorderIn(ctx.local, u, toIdx); },
    },
  };

  function toggle(set, u) { if (set.has(u)) set.delete(u); else set.add(u); }
  function rummyGroups(L, hand) {
    const have = new Set(hand.map((c) => c.u));
    if (!L.groups) {
      L.groups = [];
      const bySuit = {};
      CR.sortHand(hand).forEach((c) => (bySuit[c.s] = bySuit[c.s] || []).push(c.u));
      for (const s of ['S', 'H', 'C', 'D', 'J']) if (bySuit[s]) L.groups.push(bySuit[s]);
    }
    let g = L.groups.map((x) => x.filter((u) => have.has(u))).filter((x) => x.length);
    const seen = new Set(g.flat());
    const extra = hand.filter((c) => !seen.has(c.u)).map((c) => c.u);
    if (extra.length) g.push(extra);
    L.groups = g;
    return g;
  }
  function groupSel(ctx) {
    const sel = [...ctx.sel];
    const L = ctx.local;
    L.groups = L.groups.map((g) => g.filter((u) => !ctx.sel.has(u))).filter((g) => g.length);
    L.groups.push(sel);
    ctx.sel.clear();
  }
  function ungroupSel(ctx) {
    const L = ctx.local;
    const sel = [...ctx.sel];
    L.groups = L.groups.map((g) => g.filter((u) => !ctx.sel.has(u))).filter((g) => g.length);
    sel.forEach((u) => L.groups.push([u]));
    ctx.sel.clear();
  }
  function sortGroups(v, ctx) {
    const hand = v.hands[v.me];
    ctx.local.groups = null;
    rummyGroups(ctx.local, hand);
    ctx.sel.clear();
  }
  function autoGroups(v, ctx) {
    const hand = v.hands[v.me];
    const r = M.solve(hand, opt(v.wildRank, false), 30000);
    ctx.local.groups = r.groups.map((g) => g.map((c) => c.u));
    const rest = CR.sortHand(r.rest);
    const bySuit = {};
    rest.forEach((c) => (bySuit[c.s] = bySuit[c.s] || []).push(c.u));
    for (const s of ['S', 'H', 'C', 'D', 'J']) if (bySuit[s]) ctx.local.groups.push(bySuit[s]);
    ctx.sel.clear();
  }
  function declareAct(v, ctx) {
    const fin = [...ctx.sel][0];
    const groups = (ctx.local.groups || []).map((g) => g.filter((u) => u !== fin)).filter((g) => g.length);
    return { action: { type: 'declare', u: fin, groups }, clear: true };
  }
  function reorderIn(L, u, toIdx) {
    if (!L.groups) return;
    const flat = [];
    L.groups.forEach((g, gi) => g.forEach((x) => flat.push({ u: x, g: gi })));
    const from = flat.findIndex((x) => x.u === u);
    if (from < 0) return;
    const [item] = flat.splice(from, 1);
    toIdx = Math.max(0, Math.min(flat.length, toIdx));
    const nb = flat[toIdx - 1] || flat[toIdx];
    item.g = nb ? nb.g : 0;
    flat.splice(toIdx, 0, item);
    const ng = [];
    flat.forEach((x) => { (ng[x.g] = ng[x.g] || []).push(x.u); });
    L.groups = ng.filter(Boolean);
  }
  CR.RummyUI = { rummyGroups, groupSel, ungroupSel, reorderIn, toggle };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
