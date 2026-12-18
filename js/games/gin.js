/* Gin Rummy — 2 players, knock at 10, gin & undercut bonuses */
(function (G) {
  const CR = G.CR, M = CR.Melds, RU = CR.RummyUI;
  const val = (c) => (c.r >= 10 ? 10 : c.r);
  const opt = (soft) => ({ isJoker: () => false, aceHigh: false, value: val, soft, allowJokers: false });
  const dw = (cards) => M.solve(cards, opt(false), 20000);

  function deal(st) {
    st.handNo++;
    st.dealer = 1 - st.dealer;
    const deck = CR.makeDeck();
    st.hands = [[], []];
    for (let k = 0; k < 10; k++) for (let s = 0; s < 2; s++) st.hands[s].push(deck.pop());
    st.discard = [deck.pop()];
    st.dby = {};
    st.stock = deck;
    st.turn = 1 - st.dealer;
    st.phase = 'draw';
    st.result = null;
    st.shown = null;
    st.picks = [[], []];
    CR.ev(st, 'deal');
  }
  function layoff(melds, cards) {
    const gs = melds.map((g) => g.slice());
    let rest = cards.slice(), moved = true;
    while (moved) {
      moved = false;
      for (const c of rest.slice()) {
        for (const g of gs) {
          const isSet = g.every((x) => x.r === g[0].r);
          if (isSet && g.length < 4 && c.r === g[0].r) { g.push(c); rest = rest.filter((x) => x !== c); moved = true; break; }
          if (!isSet && c.s === g[0].s) {
            const rs = g.map((x) => x.r);
            if (c.r === Math.min(...rs) - 1 || c.r === Math.max(...rs) + 1) { g.push(c); rest = rest.filter((x) => x !== c); moved = true; break; }
          }
        }
      }
    }
    return rest;
  }
  function endHand(st, knocker) {
    const def = 1 - knocker;
    const K = dw(st.hands[knocker]);
    const D = dw(st.hands[def]);
    const gin = K.score === 0;
    const left = gin ? D.rest : layoff(K.groups, D.rest);
    const kd = K.score, dd = CR.sum(left, val);
    let pts = 0, who = knocker, how;
    if (gin) { pts = dd + +st.o.gin; how = 'Gin!'; }
    else if (kd < dd) { pts = dd - kd; how = 'Knock ' + kd + ' vs ' + dd; }
    else { who = def; pts = kd - dd + +st.o.gin; how = 'Undercut! ' + dd + ' vs ' + kd; }
    st.score[who] += pts;
    st.shown = [K.groups.map(CR.visAll), D.groups.map(CR.visAll)];
    const over = st.score[who] >= +st.o.target;
    st.result = {
      title: over ? st.names[who] + ' wins the game' : st.names[who] + ' scores ' + pts,
      sub: how,
      winners: [who],
      head: ['Player', 'Deadwood', 'Total'],
      rows: [0, 1].map((s) => [st.names[s] + (s === knocker ? ' · knocked' : ''), s === knocker ? kd : dd, st.score[s]]),
      show: { name: st.names[knocker], groups: K.groups.map(CR.visAll) },
    };
    st.phase = over ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: who });
  }
  const game = {
    id: 'gin', name: 'Gin Rummy', full: 'Gin Rummy', tag: 'Two-player classic · knock or go gin',
    min: 2, max: 2, def: 2, art: ['5D', '6D', '7D', '9S'],
    options: [
      { k: 'target', l: 'Game to', c: [[100, '100'], [150, '150'], [250, '250']], d: 100 },
      { k: 'knock', l: 'Knock at', c: [[10, '10 or less'], [5, '5 or less'], [0, 'Gin only']], d: 10 },
      { k: 'gin', l: 'Gin / undercut bonus', c: [[25, '25'], [20, '20']], d: 25 },
    ],
    rules: 'Each player gets ten cards. On your turn take the top of the stock or the discard pile, then discard. Arrange your hand into sets (3–4 of a rank) and runs (3+ in a suit; ace is low). Cards outside melds are deadwood: face cards 10, ace 1, others face value. Knock when your deadwood is 10 or less: your opponent lays off cards on your melds and scores the difference. Gin (zero deadwood) earns a 25 bonus; if the opponent ties or beats a knock it is an undercut and they get the bonus.',
    setup(o, seats) {
      const st = { n: 2, o, names: seats.map((s) => s.name), score: [0, 0], dealer: CR.rint(2), handNo: 0, ev: [] };
      deal(st);
      return st;
    },
    next(st) { deal(st); },
    turn(st) { return st.phase === 'draw' || st.phase === 'discard' ? [st.turn] : []; },
    act(st, s, a) {
      if (s !== st.turn) return 'Not your turn';
      const h = st.hands[s];
      if (a.type === 'draw') {
        if (st.phase !== 'draw') return 'Already drew';
        let c;
        if (a.from === 'discard') { c = st.discard.pop(); if (!c) return 'Discard pile empty'; st.picks[s].push(CR.vis(c)); }
        else c = st.stock.pop();
        h.push(c);
        st.drawnFrom = a.from; st.drawn = c.u;
        st.phase = 'discard';
        CR.ev(st, 'draw', { seat: s });
        return null;
      }
      if (st.phase !== 'discard') return 'Draw first';
      if (a.type === 'discard' || a.type === 'knock') {
        if (a.from === 'discard' && a.u === st.drawn) return 'You cannot discard the card you just picked up';
        const c = CR.take(h, a.u);
        if (!c) return 'Card not in hand';
        if (a.type === 'knock') {
          const d = dw(h).score;
          if (d > +st.o.knock) { h.push(c); return 'Your deadwood is ' + d + ' — knock needs ' + st.o.knock + ' or less'; }
          st.discard.push(c);
          st.dby[c.u] = s;
          CR.toast(st, st.names[s] + (d === 0 ? ' goes GIN!' : ' knocks with ' + d), 'gold');
          endHand(st, s);
          return null;
        }
        st.discard.push(c);
        st.dby[c.u] = s;
        CR.ev(st, 'play', { seat: s });
        if (st.stock.length <= 2) {
          st.result = { title: 'Hand is a draw', sub: 'Stock ran out', winners: [], head: ['Player', 'Total'], rows: st.names.map((nm, i) => [nm, st.score[i]]) };
          st.phase = 'roundEnd';
          return null;
        }
        st.turn = 1 - s; st.phase = 'draw';
        return null;
      }
      return 'Unknown move';
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      return {
        phase: st.phase, me: seat, n: 2, turn: st.turn, knock: +st.o.knock, drawn: st.turn === seat ? st.drawn : null, drawnFrom: st.drawnFrom,
        stock: CR.hidAll(st.stock), discard: CR.visAll(st.discard), dby: st.discard.map((c) => (st.dby && st.dby[c.u] != null ? st.dby[c.u] : -1)),
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(h) : CR.hidAll(h))),
        picks: st.picks,
        players: st.names.map((_, s) => ({ score: st.score[s], dealer: s === st.dealer })),
        hud: [['Game to', st.o.target], ['Knock', +st.o.knock ? '≤ ' + st.o.knock : 'Gin only']],
        result: end ? st.result : null,
      };
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me];
      const so = opt(true);
      const rank = (cards, ban) => cards.filter((c) => c.u !== ban).map((c) => ({ c, sc: M.solve(cards.filter((x) => x !== c), so, 3000).score })).sort((a, b) => a.sc - b.sc);
      if (v.phase === 'draw') {
        const top = v.discard[v.discard.length - 1];
        if (top) {
          const cur = M.solve(hand, so, 3000).score;
          const best = rank(hand.concat([top]), top.u)[0];
          if (cur - best.sc >= (lvl === 'easy' ? 6 : 3)) return { type: 'draw', from: 'discard' };
        }
        return { type: 'draw', from: 'stock' };
      }
      const ban = v.drawnFrom === 'discard' ? v.drawn : null;
      const r = rank(hand, ban);
      for (const cand of r.slice(0, 3)) {
        const d = dw(hand.filter((x) => x !== cand.c)).score;
        const want = lvl === 'hard' ? (d === 0 ? true : d <= Math.min(v.knock, 4)) : d <= v.knock;
        if (want && (d <= v.knock)) return { type: 'knock', u: cand.c.u };
      }
      let c = r[0].c;
      if (lvl === 'easy' && CR.rng() < 0.3) c = CR.pick(r.slice(0, 3)).c;
      return { type: 'discard', u: c.u };
    },
    ui: {
      layout(v, ctx) {
        const piles = [];
        const myTurn = v.turn === v.me;
        piles.push({ id: 'stock', cards: v.stock, x: 0.4, y: 0.43, kind: 'stack', scale: 0.92, z: 4, tap: myTurn && v.phase === 'draw', glow: myTurn && v.phase === 'draw', label: v.stock.length + '' });
        piles.push(...RU.openPile(v, ctx, { x: 0.63, y: 0.43, tap: myTurn && v.phase === 'draw' }));
        const opp = 1 - (v.me < 0 ? 0 : v.me);
        if (v.hands[opp]) piles.push(CR.L.oppHand(ctx, opp, v.hands[opp], v.hands[opp][0] && v.hands[opp][0].r != null ? { scale: 0.55, sp: 0.4, angle: 0, maxW: 0.8 } : null));
        if (v.me >= 0) {
          const mine = v.hands[v.me];
          const by = {};
          mine.forEach((c) => (by[c.u] = c));
          const flat = RU.handOrder(ctx.local, mine, (h) => CR.sortHand(h, { rankVal: (x) => x }).map((c) => c.u)).map((u) => by[u]);
          const segs = RU.segment(flat, (cs) => M.classify(cs, opt()), false);
          const meta = segs.map((g) => {
            const k = g.kind, pts = CR.sum(g.cards, val);
            return { n: g.cards.length, text: k === 'set' ? 'Set ✓' : k ? 'Run ✓' : pts ? pts + ' pts' : '', cls: k ? 'ok' : 'bad' };
          });
          piles.push(CR.L.myHand(ctx, v.me, flat, { groups: meta, reorder: true, sp: 0.4, markUids: v.drawn != null ? [v.drawn] : null }));
        }
        return { piles, spawn: { x: 0.4, y: 0.43 } };
      },
      status(v) {
        if (v.me < 0) return 'Watching';
        const d = dw(v.hands[v.me]).score;
        if (v.turn !== v.me) return 'Deadwood ' + d;
        if (v.phase === 'draw') return 'Your turn · draw from stock or discard · deadwood ' + d;
        return 'Select a card to discard · deadwood ' + d;
      },
      tapCard(v, u, ctx, pile) {
        if (pile === 'discardOld') { RU.showHistory(v); return null; }
        if (pile === 'stock' || (pile === 'discard' && v.phase === 'draw')) return game.ui.tapPile(v, pile, ctx);
        if (pile === 'hand' + v.me) { RU.toggle(ctx.sel, u); return { redraw: true }; }
        if (pile === 'discard') return game.ui.tapPile(v, pile, ctx);
        return null;
      },
      tapPile(v, id, ctx) {
        if (v.turn !== v.me) return null;
        if (v.phase === 'draw' && (id === 'stock' || id === 'discard')) return { action: { type: 'draw', from: id } };
        if (v.phase === 'discard' && id === 'discard' && ctx.sel.size === 1) return { action: { type: 'discard', u: [...ctx.sel][0], from: v.drawnFrom }, clear: true };
        return null;
      },
      buttons(v, ctx) {
        const b = [];
        if (v.me < 0) return b;
        b.push({ label: 'Sort', fn: () => { ctx.local.order = CR.sortHand(v.hands[v.me], { rankVal: (x) => x }).map((c) => c.u); ctx.sel.clear(); } });
        b.push({ label: 'Auto', hint: true, fn: () => {
          const r = dw(v.hands[v.me]);
          ctx.local.order = r.groups.flatMap((g) => g.map((c) => c.u)).concat(CR.sortHand(r.rest, { rankVal: (x) => x }).map((c) => c.u));
          ctx.sel.clear();
        } });
        if (v.discard.length > 1) b.push({ label: 'Discards', fn: () => RU.showHistory(v) });
        if (v.turn === v.me && v.phase === 'discard' && ctx.sel.size === 1) {
          const u = [...ctx.sel][0];
          const d = dw(v.hands[v.me].filter((c) => c.u !== u)).score;
          b.push({ label: 'Discard', primary: true, act: { type: 'discard', u, from: v.drawnFrom }, clear: true });
          if (d <= v.knock) b.push({ label: d === 0 ? 'Gin!' : 'Knock (' + d + ')', gold: true, act: { type: 'knock', u, from: v.drawnFrom }, clear: true });
        }
        return b;
      },
      reorder(v, u, toIdx, ctx) { RU.reorderIn(ctx.local, u, toIdx); },
      dropCard(v, u, to) {
        if (v.turn !== v.me || v.phase !== 'discard') return null;
        if (v.drawnFrom === 'discard' && u === v.drawn) return null;
        return { action: { type: 'discard', u, from: v.drawnFrom } };
      },
      dropHint(v) { return v.turn === v.me && v.phase === 'discard' ? 'discard' : null; },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
