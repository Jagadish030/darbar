/* Teen Patti — classic, Muflis (low wins), AK47 (A K 4 7 wild) */
(function (G) {
  const CR = G.CR;
  const NAMES = ['High card', 'Pair', 'Colour', 'Sequence', 'Pure sequence', 'Trail'];
  function score3(cs) {
    const r = cs.map((c) => CR.hi(c.r)).sort((a, b) => b - a);
    const flush = cs[0].s === cs[1].s && cs[1].s === cs[2].s;
    let seq = 0;
    if (r[0] === 14 && r[1] === 13 && r[2] === 12) seq = 15;
    else if (r[0] === 14 && r[1] === 3 && r[2] === 2) seq = 14;
    else if (r[0] - 1 === r[1] && r[1] - 1 === r[2]) seq = r[0];
    const B = 16;
    const pk = (cat, a, b, c) => ((cat * B + a) * B + (b || 0)) * B + (c || 0);
    if (r[0] === r[1] && r[1] === r[2]) return pk(5, r[0]);
    if (seq && flush) return pk(4, seq);
    if (seq) return pk(3, seq);
    if (flush) return pk(2, r[0], r[1], r[2]);
    if (r[0] === r[1]) return pk(1, r[0], r[2]);
    if (r[1] === r[2]) return pk(1, r[1], r[0]);
    return pk(0, r[0], r[1], r[2]);
  }
  const cat = (sc) => Math.floor(sc / 4096);
  function bestScore(cs, variant) {
    const low = variant === 'muflis';
    if (variant !== 'ak47') return low ? -score3(cs) : score3(cs);
    const wild = (c) => [1, 13, 4, 7].includes(c.r);
    const nat = cs.filter((c) => !wild(c)), j = cs.length - nat.length;
    if (j === 0) return score3(cs);
    if (j === 3) return score3([{ r: 1, s: 'S' }, { r: 1, s: 'H' }, { r: 1, s: 'D' }]);
    if (j === 2) return score3([nat[0], { r: nat[0].r, s: 'S' }, { r: nat[0].r, s: 'H' }]);
    let best = -1;
    for (const s of CR.SUITS) for (let r = 1; r <= 13; r++) { const v = score3([nat[0], nat[1], { r, s }]); if (v > best) best = v; }
    return best;
  }
  const handName = (sc, variant) => NAMES[cat(Math.abs(sc))] + (variant === 'muflis' ? ' (low)' : '');
  // strength percentile table (classic)
  let table = null;
  function percentile(sc, variant) {
    if (!table) table = {};
    if (!table[variant]) {
      const arr = [];
      for (let i = 0; i < 4000; i++) { const d = CR.shuffle(CR.makeDeck()); arr.push(bestScore(d.slice(0, 3), variant)); }
      table[variant] = arr.sort((a, b) => a - b);
    }
    const a = table[variant];
    let lo = 0, hi = a.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < sc) lo = m + 1; else hi = m; }
    return lo / a.length;
  }

  const activeSeats = (st) => { const a = []; for (let s = 0; s < st.n; s++) if (!st.out[s] && !st.folded[s]) a.push(s); return a; };
  const cost = (st, s) => (st.seen[s] ? 2 : 1) * st.stake;
  function pay(st, s, amt) { amt = Math.min(amt, st.chips[s]); st.chips[s] -= amt; st.pot += amt; st.paid[s] += amt; return amt; }

  function startHand(st) {
    const n = st.n, boot = +st.o.boot;
    for (let s = 0; s < n; s++) if (!st.out[s] && st.chips[s] < boot) {
      if (+st.o.rebuy) { st.chips[s] = +st.o.chips; CR.toast(st, st.names[s] + ' rebuys'); } else st.out[s] = true;
    }
    const seats = [];
    for (let s = 0; s < n; s++) if (!st.out[s]) seats.push(s);
    if (seats.length < 2) return gameOver(st, seats[0]);
    st.handNo++;
    st.dealer = CR.nextSeat(n, st.dealer, (s) => !st.out[s]);
    const deck = CR.makeDeck();
    st.hands = Array.from({ length: n }, () => []);
    for (let k = 0; k < 3; k++) for (const s of seats) st.hands[s].push(deck.pop());
    st.deck = deck;
    st.pot = 0; st.paid = Array(n).fill(0);
    st.folded = Array(n).fill(false); st.seen = Array(n).fill(false); st.shown = Array(n).fill(false);
    st.blindTurns = Array(n).fill(0); st.last = Array(n).fill('');
    for (const s of seats) pay(st, s, boot);
    st.stake = boot;
    st.ss = null;
    st.turn = CR.nextSeat(n, st.dealer, (s) => !st.out[s]);
    st.phase = 'bet';
    st.result = null;
    CR.ev(st, 'deal');
  }
  function gameOver(st, w) {
    st.phase = 'gameOver';
    st.result = { title: st.names[w] + ' takes the table', winners: [w], head: ['Player', 'Chips'], rows: st.names.map((nm, s) => [nm, CR.fmt(st.chips[s])]) };
  }
  function win(st, winners, how) {
    const share = Math.floor(st.pot / winners.length);
    winners.forEach((w) => (st.chips[w] += share));
    st.chips[winners[0]] += st.pot - share * winners.length;
    const v = st.o.variant;
    st.result = {
      compact: true,
      title: winners.map((w) => st.names[w]).join(' & ') + ' win' + (winners.length > 1 ? '' : 's') + ' ' + CR.fmt(st.pot),
      sub: how || '',
      winners,
      head: ['Player', 'Hand', 'Chips'],
      rows: st.names.map((nm, s) => [nm, st.shown[s] ? handName(bestScore(st.hands[s], v), v) : st.folded[s] ? 'Packed' : '—', CR.fmt(st.chips[s])]),
    };
    winners.forEach((w) => (st.last[w] = 'Won ' + CR.fmt(st.pot)));
    st.phase = 'roundEnd';
    CR.ev(st, 'chips', { to: winners });
    CR.ev(st, 'win', { seat: winners[0] });
    const alive = st.chips.filter((c, s) => !st.out[s] && c >= +st.o.boot).length;
    if (alive < 2 && !+st.o.rebuy) gameOver(st, st.chips.indexOf(Math.max(...st.chips)));
  }
  function showdown(st, among, why) {
    const v = st.o.variant;
    among.forEach((s) => (st.shown[s] = true));
    const sc = among.map((s) => bestScore(st.hands[s], v));
    const top = Math.max(...sc);
    const w = among.filter((_, i) => sc[i] === top);
    win(st, w, why || handName(top, v));
  }
  function advance(st, from) {
    const a = activeSeats(st);
    if (a.length === 1) return win(st, a, 'Everyone else packed');
    if (st.pot >= +st.o.boot * 1024 || a.some((s) => st.chips[s] <= 0)) return showdown(st, a, 'Pot limit reached — showdown');
    st.turn = CR.nextSeat(st.n, from, (s) => !st.out[s] && !st.folded[s]);
  }
  function prevActive(st, s) {
    for (let k = 1; k < st.n; k++) { const t = (s - k + st.n) % st.n; if (!st.out[t] && !st.folded[t]) return t; }
    return -1;
  }

  const game = {
    id: 'teenpatti', name: 'Teen Patti', full: 'Teen Patti', tag: 'Blind, chaal, side show · Muflis & AK47',
    min: 2, max: 7, def: 5, art: ['1D', '1C', '1H'],
    options: [
      { k: 'variant', l: 'Variant', c: [['classic', 'Classic'], ['muflis', 'Muflis (low wins)'], ['ak47', 'AK47 (A K 4 7 wild)']], d: 'classic' },
      { k: 'boot', l: 'Boot amount', c: [[10, '10'], [50, '50'], [100, '100']], d: 10 },
      { k: 'chips', l: 'Starting chips', c: [[1000, '1,000'], [5000, '5,000'], [10000, '10,000']], d: 1000 },
      { k: 'rebuy', l: 'Rebuy when broke', c: [[0, 'Off'], [1, 'On']], d: 1 },
    ],
    rules: 'Everyone puts in the boot and gets three cards. Play blind (cards unseen) or See your cards. Blind players bet 1× the stake, seen players 2×. Chaal to stay in, Raise to double the stake, Pack to fold. A seen player can ask the previous seen player for a Side show; with two players left anyone can call a Show. Ranking: Trail (three of a kind) › Pure sequence › Sequence › Colour › Pair › High card. A-K-Q is the top sequence, A-2-3 the second. Muflis: the lowest hand wins. AK47: every A, K, 4 and 7 is wild.',
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), chips: Array(n).fill(+o.chips), out: Array(n).fill(false), dealer: CR.rint(n), handNo: 0, ev: [] };
      startHand(st);
      return st;
    },
    next(st) { startHand(st); },
    turn(st) { return st.phase === 'bet' ? [st.turn] : st.phase === 'sideshow' ? [st.ss.to] : []; },
    act(st, s, a) {
      if (a.type === 'see') {
        if (st.phase !== 'bet' && st.phase !== 'sideshow') return 'Not now';
        if (st.out[s] || st.folded[s] || st.seen[s]) return 'Already seen';
        st.seen[s] = true; st.last[s] = 'Seen';
        CR.ev(st, 'flip', { seat: s });
        return null;
      }
      if (st.phase === 'sideshow') {
        if (s !== st.ss.to) return 'Waiting for side show answer';
        const from = st.ss.from;
        if (a.type === 'accept') {
          const v = st.o.variant;
          const a1 = bestScore(st.hands[from], v), a2 = bestScore(st.hands[s], v);
          const loser = a1 > a2 ? s : from;
          st.folded[loser] = true; st.last[loser] = 'Lost side show';
          CR.toast(st, st.names[loser] + ' lost the side show');
          CR.ev(st, 'fold', { seat: loser });
        } else {
          st.last[s] = 'Denied side show';
          CR.toast(st, st.names[s] + ' denied the side show');
        }
        st.ss = null; st.phase = 'bet';
        advance(st, from);
        return null;
      }
      if (st.phase !== 'bet' || s !== st.turn) return 'Not your turn';
      const lim = +st.o.boot * 128;
      const a2 = activeSeats(st);
      switch (a.type) {
        case 'pack': st.folded[s] = true; st.last[s] = 'Packed'; CR.ev(st, 'fold', { seat: s }); break;
        case 'chaal': { const p = pay(st, s, cost(st, s)); st.last[s] = (st.seen[s] ? 'Chaal ' : 'Blind ') + CR.fmt(p); if (!st.seen[s]) st.blindTurns[s]++; CR.ev(st, 'chip', { seat: s }); break; }
        case 'raise': {
          if (st.stake * 2 > lim) return 'Stake is at the limit';
          st.stake *= 2;
          const p = pay(st, s, cost(st, s));
          st.last[s] = 'Raise ' + CR.fmt(p);
          if (!st.seen[s]) st.blindTurns[s]++;
          CR.ev(st, 'chip', { seat: s, big: true });
          break;
        }
        case 'show': {
          if (a2.length !== 2) return 'Show needs exactly two players';
          pay(st, s, cost(st, s));
          st.last[s] = 'Show';
          CR.toast(st, st.names[s] + ' asked for a show');
          const o2 = a2.find((x) => x !== s);
          const v = st.o.variant;
          st.shown[s] = st.shown[o2] = true;
          const mine = bestScore(st.hands[s], v), theirs = bestScore(st.hands[o2], v);
          const w = mine > theirs ? s : o2;
          win(st, [w], handName(Math.max(mine, theirs), v));
          return null;
        }
        case 'sideshow': {
          const p = prevActive(st, s);
          if (!st.seen[s] || a2.length < 3 || p < 0 || !st.seen[p]) return 'Side show not allowed now';
          pay(st, s, cost(st, s));
          st.last[s] = 'Side show?';
          st.ss = { from: s, to: p };
          st.phase = 'sideshow';
          CR.toast(st, st.names[s] + ' asks ' + st.names[p] + ' for a side show');
          return null;
        }
        default: return 'Unknown move';
      }
      advance(st, s);
      return null;
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const a = activeSeats(st);
      const prev = seat >= 0 ? prevActive(st, seat) : -1;
      return {
        phase: st.phase, me: seat, n: st.n, turn: st.turn, variant: st.o.variant, stake: st.stake, pot: st.pot, chips: st.chips.slice(),
        seen: st.seen.slice(), folded: st.folded.slice(), out: st.out.slice(), active: a.length, ss: st.ss, boot: +st.o.boot,
        canSide: seat >= 0 && st.seen[seat] && a.length >= 3 && prev >= 0 && st.seen[prev], limit: +st.o.boot * 128,
        hands: st.hands.map((h, s) => ((s === seat && st.seen[s]) || st.shown[s] ? CR.visAll(h) : CR.hidAll(h))),
        players: st.names.map((_, s) => ({ score: CR.fmt(st.chips[s]), sub: st.last[s], status: st.out[s] ? 'Out' : st.folded[s] ? '' : st.seen[s] ? 'Seen' : 'Blind', dealer: s === st.dealer, dim: st.out[s] || st.folded[s] })),
        hud: [['Stake', CR.fmt(st.stake)], ['Variant', st.o.variant === 'classic' ? 'Classic' : st.o.variant === 'muflis' ? 'Muflis' : 'AK47']],
        result: end ? st.result : null,
      };
    },
    bot(v, lvl) {
      const me = v.me;
      if (v.phase === 'sideshow') {
        const p = percentile(bestScore(v.hands[me], v.variant), v.variant);
        return { type: p + (Math.random() - 0.5) * 0.2 > 0.5 ? 'accept' : 'deny' };
      }
      if (!v.seen[me]) {
        const maxBlind = lvl === 'easy' ? 1 : lvl === 'hard' ? 3 : 2;
        const myBlind = v.players[me].sub && v.players[me].sub.startsWith('Blind') ? 1 : 0;
        if (Math.random() < 0.55 && v.stake < v.boot * 8 && myBlind < maxBlind) return { type: 'chaal' };
        return { type: 'see' };
      }
      const p = percentile(bestScore(v.hands[me], v.variant), v.variant) + (lvl === 'easy' ? (Math.random() - 0.5) * 0.3 : 0);
      const r = Math.random();
      const price = 2 * v.stake;
      const rich = price < v.chips[me] * (lvl === 'hard' ? 0.12 : 0.08);
      if (v.active === 2 && (p > 0.62 || (!rich && p > 0.4))) return { type: 'show' };
      if (p > 0.88 && v.stake * 2 <= v.limit && r < 0.7) return { type: 'raise' };
      if (p > 0.55) return r < 0.15 && v.stake * 2 <= v.limit ? { type: 'raise' } : { type: 'chaal' };
      if (v.canSide && p > 0.42 && r < 0.3) return { type: 'sideshow' };
      if (p > 0.32 && (rich || r < 0.35)) return { type: 'chaal' };
      if (r < (lvl === 'hard' ? 0.12 : 0.05) && rich) return { type: 'chaal' };
      return { type: 'pack' };
    },
    ui: {
      layout(v, ctx) {
        const piles = [], chips = [];
        v.hands.forEach((h, s) => {
          if (!h.length) return;
          if (s === v.me) piles.push({ id: 'hand' + s, cards: h, x: 0.5, y: 0.86, kind: 'fanH', scale: 1.15, sp: 0.62, curve: true, z: 40, tap: !v.seen[s] && v.phase === 'bet', dim: v.folded[s] });
          else {
            const p = CR.toward(ctx.spot(s), 0.33), open = h[0].r != null;
            piles.push({ id: 'hand' + s, cards: h, x: p.x, y: p.y, kind: 'fanH', angle: open ? 0 : p.a, scale: open ? 0.6 : 0.46, sp: open ? 0.6 : 0.32, z: 6, dim: v.folded[s] });
          }
        });
        if (v.pot) chips.push({ id: 'pot', x: 0.5, y: 0.42, amount: v.pot, label: 'Pot' });
        return { piles, chips, spawn: { x: 0.5, y: 0.3 } };
      },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.phase === 'sideshow' && v.ss.to === v.me) return 'Side show requested — accept to compare cards';
        if (v.phase === 'bet' && v.turn === v.me) return 'Your turn · stake ' + CR.fmt(v.stake) + (v.seen[v.me] ? '' : ' (playing blind)');
        if (v.hands[v.me] && v.hands[v.me][0] && v.hands[v.me][0].r != null) return handName(bestScore(v.hands[v.me], v.variant), v.variant);
        return '';
      },
      tapCard(v, u, ctx, pile) { if (pile === 'hand' + v.me && !v.seen[v.me]) return { action: { type: 'see' } }; return null; },
      tapPile() { return null; },
      buttons(v) {
        const me = v.me, b = [];
        if (me < 0 || v.out[me]) return b;
        if (v.phase === 'sideshow' && v.ss.to === me) return [{ label: 'Deny', act: { type: 'deny' } }, { label: 'Accept', primary: true, act: { type: 'accept' } }];
        if (v.phase !== 'bet' || v.folded[me]) return b;
        if (!v.seen[me]) b.push({ label: 'See cards', act: { type: 'see' } });
        if (v.turn !== me) return b;
        const c = (v.seen[me] ? 2 : 1) * v.stake;
        b.push({ label: 'Pack', danger: true, act: { type: 'pack' } });
        if (v.active === 2) b.push({ label: 'Show ' + CR.fmt(c), act: { type: 'show' } });
        if (v.canSide) b.push({ label: 'Side show', act: { type: 'sideshow' } });
        if (v.stake * 2 <= v.limit) b.push({ label: 'Raise ' + CR.fmt(c * 2), gold: true, act: { type: 'raise' } });
        b.push({ label: (v.seen[me] ? 'Chaal ' : 'Blind ') + CR.fmt(c), primary: true, act: { type: 'chaal' } });
        return b;
      },
    },
  };
  CR.TeenPatti = { bestScore, score3, handName };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
