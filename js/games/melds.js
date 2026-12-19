/* Meld solver shared by 13-card Rummy and Gin Rummy */
(function (G) {
  const CR = G.CR;
  const SUITS = CR.SUITS;

  // o: { isJoker(c), aceHigh, value(c), rummyRule }
  function genMelds(cards, o) {
    const melds = [];
    const jokers = cards.filter((c) => o.isJoker(c)).length;
    const has = {}; // 'S5' -> count of natural cards (printed jokers excluded)
    cards.forEach((c) => {
      if (c.s === 'J') return;
      const k = c.s + c.r;
      has[k] = (has[k] || 0) + 1;
    });
    const top = o.aceHigh ? 14 : 13;
    for (const s of SUITS) {
      for (let start = 1; start <= top - 2; start++) {
        let specs = [], miss = 0;
        for (let r = start; r <= top; r++) {
          const rr = r === 14 ? 1 : r;
          if (has[s + rr]) specs.push(s + rr);
          else miss++;
          const len = r - start + 1;
          if (miss > jokers) break;
          if (len >= 3 && specs.length >= 1 && (len - miss) >= 1) {
            // do not start or end on a joker slot when a shorter natural version exists (prunes duplicates)
            melds.push({ type: 'seq', specs: specs.slice(), j: miss, len });
          }
        }
      }
    }
    for (let r = 1; r <= 13; r++) {
      const suits = SUITS.filter((s) => has[s + r]);
      const subsets = [];
      const n = suits.length;
      for (let m = 1; m < 1 << n; m++) {
        const sub = suits.filter((_, i) => m & (1 << i));
        subsets.push(sub);
      }
      for (const sub of subsets) {
        for (let size = Math.max(3, sub.length); size <= 4; size++) {
          const need = size - sub.length;
          if (need > jokers) continue;
          if (sub.length < 1) continue;
          if (need > 0 && sub.length < 1) continue;
          melds.push({ type: 'set', specs: sub.map((s) => s + r), j: need, len: size });
        }
      }
    }
    // order: bigger value first helps pruning
    melds.forEach((m) => (m.w = m.specs.length * 10 + m.len - m.j * 3));
    melds.sort((a, b) => b.w - a.w);
    return melds;
  }

  /* Search best arrangement. Returns {score, groups:[[cards]], rest:[cards], pure, seqs} */
  function solve(cards, o, limit) {
    limit = limit || 20000;
    const n = cards.length;
    const val = cards.map((c) => (o.isJoker(c) ? 0 : o.value(c)));
    const isJ = cards.map((c) => o.isJoker(c));
    const melds = genMelds(cards, o);
    const used = new Array(n).fill(false);
    const chosen = [];
    let best = null, nodes = 0;

    function assign(m) {
      const got = [];
      for (const k of m.specs) {
        let found = -1;
        for (let i = 0; i < n; i++)
          if (!used[i] && cards[i].s !== 'J' && cards[i].s + cards[i].r === k) {
            // prefer non-joker natural instances first
            if (found < 0 || (isJ[found] && !isJ[i])) found = i;
          }
        if (found < 0) { got.forEach((i) => (used[i] = false)); return null; }
        used[found] = true; got.push(found);
      }
      let need = m.j;
      // printed jokers first, then wild-rank cards
      for (let pass = 0; pass < 2 && need > 0; pass++)
        for (let i = 0; i < n && need > 0; i++)
          if (!used[i] && isJ[i] && (pass === 0 ? cards[i].s === 'J' : cards[i].s !== 'J')) { used[i] = true; got.push(i); need--; }
      if (need > 0) { got.forEach((i) => (used[i] = false)); return null; }
      return got;
    }

    function evaluate() {
      let seqs = 0, pure = 0;
      for (const c of chosen) if (c.m.type === 'seq') { seqs++; if (c.m.j === 0) pure++; }
      let score = 0;
      const inMeld = new Array(n).fill(0); // 1 seq, 2 set
      for (const c of chosen) for (const i of c.idx) inMeld[i] = c.m.type === 'seq' ? 1 : 2;
      if (o.display) {
        // how a player wants the hand laid out: a pure sequence first of all, then a second sequence,
        // then as few points left loose as possible (so a joker goes where it saves the most)
        let loose = 0;
        for (let i = 0; i < n; i++) if (!inMeld[i]) loose += val[i];
        score = (pure ? 0 : 1000) + (seqs >= 2 ? 0 : 300) + loose;
      } else if (o.rummyRule) {
        if (pure === 0) {
          for (let i = 0; i < n; i++) score += val[i];
          score = o.soft ? softRest(inMeld) + 25 : Math.min(score, o.cap || 80);
        } else if (seqs < 2) {
          if (o.soft) score = softRest(inMeld) + 8;
          else { for (let i = 0; i < n; i++) if (inMeld[i] !== 1) score += val[i]; score = Math.min(score, o.cap || 80); }
        } else {
          score = o.soft ? softRest(inMeld) : 0;
          if (!o.soft) for (let i = 0; i < n; i++) if (!inMeld[i]) score += val[i];
        }
      } else {
        score = o.soft ? softRest(inMeld) : 0;
        if (!o.soft) for (let i = 0; i < n; i++) if (!inMeld[i]) score += val[i];
      }
      if (!best || score < best.score || (score === best.score && chosen.length > best.ch.length)) {
        best = { score, ch: chosen.map((c) => ({ m: c.m, idx: c.idx.slice() })), seqs, pure };
      }
    }
    // soft evaluation: leftover cards that pair/connect count half
    function softRest(inMeld) {
      const rest = [];
      for (let i = 0; i < n; i++) if (!inMeld[i] && !isJ[i]) rest.push(i);
      let t = 0;
      for (const i of rest) {
        const a = cards[i];
        let link = false;
        for (const j of rest) {
          if (i === j) continue;
          const b = cards[j];
          if (b.r === a.r) { link = true; break; }
          if (b.s === a.s && Math.abs(b.r - a.r) <= 2) { link = true; break; }
          if (o.aceHigh && b.s === a.s && ((a.r === 1 && b.r >= 12) || (b.r === 1 && a.r >= 12))) { link = true; break; }
        }
        t += link ? val[i] * 0.45 : val[i];
      }
      return t;
    }
    function dfs(from) {
      if (++nodes > limit) return;
      evaluate();
      for (let k = from; k < melds.length; k++) {
        const idx = assign(melds[k]);
        if (!idx) continue;
        chosen.push({ m: melds[k], idx });
        dfs(k); // same meld may repeat with 2 decks
        chosen.pop();
        idx.forEach((i) => (used[i] = false));
        if (nodes > limit) return;
      }
    }
    dfs(0);
    const usedSet = new Set();
    const groups = best.ch.map((c) => {
      c.idx.forEach((i) => usedSet.add(i));
      return sortGroup(c.idx.map((i) => cards[i]), c.m, o);
    });
    const rest = cards.filter((_, i) => !usedSet.has(i));
    return { score: best.score, groups, kinds: best.ch.map((c) => (c.m.type === 'seq' ? (c.m.j ? 'seq' : 'pure') : 'set')), rest, pure: best.pure, seqs: best.seqs };
  }

  function sortGroup(g, m, o) {
    if (m && m.type === 'set') return g;
    const nat = g.filter((c) => !o.isJoker(c) || (m && m.specs.includes(c.s + c.r)));
    const jk = g.filter((c) => !nat.includes(c));
    const hiAce = o.aceHigh && nat.some((c) => c.r >= 12) && nat.some((c) => c.r === 1);
    nat.sort((a, b) => (hiAce ? CR.hi(a.r) - CR.hi(b.r) : a.r - b.r));
    return nat.concat(jk);
  }

  /* Validate a player-arranged group */
  function classify(g, o) {
    if (g.length < 3) return null;
    const ranks = (cs, hiA) => cs.map((c) => (hiA && c.r === 1 ? 14 : c.r));
    // pure sequence: all natural (wild cards count as their face)
    if (g.every((c) => c.s !== 'J') && g.every((c) => c.s === g[0].s)) {
      for (const hiA of o.aceHigh ? [false, true] : [false]) {
        const rs = ranks(g, hiA).sort((a, b) => a - b);
        let ok = true;
        for (let i = 1; i < rs.length; i++) if (rs[i] !== rs[i - 1] + 1) ok = false;
        if (ok) return 'pure';
      }
    }
    const jk = g.filter((c) => o.isJoker(c));
    const nat = g.filter((c) => !o.isJoker(c));
    if (o.allowJokers !== false && jk.length) {
      if (nat.length === 0) return 'seq';
      if (nat.every((c) => c.s === nat[0].s)) {
        for (const hiA of o.aceHigh ? [false, true] : [false]) {
          const rs = ranks(nat, hiA).sort((a, b) => a - b);
          let dup = false;
          for (let i = 1; i < rs.length; i++) if (rs[i] === rs[i - 1]) dup = true;
          if (dup) continue;
          const span = rs[rs.length - 1] - rs[0] + 1;
          const top = hiA ? 14 : 13;
          if (span <= g.length && g.length <= top) return 'seq';
        }
      }
    }
    // set
    if (g.length <= 4 && nat.length >= 1 && nat.every((c) => c.r === nat[0].r)) {
      const suits = new Set(nat.map((c) => c.s));
      if (suits.size === nat.length) return 'set';
    }
    return null;
  }

  CR.Melds = { solve, classify, genMelds };
})(typeof window !== 'undefined' ? window : globalThis);
