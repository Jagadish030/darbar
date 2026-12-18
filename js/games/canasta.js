/* Canasta — classic partnership rules: melds, wild cards, red & black threes, frozen pile, canastas */
(function (G) {
  const CR = G.CR;
  let NP = 4; // players at the table (set from state/view before use)
  const team = (s) => (NP === 4 ? s % 2 : s);
  const nTeams = () => (NP === 4 ? 2 : NP);
  const isWild = (c) => c.r === 0 || c.r === 2;
  const isRed3 = (c) => c.r === 3 && (c.s === 'H' || c.s === 'D');
  const isBlack3 = (c) => c.r === 3 && (c.s === 'S' || c.s === 'C');
  const val = (c) => (c.r === 0 ? 50 : c.r === 2 || c.r === 1 ? 20 : c.r >= 8 ? 10 : c.r === 3 ? (isBlack3(c) ? 5 : 100) : 5);
  const need = (score) => (score < 0 ? 15 : score < 1500 ? 50 : score < 3000 ? 90 : 120);
  const rankName = (r) => (r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r));
  const wildsIn = (m) => m.filter(isWild).length;
  const isCanasta = (m) => m.length >= 7;
  const hasCanasta = (melds) => Object.values(melds).some(isCanasta);

  /* Split selected cards into melds. Wild cards fill new melds that need them first, then help existing ones. */
  function buildGroups(cards, melds, allowBlack3) {
    const nat = {}, wild = [];
    for (const c of cards) {
      if (isWild(c)) { wild.push(c); continue; }
      if (isRed3(c)) return { err: 'Red threes are not melded' };
      if (isBlack3(c) && !allowBlack3) return { err: 'Black threes can only be melded when going out' };
      (nat[c.r] = nat[c.r] || []).push(c);
    }
    const groups = Object.keys(nat).map((r) => ({ r: +r, cards: nat[r].slice(), add: !!(melds[r] && melds[r].length) }));
    for (const g of groups) {
      if (g.add) continue;
      if (g.cards.length < 2) return { err: 'A new meld needs at least two natural ' + rankName(g.r) + 's' };
      if (g.cards.length === 2) { if (!wild.length) return { err: 'Three cards make a meld — add a third ' + rankName(g.r) + ' or a wild card' }; g.cards.push(wild.pop()); }
    }
    // leftover wilds: put them where they complete a canasta first, else the biggest meld with room
    while (wild.length) {
      const opts = groups.concat(Object.keys(melds).filter((r) => melds[r].length && !groups.some((g) => g.r === +r)).map((r) => ({ r: +r, cards: [], add: true })));
      const room = (g) => 3 - wildsIn(g.cards) - (g.add ? wildsIn(melds[g.r]) : 0);
      const size = (g) => g.cards.length + (g.add ? melds[g.r].length : 0);
      const cand = opts.filter((g) => g.r !== 3 && room(g) > 0).sort((a, b) => (size(b) >= 7 ? -1 : 0) - (size(a) >= 7 ? -1 : 0) || size(b) - size(a));
      if (!cand.length) return { err: 'No meld can take another wild card (max 3)' };
      const g = cand[0];
      if (!groups.includes(g)) groups.push(g);
      g.cards.push(wild.pop());
    }
    for (const g of groups) {
      const all = g.cards.concat(g.add ? melds[g.r] : []);
      if (wildsIn(all) > 3) return { err: 'A meld can hold at most three wild cards' };
      if (all.length - wildsIn(all) < 2) return { err: 'A meld needs at least two natural cards' };
      if (g.r === 3 && wildsIn(all)) return { err: 'Black threes can\'t use wild cards' };
    }
    if (!groups.length) return { err: 'Select cards to meld' };
    return { groups, value: CR.sum(groups, (g) => CR.sum(g.cards, val)) };
  }
  /* Can these hand cards take the discard pile? */
  function takeCheck(sel, top, frozen, melds, melded, needPts) {
    if (!top) return { err: 'The pile is empty' };
    if (isWild(top) || isBlack3(top)) return { err: isWild(top) ? 'The pile is topped by a wild card' : 'A black three blocks the pile' };
    const nat = sel.filter((c) => !isWild(c) && c.r === top.r).length;
    const wl = sel.filter(isWild).length;
    if (frozen) { if (nat < 2) return { err: 'The pile is frozen: you need two natural ' + rankName(top.r) + 's from your hand' }; }
    else if (!(melds[top.r] && melds[top.r].length) && !(nat >= 2 || (nat >= 1 && wl >= 1))) return { err: 'Select cards from your hand that meld with the ' + rankName(top.r) };
    const b = buildGroups(sel.concat([top]), melds, false);
    if (b.err) return b;
    if (!melded && b.value < needPts) return { err: 'Your first meld must be worth ' + needPts + ' (this is ' + b.value + ')' };
    return b;
  }

  function deal(st) {
    st.handNo++;
    st.dealer = (st.dealer + 1) % st.n;
    const deck = CR.makeDeck({ decks: 2, jokers: 2 });
    st.stock = deck;
    st.hands = Array.from({ length: st.n }, () => []);
    const per = st.n === 2 ? 15 : st.n === 3 ? 13 : 11;
    for (let k = 0; k < per; k++) for (let s = 0; s < st.n; s++) st.hands[s].push(st.stock.pop());
    const nt = nTeams();
    st.melds = Array.from({ length: nt }, () => ({})); st.red3 = Array.from({ length: nt }, () => []); st.melded = new Array(nt).fill(false);
    for (let s = 0; s < st.n; s++) fixRed3(st, s);
    // turn up the first discard; a wild or red 3 freezes the pile and another card goes on top
    st.pile = [st.stock.pop()];
    st.frozen = false;
    while (isWild(st.pile[st.pile.length - 1]) || isRed3(st.pile[st.pile.length - 1])) { st.frozen = true; st.pile.push(st.stock.pop()); }
    st.turn = (st.dealer + 1) % st.n;
    st.phase = 'draw';
    st.result = null; st.out = -1;
    st.meldedAtStart = st.melded.slice();
    CR.ev(st, 'deal');
  }
  function fixRed3(st, s) {
    let moved = true;
    while (moved) {
      moved = false;
      for (const c of st.hands[s].slice()) if (isRed3(c)) {
        CR.take(st.hands[s], c.u); st.red3[team(s)].push(c);
        if (st.stock.length) st.hands[s].push(st.stock.pop());
        moved = true;
      }
    }
  }
  function endHand(st, outSeat) {
    const nt = nTeams();
    const rows = [], add = new Array(nt).fill(0);
    for (let t = 0; t < nt; t++) {
      const melds = Object.values(st.melds[t]);
      const meldPts = CR.sum(melds, (m) => CR.sum(m, val));
      const can = CR.sum(melds, (m) => (isCanasta(m) ? (wildsIn(m) ? 300 : 500) : 0));
      let r3 = st.red3[t].length * 100; if (st.red3[t].length === 4) r3 = 800;
      if (!st.melded[t]) r3 = -r3;
      const outB = outSeat >= 0 && team(outSeat) === t ? (st.meldedAtStart[t] ? 100 : 200) : 0;
      const handPts = CR.sum(st.hands.filter((_, s) => team(s) === t), (h) => CR.sum(h, val));
      add[t] = meldPts + can + r3 + outB - handPts;
      st.score[t] += add[t];
      rows.push([t, meldPts, can, r3, outB, -handPts, add[t]]);
    }
    const lim = +st.o.target;
    const over = st.score.some((x) => x >= lim);
    const best = Math.max(...st.score);
    const win = st.score.map((x, t) => [x, add[t], t]).filter((q) => q[0] === best).sort((a, b) => b[1] - a[1])[0][2];
    const nm = (t) => (st.n === 4 ? st.names[t] + ' & ' + st.names[t + 2] : st.names[t]);
    st.result = {
      title: over ? nm(win) + (st.n === 4 ? ' win the game!' : ' wins the game!') : outSeat >= 0 ? st.names[outSeat] + ' went out' : 'The stock ran out',
      sub: over ? 'Game to ' + lim : 'Hand ' + st.handNo + ' · game to ' + lim,
      winners: st.n === 4 ? [win, win + 2] : [win],
      head: ['Team', 'Melds', 'Canastas', 'Red 3s', 'Out', 'Hand', 'Total'],
      rows: rows.map(([t, m, c, r, o, h, a]) => [nm(t), m, c, r, o, h, (a >= 0 ? '+' : '') + a + ' → ' + st.score[t]]),
    };
    st.phase = over ? 'gameOver' : 'roundEnd';
    CR.ev(st, 'win', { seat: win });
  }
  function nextTurn(st, s) {
    st.turn = (s + 1) % st.n;
    st.phase = 'draw';
    st.meldedAtStart = st.melded.slice();
  }
  function applyGroups(st, t, groups) {
    for (const g of groups) {
      const m = (st.melds[t][g.r] = st.melds[t][g.r] || []);
      m.push(...g.cards);
      m.sort((a, b) => (isWild(a) ? 1 : 0) - (isWild(b) ? 1 : 0));
    }
    st.melded[t] = true;
  }

  const game = {
    id: 'canasta', name: 'Canasta', full: 'Canasta', tag: 'Partners · meld sevens, wild twos & jokers',
    min: 2, max: 4, def: 4, teams: true, art: ['0J', '2S', '1H', '1D'],
    options: [{ k: 'target', l: 'Game to', c: [[3000, '3000'], [5000, '5000']], d: 5000 }],
    rules: 'Two decks with four jokers. Partners sit opposite (or play one-on-one). On your turn draw from the stock, or take the whole discard pile by melding its top card with cards from your hand; then meld if you like, and discard one card. A meld is three or more cards of the same rank; jokers and 2s are wild (at most three per meld, and every meld needs two natural cards). Seven cards make a canasta: 500 if natural, 300 with wilds. Your team\'s first meld must be worth 50 points (more as your score grows). Red 3s are laid out for 100 each. A black 3 on the pile blocks it; a wild card discarded freezes it, so you then need two natural cards to take it. You can go out once your team has a canasta. Cards melded score their value (joker 50, 2 and A 20, K–8 10, 7–4 5); cards left in hand count against you. First team to 5000 wins.',
    tutorial: [
      { t: 'The goal', d: 'Score points by laying down melds — sets of 3+ cards of the same rank — with your partner. First team to 5000 wins.' },
      { t: 'Your turn', d: 'Draw one card from the stock (or take the pile), meld if you can, then discard one card.' },
      { t: 'Wild cards', d: 'Jokers and 2s are wild and can join any meld — up to three per meld, and each meld needs two natural cards.' },
      { t: 'Canastas', d: 'A meld of seven cards is a canasta: 500 points if all natural, 300 with wilds. You need one to go out.' },
      { t: 'Taking the pile', d: 'Select two cards that match the top discard and tap the pile — you get the whole pile. Big piles win games!' },
      { t: 'Frozen pile', d: 'If a wild card was discarded, the pile is frozen: you need two natural matching cards to take it. A black 3 on top blocks it for one turn.' },
      { t: 'First meld', d: 'Your team\'s first meld must add up to at least 50 points (90 after 1500, 120 after 3000).' },
      { t: 'Threes', d: 'Red 3s are bonuses: they go face up automatically for 100 each. Black 3s are great discards to block the next player.' },
    ],
    setup(o, seats) {
      const n = seats.length;
      NP = n;
      const st = { n, o, names: seats.map((s) => s.name), score: new Array(nTeams()).fill(0), dealer: CR.rint(n), handNo: 0, ev: [] };
      deal(st);
      return st;
    },
    next(st) { NP = st.n; deal(st); },
    turn(st) { return st.phase === 'draw' || st.phase === 'play' ? [st.turn] : []; },
    act(st, s, a) {
      NP = st.n;
      if (s !== st.turn) return 'Not your turn';
      const t = team(s), hand = st.hands[s];
      if (st.phase === 'draw') {
        if (a.type === 'draw') {
          // the stock is gone and the pile is not being taken: the hand is over
          if (!st.stock.length) { endHand(st, -1); return null; }
          const k = st.n === 2 ? 2 : 1;
          for (let i = 0; i < k && st.stock.length; i++) hand.push(st.stock.pop());
          const before = st.red3[t].length;
          fixRed3(st, s);
          if (st.red3[t].length > before) CR.toast(st, st.names[s] + ' lays down a red 3', 'gold');
          st.drawn = hand[hand.length - 1] ? hand[hand.length - 1].u : null;
          st.phase = 'play';
          CR.ev(st, 'draw', { seat: s });
          return null;
        }
        if (a.type === 'take') {
          const sel = (a.uids || []).map((u) => hand.find((c) => c.u === u)).filter(Boolean);
          if (sel.length !== (a.uids || []).length) return 'Those cards are not in your hand';
          const top = st.pile[st.pile.length - 1];
          const chk = takeCheck(sel, top, st.frozen || !st.melded[t], st.melds[t], st.melded[t], need(st.score[t]));
          if (chk.err) return chk.err;
          if (hand.length - sel.length + st.pile.length - 1 < 2) {
            const after = JSON.parse(JSON.stringify(st.melds[t]));
            chk.groups.forEach((g) => (after[g.r] = (after[g.r] || []).concat(g.cards)));
            if (!hasCanasta(after)) return 'Keep at least two cards — you can\'t go out without a canasta';
          }
          sel.forEach((c) => CR.take(hand, c.u));
          st.pile.pop();
          applyGroups(st, t, chk.groups);
          hand.push(...st.pile);
          CR.toast(st, st.names[s] + ' takes the pile (' + (st.pile.length + 1) + ' cards)', 'gold');
          st.pile = []; st.frozen = false;
          st.phase = 'play';
          CR.ev(st, 'collect', { seat: s });
          if (!hand.length) { if (hasCanasta(st.melds[t])) { st.out = s; endHand(st, s); } }
          return null;
        }
        return 'Draw a card or take the pile first';
      }
      if (st.phase !== 'play') return 'Not now';
      if (a.type === 'meld') {
        const sel = (a.uids || []).map((u) => hand.find((c) => c.u === u)).filter(Boolean);
        if (!sel.length || sel.length !== a.uids.length) return 'Select cards to meld';
        const empties = sel.length === hand.length;
        const b = buildGroups(sel, st.melds[t], empties);
        if (b.err) return b.err;
        if (!st.melded[t] && b.value < need(st.score[t])) return 'Your team\'s first meld must be worth ' + need(st.score[t]) + ' (this is ' + b.value + ')';
        const after = JSON.parse(JSON.stringify(st.melds[t]));
        b.groups.forEach((g) => (after[g.r] = (after[g.r] || []).concat(g.cards)));
        // without a canasta you can't go out, so you must keep two cards: one to discard and one to hold
        if (!hasCanasta(after) && hand.length - sel.length < 2) return empties ? 'You need a canasta before you can go out' : 'Keep at least two cards — you can\'t go out without a canasta';
        sel.forEach((c) => CR.take(hand, c.u));
        applyGroups(st, t, b.groups);
        CR.ev(st, 'play', { seat: s });
        const newCan = b.groups.filter((g) => st.melds[t][g.r].length >= 7 && st.melds[t][g.r].length - g.cards.length < 7);
        if (newCan.length) CR.toast(st, 'Canasta of ' + rankName(newCan[0].r) + 's!', 'gold');
        if (!hand.length) endHand(st, s);
        return null;
      }
      // one card left and no canasta yet: keep it and end the turn
      if (a.type === 'pass') {
        if (!(hand.length === 1 && !hasCanasta(st.melds[t]))) return 'Discard a card to end your turn';
        nextTurn(st, s);
        return null;
      }
      if (a.type === 'discard') {
        const c = hand.find((x) => x.u === a.u);
        if (!c) return 'Pick a card to discard';
        if (hand.length === 1 && !hasCanasta(st.melds[t])) return 'You need a canasta before you can go out';
        CR.take(hand, c.u);
        st.pile.push(c);
        if (isWild(c)) { st.frozen = true; CR.toast(st, 'The pile is frozen'); }
        CR.ev(st, 'play', { seat: s });
        if (!hand.length) return endHand(st, s), null;
        if (!st.stock.length) {
          // stock gone: the next player may only continue by taking the pile
          const nx = (s + 1) % st.n;
          const top = st.pile[st.pile.length - 1];
          const nt = team(nx);
          const pairs = st.hands[nx].filter((x) => !isWild(x) && x.r === top.r).length;
          const canTake = !isWild(top) && !isBlack3(top) && ((st.melds[nt][top.r] && !st.frozen) || pairs >= 2);
          if (!canTake) return endHand(st, -1), null;
        }
        nextTurn(st, s);
        return null;
      }
      return 'Meld or discard';
    },
    view(st, seat) {
      NP = st.n;
      const end = st.phase === 'roundEnd' || st.phase === 'gameOver';
      const me = seat < 0 ? 0 : seat, us = team(me);
      const them = st.score.map((x, t) => [x, t]).filter((q) => q[1] !== us).sort((a, b) => b[0] - a[0])[0][1];
      const order = (c) => (c.r === 0 ? 99 : c.r === 2 ? 98 : c.r === 1 ? 14 : c.r);
      const sortH = (h) => h.slice().sort((a, b) => order(a) - order(b) || 'SHDC'.indexOf(a.s) - 'SHDC'.indexOf(b.s));
      const v = {
        phase: st.phase, me: seat, n: st.n, turn: st.turn,
        hands: st.hands.map((h, s) => (s === seat || end ? CR.visAll(sortH(h)) : CR.hidAll(h))),
        stock: CR.hidAll(st.stock), pile: CR.visAll(st.pile), frozen: st.frozen,
        melds: st.melds.map((m) => Object.fromEntries(Object.entries(m).map(([r, cs]) => [r, CR.visAll(cs)]))),
        red3: st.red3.map(CR.visAll), melded: st.melded.slice(), need: st.score.map(need), score: st.score.slice(),
        drawn: seat === st.turn ? st.drawn : null,
        players: st.names.map((_, s) => ({ sub: st.hands[s].length + ' cards', team: st.n === 4 ? team(s) : null, dealer: s === st.dealer, score: st.n === 4 ? null : st.score[s] })),
        hud: [[st.n === 4 ? 'Score us·them' : 'You · best rival', st.score[us] + ' · ' + st.score[them]], st.melded[us] ? ['Stock', st.stock.length] : ['First meld', need(st.score[us]) + '+'], ['Pile', st.pile.length + (st.frozen ? ' ❄' : '')]],
        result: end ? st.result : null,
      };
      return v;
    },
    bot(v, lvl) {
      NP = v.n;
      const me = v.me, t = team(me), hand = v.hands[me], melds = v.melds[t];
      const top = v.pile[v.pile.length - 1];
      const frozen = v.frozen || !v.melded[t];
      const byRank = {};
      hand.forEach((c) => { if (!isWild(c) && !isBlack3(c)) (byRank[c.r] = byRank[c.r] || []).push(c); });
      const wild = hand.filter(isWild);
      // natural groups we could lay down now
      const planMelds = (exclude) => {
        const ex = new Set(exclude || []);
        let sel = [];
        for (const r of Object.keys(byRank)) {
          const cs = byRank[r].filter((c) => !ex.has(c.u));
          if (melds[r] && melds[r].length) sel = sel.concat(cs);
          else if (cs.length >= 3) sel = sel.concat(cs);
        }
        return sel;
      };
      if (v.phase === 'draw') {
        if (top && !isWild(top) && !isBlack3(top) && (lvl !== 'easy' || v.pile.length >= 3)) {
          const nat = (byRank[top.r] || []);
          let tries = [];
          if (!frozen && melds[top.r] && melds[top.r].length) tries.push([]);
          if (nat.length >= 2) tries.push(nat.slice(0, 2));
          if (!frozen && nat.length === 1 && wild.length && v.pile.length >= 3) tries.push([nat[0], wild[0]]);
          for (const base of tries) {
            let sel = base;
            let chk = takeCheck(sel, top, frozen, melds, v.melded[t], v.need[t]);
            if (chk.err && !v.melded[t]) { sel = base.concat(planMelds(base.map((c) => c.u).concat(nat.map((c) => c.u)))); chk = takeCheck(sel, top, frozen, melds, v.melded[t], v.need[t]); }
            if (!chk.err) {
              const left = hand.length - sel.length + v.pile.length - 1;
              const after = JSON.parse(JSON.stringify(melds));
              chk.groups.forEach((g) => (after[g.r] = (after[g.r] || []).concat(g.cards)));
              if (left >= 2 || hasCanasta(after)) return { type: 'take', uids: sel.map((c) => c.u) };
            }
          }
        }
        return { type: 'draw' };
      }
      // play: meld what we can
      let sel = planMelds();
      if (sel.length) {
        let b = buildGroups(sel, melds, false);
        if (!b.err && !v.melded[t] && b.value < v.need[t]) {
          // try adding wilds to pairs to reach the minimum
          const pairs = Object.values(byRank).filter((cs) => cs.length === 2 && !(melds[cs[0].r] && melds[cs[0].r].length));
          let w = wild.slice(), extra = [];
          for (const p of pairs) { if (!w.length) break; extra = extra.concat(p, [w.pop()]); }
          b = buildGroups(sel.concat(extra), melds, false);
          if (!b.err && b.value >= v.need[t]) sel = sel.concat(extra); else sel = [];
        }
        if (sel.length && !b.err) {
          // never meld down to nothing unless that goes out
          const canAfter = (cards) => { const bb = buildGroups(cards, melds, cards.length === hand.length); if (bb.err) return false; const after = JSON.parse(JSON.stringify(melds)); bb.groups.forEach((g) => (after[g.r] = (after[g.r] || []).concat(g.cards))); return hasCanasta(after); };
          // keep two cards unless this meld lets us go out
          while (sel.length && hand.length - sel.length < 2 && !(sel.length === hand.length && canAfter(sel)) && !(hand.length - sel.length === 1 && canAfter(sel))) sel = sel.slice(0, -1);
          const fin = sel.length ? buildGroups(sel, melds, sel.length === hand.length) : { err: 1 };
          if (sel.length && !fin.err && (v.melded[t] || fin.value >= v.need[t])) return { type: 'meld', uids: sel.map((c) => c.u) };
        }
      }
      // hard: use a wild to finish a canasta
      if (lvl !== 'easy' && wild.length && v.melded[t] && hand.length > 2) {
        const r = Object.keys(melds).find((k) => melds[k].length >= 5 && melds[k].length < 7 && wildsIn(melds[k]) < 3 && (lvl === 'hard' || melds[k].length === 6));
        if (r) return { type: 'meld', uids: [wild[0].u] };
      }
      if (hand.length === 1 && !hasCanasta(melds)) return { type: 'pass' };
      // discard the least useful card
      const opp = Object.assign({}, ...v.melds.filter((_, k) => k !== t));
      const score = (c) => {
        if (isWild(c)) return 1000;
        if (isBlack3(c)) return -60;
        let s = val(c);
        const same = hand.filter((x) => x.r === c.r).length;
        s += (same - 1) * 30;
        if (melds[c.r] && melds[c.r].length) s += 200;
        if (!v.frozen && opp[c.r] && opp[c.r].length) s += 120;
        return s + (lvl === 'easy' ? CR.rng() * 40 : 0);
      };
      const c = hand.slice().sort((a, b) => score(a) - score(b))[0];
      return { type: 'discard', u: c.u };
    },
    ui: {
      layout(v, ctx) {
        NP = v.n;
        const piles = [], badges = [];
        const me = v.me < 0 ? 0 : v.me, us = team(me);
        const myTurn = v.turn === v.me;
        v.hands.forEach((h, s) => {
          if (s === v.me) piles.push(CR.L.myHand(ctx, s, h, { selectable: true, sp: 0.36, markUids: v.drawn != null ? [v.drawn] : null }));
          else if (h.length) piles.push(CR.L.oppHand(ctx, s, h, { scale: 0.36, sp: 0.08 }));
        });
        piles.push({ id: 'stock', cards: v.stock, x: 0.4, y: 0.45, kind: 'stack', scale: 0.78, z: 3, tap: myTurn && v.phase === 'draw', glow: myTurn && v.phase === 'draw', label: v.stock.length + '' });
        piles.push({ id: 'pile', cards: v.pile, x: 0.6, y: 0.45, kind: 'stack', scale: 0.78, z: 3, tap: myTurn, slot: ' ', label: v.pile.length ? v.pile.length + (v.frozen ? ' ❄' : '') : '' });
        const row = (t, y) => {
          const ranks = Object.keys(v.melds[t]).map(Number).sort((a, b) => (a === 1 ? 14 : a) - (b === 1 ? 14 : b));
          const n = ranks.length;
          const step = Math.min(0.1, n > 1 ? 0.74 / (n - 1) : 0);
          ranks.forEach((r, i) => {
            const m = v.melds[t][r];
            const can = m.length >= 7;
            piles.push({ id: 'm' + t + '_' + r, cards: m, x: 0.5 + (i - (n - 1) / 2) * step, y, kind: 'stack', scale: 0.5, z: 2, tap: t === us && myTurn && v.phase === 'play', label: (can ? (m.some(isWild) ? '◆ ' : '★ ') : '') + m.length, glow: can ? 'ok' : false });
          });
          if (v.red3[t].length) badges.push({ id: 'r3' + t, text: v.red3[t].length + '×', label: 'Red 3', x: Math.max(0.22, 0.5 - ((n - 1) / 2) * step - 0.1), y: y - 0.02, small: true, red: true });
        };
        row(us, v.n === 4 ? 0.64 : 0.63);
        const others = v.melds.map((_, k) => k).filter((k) => k !== us);
        if (others.length === 1) row(others[0], v.n === 4 ? 0.27 : 0.25);
        else others.forEach((k, i) => row(k, i ? 0.33 : 0.22));
        return { piles, badges, spawn: { x: 0.4, y: 0.45 }, sink: { x: 0.6, y: 0.45 } };
      },
      status(v, ctx) {
        NP = v.n;
        if (v.me < 0) return 'Watching';
        if (v.turn !== v.me) return '';
        const t = team(v.me);
        const req = v.melded[t] ? '' : ' · first meld needs ' + v.need[t];
        if (v.phase === 'draw') return (ctx.sel.size ? 'Tap the pile to take it with your selection' : 'Draw from the stock, or select cards and take the pile') + req;
        if (v.phase === 'play') return (ctx.sel.size === 1 ? 'Discard it, or add it to a meld' : 'Meld, then discard one card') + req;
        return '';
      },
      tapCard(v, u, ctx, pile) {
        if (pile === 'hand' + v.me) { if (ctx.sel.has(u)) ctx.sel.delete(u); else ctx.sel.add(u); return { redraw: true }; }
        return game.ui.tapPile(v, pile, ctx);
      },
      tapPile(v, id, ctx) {
        NP = v.n;
        if (v.turn !== v.me) return null;
        if (v.phase === 'draw' && id === 'stock') return { action: { type: 'draw' }, clear: true };
        if (v.phase === 'draw' && id === 'pile') return { action: { type: 'take', uids: [...ctx.sel] }, clear: true };
        if (v.phase === 'play' && id === 'pile' && ctx.sel.size === 1) return { action: { type: 'discard', u: [...ctx.sel][0] }, clear: true };
        if (v.phase === 'play' && id[0] === 'm' && ctx.sel.size) return { action: { type: 'meld', uids: [...ctx.sel] }, clear: true };
        return null;
      },
      buttons(v, ctx) {
        NP = v.n;
        if (v.turn !== v.me || v.me < 0) return [];
        const t = team(v.me), hand = v.hands[v.me];
        const sel = hand.filter((c) => ctx.sel.has(c.u));
        const b = [];
        if (v.phase === 'draw') {
          b.push({ label: 'Draw', primary: true, act: { type: 'draw' }, clear: true });
          const top = v.pile[v.pile.length - 1];
          const chk = takeCheck(sel, top, v.frozen || !v.melded[t], v.melds[t], v.melded[t], v.need[t]);
          b.push({ label: 'Take pile' + (v.pile.length ? ' (' + v.pile.length + ')' : ''), gold: true, disabled: !!chk.err, act: { type: 'take', uids: sel.map((c) => c.u) }, clear: true });
          return b;
        }
        if (v.phase === 'play') {
          if (sel.length) {
            const bg = buildGroups(sel, v.melds[t], sel.length === hand.length);
            const ok = !bg.err && (v.melded[t] || bg.value >= v.need[t]);
            b.push({ label: ok ? 'Meld' + (v.melded[t] ? '' : ' (' + bg.value + ')') : 'Meld', primary: true, disabled: !ok, act: { type: 'meld', uids: sel.map((c) => c.u) }, clear: true });
          }
          if (sel.length === 1) b.push({ label: 'Discard', gold: true, act: { type: 'discard', u: sel[0].u }, clear: true });
          if (hand.length === 1 && !Object.values(v.melds[t]).some(isCanasta)) b.push({ label: 'End turn', gold: true, act: { type: 'pass' }, clear: true });
          if (sel.length) b.push({ label: 'Clear', fn: () => ctx.sel.clear() });
        }
        return b;
      },
      describe(a) { return a.type === 'take' ? 'Take the pile' + (a.uids && a.uids.length ? ' with the highlighted cards' : '') : a.type === 'draw' ? 'Draw from the stock' : null; },
    },
  };
  // explain a failed selection right on the table
  game.check = { buildGroups, takeCheck };
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
