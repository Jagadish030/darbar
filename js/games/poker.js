/* Texas Hold'em & Omaha — no-limit, side pots */
(function (G) {
  const CR = G.CR, P = CR.Poker;
  const live = (st, s) => !st.out[s];
  const canAct = (st, s) => !st.out[s] && !st.folded[s] && !st.allin[s];
  const inHand = (st, s) => !st.out[s] && !st.folded[s];

  function pay(st, s, amt) {
    amt = Math.max(0, Math.min(amt, st.chips[s]));
    st.chips[s] -= amt; st.bet[s] += amt; st.committed[s] += amt;
    if (st.chips[s] === 0) st.allin[s] = true;
    return amt;
  }
  function blinds(st) {
    const o = st.o;
    const base = +o.blinds || 10;
    const lvl = +o.blindUp ? Math.floor((st.handNo - 1) / +o.blindUp) : 0;
    return { sb: (base / 2) * Math.pow(2, lvl), bb: base * Math.pow(2, lvl) };
  }
  function startHand(st) {
    const n = st.n;
    for (let s = 0; s < n; s++) if (!st.out[s] && st.chips[s] <= 0) {
      if (+st.o.rebuy) { st.chips[s] = +st.o.chips; st.rebuys[s]++; CR.toast(st, st.names[s] + ' rebuys'); }
      else st.out[s] = true;
    }
    const seats = [];
    for (let s = 0; s < n; s++) if (live(st, s)) seats.push(s);
    if (seats.length < 2) return gameOver(st, seats[0]);
    st.handNo++;
    const bl = blinds(st);
    st.sbAmt = bl.sb; st.bbAmt = bl.bb;
    st.dealer = CR.nextSeat(n, st.dealer, (s) => live(st, s));
    st.deck = CR.makeDeck();
    const hn = st.o.variant === 'omaha' ? 4 : 2;
    st.hole = Array.from({ length: n }, () => []);
    for (let k = 0; k < hn; k++) for (const s of seats) st.hole[s].push(st.deck.pop());
    st.board = [];
    st.folded = Array(n).fill(false); st.allin = Array(n).fill(false);
    st.bet = Array(n).fill(0); st.committed = Array(n).fill(0); st.acted = Array(n).fill(false);
    st.last = Array(n).fill('');
    st.shown = Array(n).fill(false);
    const sb = seats.length === 2 ? st.dealer : CR.nextSeat(n, st.dealer, (s) => live(st, s));
    const bb = CR.nextSeat(n, sb, (s) => live(st, s));
    pay(st, sb, bl.sb); st.last[sb] = 'SB';
    pay(st, bb, bl.bb); st.last[bb] = 'BB';
    st.sbSeat = sb; st.bbSeat = bb;
    st.cur = bl.bb; st.minRaise = bl.bb;
    st.street = 'preflop';
    st.phase = 'bet';
    st.result = null;
    st.turn = CR.nextSeat(n, bb, (s) => canAct(st, s));
    CR.ev(st, 'deal');
    if (st.turn < 0 || roundDone(st)) endStreet(st);
  }
  function roundDone(st) {
    const actors = [];
    for (let s = 0; s < st.n; s++) if (canAct(st, s)) actors.push(s);
    if (actors.length === 0) return true;
    if (actors.length === 1) {
      const s = actors[0];
      const maxOther = Math.max(...st.bet.filter((_, i) => i !== s && inHand(st, i)), 0);
      if (st.bet[s] >= maxOther && (st.acted[s] || maxOther <= st.bet[s])) {
        const othersAllIn = actors.length === 1;
        if (othersAllIn && st.bet[s] >= st.cur) return true;
      }
    }
    return actors.every((s) => st.acted[s] && st.bet[s] === st.cur);
  }
  function potTotal(st) { return CR.sum(st.committed); }
  function endStreet(st) {
    for (let s = 0; s < st.n; s++) { st.bet[s] = 0; st.acted[s] = false; }
    st.cur = 0; st.minRaise = st.bbAmt;
    const order = ['preflop', 'flop', 'turn', 'river', 'showdown'];
    st.street = order[order.indexOf(st.street) + 1];
    if (st.street === 'flop') { st.deck.pop(); st.board.push(st.deck.pop(), st.deck.pop(), st.deck.pop()); }
    else if (st.street === 'turn' || st.street === 'river') { st.deck.pop(); st.board.push(st.deck.pop()); }
    if (st.street !== 'preflop' && st.street !== 'showdown') CR.ev(st, 'deal');
    if (st.street === 'showdown') return showdown(st);
    const actors = [];
    for (let s = 0; s < st.n; s++) if (canAct(st, s)) actors.push(s);
    if (actors.length <= 1) {
      // run the board out with a pause between streets
      for (let s = 0; s < st.n; s++) if (inHand(st, s)) st.shown[s] = true;
      st.phase = 'runout';
      st.wait = 1100;
      return;
    }
    st.turn = CR.nextSeat(st.n, st.dealer, (s) => canAct(st, s));
    st.phase = 'bet';
  }
  function award(st, winners, amt, map) {
    const share = Math.floor(amt / winners.length);
    let rem = amt - share * winners.length;
    for (const w of winners) { st.chips[w] += share; map[w] = (map[w] || 0) + share; }
    if (rem) { const w = winners[0]; st.chips[w] += rem; map[w] += rem; }
  }
  function showdown(st) {
    const n = st.n, omaha = st.o.variant === 'omaha';
    const scores = Array(n).fill(-1);
    const contenders = [];
    for (let s = 0; s < n; s++) if (inHand(st, s)) { scores[s] = P.best(st.hole[s], st.board, omaha); contenders.push(s); st.shown[s] = true; }
    const won = {};
    const levels = [...new Set(st.committed.filter((x) => x > 0))].sort((a, b) => a - b);
    let prev = 0;
    for (const lv of levels) {
      let amt = 0;
      for (let s = 0; s < n; s++) amt += Math.max(0, Math.min(st.committed[s], lv) - prev);
      const elig = contenders.filter((s) => st.committed[s] >= lv);
      if (amt > 0) {
        if (!elig.length) { const back = st.committed.findIndex((c) => c >= lv); st.chips[back] += amt; }
        else {
          const top = Math.max(...elig.map((s) => scores[s]));
          award(st, elig.filter((s) => scores[s] === top), amt, won);
        }
      }
      prev = lv;
    }
    finish(st, won, scores);
  }
  function finish(st, won, scores) {
    const winners = Object.keys(won).map(Number).filter((s) => won[s] > 0);
    const w0 = winners.sort((a, b) => won[b] - won[a])[0];
    const hn = scores && scores[w0] >= 0 ? P.name(scores[w0]) : '';
    st.result = {
      compact: true,
      title: winners.map((s) => st.names[s]).join(' & ') + ' win' + (winners.length > 1 ? '' : 's') + ' ' + CR.fmt(CR.sum(winners, (s) => won[s])),
      sub: hn,
      winners,
      head: ['Player', 'Hand', 'Won', 'Chips'],
      rows: st.names.map((nm, s) => [nm, scores && scores[s] >= 0 ? P.name(scores[s]) : st.folded[s] ? 'Folded' : '—', won[s] ? '+' + CR.fmt(won[s]) : '', CR.fmt(st.chips[s])]),
    };
    for (const w of winners) st.last[w] = 'Won ' + CR.fmt(won[w]);
    st.phase = 'roundEnd';
    CR.ev(st, 'chips', { to: winners });
    CR.ev(st, 'win', { seat: w0 });
    const alive = st.chips.filter((c, s) => !st.out[s] && c > 0).length;
    if (alive < 2 && !+st.o.rebuy) gameOver(st, st.chips.indexOf(Math.max(...st.chips)), true);
  }
  function gameOver(st, w, keep) {
    st.phase = 'gameOver';
    const r = st.result || {};
    st.result = { title: st.names[w] + ' wins the table', sub: 'Last player with chips', winners: [w], head: ['Player', 'Chips'], rows: st.names.map((nm, s) => [nm, CR.fmt(st.chips[s])]) };
    if (keep && r.sub) st.result.sub = r.title;
  }
  function afterAct(st, s) {
    const left = [];
    for (let i = 0; i < st.n; i++) if (inHand(st, i)) left.push(i);
    if (left.length === 1) {
      const won = {};
      award(st, left, potTotal(st), won);
      return finish(st, won, null);
    }
    if (roundDone(st)) return endStreet(st);
    st.turn = CR.nextSeat(st.n, s, (x) => canAct(st, x));
  }

  const game = {
    id: 'poker', name: 'Poker', full: "Texas Hold'em", tag: "Hold'em & Omaha · no-limit chips",
    min: 2, max: 8, def: 5, art: ['1S', '13S', '1H', '13H'],
    options: [
      { k: 'variant', l: 'Variant', c: [['holdem', "Texas Hold'em"], ['omaha', 'Omaha']], d: 'holdem' },
      { k: 'chips', l: 'Starting chips', c: [[1000, '1,000'], [2000, '2,000'], [5000, '5,000'], [10000, '10,000']], d: 2000 },
      { k: 'blinds', l: 'Big blind', c: [[10, '5 / 10'], [20, '10 / 20'], [50, '25 / 50'], [100, '50 / 100']], d: 20 },
      { k: 'blindUp', l: 'Blinds double', c: [[0, 'Never'], [5, 'Every 5 hands'], [10, 'Every 10 hands']], d: 10 },
      { k: 'rebuy', l: 'Rebuy when broke', c: [[0, 'Off'], [1, 'On']], d: 0 },
    ],
    rules: "Make the best five-card hand. Hold'em: two private cards plus five shared. Omaha: four private cards; you must use exactly two of them with three shared. Betting rounds: pre-flop, flop, turn, river. Check, call, raise or fold; the last player standing or the best hand at showdown takes the pot. Ranking: Royal flush, Straight flush, Four of a kind, Full house, Flush, Straight, Three of a kind, Two pair, Pair, High card.",
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), chips: Array(n).fill(+o.chips), out: Array(n).fill(false), rebuys: Array(n).fill(0), dealer: CR.rint(n), handNo: 0, ev: [] };
      startHand(st);
      return st;
    },
    next(st) { startHand(st); },
    tick(st) { if (st.phase === 'runout') endStreet(st); },
    turn(st) { return st.phase === 'bet' ? [st.turn] : []; },
    act(st, s, a) {
      if (st.phase !== 'bet' || s !== st.turn) return 'Not your turn';
      const toCall = st.cur - st.bet[s];
      switch (a.type) {
        case 'fold': st.folded[s] = true; st.last[s] = 'Fold'; CR.ev(st, 'fold', { seat: s }); break;
        case 'check': if (toCall > 0) return 'You must call or fold'; st.last[s] = 'Check'; CR.ev(st, 'check', { seat: s }); break;
        case 'call': { const p = pay(st, s, toCall); st.last[s] = st.allin[s] ? 'All-in' : 'Call ' + CR.fmt(p); CR.ev(st, 'chip', { seat: s }); break; }
        case 'raise':
        case 'allin': {
          let to = a.type === 'allin' ? st.bet[s] + st.chips[s] : Math.floor(+a.to);
          const max = st.bet[s] + st.chips[s];
          to = Math.min(to, max);
          if (to <= st.cur) { if (a.type === 'allin') { pay(st, s, to - st.bet[s]); st.last[s] = 'All-in'; CR.ev(st, 'chip', { seat: s }); break; } return 'Raise must be higher'; }
          if (to - st.cur < st.minRaise && to < max) return 'Minimum raise is to ' + (st.cur + st.minRaise);
          const was = st.cur;
          pay(st, s, to - st.bet[s]);
          st.minRaise = Math.max(st.minRaise, to - was);
          st.cur = to;
          for (let i = 0; i < st.n; i++) if (i !== s) st.acted[i] = false;
          st.last[s] = st.allin[s] ? 'All-in' : (was ? 'Raise ' : 'Bet ') + CR.fmt(to);
          CR.ev(st, 'chip', { seat: s, big: true });
          break;
        }
        default: return 'Unknown move';
      }
      st.acted[s] = true;
      afterAct(st, s);
      return null;
    },
    view(st, seat) {
      const n = st.n;
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      return {
        phase: st.phase, me: seat, n, street: st.street, turn: st.turn, dealer: st.dealer, variant: st.o.variant,
        board: CR.visAll(st.board), deck: CR.hidAll(st.deck.slice(-6)),
        hole: st.hole.map((h, s) => (s === seat || (st.shown[s] && !st.folded[s]) ? CR.visAll(h) : CR.hidAll(h))),
        chips: st.chips.slice(), bet: st.bet.slice(), folded: st.folded.slice(), allin: st.allin.slice(), out: st.out.slice(),
        cur: st.cur, minRaise: st.minRaise, pot: potTotal(st) - CR.sum(st.bet), bb: st.bbAmt,
        players: st.names.map((_, s) => ({ score: CR.fmt(st.chips[s]), sub: st.last[s], status: st.out[s] ? 'Out' : st.allin[s] && !end ? 'All-in' : '', dealer: s === st.dealer, dim: st.out[s] || st.folded[s] })),
        hud: [['Blinds', CR.fmt(st.sbAmt) + ' / ' + CR.fmt(st.bbAmt)], ['Hand', '#' + st.handNo]],
        result: end ? st.result : null,
      };
    },
    bot(v, lvl) {
      const me = v.me, hole = v.hole[me];
      const toCall = v.cur - v.bet[me];
      const stack = v.chips[me];
      const pot = v.pot + CR.sum(v.bet);
      const opp = v.folded.filter((f, s) => !f && !v.out[s] && s !== me).length;
      const sims = lvl === 'easy' ? 60 : lvl === 'hard' ? 420 : 220;
      let eq = P.equity(hole, v.board, Math.max(1, opp), sims, v.variant === 'omaha');
      if (lvl === 'easy') eq += (Math.random() - 0.5) * 0.25;
      const rel = eq * (opp + 1);
      const odds = toCall / (pot + toCall || 1);
      const raiseTo = (frac) => {
        const want = v.cur + Math.max(v.minRaise, Math.round((pot * frac) / v.bb) * v.bb);
        return want >= v.bet[me] + stack ? { type: 'allin' } : { type: 'raise', to: want };
      };
      const r = Math.random();
      if (rel > 2.3 && eq > 0.55) return r < 0.35 && toCall > stack * 0.3 ? { type: 'allin' } : raiseTo(r < 0.5 ? 0.75 : 1);
      if (rel > 1.6 && eq > 0.4) return r < (lvl === 'hard' ? 0.45 : 0.3) ? raiseTo(0.5) : toCall ? { type: 'call' } : r < 0.6 ? raiseTo(0.5) : { type: 'check' };
      if (toCall === 0) return r < (lvl === 'hard' ? 0.14 : lvl === 'medium' ? 0.08 : 0.04) ? raiseTo(0.5) : { type: 'check' };
      if (eq > odds + (lvl === 'easy' ? -0.05 : 0.04)) return toCall >= stack ? (eq > 0.5 ? { type: 'call' } : { type: 'fold' }) : { type: 'call' };
      if (toCall <= v.bb && r < 0.3) return { type: 'call' };
      return { type: 'fold' };
    },
    ui: {
      layout(v, ctx) {
        const piles = [], chips = [];
        const bx = (i) => 0.5 + (i - 2) * 0.155;
        piles.push({ id: 'deck', cards: v.deck, x: 0.68, y: 0.3, kind: 'stack', scale: 0.62, z: 1 });
        v.board.forEach((c, i) => piles.push({ id: 'b' + i, cards: [c], x: bx(i), y: 0.44, kind: 'stack', scale: 0.9, z: 5 }));
        for (let i = v.board.length; i < 5; i++) piles.push({ id: 'b' + i, cards: [], x: bx(i), y: 0.44, kind: 'stack', scale: 0.9, slot: true, faint: true });
        v.hole.forEach((h, s) => {
          if (!h.length) return;
          if (s === v.me) piles.push({ id: 'hand' + s, cards: h, x: 0.5, y: 0.865, kind: 'fanH', scale: 1.18, sp: h.length > 2 ? 0.5 : 0.72, z: 40, angle: 0, curve: true, dim: v.folded[s] });
          else {
            const p = CR.toward(ctx.spot(s), 0.33);
            const open = h[0].r != null;
            piles.push({ id: 'hand' + s, cards: h, x: p.x, y: p.y, kind: 'fanH', angle: open ? 0 : p.a, scale: open ? 0.6 : 0.46, sp: open ? 0.62 : 0.3, z: 6, dim: v.folded[s] });
          }
          if (v.bet[s] > 0) { const q = CR.toward(ctx.spot(s), s === v.me ? 0.5 : 0.52); chips.push({ id: 'bet' + s, x: q.x, y: q.y, amount: v.bet[s] }); }
        });
        if (v.pot > 0) chips.push({ id: 'pot', x: 0.5, y: 0.31, amount: v.pot, label: 'Pot' });
        return { piles, chips, spawn: { x: 0.68, y: 0.3 }, sink: { x: 0.68, y: 0.3 } };
      },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.phase === 'bet' && v.turn === v.me) { const tc = v.cur - v.bet[v.me]; return tc ? 'Your turn · ' + CR.fmt(tc) + ' to call' : 'Your turn · check or bet'; }
        if (v.hole[v.me] && v.hole[v.me].length && v.hole[v.me][0].r != null && v.board.length >= 3) return P.name(P.best(v.hole[v.me], v.board, v.variant === 'omaha'));
        return '';
      },
      tapCard() { return null; },
      tapPile() { return null; },
      buttons(v) {
        if (v.phase !== 'bet' || v.turn !== v.me) return [];
        const me = v.me, toCall = v.cur - v.bet[me], stack = v.chips[me];
        const b = [{ label: 'Fold', danger: true, act: { type: 'fold' } }];
        if (toCall === 0) b.push({ label: 'Check', act: { type: 'check' } });
        else b.push({ label: toCall >= stack ? 'Call all-in' : 'Call ' + CR.fmt(toCall), primary: true, act: { type: 'call' } });
        const min = Math.min(v.cur + v.minRaise, v.bet[me] + stack), max = v.bet[me] + stack;
        if (max > v.cur && stack > toCall) {
          const pot = v.pot + CR.sum(v.bet);
          b.push({ slider: { min, max, step: Math.max(1, v.bb / 2), value: Math.min(max, Math.max(min, v.cur + Math.round(pot * 0.6))), presets: [['½ Pot', v.cur + Math.round(pot / 2)], ['Pot', v.cur + pot], ['All-in', max]] }, label: v.cur ? 'Raise to' : 'Bet', gold: true, make: (x) => (x >= max ? { type: 'allin' } : { type: 'raise', to: x }) });
        }
        return b;
      },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
