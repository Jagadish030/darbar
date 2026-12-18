/* Bluff (Cheat) — claim a rank, lie if you dare, call "Bluff!" */
(function (G) {
  const CR = G.CR;
  function deal(st) {
    st.round++;
    const n = st.n;
    const decks = st.o.decks === 'auto' ? (n > 5 ? 2 : 1) : +st.o.decks;
    st.copies = 4 * decks;
    const deck = CR.makeDeck({ decks });
    st.hands = Array.from({ length: n }, () => []);
    let s = 0;
    while (deck.length) { st.hands[s].push(deck.pop()); s = (s + 1) % n; }
    st.pile = []; st.claimRank = null; st.last = null; st.passes = 0;
    st.done = Array(n).fill(false); st.order = [];
    st.reveal = null; st.discarded = [];
    st.turn = CR.rint(n);
    st.phase = 'play';
    st.result = null;
    st.info = Array(n).fill('');
    CR.ev(st, 'deal');
  }
  const live = (st) => { const a = []; for (let s = 0; s < st.n; s++) if (!st.done[s]) a.push(s); return a; };
  function finishCheck(st, except) {
    for (let s = 0; s < st.n; s++) if (!st.done[s] && s !== except && st.hands[s].length === 0) {
      st.done[s] = true; st.order.push(s);
      CR.toast(st, st.names[s] + ' is out of cards!', 'gold');
    }
    const l = live(st);
    if (l.length <= 1) {
      const loser = l[0];
      if (loser != null) st.losses[loser]++;
      st.result = {
        title: st.names[st.order[0]] + ' wins the round',
        sub: loser != null ? st.names[loser] + ' is left holding ' + st.hands[loser].length + ' cards' : '',
        winners: [st.order[0]],
        head: ['Player', 'Place', 'Wins'],
        rows: st.names.map((nm, s) => [nm, s === loser ? 'Last' : '#' + (st.order.indexOf(s) + 1), (st.wins[s] += s === st.order[0] ? 1 : 0)]),
      };
      st.phase = 'roundEnd';
      CR.ev(st, 'win', { seat: st.order[0] });
      return true;
    }
    return false;
  }
  function nextLive(st, s) { return CR.nextSeat(st.n, s, (x) => !st.done[x]); }
  const game = {
    id: 'bluff', name: 'Bluff', full: 'Bluff', tag: 'Claim, lie, and call it out',
    min: 3, max: 8, def: 5, art: ['13C', '13D', '5H', '13S'],
    options: [
      { k: 'decks', l: 'Decks', c: [['auto', 'Auto'], [1, '1'], [2, '2']], d: 'auto' },
      { k: 'max', l: 'Max cards per turn', c: [[3, '3'], [4, '4'], [6, '6']], d: 4 },
    ],
    rules: 'All cards are dealt. The starting player puts 1–4 cards face down and claims a rank (“three Kings”). Each next player must add cards claiming the same rank, or pass. Anyone can call Bluff on the latest play: the cards are turned over. If they were not all the claimed rank, the liar picks up the whole pile; if they were honest, the caller picks it up. If everyone passes, the pile is cleared and the last player to play starts a new claim. Empty your hand to win.',
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), wins: Array(n).fill(0), losses: Array(n).fill(0), round: 0, ev: [] };
      deal(st);
      return st;
    },
    next(st) { deal(st); },
    turn(st) { return st.phase === 'play' ? [st.turn] : []; },
    act(st, s, a) {
      if (a.type === 'call') {
        if (st.phase !== 'play' || !st.last || st.last.seat === s || st.done[s]) return 'Nothing to call';
        const L = st.last;
        const lie = L.uids.some((u) => { const c = st.pile.find((x) => x.u === u); return c.r !== L.rank; });
        const loser = lie ? L.seat : s;
        st.reveal = { uids: L.uids, lie, caller: s, liar: L.seat, loser };
        st.info[s] = 'Called bluff';
        CR.toast(st, st.names[s] + ' calls BLUFF on ' + st.names[L.seat] + '!', 'gold');
        CR.ev(st, 'call', { seat: s });
        st.phase = 'reveal'; st.wait = 1900;
        return null;
      }
      if (st.phase !== 'play' || s !== st.turn) return 'Not your turn';
      if (a.type === 'pass') {
        if (st.claimRank == null) return 'You must start a claim';
        st.passes++;
        st.info[s] = 'Pass';
        CR.ev(st, 'pass', { seat: s });
        // an unchallenged empty-handed player is now out
        if (st.last && st.hands[st.last.seat].length === 0 && !st.done[st.last.seat]) { if (finishCheck(st, -1)) return null; }
        const need = live(st).filter((x) => !st.last || x !== st.last.seat).length;
        if (st.passes >= need) {
          st.discarded.push(...st.pile);
          st.pile = [];
          const starter = st.last ? st.last.seat : s;
          st.claimRank = null; st.last = null; st.passes = 0;
          st.info = st.info.map(() => '');
          CR.toast(st, 'Everyone passed — pile cleared');
          CR.ev(st, 'collect', { seat: -1 });
          if (finishCheck(st, -1)) return null;
          st.turn = st.done[starter] ? nextLive(st, starter) : starter;
          return null;
        }
        st.turn = nextLive(st, s);
        return null;
      }
      if (a.type === 'play') {
        const uids = a.uids || [];
        if (!uids.length || uids.length > +st.o.max) return 'Play 1–' + st.o.max + ' cards';
        if (!uids.every((u) => st.hands[s].some((c) => c.u === u))) return 'Invalid cards';
        let rank = st.claimRank;
        if (rank == null) { rank = +a.rank; if (!(rank >= 1 && rank <= 13)) return 'Choose a rank to claim'; }
        // previous player's unchallenged empty hand means they are out
        const prev = st.last;
        uids.forEach((u) => st.pile.push(CR.take(st.hands[s], u)));
        st.claimRank = rank;
        st.last = { seat: s, uids: uids.slice(), rank, count: uids.length };
        st.passes = 0;
        st.info[s] = uids.length + ' × ' + CR.rankCh(rank);
        CR.ev(st, 'play', { seat: s });
        if (prev && prev.seat !== s && st.hands[prev.seat].length === 0) { if (finishCheck(st, s)) return null; }
        st.turn = nextLive(st, s);
        return null;
      }
      return 'Unknown move';
    },
    tick(st) {
      if (st.phase !== 'reveal') return;
      const R = st.reveal;
      if (st.done[R.loser]) { st.done[R.loser] = false; st.order = st.order.filter((x) => x !== R.loser); }
      st.hands[R.loser].push(...st.pile);
      st.pile = [];
      CR.toast(st, R.lie ? st.names[R.liar] + ' was bluffing! Picks up the pile' : st.names[R.liar] + ' told the truth — ' + st.names[R.caller] + ' picks up', R.lie ? 'gold' : 'bad');
      CR.ev(st, 'collect', { seat: R.loser });
      const winner = R.loser === R.caller ? R.liar : R.caller;
      st.reveal = null; st.claimRank = null; st.last = null; st.passes = 0;
      st.info = st.info.map(() => '');
      st.phase = 'play';
      if (finishCheck(st, -1)) return;
      st.turn = st.done[winner] ? nextLive(st, winner) : winner;
    },
    botReact(v, lvl) {
      if (v.phase !== 'play' || !v.last || v.last.seat === v.me || v.me < 0 || v.done[v.me] || v.turn === v.me) return null;
      if (v.reacted === v.last.key) return null;
      const p = callProb(v, lvl);
      return CR.rng() < p * 0.5 ? { type: 'call' } : null;
    },
    view(st, seat) {
      const R = st.reveal;
      const v = {
        phase: st.phase, me: seat, n: st.n, turn: st.turn, claimRank: st.claimRank, max: +st.o.max, copies: st.copies,
        last: st.last ? { seat: st.last.seat, count: st.last.count, rank: st.last.rank, key: st.pile.length + ':' + st.last.seat } : null,
        done: st.done.slice(),
        hands: st.hands.map((h, s) => (s === seat ? CR.visAll(CR.sortHand(h)) : CR.hidAll(h))),
        pile: st.pile.map((c) => (R && R.uids.includes(c.u) ? CR.vis(c) : CR.hid(c))),
        revealUids: R ? R.uids : null, reveal: R ? { lie: R.lie, liar: R.liar } : null,
        discarded: CR.hidAll(st.discarded),
        lastUids: st.last ? st.last.uids : [],
        players: st.names.map((_, s) => ({ sub: st.done[s] ? 'Out · #' + (st.order.indexOf(s) + 1) : st.hands[s].length + ' cards' + (st.info[s] ? ' · ' + st.info[s] : ''), score: st.wins[s] ? '★' + st.wins[s] : '', dim: st.done[s] })),
        hud: [['Claim', st.claimRank ? plural(st.claimRank) : 'Open'], ['Pile', st.pile.length]],
        result: st.phase === 'roundEnd' ? st.result : null,
      };
      if (seat >= 0) v.myCount = st.claimRank ? st.hands[seat].filter((c) => c.r === st.claimRank).length : 0;
      return v;
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me];
      if (v.last && v.last.seat !== me && CR.rng() < callProb(v, lvl)) return { type: 'call' };
      const by = {};
      hand.forEach((c) => (by[c.r] = by[c.r] || []).push(c));
      const max = v.max;
      if (v.claimRank == null) {
        const ranks = Object.keys(by).map(Number).sort((a, b) => by[b].length - by[a].length);
        const r = ranks[0];
        const cards = by[r].slice(0, max);
        if (cards.length < max && hand.length > cards.length + 1 && CR.rng() < (lvl === 'easy' ? 0.15 : 0.35)) {
          const extra = hand.filter((c) => c.r !== r && !(by[c.r].length >= 2)).slice(0, 1);
          cards.push(...extra);
        }
        return { type: 'play', uids: cards.map((c) => c.u), rank: r };
      }
      const mine = by[v.claimRank] || [];
      if (mine.length) {
        const cards = mine.slice(0, max);
        if (cards.length < max && CR.rng() < 0.25 && hand.length > cards.length + 1) {
          const singles = hand.filter((c) => c.r !== v.claimRank && by[c.r].length === 1);
          if (singles.length) cards.push(singles[0]);
        }
        return { type: 'play', uids: cards.map((c) => c.u) };
      }
      // no real cards: bluff sometimes, else pass
      const risk = v.pile.length;
      const bluffP = (lvl === 'hard' ? 0.55 : lvl === 'medium' ? 0.45 : 0.3) - risk * 0.03 + (hand.length <= 3 ? 0.2 : 0);
      if (CR.rng() < bluffP) {
        const singles = hand.slice().sort((a, b) => by[a.r].length - by[b.r].length);
        return { type: 'play', uids: [singles[0].u] };
      }
      return { type: 'pass' };
    },
    ui: {
      layout(v, ctx) {
        const piles = [];
        v.hands.forEach((h, s) => {
          if (s === v.me) piles.push(CR.L.myHand(ctx, s, h, { selectable: true, tap: true, sp: 0.4 }));
          else if (h.length) piles.push(CR.L.oppHand(ctx, s, h));
        });
        const last = new Set(v.lastUids || []);
        const base = v.pile.filter((c) => !last.has(c.u));
        const top = v.pile.filter((c) => last.has(c.u));
        piles.push({ id: 'pile', cards: base, x: 0.5, y: 0.45, kind: 'stack', scale: 0.85, z: 5, messy: true, slot: !v.pile.length ? 'Pile' : false });
        if (top.length) {
          const open = top[0].r != null;
          piles.push({ id: 'lastplay', cards: top, x: 0.5, y: open ? 0.45 : 0.47, kind: 'fanH', sp: open ? 0.7 : 0.18, scale: open ? 0.95 : 0.85, z: 30, angle: open ? 0 : 8, glow: v.reveal ? (v.reveal.lie ? 'bad' : 'ok') : false });
        }
        piles.push({ id: 'gone', cards: v.discarded, x: 0.12, y: 0.46, kind: 'stack', scale: 0.45, z: 1, angle: -20 });
        return { piles, spawn: { x: 0.5, y: 0.45 } };
      },
      status(v, ctx) {
        if (v.me < 0) return 'Watching';
        if (v.done[v.me]) return 'You are out — enjoy the show';
        if (v.phase === 'reveal') return v.reveal.lie ? 'Caught bluffing!' : 'That was the truth!';
        if (v.turn !== v.me) return v.last && v.last.seat !== v.me ? 'Think they are lying? Call Bluff!' : '';
        if (v.claimRank == null) return 'Start a claim: select cards, then pick the rank you claim';
        return 'Add ' + plural(v.claimRank) + ' (honestly or not), call Bluff, or pass';
      },
      tapCard(v, u, ctx, pile) {
        if (pile !== 'hand' + v.me || v.done[v.me]) return null;
        if (ctx.sel.has(u)) ctx.sel.delete(u);
        else if (ctx.sel.size < v.max) ctx.sel.add(u);
        return { redraw: true };
      },
      tapPile() { return null; },
      buttons(v, ctx) {
        const b = [];
        if (v.me < 0 || v.done[v.me] || v.phase !== 'play') return b;
        if (v.last && v.last.seat !== v.me) b.push({ label: 'Bluff!', gold: true, act: { type: 'call' } });
        if (v.turn !== v.me) return b;
        if (v.claimRank != null) {
          b.push({ label: 'Pass', act: { type: 'pass' } });
          b.push({ label: 'Play ' + (ctx.sel.size || '') + ' as ' + plural(v.claimRank), primary: true, disabled: !ctx.sel.size, make: () => ({ type: 'play', uids: [...ctx.sel] }), clear: true });
        } else {
          b.push({ ranks: true, label: 'Claim', disabled: !ctx.sel.size, make: (r) => ({ type: 'play', uids: [...ctx.sel], rank: r }), clear: true });
        }
        return b;
      },
    },
  };
  function plural(r) { return { 1: 'Aces', 11: 'Jacks', 12: 'Queens', 13: 'Kings' }[r] || r + 's'; }
  function callProb(v, lvl) {
    const L = v.last;
    if (!L) return 0;
    const mine = v.hands[v.me].filter((c) => c.r === L.rank).length;
    if (mine + L.count > v.copies) return 1;
    let p = 0.08 + (L.count >= 3 ? 0.12 : 0) + (mine >= 2 ? 0.15 : 0) + (mine === 3 ? 0.25 : 0);
    const left = v.hands[L.seat].length;
    if (left === 0) p += 0.6;
    else if (left <= 2) p += 0.2;
    if (lvl === 'easy') p = p * 0.6 + 0.04;
    if (lvl === 'hard' && left === 0) p = 0.95;
    return Math.min(0.95, p);
  }
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
