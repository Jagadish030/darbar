/* Blackjack — everyone vs the house; hit, stand, double, split */
(function (G) {
  const CR = G.CR;
  function value(cards) {
    let t = 0, aces = 0;
    for (const c of cards) { if (c.r == null) continue; if (c.r === 1) { aces++; t += 11; } else t += Math.min(10, c.r); }
    while (t > 21 && aces) { t -= 10; aces--; }
    return { t, soft: aces > 0 };
  }
  const isBJ = (h) => h.cards.length === 2 && value(h.cards).t === 21 && !h.split;
  const tenv = (c) => Math.min(10, c.r);

  function newShoe(st) {
    st.shoe = CR.makeDeck({ decks: +st.o.decks });
    st.cut = Math.floor(st.shoe.length * 0.25);
    st.used = [];
    CR.toast(st, 'Fresh shoe');
    CR.ev(st, 'shuffle');
  }
  function draw(st) { if (!st.shoe.length) newShoe(st); return st.shoe.pop(); }
  function startRound(st) {
    if (st.shoe.length < st.cut) newShoe(st);
    st.round++;
    const min = +st.o.min;
    for (let s = 0; s < st.n; s++) if (st.chips[s] < min) { st.chips[s] = +st.o.chips; st.rebuys[s]++; CR.toast(st, st.names[s] + ' rebuys'); }
    st.bets = Array(st.n).fill(0);
    st.ready = Array(st.n).fill(false);
    st.hands = Array.from({ length: st.n }, () => []);
    st.dealer = [];
    st.hole = true;
    st.phase = 'bet';
    st.result = null;
  }
  function dealIn(st) {
    for (let s = 0; s < st.n; s++) if (st.bets[s] > 0) { st.chips[s] -= st.bets[s]; st.hands[s] = [{ cards: [], bet: st.bets[s], done: false }]; }
    for (let k = 0; k < 2; k++) {
      for (let s = 0; s < st.n; s++) if (st.hands[s].length) st.hands[s][0].cards.push(draw(st));
      st.dealer.push(draw(st));
    }
    CR.ev(st, 'deal');
    for (let s = 0; s < st.n; s++) for (const h of st.hands[s]) if (value(h.cards).t === 21) h.done = true;
    const up = st.dealer[0];
    if ((up.r === 1 || tenv(up) === 10) && value(st.dealer).t === 21) { st.hole = false; CR.toast(st, 'Dealer has Blackjack', 'bad'); return settle(st); }
    st.phase = 'play';
    st.cur = { s: -1, h: 0 };
    advance(st);
  }
  function advance(st) {
    let { s, h } = st.cur;
    if (s >= 0 && st.hands[s][h] && !st.hands[s][h].done) return;
    while (true) {
      if (s >= 0 && h + 1 < st.hands[s].length) { h++; }
      else { s++; h = 0; }
      if (s >= st.n) break;
      if (st.hands[s][h] && !st.hands[s][h].done) { st.cur = { s, h }; return; }
    }
    st.cur = { s: -1, h: 0 };
    st.hole = false;
    st.phase = 'dealer';
    CR.ev(st, 'flip');
    st.wait = 800;
  }
  function settle(st) {
    const d = value(st.dealer).t, dbj = st.dealer.length === 2 && d === 21;
    const net = Array(st.n).fill(0), notes = Array(st.n).fill('');
    for (let s = 0; s < st.n; s++) {
      const out = [];
      for (const h of st.hands[s]) {
        const p = value(h.cards).t;
        let w = 0, tag;
        if (p > 21) { w = -h.bet; tag = 'Bust'; }
        else if (isBJ(h) && !dbj) { w = Math.floor(h.bet * 1.5); tag = 'Blackjack'; }
        else if (dbj && !isBJ(h)) { w = -h.bet; tag = 'Lose'; }
        else if (d > 21 || p > d) { w = h.bet; tag = 'Win'; }
        else if (p === d) { w = 0; tag = 'Push'; }
        else { w = -h.bet; tag = 'Lose'; }
        st.chips[s] += h.bet + w;
        net[s] += w;
        h.tag = tag;
        out.push(tag);
      }
      notes[s] = out.join(' / ');
    }
    st.net = net;
    const winners = net.map((x, s) => (x > 0 ? s : -1)).filter((s) => s >= 0);
    st.result = {
      compact: true,
      title: 'Dealer ' + (d > 21 ? 'busts!' : dbj ? 'Blackjack' : 'stands on ' + d),
      sub: winners.length ? winners.map((s) => st.names[s] + ' +' + CR.fmt(net[s])).join(' · ') : 'House wins this round',
      winners,
      head: ['Player', 'Result', 'Net', 'Chips'],
      rows: st.names.map((nm, s) => [nm, notes[s] || 'Sat out', (net[s] > 0 ? '+' : '') + CR.fmt(net[s]), CR.fmt(st.chips[s])]),
    };
    st.phase = 'roundEnd';
    CR.ev(st, 'chips', { to: winners });
    if (winners.length) CR.ev(st, 'win', { seat: winners[0] });
  }
  const game = {
    id: 'blackjack', name: 'Blackjack', full: 'Blackjack', tag: 'Beat the dealer to 21',
    min: 1, max: 6, def: 3, art: ['1S', '13H'],
    options: [
      { k: 'decks', l: 'Decks in shoe', c: [[1, '1'], [2, '2'], [4, '4'], [6, '6'], [8, '8']], d: 6 },
      { k: 'min', l: 'Minimum bet', c: [[10, '10'], [25, '25'], [50, '50']], d: 10 },
      { k: 'chips', l: 'Starting chips', c: [[1000, '1,000'], [2500, '2,500'], [5000, '5,000']], d: 1000 },
    ],
    rules: 'Get closer to 21 than the dealer without going over. Number cards count face value, face cards 10, aces 1 or 11. Hit to take a card, Stand to stop, Double to double your bet and take exactly one card, Split a pair into two hands. Blackjack (ace + ten-value on the first two cards) pays 3 to 2. The dealer draws to 16 and stands on all 17s.',
    setup(o, seats) {
      const n = seats.length;
      const st = { n, o, names: seats.map((s) => s.name), chips: Array(n).fill(+o.chips), rebuys: Array(n).fill(0), round: 0, ev: [] };
      newShoe(st);
      st.ev = [];
      startRound(st);
      return st;
    },
    next(st) { startRound(st); },
    turn(st) {
      if (st.phase === 'bet') { const a = []; for (let s = 0; s < st.n; s++) if (!st.ready[s]) a.push(s); return a; }
      if (st.phase === 'play') return [st.cur.s];
      return [];
    },
    tick(st) {
      if (st.phase !== 'dealer') return;
      const anyLive = st.hands.some((hs) => hs.some((h) => value(h.cards).t <= 21));
      const v = value(st.dealer);
      if (anyLive && (v.t < 17)) { st.dealer.push(draw(st)); CR.ev(st, 'draw'); st.wait = 750; return; }
      settle(st);
    },
    act(st, s, a) {
      if (st.phase === 'bet') {
        if (st.ready[s]) return 'Bet placed';
        if (a.type === 'sit') { st.ready[s] = true; st.bets[s] = 0; }
        else if (a.type === 'bet') {
          const amt = Math.floor(+a.amount);
          if (!(amt >= +st.o.min && amt <= st.chips[s])) return 'Bet between ' + st.o.min + ' and ' + CR.fmt(st.chips[s]);
          st.bets[s] = amt; st.ready[s] = true;
          CR.ev(st, 'chip', { seat: s });
        } else return 'Place a bet';
        if (st.ready.every(Boolean)) {
          if (!st.bets.some((b) => b > 0)) { startRound(st); return null; }
          dealIn(st);
        }
        return null;
      }
      if (st.phase !== 'play' || s !== st.cur.s) return 'Not your turn';
      const hs = st.hands[s], h = hs[st.cur.h];
      switch (a.type) {
        case 'hit': h.cards.push(draw(st)); CR.ev(st, 'draw', { seat: s }); if (value(h.cards).t >= 21) h.done = true; if (value(h.cards).t > 21) CR.ev(st, 'bust', { seat: s }); break;
        case 'stand': h.done = true; break;
        case 'double':
          if (h.cards.length !== 2 || st.chips[s] < h.bet) return 'Cannot double';
          st.chips[s] -= h.bet; h.bet *= 2; h.cards.push(draw(st)); h.done = true; h.doubled = true;
          CR.ev(st, 'chip', { seat: s }); CR.ev(st, 'draw', { seat: s });
          break;
        case 'split': {
          if (h.cards.length !== 2 || tenv(h.cards[0]) !== tenv(h.cards[1]) || hs.length >= 4 || st.chips[s] < h.bet) return 'Cannot split';
          st.chips[s] -= h.bet;
          const nh = { cards: [h.cards.pop()], bet: h.bet, done: false, split: true };
          h.split = true;
          h.cards.push(draw(st)); nh.cards.push(draw(st));
          hs.splice(st.cur.h + 1, 0, nh);
          if (h.cards[0].r === 1) { h.done = true; nh.done = true; }
          if (value(h.cards).t === 21) h.done = true;
          if (value(nh.cards).t === 21) nh.done = true;
          CR.ev(st, 'deal');
          break;
        }
        default: return 'Unknown move';
      }
      advance(st);
      return null;
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd';
      const v = {
        phase: st.phase, me: seat, n: st.n, cur: st.cur, min: +st.o.min, chips: st.chips.slice(), bets: st.bets.slice(), ready: st.ready.slice(),
        dealer: st.dealer.map((c, i) => (i === 1 && st.hole ? CR.hid(c) : CR.vis(c))),
        dealerVal: st.hole ? (st.dealer[0] ? value([st.dealer[0]]).t : 0) : value(st.dealer).t,
        hands: st.hands.map((hs) => hs.map((h) => ({ cards: CR.visAll(h.cards), bet: h.bet, v: value(h.cards).t, soft: value(h.cards).soft, tag: h.tag || '', done: h.done }))),
        shoe: CR.hidAll(st.shoe.slice(-5)),
        players: st.names.map((_, s) => ({ score: CR.fmt(st.chips[s]), sub: st.phase === 'bet' ? (st.ready[s] ? (st.bets[s] ? 'Bet ' + CR.fmt(st.bets[s]) : 'Sitting out') : 'Betting…') : st.hands[s].length ? st.hands[s].map((h) => h.tag || value(h.cards).t).join(' / ') : '' })),
        hud: [['Shoe', st.o.decks + ' decks'], ['Round', st.round]],
        result: end ? st.result : null,
      };
      return v;
    },
    bot(v, lvl) {
      const me = v.me;
      if (v.phase === 'bet') return { type: 'bet', amount: Math.min(v.chips[me], v.min * (1 + CR.rint(lvl === 'hard' ? 4 : 3))) };
      const h = v.hands[me][v.cur.h];
      const up = v.dealer[0];
      const d = up.r === 1 ? 11 : Math.min(10, up.r);
      const c = h.cards;
      const pv = h.v;
      const can2 = c.length === 2 && v.chips[me] >= h.bet;
      if (can2 && tenv(c[0]) === tenv(c[1]) && v.hands[me].length < 4) {
        const r = c[0].r === 1 ? 11 : tenv(c[0]);
        if (r === 11 || r === 8) return { type: 'split' };
        if ([2, 3, 6, 7].includes(r) && d <= 7) return { type: 'split' };
        if (r === 9 && d <= 9 && d !== 7) return { type: 'split' };
      }
      if (lvl === 'easy') return pv < 16 ? { type: 'hit' } : { type: 'stand' };
      if (h.soft && pv <= 21) {
        if (can2 && (pv === 17 || pv === 18) && d >= 3 && d <= 6) return { type: 'double' };
        if (pv <= 17) return { type: 'hit' };
        if (pv === 18 && d >= 9) return { type: 'hit' };
        return { type: 'stand' };
      }
      if (can2 && pv === 11 && d <= 10) return { type: 'double' };
      if (can2 && pv === 10 && d <= 9) return { type: 'double' };
      if (can2 && pv === 9 && d >= 3 && d <= 6) return { type: 'double' };
      if (pv <= 11) return { type: 'hit' };
      if (pv === 12) return d >= 4 && d <= 6 ? { type: 'stand' } : { type: 'hit' };
      if (pv <= 16) return d <= 6 ? { type: 'stand' } : { type: 'hit' };
      return { type: 'stand' };
    },
    ui: {
      layout(v, ctx) {
        const piles = [], chips = [], badges = [];
        piles.push({ id: 'shoe', cards: v.shoe, x: 0.85, y: 0.16, kind: 'stack', scale: 0.55, angle: -14, z: 1 });
        piles.push({ id: 'dealer', cards: v.dealer, x: 0.5, y: 0.2, kind: 'fanH', sp: 0.55, scale: 0.85, z: 5 });
        if (v.dealer.length) badges.push({ id: 'dv', x: 0.5, y: 0.08, text: v.dealerVal + (v.dealer.some((c) => c.r == null) ? '+' : ''), label: 'Dealer' });
        v.hands.forEach((hs, s) => {
          const mine = s === v.me;
          const base = mine ? { x: 0.5, y: 0.875 } : CR.toward(ctx.spot(s), 0.28);
          const spread = mine ? 0.3 : 0.17;
          hs.forEach((h, i) => {
            const x = base.x + (i - (hs.length - 1) / 2) * spread;
            const active = v.phase === 'play' && v.cur.s === s && v.cur.h === i;
            piles.push({ id: 'h' + s + '_' + i, cards: h.cards, x, y: base.y, kind: 'fanH', sp: 0.34, scale: mine ? (hs.length > 2 ? 0.85 : 1.05) : 0.55, z: 10 + i, glow: active, cascade: true });
            badges.push({ id: 'bv' + s + '_' + i, x: mine ? x - (hs.length > 1 ? 0.1 : 0.2) : x, y: base.y + (mine ? 0 : -0.075), text: h.tag || h.v, small: !mine, label: h.soft && h.v < 21 && !h.tag ? 'Soft' : '', tone: h.tag === 'Bust' || h.tag === 'Lose' ? 'bad' : h.tag === 'Win' || h.tag === 'Blackjack' ? 'ok' : '' });
            const q = mine ? { x, y: 0.69 } : CR.toward(ctx.spot(s), 0.47);
            chips.push({ id: 'bet' + s + '_' + i, x: mine ? x : q.x + i * 0.04, y: q.y, amount: h.bet });
          });
          if (!hs.length && v.bets[s]) { const q = mine ? { x: 0.5, y: 0.69 } : CR.toward(ctx.spot(s), 0.47); chips.push({ id: 'bet' + s + '_0', x: q.x, y: q.y, amount: v.bets[s] }); }
        });
        return { piles, chips, badges, spawn: { x: 0.85, y: 0.16 }, sink: { x: 0.85, y: 0.16 } };
      },
      status(v) {
        if (v.me < 0) return 'Watching';
        if (v.phase === 'bet') return v.ready[v.me] ? 'Waiting for other bets…' : 'Place your bet';
        if (v.phase === 'play' && v.cur.s === v.me) { const h = v.hands[v.me][v.cur.h]; return 'Your hand: ' + h.v + (h.soft ? ' (soft)' : '') + ' · dealer shows ' + v.dealerVal; }
        if (v.phase === 'dealer') return 'Dealer plays…';
        return '';
      },
      tapCard() { return null; },
      tapPile() { return null; },
      buttons(v) {
        const me = v.me;
        if (me < 0) return [];
        if (v.phase === 'bet' && !v.ready[me]) {
          const max = v.chips[me];
          return [{ label: 'Sit out', act: { type: 'sit' } }, { slider: { min: v.min, max: Math.max(v.min, max), step: v.min, value: Math.min(max, v.min * 2), presets: [['Min', v.min], ['×5', v.min * 5], ['×10', v.min * 10]] }, label: 'Deal · bet', gold: true, make: (x) => ({ type: 'bet', amount: x }) }];
        }
        if (v.phase !== 'play' || v.cur.s !== me) return [];
        const h = v.hands[me][v.cur.h];
        const c = h.cards;
        const b = [{ label: 'Stand', act: { type: 'stand' } }, { label: 'Hit', primary: true, act: { type: 'hit' } }];
        if (c.length === 2 && v.chips[me] >= h.bet) b.push({ label: 'Double', gold: true, act: { type: 'double' } });
        if (c.length === 2 && Math.min(10, c[0].r) === Math.min(10, c[1].r) && v.chips[me] >= h.bet && v.hands[me].length < 4) b.push({ label: 'Split', act: { type: 'split' } });
        return b;
      },
    },
  };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
