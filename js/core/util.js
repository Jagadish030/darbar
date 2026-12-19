/* Darbar — core utilities shared by engines, host and UI */
(function (G) {
  const CR = (G.CR = G.CR || {});
  CR.games = CR.games || {};
  CR.gameList = CR.gameList || [];
  CR.register = function (g) { CR.games[g.id] = g; CR.gameList.push(g.id); };

  CR.SUITS = ['S', 'H', 'D', 'C'];
  CR.SUIT_NAME = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs', J: 'Joker' };
  CR.SUIT_CHAR = { S: '♠', H: '♥', D: '♦', C: '♣', J: '★' };
  CR.isRed = (s) => s === 'H' || s === 'D';
  CR.RANK_CH = { 0: '★', 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
  CR.rankCh = (r) => CR.RANK_CH[r] || String(r);
  CR.cardName = (c) => (c.s === 'J' ? 'Joker' : CR.rankCh(c.r) + CR.SUIT_CHAR[c.s]);
  CR.hi = (r) => (r === 1 ? 14 : r); // ace high value

  CR.rng = function () {
    const a = new Uint32Array(1);
    G.crypto.getRandomValues(a);
    return a[0] / 4294967296;
  };
  CR.rint = (n) => Math.floor(CR.rng() * n);
  CR.pick = (arr) => arr[CR.rint(arr.length)];
  CR.shuffle = function (a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(CR.rng() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };
  CR.clone = (o) => JSON.parse(JSON.stringify(o));
  CR.sum = (a, f) => a.reduce((t, x) => t + (f ? f(x) : x), 0);

  /* Build shuffled cards. uids are random so a hidden uid reveals nothing. */
  CR.makeDeck = function ({ decks = 1, jokers = 0, ranks = null } = {}) {
    const cards = [];
    for (let d = 0; d < decks; d++) {
      for (const s of CR.SUITS)
        for (let r = 1; r <= 13; r++) {
          if (ranks && !ranks.includes(r)) continue;
          cards.push({ r, s, d });
        }
      for (let j = 0; j < jokers; j++) cards.push({ r: 0, s: 'J', d });
    }
    const ids = CR.shuffle(cards.map((_, i) => i));
    cards.forEach((c, i) => (c.u = ids[i]));
    return CR.shuffle(cards);
  };
  CR.vis = (c) => ({ u: c.u, r: c.r, s: c.s });
  CR.hid = (c) => ({ u: c.u });
  CR.visAll = (a) => a.map(CR.vis);
  CR.hidAll = (a) => a.map(CR.hid);
  CR.findIdx = (arr, u) => arr.findIndex((c) => c.u === u);
  CR.take = function (arr, u) {
    const i = CR.findIdx(arr, u);
    return i < 0 ? null : arr.splice(i, 1)[0];
  };
  CR.sortHand = function (h, opt = {}) {
    const order = opt.suitOrder || { S: 0, H: 1, C: 2, D: 3, J: 4 };
    const rv = opt.rankVal || ((r) => CR.hi(r));
    return h.slice().sort((a, b) => order[a.s] - order[b.s] || rv(a.r) - rv(b.r));
  };
  CR.ev = function (st, t, data) { (st.ev = st.ev || []).push(Object.assign({ t }, data || {})); };
  CR.toast = function (st, text, kind) { CR.ev(st, 'toast', { text, kind }); };
  CR.nextSeat = function (n, s, ok) {
    for (let k = 1; k <= n; k++) {
      const t = (s + k) % n;
      if (!ok || ok(t)) return t;
    }
    return -1;
  };
  CR.cap = (t) => (t ? String(t)[0].toUpperCase() + String(t).slice(1) : '');
  /* plain-words description of an action (used by Coach) */
  CR.describeAct = function (a) {
    if (!a) return '';
    const words = { bid: 'Bid', pass: 'Pass', fold: 'Fold', call: 'Call', check: 'Check', raise: 'Raise', allin: 'Go all-in', hit: 'Hit', stand: 'Stand', double: 'Double', split: 'Split', draw: 'Draw', see: 'See your cards', blind: 'Play blind', chaal: 'Chaal', show: 'Ask for a show', sideshow: 'Ask for a side show', trump: 'Call trump', drop: 'Drop', declare: 'Declare', redouble: 'Redouble' };
    let t = words[a.type] || CR.cap(a.type);
    if (a.type === 'draw' && a.from) t += a.from === 'discard' ? ' from the discard pile' : ' from the stock';
    if (a.v != null && typeof a.v !== 'object') t += ' ' + (a.v === 0 && a.type === 'bid' ? '0 (Nil)' : a.v);
    if (a.to != null && typeof a.to === 'number') t += ' to ' + CR.fmt(a.to);
    if (a.suit || a.s) t += ' ' + (CR.SUIT_NAME[a.suit || a.s] || '');
    return t;
  };
  /* turn a rules paragraph into short tour steps */
  CR.splitRules = function (rules) {
    const sents = String(rules).match(/[^.!?]+[.!?]+/g) || [rules];
    const steps = [];
    const titles = ['The goal', 'Getting started', 'On your turn', 'Key rule', 'Scoring', 'Winning', 'Good to know', 'One more thing'];
    let cur = '';
    sents.forEach((x) => { cur += x.trim() + ' '; if (cur.length > 110) { steps.push(cur.trim()); cur = ''; } });
    if (cur.trim()) steps.push(cur.trim());
    return steps.slice(0, 8).map((d, i) => ({ t: titles[Math.min(i, titles.length - 1)], d }));
  };
  CR.fmt = (n) => (Math.abs(n) >= 100000 ? (n / 1000).toFixed(0) + 'k' : Math.round(n).toLocaleString('en-IN'));

  /* ---------- seat geometry (normalised table coords 0..1) ---------- */
  CR.CENTER = { x: 0.5, y: 0.45 };
  CR.seatSpot = function (n, me, seat) {
    if (me < 0) {
      // spectator / TV: everyone evenly around the table, seat 0 at the bottom
      const th = (seat * 360) / n, rad = (th * Math.PI) / 180;
      return { x: 0.5 - 0.41 * Math.sin(rad), y: 0.44 + 0.31 * Math.cos(rad), a: th, k: seat };
    }
    const k = (seat - me + n) % n;
    if (k === 0) return { x: 0.5, y: 0.9, a: 0, k };
    let th;
    if (n === 2) th = 180;
    else {
      const start = n === 3 ? 112 : n <= 5 ? 78 : 62;
      const end = 360 - start;
      th = start + ((k - 1) * (end - start)) / (n - 2);
    }
    const rad = (th * Math.PI) / 180;
    return { x: 0.5 - 0.4 * Math.sin(rad), y: 0.45 + 0.36 * Math.cos(rad), a: th, k };
  };
  CR.toward = function (p, t) {
    return { x: p.x + (CR.CENTER.x - p.x) * t, y: p.y + (CR.CENTER.y - p.y) * t, a: p.a };
  };

  /* ---------- shared layout helpers used by game UIs ---------- */
  CR.L = {
    // opponent hand (face down) near seat
    oppHand(ctx, seat, cards, extra) {
      const p = CR.toward(ctx.spot(seat), 0.37);
      return Object.assign({ id: 'hand' + seat, cards, x: p.x, y: p.y, kind: 'fanH', angle: p.a, scale: 0.44, sp: 0.13, maxW: 0.26, z: 2 }, extra || {});
    },
    myHand(ctx, seat, cards, extra) {
      // wide screens (laptop, TV) get a bigger hand; it always sits fully above the button bar
      const wide = ctx.W && ctx.H && ctx.W > ctx.H * 1.2;
      const p = Object.assign({ id: 'hand' + seat, cards, x: 0.5, y: 0.885, kind: 'hand', angle: 0, scale: wide ? 1.3 : 1.12, sp: 0.42, maxW: wide ? 0.62 : 0.9, z: 40, selectable: true }, extra || {});
      if (ctx.W && ctx.H && ctx.cwN) {
        const chS = ctx.cwN * ctx.W * 1.4 * p.scale;
        p.y = Math.min(p.y, 1 - (chS * 0.58 + 6) / ctx.H);
      }
      return p;
    },
    hands(ctx, handsView, extraMine, extraOpp) {
      const out = [];
      handsView.forEach((h, s) => {
        if (!h) return;
        if (s === ctx.me) out.push(CR.L.myHand(ctx, s, h, extraMine));
        else out.push(CR.L.oppHand(ctx, s, h, extraOpp));
      });
      return out;
    },
    trickSpot(ctx, seat, t) { return CR.toward(ctx.spot(seat), t == null ? (seat === ctx.me ? 0.52 : 0.46) : t); },
    trick(ctx, trick, extra) {
      // trick: [{seat, card}]
      return trick.map((p, i) => {
        const q = CR.L.trickSpot(ctx, p.seat);
        return Object.assign({ id: 'trick' + p.seat, cards: [p.card], x: q.x, y: q.y, kind: 'stack', angle: (p.seat === ctx.me ? 0 : p.a || 0) * 0 + ((p.card.u * 37) % 14) - 7, scale: 0.92, z: 20 + i }, extra || {});
      });
    },
    // won-tricks pile near seat (face down small)
    wonPile(ctx, seat, cards) {
      const p = CR.toward(ctx.spot(seat), seat === ctx.me ? -0.2 : 0.06);
      const off = seat === ctx.me ? { x: 0.22, y: 0.77 } : { x: p.x + (p.x < 0.5 ? 0.09 : -0.09), y: p.y + 0.05 };
      return { id: 'won' + seat, cards, x: off.x, y: off.y, kind: 'stack', angle: 90, scale: 0.42, z: 1 };
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
