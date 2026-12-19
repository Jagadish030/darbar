/* Table renderer: turns a declarative layout into animated DOM cards */
(function () {
  const CR = window.CR;
  const $ = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hash = (u) => { let x = (u + 1) * 2654435761; x ^= x >>> 13; return (x >>> 0) / 4294967296; };
  const CHIPC = ['#e8e2d2', '#c23b30', '#2d6fb8', '#1f8a52', '#202022', '#7c3aa8', '#d49a2a'];

  /* card width for a stage: portrait phones are width-bound, wide screens / TVs height-bound */
  CR.cardW = function (W, H) {
    const wide = W > H * 1.2;
    return clamp(wide ? Math.min(W * 0.085, H * 0.135) : Math.min(W * 0.152, H * 0.112), 36, 168);
  };
  /* clay chips: break an amount into denominations, tallest first */
  const DEN = [[10000, 6], [1000, 5], [500, 4], [100, 3], [25, 2], [5, 1], [1, 0]];
  function chipStackHTML(amount, id) {
    const out = [];
    let left = Math.max(1, Math.round(amount));
    for (const [d, ci] of DEN) { let k = Math.floor(left / d); left -= k * d; while (k-- > 0 && out.length < 9) out.push(ci); }
    if (!out.length) out.push(0);
    const seed = String(id).split('').reduce((t, ch) => t + ch.charCodeAt(0), 0);
    return out.slice(0, 9).reverse().map((ci, i) => `<i class="chip" style="--cc:${CHIPC[ci]};top:${-i * 3.2}px;left:${(((seed + i * 7) % 5) - 2) * 0.6}px"></i>`).join('');
  }
  const n0 = (p) => p.cards.length;
  class TableView {
    constructor(stage, h) {
      this.stage = stage; this.h = h;
      this.el = $('div', 'table', stage);
      const rail = $('div', 'rail', this.el);
      this.felt = $('div', 'felt', rail);
      this.mark = $('div', 'mark', this.felt);
      this.mark.innerHTML = 'DARBAR';
      $('div', 'sheen', this.felt);
      this.spotEl = $('div', 'spotlight', this.el);
      this.slotsL = $('div', 'layer slots', this.el);
      this.cardsL = $('div', 'layer cards', this.el);
      this.labelsL = $('div', 'layer labels', this.el);
      this.chipsL = $('div', 'layer chipsL', this.el);
      this.badgesL = $('div', 'layer badges', this.el);
      this.seatsL = $('div', 'layer seats', this.el);
      this.fxL = $('div', 'layer fxL', this.el);
      this.cards = new Map(); this.byEl = new WeakMap();
      this.slots = new Map(); this.chipEls = new Map(); this.badgeEls = new Map(); this.plabels = new Map();
      this.grp = [];
      this.pileRects = new Map();
      this.speed = 1;
      this.layout = null;
      this.size();
      const ro = new ResizeObserver(() => {
        const w = this.W, hh = this.H; this.size();
        if (Math.abs(w - this.W) > 2 || Math.abs(hh - this.H) > 2) { if (this.h.resized) this.h.resized(); else if (this.layout) this.render(this.layout, { instant: true }); }
      });
      ro.observe(this.el);
      this.bindPointer();
    }
    setMark(text) { this.mark.innerHTML = 'DARBAR<small>' + text + '</small>'; }
    size() { const r = this.el.getBoundingClientRect(); this.W = Math.max(200, r.width); this.H = Math.max(200, r.height); }
    pt(x, y) { return { x: x * this.W, y: y * this.H }; }
    /* depth: cards further up the (tilted) table read slightly smaller, like a real table seen from your chair */
    dz(y) { return this.depth ? 0.86 + 0.14 * clamp(y / this.H, 0, 1) : 1; }
    T(p) { return `translate(${(p.x - this.cw / 2).toFixed(1)}px,${(p.y - this.ch / 2).toFixed(1)}px) rotate(${p.r.toFixed(2)}deg) scale(${(p.s * this.dz(p.y)).toFixed(3)})`; }
    /* a soft pool of light under whoever is acting */
    spotlight(posN) {
      const e = this.spotEl;
      if (!posN) { e.classList.remove('on'); return; }
      const p = this.pt(posN.x, posN.y);
      e.style.transform = `translate(${p.x.toFixed(0)}px,${p.y.toFixed(0)}px)`;
      e.classList.add('on');
    }
    /* coach / hint: lift a card for a moment */
    pulse(u) { const r = this.cards.get(u); if (!r) return; r.el.classList.remove('coach'); void r.el.offsetWidth; r.el.classList.add('coach'); setTimeout(() => r.el.classList.remove('coach'), 2600); }

    /* -------- placement of cards inside a pile -------- */
    place(p) {
      const W = this.W, H = this.H, cw = this.cw;
      const s = p.scale || 1, cwS = cw * s, chS = cwS * 1.4;
      const cx = p.x * W, cy = p.y * H, ang = p.angle || 0, rad = (ang * Math.PI) / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      const n = p.cards.length;
      const out = [];
      const put = (i, dx, dy, r, extra) => {
        out.push(Object.assign({ c: p.cards[i], x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos, r: ang + (r || 0), s, z: (p.z || 1) * 120 + i, i }, extra || {}));
      };
      const kind = p.kind || 'stack';
      if (kind === 'stack' || kind === 'stackDeals') {
        const per = n > 1 ? Math.min(1, 14 / n) : 0;
        for (let i = 0; i < n; i++) {
          let t = Math.round(i * per), dx = -t * 0.28, dy = -t * 0.5, r = 0;
          if (kind === 'stackDeals') { const g = Math.floor(i / 10); dx = -g * cwS * 0.16 - (i % 10) * 0.2; dy = -(i % 10) * 0.25; }
          if (p.messy) { const hsh = hash(p.cards[i].u); r = (hsh - 0.5) * 34; dx += (hash(p.cards[i].u + 7) - 0.5) * cwS * 0.35; dy += (hash(p.cards[i].u + 3) - 0.5) * cwS * 0.25; }
          put(i, dx, dy, r);
        }
      } else if (kind === 'fanH' || kind === 'hand') {
        const groups = p.groups || [{ n }];
        const G = groups.length;
        const maxW = (p.maxW || 0.9) * W;
        let gx = G > 1 ? cwS * 0.36 : 0;
        let g = n > 1 ? Math.min((p.sp || 0.3) * cwS, (maxW - cwS - (G - 1) * gx) / (n - 1)) : 0;
        if (g < cwS * 0.16 && G > 1) { gx = cwS * 0.1; g = Math.min((p.sp || 0.3) * cwS, (maxW - cwS - (G - 1) * gx) / (n - 1)); }
        g = Math.max(g, cwS * 0.08);
        const total = (n - 1) * g + (G - 1) * gx;
        let x = -total / 2, i = 0;
        const mid = (n - 1) / 2;
        const curve = kind === 'hand' || p.curve;
        const arc = curve ? Math.min(2.4, 26 / Math.max(n, 1)) : 0;
        this._grpTmp = [];
        groups.forEach((gr, gi) => {
          const start = x;
          for (let k = 0; k < gr.n && i < n; k++, i++) {
            const d = mid ? (i - mid) / mid : 0;
            put(i, x, curve ? d * d * chS * 0.055 : 0, (i - mid) * arc);
            if (k < gr.n - 1) x += g;
          }
          this._grpTmp.push({ x0: start, x1: x, meta: gr });
          x += g + gx;
        });
        if (p.groups) p._grp = this._grpTmp.map((q) => ({ cx: cx + (q.x0 + q.x1) / 2, top: cy - chS / 2, meta: q.meta }));
      } else if (kind === 'tableau') {
        const maxY = (p.maxY || 0.98) * H;
        let down = chS * 0.11, up = chS * (p.upGap || 0.27);
        const nd = p.cards.filter((c) => c.r == null).length, nu = n - nd;
        const need = nd * down + Math.max(0, nu - 1) * up;
        const avail = maxY - cy - chS;
        if (need > avail && need > 0) { const f = Math.max(avail, 0) / need; down = Math.max(chS * 0.05, down * f); up = Math.max(chS * 0.12, up * f); }
        let y = 0;
        for (let i = 0; i < n; i++) { put(i, 0, y, 0); y += p.cards[i].r == null ? down : up; }
      } else if (kind === 'wasteFan') {
        const fc = p.fanCount || 1;
        for (let i = 0; i < n; i++) {
          const j = i - (n - fc);
          put(i, j >= 0 ? (j - (fc - 1)) * cwS * 0.24 : -(fc - 1) * cwS * 0.24, 0, 0);
        }
      }
      return out;
    }

    /* -------- render -------- */
    render(layout, opt) {
      opt = opt || {};
      if (this.ptr && this.ptr.drag && !opt.force) { this.pending = [layout, opt]; this.layout = layout; return; }
      this.pending = null;
      this.layout = layout;
      const W = this.W, H = this.H;
      const cw = layout.cwN ? W * layout.cwN : CR.cardW(W, H);
      const cwChanged = !!this.cw && Math.abs(this.cw - cw) > 0.5;
      this.cw = cw; this.ch = cw * 1.4;
      this.el.style.setProperty('--cw', cw + 'px');
      const instant = opt.instant || cwChanged || this.speed > 50;
      const sel = opt.sel || new Set();
      const seen = new Set();
      const moving = [];
      const spawn = layout.spawn ? this.pt(layout.spawn.x, layout.spawn.y) : this.pt(0.5, 0.45);
      this.pileRects.clear();
      const slotSeen = new Set(), labSeen = new Set();
      let grpI = 0;
      const hint = layout.hint;
      const base = (opt.delay || 0) * (instant ? 0 : 1);
      layout.piles.forEach((p, pi) => {
        const pl = this.place(p);
        p._grpStart = grpI;
        const s = p.scale || 1, cwS = cw * s, chS = cwS * 1.4;
        // rect for hit-testing
        let r = { x0: p.x * W - cwS / 2, y0: p.y * H - chS / 2, x1: p.x * W + cwS / 2, y1: p.y * H + chS / 2 };
        pl.forEach((q) => { r.x0 = Math.min(r.x0, q.x - cwS / 2); r.y0 = Math.min(r.y0, q.y - chS / 2); r.x1 = Math.max(r.x1, q.x + cwS / 2); r.y1 = Math.max(r.y1, q.y + chS / 2); });
        if (p.kind === 'tableau') r.y1 = Math.max(r.y1, (p.maxY || 0.98) * H);
        this.pileRects.set(p.id, { r, p });
        // slot outline
        if (p.slot || (p.tap && !p.cards.length)) {
          slotSeen.add(p.id);
          let el = this.slots.get(p.id);
          if (!el) { el = $('div', 'slot', this.slotsL); el.dataset.pile = p.id; this.slots.set(p.id, el); el.addEventListener('click', () => this.h.tapPile(el.dataset.pile)); }
          el.textContent = typeof p.slot === 'string' ? p.slot : '';
          el.className = 'slot' + (p.faint ? ' faint' : '') + (p.glow && !p.cards.length ? ' glow' : '') + (p.tap ? ' tap' : '') + (hint && hint.to === p.id ? ' glow' : '');
          el.style.transform = `translate(${p.x * W - cw / 2}px,${p.y * H - this.ch / 2}px) rotate(${p.angle || 0}deg) scale(${s})`;
        }
        if (p.label) {
          labSeen.add(p.id);
          let el = this.plabels.get(p.id);
          if (!el) { el = $('div', 'pilelabel', this.labelsL); this.plabels.set(p.id, el); }
          el.textContent = p.label;
          el.style.left = p.x * W + 'px'; el.style.top = p.y * H + chS / 2 + 4 + 'px';
        }
        const dimSet = p.dimUids ? new Set(p.dimUids) : null;
        const markSet = p.markUids ? new Set(p.markUids) : null;
        pl.forEach((q) => {
          const c = q.c;
          seen.add(c.u);
          let rec = this.cards.get(c.u);
          const up = c.r != null && !p.faceDown;
          let isNew = false;
          if (!rec) {
            const el = $('div', 'card', this.cardsL);
            el.innerHTML = CR.cardHTML(c, false);
            rec = { el, ci: el.firstChild, key: c.r != null ? c.s + c.r : null, pos: null, up: false };
            this.cards.set(c.u, rec); this.byEl.set(el, rec);
            isNew = true;
          }
          if (c.r != null && rec.key !== c.s + c.r) {
            const f = rec.ci.querySelector('.cf');
            f.outerHTML = CR.cardFace(c);
            rec.key = c.s + c.r;
          }
          rec.pile = p.id; rec.idx = q.i; rec.pdef = p; rec.u = c.u;
          if (rec.el.dataset.pile !== p.id) { rec.el.dataset.pile = p.id; rec.el.dataset.u = c.u; }
          const cls = ['card'];
          if (sel.has(c.u) && (p.selectable || p.reorder)) cls.push('sel');
          if (dimSet && dimSet.has(c.u)) cls.push('dim');
          if (p.dim) cls.push('pdim');
          if (p.compact) cls.push('compact');
          if (markSet && markSet.has(c.u)) cls.push('mark');
          if ((p.glow === true && (p.kind !== 'stack' || q.i === p.cards.length - 1)) || (p.glow === 'top' && q.i === p.cards.length - 1)) cls.push('glow');
          if (p.glow === 'ok' || p.glow === 'bad') cls.push('glow-' + p.glow);
          if (hint && hint.pile === p.id && (hint.idx == null ? q.i === p.cards.length - 1 : q.i >= hint.idx)) cls.push('hint');
          if (rec.el.classList.contains('dragging')) cls.push('dragging');
          if (rec.el.classList.contains('fly')) cls.push('fly');
          if (rec.el.classList.contains('coach')) cls.push('coach');
          if (rec.el.classList.contains('droptop')) cls.push('droptop');
          const cn = cls.join(' ');
          if (rec.el.className !== cn) rec.el.className = cn;
          const target = { x: q.x, y: q.y, r: q.r, s: q.s, z: q.z };
          const changed = !rec.pos || Math.abs(rec.pos.x - target.x) > 0.6 || Math.abs(rec.pos.y - target.y) > 0.6 || Math.abs(rec.pos.r - target.r) > 0.6 || Math.abs(rec.pos.s - target.s) > 0.01;
          // a fresh deck is simply there; only dealt cards fly. Hands are dealt before the open card / joker.
          const deck = isNew && (p.kind === 'stack' || p.kind === 'stackDeals') && n0(p) > 6;
          if (isNew || changed || rec.up !== up) moving.push({ rec, target, up, isNew, deck, order: (p.kind === 'stack' ? 1e5 : 0) + q.i * 64 + pi, changed: isNew || changed });
          else if (rec.pos.z !== target.z && !rec.anim) { rec.el.style.zIndex = target.z; rec.pos.z = target.z; }
        });
        if (p._grp) {
          const mine = [];
          p._grp.forEach((g) => {
            let el = this.grp[grpI];
            if (!el) { el = $('div', 'grplabel', this.labelsL); this.grp[grpI] = el; }
            el.textContent = g.meta.text || '';
            el.className = 'grplabel ' + (g.meta.cls || '');
            el.style.top = g.top - 6 + 'px';
            mine.push({ el, cx: g.cx });
            grpI++;
          });
          this.spreadLabels(mine);
        }
      });
      for (let i = grpI; i < this.grp.length; i++) this.grp[i].textContent = '';
      for (const [id, el] of this.slots) if (!slotSeen.has(id)) { el.remove(); this.slots.delete(id); }
      for (const [id, el] of this.plabels) if (!labSeen.has(id)) { el.remove(); this.plabels.delete(id); }

      // animate
      // only a deal is staggered card by card; an ordinary move (a throw, a pick-up, a re-sort) goes at once,
      // so a thrown card never hangs in the air waiting for the rest of the hand to shuffle over
      const fresh = moving.filter((m) => m.isNew && !m.deck).length;
      moving.sort((a, b) => a.order - b.order);
      const step = instant ? 0 : fresh > 6 ? Math.min(60, 1600 / fresh) : 0;
      let k = 0;
      // group tags wait until the dealt cards have landed
      if (!instant && fresh > 6) {
        clearTimeout(this.lblT);
        this.labelsL.classList.add('wait');
        this.lblT = setTimeout(() => { this.lblT = 0; this.labelsL.classList.remove('wait'); }, base + fresh * step + 650);
      } else if (instant || !this.lblT) { clearTimeout(this.lblT); this.lblT = 0; this.labelsL.classList.remove('wait'); }
      for (const m of moving) {
        const { rec, target } = m;
        if (m.deck) {
          rec.pos = target;
          rec.el.style.transform = this.T(target);
          rec.el.style.zIndex = target.z;
          if (rec.up !== m.up) { rec.ci.classList.toggle('up', m.up); rec.up = m.up; }
          if (!instant) rec.el.animate([{ opacity: 0, transform: this.T(Object.assign({}, target, { y: target.y - 6, s: target.s * 0.96 })) }, { opacity: 1, transform: this.T(target) }], { duration: 260, delay: Math.max(0, base - 300), easing: 'ease-out', fill: 'backwards' });
          continue;
        }
        const delay = m.changed ? base + (m.isNew ? k++ * step : 0) : 0;
        if (rec.up !== m.up) {
          rec.ci.style.transitionDelay = instant ? '0ms' : delay + 90 / this.speed + 'ms';
          rec.ci.style.transitionDuration = instant ? '0ms' : '';
          rec.ci.classList.toggle('up', m.up);
          rec.up = m.up;
        }
        if (!m.changed) continue;
        let from = rec.pos;
        if (rec.anim && rec.anim.playState === 'running') {
          const mt = new DOMMatrix(getComputedStyle(rec.el).transform);
          from = { x: mt.e + this.cw / 2, y: mt.f + this.ch / 2, r: (Math.atan2(mt.b, mt.a) * 180) / Math.PI, s: Math.hypot(mt.a, mt.b) };
          rec.anim.cancel();
        }
        if (m.isNew) from = { x: spawn.x, y: spawn.y, r: 0, s: target.s * 0.92 };
        rec.pos = target;
        rec.el.style.transform = this.T(target);
        rec.el.style.setProperty('--sx', ((target.x / W - 0.5) * 0.7).toFixed(2) + 'em');
        if (instant || !from) { rec.el.style.zIndex = target.z; continue; }
        const dist = Math.hypot(target.x - from.x, target.y - from.y);
        const dur = clamp(300 + dist * 0.42, 280, 720) / this.speed;
        // a gentle arc; the size blends from start to finish (a lifted, enlarged card shrinks smoothly into the pile)
        const grow = Math.abs(from.s - target.s) < 0.05 && dist > 30 ? 1.06 : 1;
        const mid = { x: from.x + (target.x - from.x) * 0.55, y: from.y + (target.y - from.y) * 0.55 - Math.min(26, dist * 0.06), r: from.r + (target.r - from.r) * 0.6, s: (from.s + (target.s - from.s) * 0.6) * grow };
        rec.el.style.zIndex = 4000 + (m.isNew ? k : 0) + (from.s > target.s * 1.2 ? 900 : 0);
        rec.el.classList.add('fly');
        const a = rec.el.animate([{ transform: this.T(from) }, { transform: this.T(mid), offset: 0.55 }, { transform: this.T(target) }], { duration: dur, delay: delay / this.speed, easing: 'cubic-bezier(.22,.72,.2,1)', fill: 'backwards' });
        rec.anim = a;
        a.onfinish = () => { if (rec.anim === a) { rec.anim = null; rec.el.style.zIndex = rec.pos.z; rec.el.classList.remove('fly'); } };
      }
      // remove stale cards
      const sink = layout.sink ? this.pt(layout.sink.x, layout.sink.y) : null;
      for (const [u, rec] of this.cards) {
        if (seen.has(u)) continue;
        this.cards.delete(u);
        if (instant || !rec.pos || !sink) { rec.el.style.transition = 'opacity .25s'; rec.el.style.opacity = '0'; setTimeout(() => rec.el.remove(), 260); continue; }
        const to = { x: sink.x, y: sink.y, r: 0, s: rec.pos.s * 0.85 };
        const a = rec.el.animate([{ transform: this.T(rec.pos), opacity: 1 }, { transform: this.T(to), opacity: 0 }], { duration: 420 / this.speed, easing: 'ease-in', fill: 'forwards' });
        a.onfinish = () => rec.el.remove();
      }
      this.renderChips(layout.chips || [], instant);
      this.renderBadges(layout.badges || []);
    }

    renderChips(list, instant) {
      const seen = new Set();
      const pot = list.find((c) => c.id === 'pot');
      for (const c of list) {
        seen.add(c.id);
        let el = this.chipEls.get(c.id);
        const p = this.pt(c.x, c.y);
        if (!el) {
          el = $('div', 'chipstack', this.chipsL);
          el.innerHTML = '<div class="chips"></div><div class="chipamt"></div>';
          this.chipEls.set(c.id, el);
          el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(.4)`;
          el.style.opacity = '0';
          el.getBoundingClientRect();
        }
        if (el._amt !== c.amount) {
          el._amt = c.amount;
          el.firstChild.innerHTML = chipStackHTML(c.amount, c.id);
          el.lastChild.innerHTML = (c.label ? '<small>' + c.label + '</small>' : '') + CR.fmt(c.amount);
        }
        el.style.opacity = '1';
        el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`;
      }
      for (const [id, el] of this.chipEls) {
        if (seen.has(id)) continue;
        this.chipEls.delete(id);
        if (pot && !instant) {
          const p = this.pt(pot.x, pot.y);
          el.style.transition = 'transform .5s cubic-bezier(.5,0,.3,1), opacity .25s .3s';
          el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(.85)`;
        }
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 560);
      }
    }
    renderBadges(list) {
      const seen = new Set();
      for (const b of list) {
        seen.add(b.id);
        let el = this.badgeEls.get(b.id);
        if (!el) { el = $('div', 'badge', this.badgesL); el.innerHTML = '<b></b><i></i>'; this.badgeEls.set(b.id, el); }
        el.className = 'badge' + (b.small ? ' small' : '') + (b.red ? ' red' : '') + (b.tone ? ' ' + b.tone : '');
        el.firstChild.textContent = b.text;
        el.lastChild.textContent = b.label || '';
        el.style.left = b.x * this.W + 'px'; el.style.top = b.y * this.H + 'px';
      }
      for (const [id, el] of this.badgeEls) if (!seen.has(id)) { el.remove(); this.badgeEls.delete(id); }
    }
    clear() {
      for (const [, r] of this.cards) r.el.remove();
      this.cards.clear();
      for (const [, e] of this.slots) e.remove();
      this.slots.clear();
      for (const [, e] of this.chipEls) e.remove();
      this.chipEls.clear();
      for (const [, e] of this.badgeEls) e.remove();
      this.badgeEls.clear();
      for (const [, e] of this.plabels) e.remove();
      this.plabels.clear();
      this.grp.forEach((g) => (g.textContent = ''));
      this.layout = null;
    }
    /* group labels never sit on top of each other: nudge neighbours apart, keep them on screen */
    spreadLabels(list) {
      const items = list.filter((q) => q.el.textContent).map((q) => ({ el: q.el, w: q.el.offsetWidth || 50, x: q.cx })).sort((a, b) => a.x - b.x);
      const gap = 4, W = this.W;
      for (let i = 1; i < items.length; i++) {
        const a = items[i - 1], b = items[i], need = a.x + a.w / 2 + gap + b.w / 2;
        if (b.x < need) b.x = need;
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const b = items[i], maxX = i === items.length - 1 ? W - b.w / 2 - 4 : items[i + 1].x - items[i + 1].w / 2 - gap - b.w / 2;
        if (b.x > maxX) b.x = maxX;
      }
      items.forEach((q) => (q.el.style.left = Math.max(q.w / 2 + 4, q.x) + 'px'));
      list.forEach((q) => { if (!q.el.textContent) q.el.style.left = q.cx + 'px'; });
    }
    /* sweep every card on the table into the dealer's hands, ready for the next deal */
    collect(posN) {
      const p = this.pt(posN.x, posN.y);
      let i = 0;
      for (const [, rec] of this.cards) {
        const el = rec.el;
        if (rec.anim) { rec.anim.cancel(); rec.anim = null; }
        if (!rec.pos) { el.remove(); continue; }
        const to = { x: p.x + (hash(rec.u) - 0.5) * 6, y: p.y - (i % 12) * 0.4, r: (hash(rec.u + 5) - 0.5) * 8, s: rec.pos.s * 0.9 };
        el.style.zIndex = 3000 + i;
        el.animate([{ transform: this.T(rec.pos), opacity: 1 }, { transform: this.T(to), opacity: 1, offset: 0.8 }, { transform: this.T(to), opacity: 0 }], { duration: 420 + Math.min(i, 40) * 4, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' }).onfinish = () => el.remove();
        i++;
      }
      this.cards.clear();
      return i ? 460 : 0;
    }
    shake(u) { const r = this.cards.get(u); if (!r) return; r.el.classList.remove('shake'); void r.el.offsetWidth; r.el.classList.add('shake'); setTimeout(() => r.el.classList.remove('shake'), 400); }

    /* -------- pointer: tap, reorder with a live gap, drag & drop, throw onto the table -------- */
    bindPointer() {
      const L = this.cardsL;
      L.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('.card');
        if (!el) return;
        const rec = this.byEl.get(el);
        if (!rec || !this.cards.has(rec.u)) return;
        const box = this.el.getBoundingClientRect();
        this.ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, lx: e.clientX, lt: performance.now(), vx: 0, rec, box, drag: null, t0: Date.now(), touch: e.pointerType !== 'mouse', sc: 1, lift: 0, mx: e.clientX, my: e.clientY };
        e.preventDefault();
      });
      window.addEventListener('pointermove', (e) => {
        const P = this.ptr;
        if (!P || e.pointerId !== P.id) return;
        const dx = e.clientX - P.x0, dy = e.clientY - P.y0;
        const now = performance.now();
        P.vx = P.vx * 0.6 + ((e.clientX - P.lx) / Math.max(8, now - P.lt)) * 0.4;
        P.lx = e.clientX; P.lt = now;
        if (!P.drag && Math.hypot(dx, dy) > 8) {
          const pd = P.rec.pdef;
          if (pd && pd.reorder) P.drag = this.startReorder(P.rec, pd);
          else if (pd && pd.drag && this.h.dragStart) {
            const info = this.h.dragStart(pd.id, P.rec.u);
            if (info) P.drag = { mode: 'move', info, recs: info.uids.map((u) => this.cards.get(u)).filter(Boolean) };
          }
          if (!P.drag) { P.cancel = true; return; }
          P.drag.recs.forEach((r) => { if (r.anim) { r.anim.cancel(); r.anim = null; } r.el.classList.remove('fly'); r.el.classList.add('dragging'); r.start = Object.assign({}, r.pos); });
          CR.haptic && CR.haptic(6);
        }
        if (!P.drag) return;
        P.mx = e.clientX; P.my = e.clientY;
        this.kickDrag(P);
      });
      const up = (e) => {
        const P = this.ptr;
        if (!P || e.pointerId !== P.id) return;
        this.ptr = null;
        if (P.raf) { cancelAnimationFrame(P.raf); P.raf = 0; }
        clearTimeout(P.rt);
        // a quick flick still lands where the finger was
        if (P.drag && (P.mx !== e.clientX || P.my !== e.clientY)) { P.mx = e.clientX; P.my = e.clientY; this.ptr = P; this.dragFrame(P); this.ptr = null; if (P.raf) { cancelAnimationFrame(P.raf); P.raf = 0; } clearTimeout(P.rt); }
        if (P.drag) {
          // cards land from where the finger let go, never snap back from their old spot
          P.drag.recs.forEach((r) => { r.el.classList.remove('dragging'); if (r.cur) r.pos = r.cur; });
          for (const [, el] of this.slots) el.classList.remove('droptarget');
          this.markDrop(null);
          const lx = e.clientX - P.box.left, ly = e.clientY - P.box.top;
          let handled = false;
          if (P.drag.mode === 'reorder') handled = this.endReorder(P, lx, ly);
          else {
            const to = this.pileAt(lx, ly, P.rec.pile);
            if (to) handled = this.h.drop(P.rec.pile, P.drag.info.idx, to);
          }
          if (!handled && this.layout) this.render(this.layout, Object.assign({}, this.pending ? this.pending[1] : {}, { sel: this.lastSel }));
          else if (this.pending) { const [l, o] = this.pending; this.render(l, Object.assign({}, o, { sel: this.lastSel })); }
          return;
        }
        if (P.cancel) return;
        if (Date.now() - P.t0 < 700) this.h.tapCard(P.rec.u, P.rec.pile);
      };
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', (e) => {
        if (!this.ptr || this.ptr.id !== e.pointerId) return;
        const P = this.ptr; this.ptr = null;
        if (P.raf) { cancelAnimationFrame(P.raf); P.raf = 0; }
        if (P.drag && this.layout) {
          P.drag.recs.forEach((r) => { r.el.classList.remove('dragging'); if (r.cur) r.pos = r.cur; });
          if (P.drag.others) { P.drag.others.forEach((r) => (r.el.style.transition = '')); this.settleWave(P.drag); }
          this.markDrop(null);
          this.render(this.layout, { sel: this.lastSel });
        }
      });
    }
    /* one frame of a drag: the card stays under (just above) your finger, grows so you can read it,
       and settles its size and tilt smoothly instead of jumping */
    kickDrag(P) {
      if (P.raf) return;
      P.raf = requestAnimationFrame(() => this.dragFrame(P));
      // never let a slow frame leave the card behind the finger
      clearTimeout(P.rt);
      P.rt = setTimeout(() => { if (P.raf) { cancelAnimationFrame(P.raf); this.dragFrame(P); } }, 40);
    }
    dragFrame(P) {
      P.raf = 0;
      clearTimeout(P.rt);
      if (this.ptr !== P || !P.drag) return;
      const lx = P.mx - P.box.left, ly = P.my - P.box.top;
      const dx = P.mx - P.x0, dy = P.my - P.y0;
      const D = P.drag;
      if (D.mode === 'move') {
        const to = this.pileAt(lx, ly, P.rec.pile);
        for (const [id, el] of this.slots) el.classList.toggle('droptarget', id === to);
      } else this.moveReorder(P, lx, ly);
      const reorder = D.mode === 'reorder', table = reorder && D.key === 'table';
      const sT = reorder ? (table ? 1.65 : 1.3) : 1.1;
      const ch = this.ch * (P.rec.start ? P.rec.start.s : 1);
      // on a phone the finger hides the card: carry it a little above the fingertip
      const lT = P.touch ? -ch * (reorder ? (table ? 0.62 : 0.42) : 0.18) : 0;
      P.sc += (sT - P.sc) * 0.28;
      P.lift += (lT - P.lift) * 0.28;
      P.tilt = (P.tilt || 0) + (clamp(P.vx * 9, -14, 14) - (P.tilt || 0)) * 0.3;
      D.recs.forEach((r, i) => {
        r.cur = { x: r.start.x + dx, y: r.start.y + dy + P.lift, r: r.start.r * 0.3 + P.tilt, s: r.start.s * P.sc, z: 9000 + i };
        r.el.style.zIndex = 9000 + i;
        r.el.style.transform = this.T(r.cur);
      });
      P.vx *= 0.85;
      if (Math.abs(sT - P.sc) > 0.004 || Math.abs(lT - P.lift) > 0.4 || Math.abs(P.tilt) > 0.3) this.kickDrag(P);
    }
    /* hand reordering: the other cards slide apart to show exactly where the card will go */
    startReorder(rec, pd) {
      const gOf = {}, counts = [];
      let i = 0;
      (pd.groups || [{ n: pd.cards.length }]).forEach((g, gi) => { counts.push(g.n); for (let k = 0; k < g.n && i < pd.cards.length; k++, i++) gOf[pd.cards[i].u] = gi; });
      const others = pd.cards.filter((c) => c.u !== rec.u).map((c) => this.cards.get(c.u)).filter(Boolean);
      // where the others would sit with the dragged card lifted out: a steady reference for "between which cards am I?"
      const gi = gOf[rec.u];
      const groups = pd.groups ? pd.groups.map((g, k) => Object.assign({}, g, { n: g.n - (k === gi ? 1 : 0) })).filter((g) => g.n > 0) : null;
      const ref = this.place(Object.assign({}, pd, { cards: pd.cards.filter((c) => c.u !== rec.u), groups }));
      const refX = {};
      ref.forEach((q) => (refX[q.c.u] = q.x));
      const r = this.pileRects.get(pd.id);
      return { mode: 'reorder', recs: [rec], pd, gOf, others, refX, top: r ? r.r.y0 : this.H * 0.75, key: null };
    }
    moveReorder(P, lx, ly) {
      const D = P.drag;
      const overTable = ly < D.top - this.ch * 0.15;
      if (overTable) {
        // lifted off the hand: close the gap and show where it will land
        if (D.key !== 'table') { D.key = 'table'; this.previewPile(D, D.pd.cards.filter((c) => c.u !== P.rec.u), null); D.slot = null; }
        this.liftWave(D, null);
        // aim with the card you can see (it floats above the finger), not with the finger
        const c = P.rec.cur || { x: lx, y: ly };
        const to = this.pileAt(c.x, c.y, D.pd.id, true) || this.pileAt(lx, ly, D.pd.id, true) || (this.h.dropHint && this.h.dropHint(P.rec.u));
        this.markDrop(to);
        D.over = to || 'table';
        return;
      }
      this.markDrop(null);
      D.over = null;
      const list = D.others.slice().sort((a, b) => D.refX[a.u] - D.refX[b.u]);
      let idx = list.filter((r) => D.refX[r.u] < lx).length;
      const left = list[idx - 1], right = list[idx];
      let joinRight = false;
      if (left && right && D.gOf[left.u] !== D.gOf[right.u]) joinRight = lx - D.refX[left.u] > D.refX[right.u] - lx;
      const key = idx + ':' + joinRight;
      if (key !== D.key) {
        D.key = key; D.idx = idx; D.joinRight = joinRight;
        const pv = this.h.reorderPreview && this.h.reorderPreview(P.rec.u, idx, joinRight, D.pd.id);
        if (pv) this.previewPile(D, pv.cards, pv, P.rec.u);
      }
      this.liftWave(D, lx);
    }
    /* the hand breathes under your finger: cards near the landing spot rise, its two neighbours rise most */
    liftWave(D, lx) {
      const ch = this.ch * (D.pd.scale || 1);
      const at = D.slot ? D.slot.x : lx;
      const order = D.others.slice().sort((a, b) => a.pos.x - b.pos.x);
      const li = at == null ? -2 : order.filter((r) => r.pos.x < at).length; // gap sits between li-1 and li
      const sig = this.cw * (D.pd.scale || 1) * 0.75;
      order.forEach((r, i) => {
        let lift = 0;
        if (at != null) {
          const d = Math.abs(r.pos.x - at);
          lift = ch * 0.13 * Math.exp(-(d * d) / (2 * sig * sig));
          if (i === li - 1 || i === li) lift = Math.max(lift, ch * 0.2);
        }
        const v = lift > 0.5 ? `0 ${(-lift).toFixed(1)}px` : '';
        if (r.ci.style.translate !== v) {
          r.ci.style.transition = 'transform .5s cubic-bezier(.3,.7,.2,1), translate .16s cubic-bezier(.2,.8,.2,1)';
          r.ci.style.translate = v;
        }
      });
    }
    settleWave(D) { if (D && D.others) D.others.forEach((r) => { r.ci.style.translate = ''; setTimeout(() => (r.ci.style.transition = ''), 200); }); }
    previewPile(D, cards, pile, dragU) {
      const p = pile || Object.assign({}, D.pd, { cards, groups: null });
      const pl = this.place(p);
      for (const q of pl) {
        if (q.c.u === dragU) { D.slot = q; continue; }
        const rec = this.cards.get(q.c.u);
        if (!rec || rec.el.classList.contains('dragging')) continue;
        if (rec.anim) { rec.anim.cancel(); rec.anim = null; }
        rec.el.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)';
        rec.pos = { x: q.x, y: q.y, r: q.r, s: q.s, z: q.z };
        rec.el.style.transform = this.T(rec.pos);
        rec.el.style.zIndex = q.z;
      }
      // group labels follow the cards, with the new verdicts
      const start = D.pd._grpStart || 0, old = (D.pd._grp || []).length;
      const g = p._grp || [];
      const list = [];
      for (let i = 0; i < Math.max(old, g.length); i++) {
        let el = this.grp[start + i];
        if (!el && g[i] && pile && start + i === this.grp.length) { el = $('div', 'grplabel', this.labelsL); this.grp.push(el); }
        if (!el) continue;
        if (!g[i] || !pile) { el.textContent = ''; continue; }
        el.textContent = g[i].meta.text || '';
        el.className = 'grplabel ' + (g[i].meta.cls || '');
        el.style.top = g[i].top - 6 + 'px';
        list.push({ el, cx: g[i].cx });
      }
      this.spreadLabels(list);
    }
    endReorder(P, lx, ly) {
      const D = P.drag;
      D.others.forEach((r) => (r.el.style.transition = ''));
      this.settleWave(D);
      if (D.over) {
        if (this.h.dropCard && this.h.dropCard(P.rec.u, D.over)) return true;
        return false;
      }
      if (D.idx == null) return false;
      return this.h.reorder(P.rec.u, D.idx, D.joinRight);
    }
    markDrop(id) {
      if (this._dropId === id) return;
      this._dropId = id;
      for (const [sid, el] of this.slots) el.classList.toggle('droptarget', sid === id);
      for (const [, rec] of this.cards) rec.el.classList.toggle('droptop', !!id && rec.pile === id && rec.idx === (rec.pdef ? rec.pdef.cards.length - 1 : -1));
    }
    pileAt(x, y, exclude, dropOnly) {
      let best = null, bd = 1e9;
      for (const [id, { r, p }] of this.pileRects) {
        if (id === exclude || !(dropOnly ? p.drop : p.drag || p.slot)) continue;
        const pad = this.cw * (dropOnly ? 0.45 : 0.25);
        if (x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad) {
          const d = Math.hypot((r.x0 + r.x1) / 2 - x, Math.min(Math.abs(r.y0 - y), Math.abs(r.y1 - y)));
          if (d < bd) { bd = d; best = id; }
        }
      }
      return best;
    }

    /* -------- effects -------- */
    fx(cls, x, y, html) { const e = $('div', 'fx ' + cls, this.fxL); e.style.left = x + 'px'; e.style.top = y + 'px'; if (html) e.innerHTML = html; return e; }
    emoji(pos, emo) { const p = this.pt(pos.x, pos.y); const e = this.fx('emo', p.x, p.y, emo); setTimeout(() => e.remove(), 1900); }
    throwItem(fromN, toN, emo, color) {
      const a = this.pt(fromN.x, fromN.y), b = this.pt(toN.x, toN.y);
      const e = this.fx('throw', 0, 0, emo);
      const midY = Math.min(a.y, b.y) - 90;
      const anim = e.animate([
        { transform: `translate(${a.x}px,${a.y}px) rotate(0deg) scale(.7)` },
        { transform: `translate(${(a.x + b.x) / 2}px,${midY}px) rotate(380deg) scale(1.25)`, offset: 0.5 },
        { transform: `translate(${b.x}px,${b.y}px) rotate(720deg) scale(1)` },
      ], { duration: 820, easing: 'cubic-bezier(.35,.1,.4,1)', fill: 'forwards' });
      anim.onfinish = () => {
        e.remove();
        const s = this.fx('splat', b.x, b.y);
        s.style.background = `radial-gradient(circle, ${color || 'rgba(255,90,70,.85)'} 0 30%, transparent 62%)`;
        setTimeout(() => s.remove(), 950);
        const land = this.fx('emo', b.x, b.y, emo);
        land.style.animationDuration = '1.2s';
        setTimeout(() => land.remove(), 1250);
        for (let i = 0; i < 10; i++) {
          const sp = this.fx('spark', b.x, b.y);
          sp.style.background = color || '#ff6a55';
          const ang = Math.random() * Math.PI * 2, d = 30 + Math.random() * 40;
          sp.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(ang) * d}px,${Math.sin(ang) * d}px) scale(.2)`, opacity: 0 }], { duration: 600, easing: 'ease-out', fill: 'forwards' }).onfinish = () => sp.remove();
        }
      };
    }
    flyChips(fromN, toN, n) {
      const a = this.pt(fromN.x, fromN.y), b = this.pt(toN.x, toN.y);
      const lift = Math.min(70, Math.hypot(b.x - a.x, b.y - a.y) * 0.25);
      for (let i = 0; i < (n || 6); i++) {
        const c = this.fx('flychip', 0, 0);
        c.style.setProperty('--cc', CHIPC[(i * 3 + 1) % CHIPC.length]);
        const jx = (Math.random() - 0.5) * 24, jy = (Math.random() - 0.5) * 16;
        const mx = (a.x + b.x) / 2 + jx, my = (a.y + b.y) / 2 - lift + jy;
        c.animate([
          { transform: `translate(${a.x + jx}px,${a.y + jy}px) rotateX(0deg) scale(1)`, opacity: 1 },
          { transform: `translate(${mx}px,${my}px) rotateX(200deg) scale(1.15)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${b.x + (Math.random() - 0.5) * 10}px,${b.y - i * 2}px) rotateX(360deg) scale(1)`, opacity: 0.95 },
        ], { duration: 640 + i * 35, delay: i * 55, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'forwards' }).onfinish = () => c.remove();
      }
    }
    /* the dealer riffles the deck before dealing */
    riffle(posN) {
      if (document.body.classList.contains('lowfx')) return;
      const p = this.pt(posN.x, posN.y);
      const w = this.cw * 0.62;
      const box = this.fx('riffle', p.x, p.y);
      box.style.setProperty('--rw', w + 'px');
      let h = '';
      for (let i = 0; i < 8; i++) h += `<i class="${i % 2 ? 'r' : 'l'}" style="--i:${i}"><span class="card"><span class="ci"><span class="cb"></span></span></span></i>`;
      box.innerHTML = h;
      setTimeout(() => box.remove(), 900);
    }
    confetti(posN) {
      const p = posN ? this.pt(posN.x, posN.y) : { x: this.W / 2, y: this.H * 0.4 };
      const cols = ['#e8cd8c', '#f6efe0', '#c9a45c', '#ff7b86', '#7fe0a7'];
      const N = document.body.classList.contains('lowfx') ? 16 : 46;
      for (let i = 0; i < N; i++) {
        const e = this.fx('confetti', p.x, p.y);
        e.style.background = cols[i % cols.length];
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 120 + Math.random() * 180;
        const dx = Math.cos(ang) * v, dy = Math.sin(ang) * v;
        e.animate([
          { transform: 'translate(0,0) rotate(0)', opacity: 1 },
          { transform: `translate(${dx}px,${dy}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${dx * 1.3}px,${dy + 260}px) rotate(${Math.random() * 900}deg)`, opacity: 0 },
        ], { duration: 1600 + Math.random() * 600, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' }).onfinish = () => e.remove();
      }
    }
  }
  CR.TableView = TableView;
})();
