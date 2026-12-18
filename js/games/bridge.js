/* Contract Bridge — partnerships, auction with doubles, declarer plays dummy, duplicate-style scoring (Chicago) */
(function (G) {
  const CR = G.CR, T = CR.Tricks;
  const STRAINS = ['C', 'D', 'H', 'S', 'N'];
  const SN = { C: '♣', D: '♦', H: '♥', S: '♠', N: 'NT' };
  const bidName = (l, s) => l + SN[s];
  const team = (s) => s % 2;
  const hi = (c) => CR.hi(c.r);
  const HCP = (h) => CR.sum(h, (c) => (c.r === 1 ? 4 : c.r === 13 ? 3 : c.r === 12 ? 2 : c.r === 11 ? 1 : 0));
  const lens = (h) => { const L = { S: 0, H: 0, D: 0, C: 0 }; h.forEach((c) => L[c.s]++); return L; };
  const balanced = (h) => { const l = Object.values(lens(h)).sort((a, b) => a - b); return l[0] >= 2 && l[1] >= 2 && l[3] <= 5 && !(l[0] === 2 && l[1] === 2); };
  const bidRank = (l, s) => (l - 1) * 5 + STRAINS.indexOf(s);
  // Chicago vulnerability: none, dealer side, dealer side, both — cycled
  function vulFor(dealNo) {
    const k = (dealNo - 1) % 4;
    const dealer = (dealNo - 1) % 4;
    if (k === 0) return [false, false];
    if (k === 3) return [true, true];
    const v = [false, false]; v[team(dealer)] = true; return v;
  }

  function startDeal(st) {
    st.dealNo++;
    st.dealer = (st.dealNo - 1 + st.seat0) % 4;
    st.vul = vulFor(st.dealNo);
    const deck = CR.makeDeck();
    st.hands = [[], [], [], []];
    for (let k = 0; k < 13; k++) for (let s = 0; s < 4; s++) st.hands[s].push(deck.pop());
    st.calls = [];
    st.contract = null; st.declarer = -1; st.dummy = -1; st.dummyShown = false;
    st.turn = st.dealer;
    st.trick = []; st.played = []; st.won = [[], [], [], []]; st.tricks = [0, 0];
    st.phase = 'bid';
    st.result = null;
    CR.ev(st, 'deal');
  }
  function auction(st) {
    let last = null, lastIdx = -1, dbl = 0;
    st.calls.forEach((c, i) => {
      if (c.type === 'bid') { last = c; lastIdx = i; dbl = 0; }
      else if (c.type === 'double') dbl = 1;
      else if (c.type === 'redouble') dbl = 2;
    });
    let passes = 0;
    for (let i = st.calls.length - 1; i >= 0 && st.calls[i].type === 'pass'; i--) passes++;
    return { last, lastIdx, dbl, passes };
  }
  function legalCalls(st, s) {
    const A = auction(st);
    const out = { pass: true, double: false, redouble: false, minRank: A.last ? bidRank(A.last.level, A.last.strain) + 1 : 0 };
    if (A.last) {
      const lastNonPass = [...st.calls].reverse().find((c) => c.type !== 'pass');
      if (team(A.last.seat) !== team(s) && A.dbl === 0 && lastNonPass.type === 'bid') out.double = true;
      if (team(A.last.seat) === team(s) && A.dbl === 1 && lastNonPass.type === 'double') out.redouble = true;
    }
    return out;
  }
  function finishAuction(st) {
    const A = auction(st);
    if (!A.last) {
      st.result = { title: 'Passed out', sub: 'Nobody opened the bidding. Redealing…', winners: [], compact: true };
      st.phase = 'roundEnd';
      st.passedOut = true;
      return;
    }
    const t = team(A.last.seat);
    const first = st.calls.find((c) => c.type === 'bid' && c.strain === A.last.strain && team(c.seat) === t);
    st.contract = { level: A.last.level, strain: A.last.strain, dbl: A.dbl, by: first.seat };
    st.declarer = first.seat;
    st.dummy = (first.seat + 2) % 4;
    st.trump = A.last.strain === 'N' ? null : A.last.strain;
    st.phase = 'play';
    st.turn = (st.declarer + 1) % 4;
    CR.toast(st, st.names[st.declarer] + ' declares ' + bidName(A.last.level, A.last.strain) + (A.dbl ? (A.dbl === 2 ? ' redoubled' : ' doubled') : ''), 'gold');
  }
  function score(st) {
    const c = st.contract, dt = team(c.by), vul = st.vul[dt];
    const made = st.tricks[dt], need = 6 + c.level;
    const minor = c.strain === 'C' || c.strain === 'D';
    const mult = c.dbl === 2 ? 4 : c.dbl === 1 ? 2 : 1;
    if (made >= need) {
      const base = (c.strain === 'N' ? 40 + 30 * (c.level - 1) : (minor ? 20 : 30) * c.level) * mult;
      let pts = base;
      const over = made - need;
      pts += c.dbl === 0 ? over * (minor ? 20 : 30) : over * (c.dbl === 1 ? (vul ? 200 : 100) : vul ? 400 : 200);
      pts += base >= 100 ? (vul ? 500 : 300) : 50;
      if (c.level === 6) pts += vul ? 750 : 500;
      if (c.level === 7) pts += vul ? 1500 : 1000;
      if (c.dbl) pts += c.dbl === 2 ? 100 : 50;
      return { team: dt, pts, text: over ? 'made with ' + over + ' overtrick' + (over > 1 ? 's' : '') : 'made exactly' };
    }
    const down = need - made;
    let pts = 0;
    if (c.dbl === 0) pts = down * (vul ? 100 : 50);
    else {
      for (let i = 1; i <= down; i++) pts += vul ? (i === 1 ? 200 : 300) : i === 1 ? 100 : i <= 3 ? 200 : 300;
      if (c.dbl === 2) pts *= 2;
    }
    return { team: 1 - dt, pts, text: 'down ' + down };
  }
  function endDeal(st) {
    const r = score(st);
    st.score[r.team] += r.pts;
    const over = st.dealNo >= +st.o.deals;
    const c = st.contract;
    const nm = (t) => st.names[t] + ' & ' + st.names[t + 2];
    const win = over ? (st.score[0] === st.score[1] ? -1 : st.score[0] > st.score[1] ? 0 : 1) : r.team;
    st.result = {
      title: over ? (win < 0 ? 'A tie!' : nm(win) + ' win the match') : bidName(c.level, c.strain) + (c.dbl ? (c.dbl === 2 ? 'XX' : 'X') : '') + ' by ' + st.names[c.by] + ' — ' + r.text,
      sub: over ? 'After ' + st.dealNo + ' deals' : 'Deal ' + st.dealNo + ' of ' + st.o.deals + ' · ' + nm(r.team) + ' score ' + r.pts,
      winners: win < 0 ? [] : [win, win + 2],
      head: ['Partnership', 'Tricks', 'This deal', 'Total'],
      rows: [0, 1].map((t) => [nm(t) + (st.vul[t] ? ' · vul' : ''), st.tricks[t], t === r.team ? '+' + r.pts : '0', st.score[t]]),
    };
    st.phase = over ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: r.team });
  }
  // who acts now (declarer plays for dummy)
  const actor = (st) => (st.phase === 'play' && st.turn === st.dummy ? st.declarer : st.turn);

  /* ---------- bidding bot: natural, point-count based ---------- */
  function botBid(v, lvl) {
    const me = v.me, hand = v.hands[me], part = (me + 2) % 4;
    const hcp = HCP(hand), L = lens(hand), bal = balanced(hand);
    const legal = v.callsLegal;
    const calls = v.calls;
    const mine = calls.filter((c) => c.seat === me && c.type === 'bid');
    const partBids = calls.filter((c) => c.seat === part && c.type === 'bid');
    const oppBids = calls.filter((c) => team(c.seat) !== team(me) && c.type === 'bid');
    const can = (l, s) => l <= 7 && bidRank(l, s) >= legal.minRank;
    const cheapest = (s) => { for (let l = 1; l <= 7; l++) if (can(l, s)) return l; return 99; };
    const bid = (l, s) => ({ type: 'bid', level: l, strain: s });
    const PASS = { type: 'pass' };
    const longest = () => ['S', 'H', 'D', 'C'].sort((a, b) => L[b] - L[a] || (b === 'S' || b === 'H' ? 1 : 0) - (a === 'S' || a === 'H' ? 1 : 0))[0];
    const fuzz = lvl === 'easy' ? Math.round((CR.rng() - 0.5) * 4) : 0;
    const P = hcp + fuzz;
    // estimate partner
    let pMin = 0, pSuit = null, pNT = false;
    if (partBids.length) {
      const f = partBids[0];
      const opened = calls.findIndex((c) => c.type === 'bid') === calls.indexOf(f);
      if (f.strain === 'N') { pNT = true; pMin = f.level === 1 ? 15 : f.level === 2 ? 20 : 10; }
      else { pSuit = f.strain; pMin = opened ? (f.level >= 2 ? 18 : 12) : 7; }
      if (partBids.length > 1) pMin += 1;
    } else if (calls.some((c) => c.seat === part && c.type === 'pass')) pMin = 3;
    const total = P + pMin;
    // pick a strain
    let fit = null;
    for (const s of ['S', 'H', 'D', 'C']) {
      const pl = s === pSuit ? (s === 'S' || s === 'H' ? 5 : 4) : partBids.some((b) => b.strain === s) ? 4 : 0;
      if (L[s] + pl >= 8 && (!fit || (s === 'S' || s === 'H'))) fit = s;
    }
    const opening = !calls.some((c) => c.type === 'bid');
    if (opening) {
      if (P >= 12 || (P >= 10 && Math.max(...Object.values(L)) >= 6)) {
        if (bal && P >= 15 && P <= 17) return bid(1, 'N');
        if (bal && P >= 20 && P <= 21) return bid(2, 'N');
        let s = L.S >= 5 || L.H >= 5 ? (L.S >= L.H ? 'S' : 'H') : L.D >= L.C ? 'D' : 'C';
        if (L[s] < 3) s = longest();
        if (P >= 22) return bid(2, s);
        return bid(1, s);
      }
      if (P >= 6 && P <= 10 && Math.max(L.S, L.H) >= 6) return bid(2, L.S >= 6 ? 'S' : 'H'); // weak two
      return PASS;
    }
    // opponents' contract: maybe double
    const last = v.lastBid;
    if (last && team(last.seat) !== team(me) && legal.double) {
      const def = CR.sum(hand, (c) => (c.r === 1 ? 1 : c.r === 13 && L[c.s] >= 2 ? 0.7 : 0)) + (last.strain !== 'N' && L[last.strain] >= 4 ? 1 : 0);
      if (last.level >= 3 && def >= (lvl === 'hard' ? 3.5 : 4) && P >= 13 && !partBids.some((b) => b.level >= last.level)) return { type: 'double' };
    }
    // partner opened, I respond
    if (partBids.length && !mine.length) {
      if (P < 6) return PASS;
      if (pNT) {
        if (L.S >= 5 && P >= 8) return P >= 10 && can(4, 'S') ? bid(4, 'S') : bid(cheapest('S'), 'S');
        if (L.H >= 5 && P >= 8) return P >= 10 && can(4, 'H') ? bid(4, 'H') : bid(cheapest('H'), 'H');
        if (total >= 33 && can(6, 'N')) return bid(6, 'N');
        if (total >= 25 && can(3, 'N')) return bid(3, 'N');
        if (total >= 23 && can(2, 'N')) return bid(2, 'N');
        return PASS;
      }
      if (fit) {
        const major = fit === 'S' || fit === 'H';
        let target = total >= 33 ? 6 : total >= (major ? 25 : 28) ? (major ? 4 : 5) : P >= 10 ? 3 : 2;
        if (!major && total >= 25 && total < 28 && bal) return can(3, 'N') ? bid(3, 'N') : PASS;
        const l = Math.max(cheapest(fit), Math.min(target, 7));
        return l <= target ? bid(l, fit) : PASS;
      }
      for (const s of ['S', 'H', 'D', 'C']) if (L[s] >= 4 && cheapest(s) === 1) return bid(1, s);
      if (P >= 10) { const s = longest(); if (L[s] >= 5 && cheapest(s) === 2) return bid(2, s); }
      if (bal && P >= 13 && P <= 15 && L.S < 4 && L.H < 4 && can(3, 'N')) return bid(3, 'N');
      if (can(1, 'N') && P <= 10) return bid(1, 'N');
      if (can(2, 'N') && P <= 12) return bid(2, 'N');
      return PASS;
    }
    // overcall if only the opponents have bid
    if (!mine.length && !partBids.length && oppBids.length) {
      const s = longest();
      if (L[s] >= 5 && P >= 8 && P <= 17 && cheapest(s) <= 2) return bid(cheapest(s), s);
      if (bal && P >= 15 && P <= 18 && cheapest('N') === 1) return bid(1, 'N');
      if (P >= 13 && legal.double && oppBids[oppBids.length - 1].level <= 2) return { type: 'double' };
      return PASS;
    }
    // rebids: head for the best contract our points allow
    let strain = fit || (pNT || bal ? 'N' : mine.length ? mine[0].strain : longest());
    if (!fit && !bal && pSuit && L[pSuit] >= 3) strain = pSuit;
    const major = strain === 'S' || strain === 'H';
    const target = total >= 37 ? 7 : total >= 33 ? 6 : total >= (strain === 'N' ? 26 : major ? 26 : 29) ? (strain === 'N' ? 3 : major ? 4 : 5) : total >= 23 ? 2 : 1;
    const l = cheapest(strain);
    if (l <= target) return bid(l, strain);
    return PASS;
  }

  const game = {
    id: 'bridge', name: 'Bridge', full: 'Contract Bridge', tag: 'Partners · auction, dummy, slams',
    min: 4, max: 4, def: 4, teams: true, art: ['1S', '13H', '12D', '11C'],
    options: [{ k: 'deals', l: 'Match', c: [[4, '4 deals'], [8, '8 deals'], [12, '12 deals']], d: 4 }],
    rules: 'Four players in two partnerships sit opposite each other. After the deal there is an auction: each call names a number of tricks over six (1 to 7) and a trump suit or No Trump, ranked ♣ ♦ ♥ ♠ NT; you can also Pass, Double an opponent\'s bid, or Redouble. Three passes end the auction. The side with the last bid must win 6 + that many tricks; the first of them to name the suit is the declarer. The player to the declarer\'s left leads, then the declarer\'s partner (dummy) lays their cards face up and the declarer plays both hands. Follow suit if you can. Making a contract scores trick points (♣♦ 20, ♥♠ 30, NT 40 then 30) plus bonuses for game, slams and doubles; failing gives the defenders points per undertrick. Vulnerability rotates each deal (Chicago). Most points after the match wins.',
    tutorial: [
      { t: 'Partners', d: 'You and the player opposite are a team. Together you try to win tricks — 13 per deal.' },
      { t: 'The auction', d: 'Players bid in turn. "2♥" means: our side will win 6 + 2 = 8 tricks with hearts as trump. Each bid must be higher than the last.' },
      { t: 'Bid ranking', d: 'Suits rank ♣ (lowest), ♦, ♥, ♠, then No Trump. 1NT beats 1♠; 2♣ beats 1NT.' },
      { t: 'How strong am I?', d: 'Count points: Ace 4, King 3, Queen 2, Jack 1. With 12 or more, open the bidding. Coach can help!' },
      { t: 'Double & Redouble', d: 'Think the opponents will fail? Double. It raises the stakes for both sides. They can Redouble back.' },
      { t: 'Declarer & dummy', d: 'The winning side\'s first player to name the trump suit is declarer. Their partner, dummy, puts their cards face up and declarer plays both hands.' },
      { t: 'Play', d: 'Follow suit if you can. Highest card of the suit led wins, unless someone trumps.' },
      { t: 'Scoring', d: 'Make the contract for trick points and bonuses (game = 100+ trick points; slams are 12 or 13 tricks). Fall short and the defenders score.' },
    ],
    setup(o, seats) {
      const st = { n: 4, o, names: seats.map((s) => s.name), score: [0, 0], dealNo: 0, seat0: CR.rint(4), ev: [] };
      startDeal(st);
      return st;
    },
    next(st) { st.passedOut = false; startDeal(st); },
    turn(st) { return st.phase === 'bid' || st.phase === 'play' ? [actor(st)] : []; },
    act(st, s, a) {
      if (s !== actor(st)) return 'Not your turn';
      if (st.phase === 'bid') {
        const L = legalCalls(st, s);
        if (a.type === 'pass') st.calls.push({ seat: s, type: 'pass' });
        else if (a.type === 'double') { if (!L.double) return 'You can only double an opponent\'s bid'; st.calls.push({ seat: s, type: 'double' }); }
        else if (a.type === 'redouble') { if (!L.redouble) return 'You can only redouble after being doubled'; st.calls.push({ seat: s, type: 'redouble' }); }
        else if (a.type === 'bid') {
          const l = +a.level;
          if (!(l >= 1 && l <= 7) || !STRAINS.includes(a.strain)) return 'Bad bid';
          if (bidRank(l, a.strain) < L.minRank) return 'Bid higher than ' + bidName(auction(st).last.level, auction(st).last.strain);
          st.calls.push({ seat: s, type: 'bid', level: l, strain: a.strain });
        } else return 'Unknown call';
        CR.ev(st, a.type === 'pass' ? 'flip' : 'chip', { seat: s });
        const A = auction(st);
        if ((A.last && A.passes >= 3) || (!A.last && A.passes >= 4)) finishAuction(st);
        else st.turn = (s + 1) % 4;
        return null;
      }
      if (st.phase !== 'play') return 'Not now';
      const from = st.turn;
      const c = T.legal(st.hands[from], st.trick).find((x) => x.u === a.u);
      if (!c) return 'Follow suit';
      CR.take(st.hands[from], a.u);
      st.trick.push({ seat: from, card: c });
      if (!st.dummyShown) { st.dummyShown = true; CR.toast(st, 'Dummy goes down — ' + st.names[st.declarer] + ' plays both hands'); }
      CR.ev(st, 'play', { seat: from });
      if (st.trick.length === 4) { st.phase = 'collect'; st.wait = 1100; }
      else st.turn = (from + 1) % 4;
      return null;
    },
    tick(st) {
      const w = st.trick[T.winner(st.trick, st.trump)].seat;
      st.tricks[team(w)]++;
      st.trick.forEach((x) => { st.won[w].push(x.card); st.played.push(x.card); });
      st.trick = [];
      st.turn = w; st.phase = 'play';
      CR.ev(st, 'collect', { seat: w });
      if (!st.hands.some((h) => h.length)) endDeal(st);
    },
    view(st, seat) {
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const A = auction(st);
      const me = seat < 0 ? 0 : seat;
      const showHand = (s) => s === seat || end || (st.dummyShown && s === st.dummy) || (seat >= 0 && s === st.declarer && seat === st.dummy && false);
      const lastCall = (s) => { const c = [...st.calls].reverse().find((x) => x.seat === s); return c ? (c.type === 'bid' ? bidName(c.level, c.strain) : c.type === 'pass' ? 'Pass' : c.type === 'double' ? 'X' : 'XX') : ''; };
      const c = st.contract;
      const us = team(me);
      const v = {
        phase: st.phase, me: seat, n: 4, turn: st.turn, actor: actor(st), declarer: st.declarer, dummy: st.dummy, dummyShown: st.dummyShown, trump: st.trump,
        calls: st.calls.slice(), lastBid: A.last, contract: c, vul: st.vul.slice(), tricks: st.tricks.slice(),
        hands: st.hands.map((h, s) => (showHand(s) ? CR.visAll(CR.sortHand(h, { suitOrder: c && c.strain !== 'N' ? Object.fromEntries(['S', 'H', 'C', 'D'].sort((a, b) => (a === c.strain ? -1 : b === c.strain ? 1 : 0)).map((x, i) => [x, i])) : { S: 0, H: 1, C: 2, D: 3 } })) : CR.hidAll(h))),
        trick: st.trick.map((p) => ({ seat: p.seat, card: CR.vis(p.card) })),
        trickWin: st.phase === 'collect' ? st.trick[T.winner(st.trick, st.trump)].seat : -1,
        won: st.won.map(CR.hidAll), played: CR.visAll(st.played),
        players: st.names.map((_, s) => ({
          sub: st.phase === 'bid' ? lastCall(s) : s === st.declarer ? 'Declarer' : s === st.dummy ? 'Dummy' : '',
          dealer: s === st.dealer, team: team(s), status: st.vul[team(s)] ? 'Vul' : '',
        })),
        hud: [
          c ? ['Contract', bidName(c.level, c.strain) + (c.dbl ? (c.dbl === 2 ? 'XX' : 'X') : '') + ' ' + st.names[c.by].split(' ')[0]] : ['Deal', st.dealNo + '/' + st.o.deals],
          ['Tricks us·them', st.tricks[us] + ' · ' + st.tricks[1 - us]],
          ['Score us·them', st.score[us] + ' · ' + st.score[1 - us]],
        ],
        result: end ? st.result : null,
      };
      if (seat >= 0 && st.phase === 'bid' && st.turn === seat) v.callsLegal = legalCalls(st, seat);
      if (seat >= 0 && st.phase === 'play' && actor(st) === seat) { v.playFrom = st.turn; v.legal = T.legal(st.hands[st.turn], st.trick).map((x) => x.u); }
      return v;
    },
    bot(v, lvl) {
      if (v.phase === 'bid') {
        const a = botBid(v, lvl);
        if (a.type === 'bid' && (!(a.level >= 1 && a.level <= 7) || bidRank(a.level, a.strain) < v.callsLegal.minRank)) return { type: 'pass' };
        return a;
      }
      const from = v.playFrom, hand = v.hands[from];
      const leg = hand.filter((c) => v.legal.includes(c.u));
      const partner = (from + 2) % 4;
      const c = T.choose({ hand, trick: v.trick, legal: leg, trump: v.trump, partner, seat: from, played: v.played, lastToPlay: v.trick.length === 3, level: lvl });
      return { type: 'play', u: c.u };
    },
    ui: {
      layout(v, ctx) {
        const piles = [];
        const legalSet = v.legal ? new Set(v.legal) : null;
        v.hands.forEach((h, s) => {
          if (!h.length) return;
          const open = h[0].r != null;
          const playable = v.playFrom === s && legalSet;
          if (s === v.me) piles.push(CR.L.myHand(ctx, s, h, { tap: !!playable, selectable: false, sp: 0.46, dimUids: playable ? h.filter((c) => !legalSet.has(c.u)).map((c) => c.u) : null }));
          else if (open && s === v.dummy) {
            // dummy face up near its seat
            const p = CR.toward(ctx.spot(s), 0.3);
            const across = ((s - (v.me < 0 ? 0 : v.me) + 4) % 4) === 2;
            piles.push({ id: 'hand' + s, cards: h, x: across ? 0.5 : p.x, y: across ? Math.max(0.2, p.y) : p.y, kind: 'fanH', angle: 0, scale: across ? 0.62 : 0.5, sp: across ? 0.34 : 0.26, maxW: across ? 0.8 : 0.4, z: 6, tap: !!playable, glow: playable ? true : false, dimUids: playable ? h.filter((c) => !legalSet.has(c.u)).map((c) => c.u) : null });
          } else piles.push(CR.L.oppHand(ctx, s, h, open ? { angle: 0, scale: 0.5, sp: 0.3, maxW: 0.4 } : null));
        });
        (v.trick || []).forEach((p, i) => {
          const q = CR.L.trickSpot(ctx, p.seat);
          piles.push({ id: 'trick' + p.seat, cards: [p.card], x: q.x, y: q.y, kind: 'stack', angle: ((p.card.u * 37) % 15) - 7, scale: 0.9, z: 20 + i, glow: v.trickWin === p.seat });
        });
        v.won.forEach((w, s) => { if (w && w.length) piles.push(CR.L.wonPile(ctx, s, w)); });
        return { piles, spawn: { x: 0.5, y: 0.45 }, sink: { x: 0.5, y: 0.45 } };
      },
      status(v, ctx) {
        if (v.me < 0) return 'Watching';
        if (v.phase === 'bid' && v.turn === v.me) {
          const p = HCP(v.hands[v.me]);
          return 'Your call · you have ' + p + ' point' + (p === 1 ? '' : 's') + (v.lastBid ? ' · last bid ' + bidName(v.lastBid.level, v.lastBid.strain) : '');
        }
        if (v.phase === 'play' && v.actor === v.me) return v.playFrom === v.me ? 'Your turn · play a card' : 'Play from dummy\'s hand';
        if (v.phase === 'play' && v.me === v.dummy) return 'You are dummy · partner plays your cards';
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (v.phase === 'play' && v.actor === v.me && pile === 'hand' + v.playFrom && v.legal) return v.legal.includes(u) ? { action: { type: 'play', u } } : { shake: u };
        return null;
      },
      tapPile() { return null; },
      buttons(v, ctx) {
        if (v.phase !== 'bid' || v.turn !== v.me || !v.callsLegal) { ctx.local.lvl = null; return []; }
        const L = v.callsLegal;
        const out = [];
        const lv = ctx.local.lvl;
        if (lv) {
          STRAINS.forEach((s) => { if (bidRank(lv, s) >= L.minRank) out.push({ label: lv + SN[s], primary: true, act: { type: 'bid', level: lv, strain: s }, clear: true }); });
          out.push({ label: 'Back', fn: () => { ctx.local.lvl = null; } });
          return out;
        }
        out.push({ label: 'Pass', act: { type: 'pass' } });
        if (L.double) out.push({ label: 'Double', danger: true, act: { type: 'double' } });
        if (L.redouble) out.push({ label: 'Redouble', danger: true, act: { type: 'redouble' } });
        for (let l = 1; l <= 7; l++) if (bidRank(l, 'N') >= L.minRank) out.push({ label: String(l), gold: true, fn: () => { ctx.local.lvl = l; } });
        return out;
      },
      describe(a) { return a.type === 'bid' ? 'Bid ' + bidName(a.level, a.strain) : a.type === 'double' ? 'Double' : a.type === 'redouble' ? 'Redouble' : a.type === 'pass' ? 'Pass' : null; },
    },
  };
  CR.register(game);
  CR.Bridge = { score, vulFor, HCP };
})(typeof window !== 'undefined' ? window : globalThis);
