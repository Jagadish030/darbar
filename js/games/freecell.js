/* FreeCell — every card face up, four free cells, almost every deal is solvable */
(function (G) {
  const CR = G.CR;
  const red = (c) => CR.isRed(c.s);
  const top = (a) => a[a.length - 1];
  const snap = (st) => JSON.stringify({ t: st.t, f: st.f, c: st.c, moves: st.moves });
  function pushHist(st) { st.hist.push(snap(st)); if (st.hist.length > 400) st.hist.shift(); }
  function pileArr(st, id) {
    if (id[0] === 't') return st.t[+id.slice(1)];
    if (id[0] === 'f') return st.f[+id.slice(1)];
    if (id[0] === 'c') return st.c[+id.slice(1)] ? [st.c[+id.slice(1)]] : [];
    return null;
  }
  const seqOk = (col, idx) => { for (let i = idx + 1; i < col.length; i++) if (red(col[i]) === red(col[i - 1]) || col[i].r !== col[i - 1].r - 1) return false; return true; };
  // how many cards can move at once with the free cells and empty columns available
  function maxMove(st, toEmpty) {
    const free = st.c.filter((x) => !x).length;
    const empty = st.t.filter((col) => !col.length).length - (toEmpty ? 1 : 0);
    return (free + 1) * Math.pow(2, Math.max(0, empty));
  }
  function canMove(st, from, idx, to) {
    if (from === to) return false;
    let seq;
    if (from[0] === 't') { const col = pileArr(st, from); if (idx < 0 || idx >= col.length || !seqOk(col, idx)) return false; seq = col.slice(idx); }
    else if (from[0] === 'c') { const c = st.c[+from.slice(1)]; if (!c) return false; seq = [c]; }
    else if (from[0] === 'f') { const f = pileArr(st, from); if (!f.length) return false; seq = [top(f)]; }
    else return false;
    const c = seq[0];
    if (to[0] === 'c') return seq.length === 1 && !st.c[+to.slice(1)] && from[0] !== 'c';
    if (to[0] === 'f') { if (seq.length !== 1) return false; const f = pileArr(st, to), t = top(f); return t ? t.s === c.s && c.r === t.r + 1 : c.r === 1; }
    if (to[0] === 't') {
      const col = pileArr(st, to), t = top(col);
      if (seq.length > maxMove(st, !t)) return false;
      return t ? red(t) !== red(c) && c.r === t.r - 1 : true;
    }
    return false;
  }
  function doMove(st, m) {
    let seq;
    if (m.from[0] === 't') seq = pileArr(st, m.from).splice(m.idx);
    else if (m.from[0] === 'c') { seq = [st.c[+m.from.slice(1)]]; st.c[+m.from.slice(1)] = null; }
    else seq = [pileArr(st, m.from).pop()];
    if (m.to[0] === 'c') st.c[+m.to.slice(1)] = seq[0];
    else pileArr(st, m.to).push(...seq);
    st.moves++;
    CR.ev(st, 'play');
  }
  const fTop = (st, s) => { const f = st.f.find((x) => x.length && x[0].s === s); return f ? f.length : 0; };
  // a card is safe to send home when both opposite-colour cards one rank lower are already home
  function safeHome(st, c) {
    if (c.r <= 2) return true;
    const opp = red(c) ? ['S', 'C'] : ['H', 'D'];
    return opp.every((s) => fTop(st, s) >= c.r - 1);
  }
  function autoMove(st) {
    const srcs = [...st.c.map((_, i) => 'c' + i), ...st.t.map((_, i) => 't' + i)];
    for (const from of srcs) {
      const a = pileArr(st, from);
      if (!a.length) continue;
      const c = top(a);
      if (!safeHome(st, c)) continue;
      for (let i = 0; i < 4; i++) if (canMove(st, from, from[0] === 't' ? a.length - 1 : 0, 'f' + i)) return { from, idx: from[0] === 't' ? a.length - 1 : 0, to: 'f' + i };
    }
    return null;
  }
  function allMoves(st) {
    const out = [];
    const srcs = [...st.c.map((_, i) => 'c' + i), ...st.t.map((_, i) => 't' + i)];
    const dsts = [...st.f.map((_, i) => 'f' + i), ...st.t.map((_, i) => 't' + i), ...st.c.map((_, i) => 'c' + i)];
    for (const from of srcs) {
      const a = pileArr(st, from);
      if (!a.length) continue;
      const starts = from[0] === 't' ? a.map((_, i) => i).filter((i) => seqOk(a, i)) : [0];
      for (const idx of starts) for (const to of dsts) if (canMove(st, from, idx, to)) out.push({ from, idx, to });
    }
    return out;
  }
  const won = (st) => st.f.every((f) => f.length === 13);
  function win(st) {
    const secs = Math.round((Date.now() - st.t0) / 1000);
    st.phase = 'gameOver';
    st.result = { title: 'FreeCell solved!', sub: st.moves + ' moves · ' + Math.floor(secs / 60) + 'm ' + (secs % 60) + 's', winners: [0], head: ['', ''], rows: [['Moves', st.moves], ['Time', Math.floor(secs / 60) + 'm ' + (secs % 60) + 's']] };
    CR.ev(st, 'win', { seat: 0 });
  }
  const game = {
    id: 'freecell', name: 'FreeCell', full: 'FreeCell', tag: 'All cards face up · pure skill',
    min: 1, max: 1, def: 1, solo: true, art: ['1H', '2S', '3D', '4C'],
    options: [{ k: 'auto', l: 'Auto-move home', c: [['safe', 'Safe cards'], ['off', 'Off']], d: 'safe' }],
    rules: 'All 52 cards are dealt face up into eight columns. Build the four foundations up by suit from Ace to King. In the columns, build down in alternating colours. The four free cells each hold one card. You can move a run of cards at once if you have enough free cells and empty columns to make it card by card. Any card can go into an empty column. Tap a card to send it to the best place, or drag it.',
    tutorial: [
      { t: 'The goal', d: 'Move all 52 cards to the four foundations, building each suit up from Ace to King.' },
      { t: 'Columns', d: 'In the eight columns, put a card on one rank higher of the opposite colour: a red 7 on a black 8.' },
      { t: 'Free cells', d: 'The four cells top-left hold one card each. Use them to dig out the card you need — but don\'t fill them up!' },
      { t: 'Moving runs', d: 'You can move an ordered run if free cells and empty columns would let you move it one card at a time.' },
      { t: 'Empty columns', d: 'Any card (or run) can go into an empty column. Empty columns are your most powerful tool.' },
      { t: 'Tips', d: 'Free the Aces and twos early, and plan a few moves ahead. Undo is always there.' },
    ],
    setup(o) {
      const deck = CR.makeDeck();
      const st = { n: 1, o, t: Array.from({ length: 8 }, () => []), f: [[], [], [], []], c: [null, null, null, null], moves: 0, hist: [], t0: Date.now(), phase: 'play', ev: [], names: ['You'] };
      deck.forEach((c, i) => st.t[i % 8].push(c));
      CR.ev(st, 'deal');
      return st;
    },
    next(st) { Object.assign(st, game.setup(st.o)); },
    turn(st) { return st.phase === 'play' ? [0] : []; },
    tick(st) {
      if (st.phase !== 'auto') return;
      const m = autoMove(st);
      if (m) { doMove(st, m); st.moves--; }
      if (won(st)) return win(st);
      if (m && autoMove(st)) { st.wait = 140; return; }
      st.phase = 'play';
    },
    act(st, s, a) {
      if (a.type === 'undo') {
        const h = st.hist.pop();
        if (!h) return 'Nothing to undo';
        Object.assign(st, JSON.parse(h)); st.phase = 'play';
        return null;
      }
      if (st.phase !== 'play') return 'Not now';
      if (a.type !== 'move') return 'Unknown move';
      if (!canMove(st, a.from, a.idx, a.to)) {
        if (a.from[0] === 't' && a.to[0] === 't') { const col = pileArr(st, a.from); if (col.length - a.idx > maxMove(st, !pileArr(st, a.to).length)) return 'Not enough free cells to move ' + (col.length - a.idx) + ' cards'; }
        return 'That move is not allowed';
      }
      pushHist(st);
      doMove(st, a);
      if (won(st)) win(st);
      else if (st.o.auto !== 'off' && autoMove(st)) { st.phase = 'auto'; st.wait = 160; }
      return null;
    },
    view(st) {
      return {
        phase: st.phase, me: 0, n: 1, solo: true,
        t: st.t.map(CR.visAll), f: st.f.map(CR.visAll), c: st.c.map((x) => (x ? CR.vis(x) : null)),
        moves: st.moves, canUndo: st.hist.length > 0,
        hud: [['Moves', st.moves], ['Home', CR.sum(st.f, (f) => f.length) + '/52'], ['Can move', maxMove(st, false)]],
        result: st.phase === 'gameOver' ? st.result : null,
      };
    },
    bot() { return null; },
    hint(st) {
      const score = (m) => {
        const src = pileArr(st, m.from);
        if (m.to[0] === 'f') return 100;
        if (m.to[0] === 'c') return m.from[0] === 't' && src.length > 1 && !seqOk(src, src.length - 2) ? 6 : 1;
        const dst = pileArr(st, m.to);
        if (!dst.length) return m.idx > 0 ? 8 : 0;
        if (m.from[0] === 'c') return 40;
        return m.idx === 0 ? 30 : m.idx > 0 && !seqOk(src, m.idx - 1) ? 20 : 2;
      };
      const ms = allMoves(st).map((m) => ({ m, s: score(m) })).filter((x) => x.s > 1).sort((a, b) => b.s - a.s);
      return ms[0] ? ms[0].m : null;
    },
    ui: {
      layout(v, ctx) {
        const piles = [];
        const colX = (i) => 0.015 + ((i + 0.5) / 8) * 0.97;
        v.c.forEach((c, i) => piles.push({ id: 'c' + i, cards: c ? [c] : [], x: colX(i), y: 0.085, kind: 'stack', z: 3, slot: ' ', drag: true, tap: true }));
        v.f.forEach((f, i) => piles.push({ id: 'f' + i, cards: f, x: colX(4 + i), y: 0.085, kind: 'stack', z: 3, slot: 'A', drag: true, tap: true }));
        v.t.forEach((col, i) => piles.push({ id: 't' + i, cards: col, x: colX(i), y: 0.235, kind: 'tableau', z: 5, drag: true, tap: true, slot: ' ', maxY: 0.98, upGap: 0.25 }));
        return { piles, cwN: 0.115, spawn: { x: 0.5, y: 0.08 }, hint: ctx.local.hint };
      },
      status() { return ''; },
      tapPile() { return null; },
      tapCard(v, u, ctx, pile) {
        const st = mirror(v);
        const arr = pileArr(st, pile);
        if (!arr) return null;
        const idx = arr.findIndex((c) => c.u === u);
        if (idx < 0) return null;
        const targets = [...st.f.map((_, j) => 'f' + j), ...st.t.map((_, j) => 't' + j), ...st.c.map((_, j) => 'c' + j)];
        const ok = targets.filter((to) => canMove(st, pile, idx, to));
        if (!ok.length) return { shake: u };
        const rank = (to) => {
          if (to[0] === 'f') return 100;
          const d = pileArr(st, to);
          if (to[0] === 't') return d.length ? 60 : 20;
          return 10;
        };
        ok.sort((a, b) => rank(b) - rank(a));
        return { action: { type: 'move', from: pile, idx, to: ok[0] } };
      },
      dragStart(v, pile, u) {
        const st = mirror(v);
        const arr = pileArr(st, pile);
        if (!arr) return null;
        const idx = arr.findIndex((c) => c.u === u);
        if (idx < 0) return null;
        if (pile[0] === 't' && !seqOk(arr, idx)) return null;
        if (pile[0] === 'f' && idx !== arr.length - 1) return null;
        return { idx, uids: arr.slice(idx).map((c) => c.u) };
      },
      drop(v, from, idx, to) { const st = mirror(v); return canMove(st, from, idx, to) ? { type: 'move', from, idx, to } : null; },
      buttons(v, ctx) {
        return [
          { label: 'Undo', icon: 'undo', disabled: !v.canUndo, act: { type: 'undo' } },
          { label: 'Hint', icon: 'hint', hint: true, fn: () => {
            const h = game.hint(mirror(v));
            ctx.local.hint = h ? { pile: h.from, idx: h.from[0] === 't' ? h.idx : null, to: h.to } : { none: true };
            setTimeout(() => { ctx.local.hint = null; ctx.redraw && ctx.redraw(); }, 1600);
          } },
          { label: 'New game', act: { type: 'newgame' }, local: 'newgame' },
        ];
      },
    },
  };
  function mirror(v) { return { t: v.t, f: v.f, c: v.c.slice() }; }
  CR.register(game);
})(typeof window !== 'undefined' ? window : globalThis);
