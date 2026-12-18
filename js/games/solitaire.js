/* Solitaire: Klondike and Spider (solo) */
(function (G) {
  const CR = G.CR;
  const red = (c) => CR.isRed(c.s);
  const snap = (st) => JSON.stringify({ t: st.t, stock: st.stock, waste: st.waste, f: st.f, up: st.up, moves: st.moves, score: st.score, done: st.done });
  function pushHist(st) { st.hist.push(snap(st)); if (st.hist.length > 300) st.hist.shift(); }
  function undo(st) {
    const h = st.hist.pop();
    if (!h) return 'Nothing to undo';
    Object.assign(st, JSON.parse(h));
    st.phase = 'play';
    st.moves++;
    return null;
  }
  const top = (a) => a[a.length - 1];
  const vis = (st, c) => (st.up[c.u] ? CR.vis(c) : CR.hid(c));
  function pileArr(st, id) {
    if (id === 'stock') return st.stock;
    if (id === 'waste') return st.waste;
    if (id[0] === 'f') return st.f[+id.slice(1)];
    if (id[0] === 't') return st.t[+id.slice(1)];
    return null;
  }
  function flipTops(st) { for (const col of st.t) { const c = top(col); if (c && !st.up[c.u]) { st.up[c.u] = true; st.score += 5; CR.ev(st, 'flip'); } } }

  /* ---------------- Klondike ---------------- */
  function kCanMove(st, from, idx, to) {
    const src = pileArr(st, from), dst = pileArr(st, to);
    if (!src || !dst || from === to || idx < 0 || idx >= src.length) return false;
    const seq = src.slice(idx);
    if (!seq.every((c) => st.up[c.u])) return false;
    if (from === 'waste' || from[0] === 'f') { if (idx !== src.length - 1) return false; }
    const c = seq[0];
    if (to[0] === 'f') {
      if (seq.length !== 1) return false;
      const t = top(dst);
      return t ? t.s === c.s && c.r === t.r + 1 : c.r === 1;
    }
    if (to[0] === 't') {
      const t = top(dst);
      return t ? st.up[t.u] && red(t) !== red(c) && c.r === t.r - 1 : c.r === 13;
    }
    return false;
  }
  function kMoves(st) {
    const out = [];
    const srcs = ['waste', ...st.t.map((_, i) => 't' + i), ...st.f.map((_, i) => 'f' + i)];
    for (const from of srcs) {
      const a = pileArr(st, from);
      if (!a.length) continue;
      const starts = from[0] === 't' ? a.map((c, i) => (st.up[c.u] ? i : -1)).filter((i) => i >= 0) : [a.length - 1];
      for (const idx of starts)
        for (const to of [...st.f.map((_, i) => 'f' + i), ...st.t.map((_, i) => 't' + i)])
          if (kCanMove(st, from, idx, to)) out.push({ from, idx, to });
    }
    return out;
  }
  function kUseful(st, m) {
    const src = pileArr(st, m.from);
    if (m.to[0] === 'f') return m.from[0] !== 'f' ? 10 : 0;
    if (m.from[0] === 'f') return 0;
    const dst = pileArr(st, m.to);
    if (m.from[0] === 't') {
      if (m.idx === 0 && !dst.length) return 0; // king shuffle between empties
      if (m.idx > 0 && !st.up[src[m.idx - 1].u]) return 8; // reveals a card
      if (m.idx === 0) return 6; // empties a column
      return 0;
    }
    return 5; // from waste
  }
  function kWin(st) { return st.f.every((f) => f.length === 13); }
  const klondike = {
    id: 'klondike', name: 'Solitaire', full: 'Klondike Solitaire', tag: 'The classic · draw 1 or 3',
    min: 1, max: 1, def: 1, solo: true, art: ['13S', '12H', '11C', '10D'],
    options: [{ k: 'draw', l: 'Draw', c: [[1, '1 card'], [3, '3 cards']], d: 1 }],
    rules: 'Build four foundations up by suit from Ace to King. In the tableau, build down in alternating colours; only a King can fill an empty column. Tap the stock to turn cards. Tap a card to send it to the best place, or drag it.',
    setup(o) {
      const deck = CR.makeDeck();
      const st = { n: 1, o, t: [], f: [[], [], [], []], up: {}, waste: [], moves: 0, score: 0, hist: [], t0: Date.now(), phase: 'play', ev: [], names: ['You'] };
      for (let i = 0; i < 7; i++) { st.t.push([]); for (let k = 0; k <= i; k++) st.t[i].push(deck.pop()); st.up[top(st.t[i]).u] = true; }
      st.stock = deck;
      CR.ev(st, 'deal');
      return st;
    },
    next(st) { Object.assign(st, klondike.setup(st.o)); },
    turn(st) { return st.phase === 'play' ? [0] : []; },
    tick(st) {
      if (st.phase !== 'auto') return;
      for (const m of kMoves(st)) if (m.to[0] === 'f' && m.from[0] !== 'f') { doMoveK(st, m); break; }
      if (kWin(st)) return winK(st);
      st.wait = 110;
    },
    act(st, s, a) {
      if (a.type === 'undo') return undo(st);
      if (st.phase !== 'play') return 'Not now';
      if (a.type === 'draw') {
        pushHist(st);
        if (!st.stock.length) {
          if (!st.waste.length) { st.hist.pop(); return 'No cards left in stock'; }
          st.stock = st.waste.reverse(); st.waste = [];
          st.stock.forEach((c) => delete st.up[c.u]);
          st.score = Math.max(0, st.score - (+st.o.draw === 1 ? 100 : 20));
          CR.ev(st, 'shuffle');
        } else {
          for (let k = 0; k < +st.o.draw && st.stock.length; k++) { const c = st.stock.pop(); st.up[c.u] = true; st.waste.push(c); }
          CR.ev(st, 'draw');
        }
        st.moves++;
        return null;
      }
      if (a.type === 'move') {
        if (!kCanMove(st, a.from, a.idx, a.to)) return 'That move is not allowed';
        pushHist(st);
        doMoveK(st, a);
        if (kWin(st)) winK(st);
        else if (!st.stock.length && !st.waste.length && st.t.every((col) => col.every((c) => st.up[c.u]))) { st.phase = 'auto'; st.wait = 300; CR.toast(st, 'Auto-finishing…'); }
        return null;
      }
      return 'Unknown move';
    },
    view(st) {
      return {
        phase: st.phase, me: 0, n: 1, solo: true, draw: +st.o.draw,
        stock: CR.hidAll(st.stock), waste: CR.visAll(st.waste), f: st.f.map(CR.visAll), t: st.t.map((col) => col.map((c) => vis(st, c))),
        moves: st.moves, score: st.score, t0: st.t0, canUndo: st.hist.length > 0,
        hud: [['Moves', st.moves], ['Score', st.score]],
        result: st.phase === 'gameOver' ? st.result : null,
      };
    },
    bot() { return null; },
    hint(st) { const ms = kMoves(st).map((m) => ({ m, s: kUseful(st, m) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s); return ms[0] ? ms[0].m : st.stock.length || st.waste.length ? { draw: true } : null; },
    ui: solitaireUI('klondike'),
  };
  function doMoveK(st, m) {
    const src = pileArr(st, m.from), dst = pileArr(st, m.to);
    const seq = src.splice(m.idx);
    dst.push(...seq);
    if (m.to[0] === 'f') st.score += 10;
    if (m.from[0] === 'f') st.score = Math.max(0, st.score - 15);
    if (m.from === 'waste' && m.to[0] === 't') st.score += 5;
    flipTops(st);
    st.moves++;
    CR.ev(st, 'play');
  }
  function winK(st) {
    const secs = Math.round((Date.now() - st.t0) / 1000);
    const bonus = secs > 30 ? Math.round(700000 / secs) : 0;
    st.score += bonus;
    st.phase = 'gameOver';
    st.result = { title: 'Solved!', sub: st.moves + ' moves · ' + Math.floor(secs / 60) + 'm ' + (secs % 60) + 's', winners: [0], head: ['', ''], rows: [['Score', st.score], ['Time bonus', bonus], ['Moves', st.moves]] };
    CR.ev(st, 'win', { seat: 0 });
  }

  /* ---------------- Spider ---------------- */
  function sSeqOk(st, col, idx) {
    for (let i = idx; i < col.length; i++) {
      if (!st.up[col[i].u]) return false;
      if (i > idx && (col[i].s !== col[i - 1].s || col[i].r !== col[i - 1].r - 1)) return false;
    }
    return true;
  }
  function sCanMove(st, from, idx, to) {
    if (from[0] !== 't' || to[0] !== 't' || from === to) return false;
    const src = pileArr(st, from), dst = pileArr(st, to);
    if (idx < 0 || idx >= src.length || !sSeqOk(st, src, idx)) return false;
    const t = top(dst);
    return !t || t.r === src[idx].r + 1;
  }
  function sCollect(st) {
    for (const col of st.t) {
      if (col.length < 13) continue;
      const i = col.length - 13;
      if (col[i].r === 13 && sSeqOk(st, col, i)) {
        const run = col.splice(i);
        st.f.push(run);
        st.score += 100;
        CR.ev(st, 'win', { small: true });
        CR.toast(st, 'Run complete!', 'gold');
      }
    }
    flipTops(st);
  }
  function sMoves(st) {
    const out = [];
    st.t.forEach((col, i) => {
      for (let idx = 0; idx < col.length; idx++) {
        if (!sSeqOk(st, col, idx)) continue;
        st.t.forEach((_, j) => { if (sCanMove(st, 't' + i, idx, 't' + j)) out.push({ from: 't' + i, idx, to: 't' + j }); });
      }
    });
    return out;
  }
  const spider = {
    id: 'spider', name: 'Spider', full: 'Spider Solitaire', tag: 'Ten columns · 1, 2 or 4 suits',
    min: 1, max: 1, def: 1, solo: true, art: ['13S', '12S', '11S', '10S'],
    options: [{ k: 'suits', l: 'Suits', c: [[1, '1 suit'], [2, '2 suits'], [4, '4 suits']], d: 1 }],
    rules: 'Build complete runs from King down to Ace in one suit; finished runs leave the table. Any card can go on a card one rank higher, but only same-suit runs move together. Tap the stock to deal a new card on every column (no column may be empty). Clear all eight runs to win.',
    setup(o) {
      const suits = +o.suits === 1 ? ['S'] : +o.suits === 2 ? ['S', 'H'] : CR.SUITS;
      const cards = [];
      for (let k = 0; k < 8; k++) for (let r = 1; r <= 13; r++) cards.push({ r, s: suits[k % suits.length] });
      const ids = CR.shuffle(cards.map((_, i) => i));
      cards.forEach((c, i) => (c.u = ids[i]));
      const deck = CR.shuffle(cards);
      const st = { n: 1, o, t: [], f: [], up: {}, moves: 0, score: 500, hist: [], t0: Date.now(), phase: 'play', ev: [], names: ['You'] };
      for (let i = 0; i < 10; i++) { st.t.push([]); for (let k = 0; k < (i < 4 ? 6 : 5); k++) st.t[i].push(deck.pop()); st.up[top(st.t[i]).u] = true; }
      st.stock = deck;
      st.waste = [];
      CR.ev(st, 'deal');
      return st;
    },
    next(st) { Object.assign(st, spider.setup(st.o)); },
    turn(st) { return st.phase === 'play' ? [0] : []; },
    act(st, s, a) {
      if (a.type === 'undo') return undo(st);
      if (st.phase !== 'play') return 'Not now';
      if (a.type === 'draw') {
        if (!st.stock.length) return 'No more deals';
        if (st.t.some((c) => !c.length)) return 'Fill every column before dealing';
        pushHist(st);
        for (const col of st.t) { const c = st.stock.pop(); st.up[c.u] = true; col.push(c); }
        st.moves++; st.score = Math.max(0, st.score - 1);
        CR.ev(st, 'deal');
        sCollect(st);
      } else if (a.type === 'move') {
        if (!sCanMove(st, a.from, a.idx, a.to)) return 'That move is not allowed';
        pushHist(st);
        const src = pileArr(st, a.from);
        pileArr(st, a.to).push(...src.splice(a.idx));
        st.moves++; st.score = Math.max(0, st.score - 1);
        CR.ev(st, 'play');
        flipTops(st);
        sCollect(st);
      } else return 'Unknown move';
      if (st.f.length === 8) {
        const secs = Math.round((Date.now() - st.t0) / 1000);
        st.phase = 'gameOver';
        st.result = { title: 'Spider solved!', sub: st.moves + ' moves · ' + Math.floor(secs / 60) + 'm ' + (secs % 60) + 's', winners: [0], head: ['', ''], rows: [['Score', st.score], ['Moves', st.moves]] };
        CR.ev(st, 'win', { seat: 0 });
      }
      return null;
    },
    view(st) {
      return {
        phase: st.phase, me: 0, n: 1, solo: true, spider: true,
        stock: CR.hidAll(st.stock), f: st.f.map(CR.visAll), t: st.t.map((col) => col.map((c) => vis(st, c))),
        moves: st.moves, score: st.score, t0: st.t0, canUndo: st.hist.length > 0, deals: st.stock.length / 10,
        hud: [['Moves', st.moves], ['Score', st.score], ['Runs', st.f.length + '/8']],
        result: st.phase === 'gameOver' ? st.result : null,
      };
    },
    bot() { return null; },
    hint(st) {
      const ms = sMoves(st).map((m) => {
        const src = pileArr(st, m.from), dst = pileArr(st, m.to);
        let s = 0;
        const t = top(dst);
        if (t && t.s === src[m.idx].s) s += 6;
        if (m.idx > 0 && !st.up[src[m.idx - 1].u]) s += 5;
        if (m.idx === 0) s += 2;
        if (!t) s -= 3;
        if (m.idx > 0 && st.up[src[m.idx - 1].u] && src[m.idx - 1].r === src[m.idx].r + 1 && (!t || t.s !== src[m.idx].s)) s -= 10;
        return { m, s };
      }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
      return ms[0] ? ms[0].m : st.stock.length ? { draw: true } : null;
    },
    ui: solitaireUI('spider'),
  };

  /* shared solitaire UI */
  function solitaireUI(kind) {
    const spiderMode = kind === 'spider';
    const cols = spiderMode ? 10 : 7;
    const colX = (i) => 0.015 + ((i + 0.5) / cols) * 0.97;
    return {
      layout(v, ctx) {
        const piles = [];
        const cwN = spiderMode ? 0.094 : 0.13;
        const ty = spiderMode ? 0.09 : 0.235;
        if (!spiderMode) {
          piles.push({ id: 'stock', cards: v.stock, x: colX(0), y: 0.09, kind: 'stack', z: 2, tap: true, slot: '↻' });
          const w = v.waste;
          const showN = v.draw === 3 ? 3 : 1;
          const under = w.slice(0, Math.max(0, w.length - showN)), shown = w.slice(-showN);
          piles.push({ id: 'waste', cards: under.concat(shown), x: colX(1) + (shown.length - 1) * 0.022, y: 0.09, kind: 'wasteFan', fanCount: shown.length, z: 3, drag: true, tap: true });
          v.f.forEach((f, i) => piles.push({ id: 'f' + i, cards: f, x: colX(3 + i), y: 0.09, kind: 'stack', z: 3, slot: 'A', drag: true, tap: true }));
        } else {
          const deals = Math.round(v.deals);
          piles.push({ id: 'stock', cards: v.stock, x: 0.9, y: 0.93, kind: 'stackDeals', deals, z: 2, tap: true, scale: 1 });
          piles.push({ id: 'done', cards: v.f.flat(), x: 0.1, y: 0.93, kind: 'stack', z: 2, scale: 1, slot: v.f.length ? false : ' ' });
        }
        v.t.forEach((col, i) => piles.push({ id: 't' + i, cards: col, x: colX(i), y: ty, kind: 'tableau', z: 5, drag: true, tap: true, slot: spiderMode ? ' ' : 'K', maxY: spiderMode ? 0.86 : 0.98, compact: spiderMode, upGap: spiderMode ? 0.24 : 0.27 }));
        return { piles, cwN, spawn: spiderMode ? { x: 0.9, y: 0.93 } : { x: colX(0), y: 0.075 }, hint: ctx.local.hint };
      },
      status(v) { return ''; },
      tapPile(v, id) {
        if (id === 'stock') return { action: { type: 'draw' } };
        return null;
      },
      tapCard(v, u, ctx, pile) {
        if (pile === 'stock') return { action: { type: 'draw' } };
        const st = mirror(v);
        const arr = pileArr(st, pile);
        if (!arr) return null;
        const idx = arr.findIndex((c) => c.u === u);
        if (idx < 0 || arr[idx].r == null) return null;
        const targets = spiderMode
          ? st.t.map((_, j) => 't' + j)
          : [...st.f.map((_, j) => 'f' + j), ...st.t.map((_, j) => 't' + j)];
        const can = spiderMode ? sCanMove : kCanMove;
        const ok = targets.filter((to) => can(st, pile, idx, to));
        if (!ok.length) return { shake: u };
        const rank = (to) => {
          const d = pileArr(st, to), t = top(d);
          if (to[0] === 'f') return 100;
          if (!t) return arr[idx].r === 13 && idx > 0 ? 40 : 1;
          return spiderMode ? (t.s === arr[idx].s ? 60 : 30) : 50;
        };
        ok.sort((a, b) => rank(b) - rank(a));
        return { action: { type: 'move', from: pile, idx, to: ok[0] } };
      },
      dragStart(v, pile, u) {
        const st = mirror(v);
        const arr = pileArr(st, pile);
        if (!arr) return null;
        const idx = arr.findIndex((c) => c.u === u);
        if (idx < 0 || arr[idx].r == null) return null;
        if (spiderMode) { if (!sSeqOk(st, arr, idx)) return null; }
        else if (pile !== 'waste' && pile[0] !== 't' && idx !== arr.length - 1) return null;
        else if (pile === 'waste' && idx !== arr.length - 1) return null;
        return { idx, uids: arr.slice(idx).map((c) => c.u) };
      },
      drop(v, from, idx, to) {
        const st = mirror(v);
        const can = spiderMode ? sCanMove : kCanMove;
        return can(st, from, idx, to) ? { type: 'move', from, idx, to } : null;
      },
      buttons(v, ctx) {
        return [
          { label: 'Undo', icon: 'undo', disabled: !v.canUndo, act: { type: 'undo' } },
          { label: 'Hint', icon: 'hint', hint: true, fn: () => {
            const st = mirror(v);
            const h = (spiderMode ? spider : klondike).hint(st);
            ctx.local.hint = h ? (h.draw ? { pile: 'stock' } : { pile: h.from, idx: h.idx, to: h.to }) : { none: true };
            setTimeout(() => { ctx.local.hint = null; ctx.redraw && ctx.redraw(); }, 1600);
          } },
          { label: 'New game', act: { type: 'newgame' }, local: 'newgame' },
        ];
      },
    };
  }
  // rebuild a minimal state from the view for rule checks on the client
  function mirror(v) {
    const up = {};
    const all = [].concat(v.waste || [], ...(v.f || []), ...v.t);
    all.forEach((c) => { if (c.r != null) up[c.u] = true; });
    return { t: v.t, f: v.f, waste: v.waste || [], stock: v.stock, up };
  }
  CR.register(klondike);
  CR.register(spider);
})(typeof window !== 'undefined' ? window : globalThis);
