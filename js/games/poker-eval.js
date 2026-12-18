/* Poker hand evaluation + Monte-Carlo equity */
(function (G) {
  const CR = G.CR;
  const B = 15;
  const pack = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * B + (ks[i] || 0); return v; };
  const CATS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];
  function straightHigh(m) {
    if (m & (1 << 14)) m |= 2;
    for (let h = 14; h >= 5; h--) { const need = 31 << (h - 4); if ((m & need) === need) return h; }
    return 0;
  }
  function evalHand(cs) {
    const cnt = new Array(15).fill(0);
    const sc = { S: 0, H: 0, D: 0, C: 0 }, sm = { S: 0, H: 0, D: 0, C: 0 };
    let mask = 0;
    for (const c of cs) { const r = c.r === 1 ? 14 : c.r; cnt[r]++; sc[c.s]++; sm[c.s] |= 1 << r; mask |= 1 << r; }
    let fs = null;
    for (const s in sc) if (sc[s] >= 5) fs = s;
    if (fs) { const h = straightHigh(sm[fs]); if (h) return pack(8, [h]); }
    const quads = [], trips = [], pairs = [], singles = [];
    for (let r = 14; r >= 2; r--) {
      if (cnt[r] === 4) quads.push(r); else if (cnt[r] === 3) trips.push(r); else if (cnt[r] === 2) pairs.push(r); else if (cnt[r] === 1) singles.push(r);
    }
    if (quads.length) { const k = [...trips, ...pairs, ...singles].sort((a, b) => b - a)[0]; return pack(7, [quads[0], k]); }
    if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], Math.max(trips[1] || 0, pairs[0] || 0)]);
    if (fs) { const ks = []; for (let r = 14; r >= 2 && ks.length < 5; r--) if (sm[fs] & (1 << r)) ks.push(r); return pack(5, ks); }
    const st = straightHigh(mask);
    if (st) return pack(4, [st]);
    if (trips.length) return pack(3, [trips[0], ...singles.slice(0, 2)]);
    if (pairs.length >= 2) { const k = [...pairs.slice(2), ...singles].sort((a, b) => b - a)[0]; return pack(2, [pairs[0], pairs[1], k]); }
    if (pairs.length) return pack(1, [pairs[0], ...singles.slice(0, 3)]);
    return pack(0, singles.slice(0, 5));
  }
  const catOf = (score) => Math.floor(score / Math.pow(B, 5));
  function name(score) {
    const c = catOf(score);
    if (c === 8 && Math.floor(score / Math.pow(B, 4)) % B === 14) return CATS[9];
    return CATS[c];
  }
  function combos(arr, k) {
    const out = [];
    const rec = (i, cur) => { if (cur.length === k) { out.push(cur.slice()); return; } for (let j = i; j < arr.length; j++) { cur.push(arr[j]); rec(j + 1, cur); cur.pop(); } };
    rec(0, []);
    return out;
  }
  function best(hole, board, omaha) {
    if (!omaha) return evalHand(hole.concat(board));
    if (board.length < 3) return evalHand(hole);
    let b = -1;
    for (const h of combos(hole, 2)) for (const bb of combos(board, 3)) { const v = evalHand(h.concat(bb)); if (v > b) b = v; }
    return b;
  }
  function equity(hole, board, nOpp, sims, omaha) {
    const known = new Set(hole.concat(board).map((c) => c.s + c.r));
    const rest = [];
    for (const s of CR.SUITS) for (let r = 1; r <= 13; r++) if (!known.has(s + r)) rest.push({ r, s });
    const hn = omaha ? 4 : 2;
    let win = 0;
    for (let i = 0; i < sims; i++) {
      const d = rest.slice();
      let top = d.length;
      const draw = () => { const j = Math.floor(Math.random() * top); top--; const t = d[j]; d[j] = d[top]; d[top] = t; return t; };
      const bd = board.slice();
      const opps = [];
      for (let o = 0; o < nOpp; o++) { const h = []; for (let k = 0; k < hn; k++) h.push(draw()); opps.push(h); }
      while (bd.length < 5) bd.push(draw());
      const mine = best(hole, bd, omaha);
      let res = 1, ties = 0;
      for (const h of opps) { const v = best(h, bd, omaha); if (v > mine) { res = 0; break; } if (v === mine) ties++; }
      if (res) win += 1 / (ties + 1);
    }
    return win / sims;
  }
  CR.Poker = { evalHand, best, equity, name, catOf };
})(typeof window !== 'undefined' ? window : globalThis);
