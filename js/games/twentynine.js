/* 29 — 4 players, partners, 32 cards, hidden trump, bidding 16–28 */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  const RANKS = [7, 8, 9, 10, 11, 12, 13, 1];
  const RV = { 11: 8, 9: 7, 1: 6, 10: 5, 13: 4, 12: 3, 8: 2, 7: 1 };
  const PTS = { 11: 3, 9: 2, 1: 1, 10: 1 };
  const rv = (c) => RV[c.r] || 0;
  const pts = (c) => PTS[c.r] || 0;
  const team = (s) => s % 2;
  const sort29 = (h) => CR.sortHand(h, { rankVal: (r) => RV[r] });

  function startHand(st) {
    st.handNo++;
    st.dealer = (st.dealer + 1) % 4;
    const deck = CR.makeDeck({ ranks: RANKS });
    st.hands = [[], [], [], []];
    for (let k = 0; k < 4; k++) for (let s = 0; s < 4; s++) st.hands[(st.dealer + 1 + s) % 4].push(deck.pop());
    st.deck = deck;
    st.bid = 0; st.bidder = -1; st.passed = [false, false, false, false]; st.bids = [null, null, null, null];
    st.turn = (st.dealer + 1) % 4;
    st.trump = null; st.trumpCard = null; st.revealed = false; st.pairSeat = -1; st.afterReveal = [0, 0];
    st.trick = []; st.played = []; st.won = [[], [], [], []]; st.points = [0, 0];
    st.phase = 'bid';
    st.result = null;
    st.revealer = -1;
    CR.ev(st, 'deal');
  }
  function legal(st, s) {
    const h = st.hands[s];
    let l = T.legal(h, st.trick);
    if (st.trick.length && st.revealed && st.revealer === s && l.length === h.length) {
      const tr = h.filter((c) => c.s === st.trump);
      if (tr.length) l = tr;
    }
    return l;
  }
  function endHand(st) {
    const bt = team(st.bidder);
    let target = st.bid;
    let pairNote = '';
    if (st.pairSeat >= 0 && st.afterReveal[team(st.pairSeat)] > 0) {
      if (team(st.pairSeat) === bt) { target = Math.max(16, target - 4); pairNote = ' · Pair: target −4'; }
      else { target = Math.min(28, target + 4); pairNote = ' · Pair: target +4'; }
    }
    const made = st.points[bt] >= target;
    st.score[bt] += made ? 1 : -1;
    const nm = (t) => st.names[t] + ' & ' + st.names[t + 2];
    const lim = +st.o.target;
    let over = -1;
    if (st.score[0] >= lim || st.score[1] <= -lim) over = 0;
    if (st.score[1] >= lim || st.score[0] <= -lim) over = 1;
    st.result = {
      title: over >= 0 ? nm(over) + ' win the game' : nm(bt) + (made ? ' made ' : ' fell short of ') + target,
      sub: 'Bid ' + st.bid + ' by ' + st.names[st.bidder] + ' · trump ' + CR.SUIT_NAME[st.trump] + pairNote,
      winners: over >= 0 ? [over, over + 2] : made ? [bt, bt + 2] : [1 - bt, 3 - bt],
      head: ['Team', 'Points', 'Game'],
      rows: [[nm(0), st.points[0], st.score[0]], [nm(1), st.points[1], st.score[1]]],
    };
    st.phase = over >= 0 ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: st.result.winners[0] });
  }
  const game = {
    id: 'twentynine', name: '29', full: 'Twenty-Nine', tag: 'Partners · bid, hidden trump, pair',
    min: 4, max: 4, def: 4, teams: true, art: ['11S', '9S', '1S', '10S'],
    options: [
      { k: 'target', l: 'Game points', c: [[4, '±4'], [6, '±6'], [8, '±8']], d: 6 },
      { k: 'pair', l: 'Pair (K+Q of trump)', c: [[1, 'On'], [0, 'Off']], d: 1 },
    ],
    rules: '32 cards (7 to A). Card order, high to low: J, 9, A, 10, K, Q, 8, 7. Points: J = 3, 9 = 2, A = 1, 10 = 1, total 28. After four cards each, players bid how many points their team will take (16–28). The highest bidder secretly picks trump. Everyone gets four more cards. Follow suit; if you cannot, you may ask to reveal trump — then you must play a trump if you have one. The bidding team must reach its bid to gain a game point, otherwise it loses one. Pair: if the trump K and Q are held by one player and that team wins a trick after trump is revealed, the bid moves by 4 in that team’s favour.',
    setup(o, seats) {
      const st = { n: 4, o, names: seats.map((s) => s.name), score: [0, 0], dealer: CR.rint(4), handNo: 0, ev: [] };
      startHand(st);
      return st;
    },
    next(st) { startHand(st); },
    turn(st) { return ['bid', 'choose', 'play'].includes(st.phase) ? [st.turn] : []; },
    act(st, s, a) {
      if (s !== st.turn) return 'Not your turn';
      if (st.phase === 'bid') {
        if (a.type === 'pass') {
          if (st.bid === 0) return 'Opening bid is required (16 or more)';
          st.passed[s] = true; st.bids[s] = 'Pass';
        } else if (a.type === 'bid') {
          const b = Math.floor(+a.v);
          if (!(b >= 16 && b <= 28 && b > st.bid)) return 'Bid must be above ' + Math.max(15, st.bid);
          st.bid = b; st.bidder = s; st.bids[s] = b;
          CR.ev(st, 'chip', { seat: s });
        } else return 'Bid or pass';
        const left = [0, 1, 2, 3].filter((x) => !st.passed[x]);
        if (left.length === 1 && st.bidder >= 0) {
          st.phase = 'choose'; st.turn = st.bidder;
          CR.toast(st, st.names[st.bidder] + ' wins the bid at ' + st.bid, 'gold');
        } else st.turn = CR.nextSeat(4, s, (x) => !st.passed[x]);
        return null;
      }
      if (st.phase === 'choose') {
        if (a.type !== 'trump') return 'Pick a trump card';
        const c = st.hands[s].find((x) => x.u === a.u);
        if (!c) return 'Pick one of your cards';
        st.trump = c.s; st.trumpCard = c.u;
        for (let k = 0; k < 4; k++) for (let p = 0; p < 4; p++) st.hands[(st.dealer + 1 + p) % 4].push(st.deck.pop());
        st.phase = 'play';
        st.turn = (st.dealer + 1) % 4;
        CR.toast(st, 'Trump chosen and hidden');
        CR.ev(st, 'deal');
        return null;
      }
      if (st.phase !== 'play') return 'Not now';
      if (a.type === 'reveal') {
        if (st.revealed) return 'Trump already revealed';
        if (!st.trick.length || st.hands[s].some((c) => c.s === st.trick[0].card.s)) return 'You can only reveal when you cannot follow suit';
        st.revealed = true; st.revealer = s;
        CR.toast(st, 'Trump is ' + CR.SUIT_NAME[st.trump] + ' ' + CR.SUIT_CHAR[st.trump], 'gold');
        CR.ev(st, 'flip');
        if (+st.o.pair) for (let p = 0; p < 4; p++) {
          const h = st.hands[p];
          if (h.some((c) => c.s === st.trump && c.r === 13) && h.some((c) => c.s === st.trump && c.r === 12)) { st.pairSeat = p; CR.toast(st, st.names[p] + ' holds the Pair'); }
        }
        return null;
      }
      if (a.type !== 'play') return 'Play a card';
      const c = legal(st, s).find((x) => x.u === a.u);
      if (!c) return st.revealer === s ? 'You must play a trump' : 'You must follow suit';
      CR.take(st.hands[s], a.u);
      st.trick.push({ seat: s, card: c });
      CR.ev(st, 'play', { seat: s });
      if (st.trick.length === 4) { st.phase = 'collect'; st.wait = 1000; }
      else st.turn = (s + 1) % 4;
      return null;
    },
    tick(st) {
      const w = st.trick[T.winner(st.trick, st.revealed ? st.trump : null, rv)].seat;
      st.points[team(w)] += CR.sum(st.trick, (p) => pts(p.card));
      if (st.revealed) st.afterReveal[team(w)]++;
      st.trick.forEach((p) => { st.won[w].push(p.card); st.played.push(p.card); });
      st.trick = []; st.revealer = -1;
      st.turn = w; st.phase = 'play';
      CR.ev(st, 'collect', { seat: w });
      if (!st.hands.some((h) => h.length)) endHand(st);
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const knows = st.revealed || seat === st.bidder || end;
      const v = {
        phase: st.phase, me: seat, n: 4, turn: st.turn, bid: st.bid, bidder: st.bidder, revealed: st.revealed,
        trump: knows ? st.trump : null, trumpCard: seat === st.bidder ? st.trumpCard : null,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(sort29(h)) : CR.hidAll(h))),
        trick: st.trick.map((p) => ({ seat: p.seat, card: CR.vis(p.card) })),
        trickWin: st.phase === 'collect' ? st.trick[T.winner(st.trick, st.revealed ? st.trump : null, rv)].seat : -1,
        won: st.won.map(CR.hidAll), played: CR.visAll(st.played), points: st.points.slice(), score: st.score.slice(),
        canReveal: seat >= 0 && st.phase === 'play' && st.turn === seat && !st.revealed && st.trick.length > 0 && !st.hands[seat].some((c) => c.s === st.trick[0].card.s),
        players: st.names.map((_, s) => ({ sub: st.phase === 'bid' ? (st.bids[s] == null ? '' : 'Bid ' + st.bids[s]) : s === st.bidder ? 'Bid ' + st.bid : '', dealer: s === st.dealer, team: team(s) })),
        hud: T.teamHud({ me: seat }, [['Points', st.points], ['Game', st.score]]).concat([['Trump', st.trump && knows ? CR.SUIT_CHAR[st.trump] : st.trump ? 'Hidden' : '—'], ['Bid', st.bid || '—']]),
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'play' && st.turn === seat) v.legal = legal(st, seat).map((c) => c.u);
      return v;
    },
    bot(v, lvl) {
      const me = v.me, hand = v.hands[me];
      if (v.phase === 'bid') {
        const bySuit = {};
        hand.forEach((c) => (bySuit[c.s] = (bySuit[c.s] || 0) + 1));
        const longest = Math.max(...Object.values(bySuit));
        const s = CR.sum(hand, pts) + hand.filter((c) => c.r === 11).length * 1.5 + longest * 1.6;
        let max = Math.min(24, Math.round(9.5 + s * 0.95 + (lvl === 'hard' ? 0.5 : lvl === 'easy' ? 1.5 : 0)));
        const partnerBid = v.players[(me + 2) % 4].sub;
        if (partnerBid && /Bid \d/.test(partnerBid) && v.bidder === (me + 2) % 4) max -= 2;
        if (v.bid === 0) return { type: 'bid', v: 16 };
        if (v.bid + 1 <= max && v.bidder !== (me + 2) % 4) return { type: 'bid', v: v.bid + 1 };
        return { type: 'pass' };
      }
      if (v.phase === 'choose') {
        const sc = {};
        hand.forEach((c) => (sc[c.s] = (sc[c.s] || 0) + 10 + rv(c)));
        const suit = Object.keys(sc).sort((a, b) => sc[b] - sc[a])[0];
        const c = hand.filter((x) => x.s === suit).sort((a, b) => rv(a) - rv(b))[0];
        return { type: 'trump', u: c.u };
      }
      if (v.canReveal) {
        const w = v.trick[T.winner(v.trick, null, rv)];
        const oppWin = team(w.seat) !== team(me);
        const p = CR.sum(v.trick, (x) => pts(x.card));
        const hasTrump = v.trump && hand.some((c) => c.s === v.trump);
        if (oppWin && (p >= 2 || (hasTrump && p >= 1)) && (v.trump ? hasTrump : CR.rng() < 0.6)) return { type: 'reveal' };
      }
      const leg = hand.filter((c) => v.legal.includes(c.u));
      const tr = v.revealed ? v.trump : null;
      let pool = leg;
      if (!v.revealed && v.trump && me === v.bidder && leg.length > 1) {
        const nonT = leg.filter((c) => c.s !== v.trump);
        if (nonT.length) pool = nonT;
      }
      const c = T.choose({ hand, trick: v.trick, legal: pool, trump: tr, rv, pts, partner: (me + 2) % 4, seat: me, played: v.played, lastToPlay: v.trick.length === 3, level: lvl, ranks: RANKS });
      return { type: 'play', u: c.u };
    },
    ui: {
      layout(v, ctx) {
        const l = T.layout(v, ctx);
        if (v.bidder >= 0 && v.trump !== undefined && v.phase !== 'bid' && v.phase !== 'choose') {
          const p = CR.toward(ctx.spot(v.bidder), v.bidder === v.me ? 0.16 : 0.34);
          l.badges = [{ id: 'trumpTok', x: v.bidder === v.me ? 0.83 : p.x, y: v.bidder === v.me ? 0.74 : p.y, text: v.trump ? CR.SUIT_CHAR[v.trump] : '?', red: v.trump && CR.isRed(v.trump), label: v.revealed ? 'Trump' : 'Hidden' }];
        }
        if (v.trumpCard != null && v.me >= 0) l.piles.forEach((p) => { if (p.id === 'hand' + v.me) p.markUids = [v.trumpCard]; });
        return l;
      },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.turn !== v.me) return '';
        if (v.phase === 'bid') return v.bid ? 'Bid above ' + v.bid + ' or pass' : 'Open the bidding (16+)';
        if (v.phase === 'choose') return 'Tap a card — its suit becomes the hidden trump';
        if (v.phase === 'play') return v.canReveal ? 'You can’t follow suit — play any card or reveal trump' : 'Your turn · play a card';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (pile !== 'hand' + v.me || v.turn !== v.me) return null;
        if (v.phase === 'choose') return { action: { type: 'trump', u } };
        if (v.phase === 'play' && v.legal && v.legal.includes(u)) return { action: { type: 'play', u } };
        return null;
      },
      tapPile() { return null; },
      buttons(v) {
        if (v.turn !== v.me) return [];
        if (v.phase === 'bid') {
          const min = Math.max(16, v.bid + 1);
          const b = [];
          if (v.bid) b.push({ label: 'Pass', act: { type: 'pass' } });
          if (min <= 28) b.push({ slider: { min, max: 28, step: 1, value: min }, label: 'Bid', gold: true, make: (x) => ({ type: 'bid', v: x }) });
          return b;
        }
        if (v.phase === 'play' && v.canReveal) return [{ label: 'Reveal trump', gold: true, act: { type: 'reveal' } }];
        return [];
      },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
