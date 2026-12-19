/* Darbar — app shell: screens, lobby, game screen, chat & reactions */
(function () {
  const CR = window.CR;
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const I = {
    menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V4h12"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    trophy: '<svg viewBox="0 0 24 24"><path d="M7 3h10v5a5 5 0 0 1-10 0zM5 4H2v2a4 4 0 0 0 5 4M19 4h3v2a4 4 0 0 1-5 4M10 14h4v3h3v4H7v-4h3z"/></svg>',
    tv: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
  };
  const ICON = (k, sz) => I[k].replace('<svg', `<svg style="width:${sz || 18}px;height:${sz || 18}px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round"`);
  /* keep the screen awake while a table is open (host phones must not sleep) */
  const Wake = {
    lock: null, want: false,
    async on() { this.want = true; try { if ('wakeLock' in navigator && !this.lock && !document.hidden) { this.lock = await navigator.wakeLock.request('screen'); this.lock.addEventListener('release', () => { this.lock = null; }); } } catch (e) {} },
    off() { this.want = false; if (this.lock) { try { this.lock.release(); } catch (e) {} this.lock = null; } },
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Wake.want) Wake.on(); });
  CR.Wake = Wake;
  const suitSvg = (s, cls) => `<svg class="${cls || ''}" viewBox="0 0 100 100" style="fill:${CR.isRed(s) ? '#c0303e' : '#18181b'}"><use href="#s-${s}"/></svg>`;
  const EMOJI = ['😂', '😮', '😍', '😎', '😡', '😭', '👏', '🔥', '🙏', '😴', '🤯', '🎉'];
  const PHRASES = ['Nice move!', 'Well played', 'Hurry up!', 'Not again…', 'Lucky!', 'Oops', 'Shabash!', 'Chalo, jaldi!', 'Kya baat hai!', 'Good game', 'I’m coming for you', 'Bas kar yaar 😅'];
  const THROWS = [['🍅', '#e0443a'], ['🥚', '#f4d35e'], ['🌹', '#e0457b'], ['💐', '#f29ec8'], ['💋', '#ff4f7b'], ['🧊', '#9fd8ff']];
  const AV_EMO = ['', '🦁', '🐯', '🦊', '🐼', '🦉', '🐬', '🌸', '⭐', '👑', '🎩', '☕'];

  const App = {
    init() {
      window.addEventListener('popstate', () => this.onBack());
      CR.installSprite();
      CR.applyTheme();
      document.addEventListener('pointerdown', () => CR.unlockAudio(), { once: true });
      this.root = document.getElementById('app');
      const m = location.hash.match(/join=([A-Za-z0-9]{4,6})/);
      this.home();
      const resume = !m && CR.Host.saved();
      if (!CR.profile.name) this.profileSheet(() => { if (m) this.joinSheet(m[1].toUpperCase()); });
      else if (m) this.joinSheet(m[1].toUpperCase());
      else if (resume) this.resumeSheet(resume);
      window.addEventListener('beforeunload', () => { if (this.client && !this.client.isHost) this.client.send({ t: 'leave' }); });
      document.addEventListener('visibilitychange', () => { if (!document.hidden && this.client && this.client.dropped) this.reconnect(); });
    },
    show(el) { if (this.screen) this.screen.remove(); this.screen = el; this.root.appendChild(el); this.atHome = false; this.navPush(); },
    resumeSheet(r) {
      const g = CR.games[r.gameId];
      const s = this.sheet(`<h2>Bring your room back?</h2><p class="lead">Your ${esc(g.full)} room <b style="color:var(--gold-l)">${esc(r.code)}</b> was still open. Resume it and everyone reconnects on their own.</p>
        <div class="row2"><button class="btn ghost" data-no>Discard</button><button class="btn gold" data-yes>Resume room</button></div>`, { center: true });
      s.querySelector('[data-no]').onclick = () => { try { localStorage.removeItem('darbar.room'); } catch (e) {} s.close(); };
      s.querySelector('[data-yes]').onclick = async () => {
        s.close();
        this.teardown();
        const wait = this.sheet('<div style="text-align:center;padding:20px"><div class="spinner"></div>Reopening room ' + esc(r.code) + '…</div>', { center: true, modal: true });
        const host = (this.host = CR.Host.fromSnapshot(r));
        try { await host.open(r.code); } catch (e) { wait.close(); this.host = null; return this.toast('Could not reopen the room. Start a new one.', 'bad'); }
        wait.close();
        this.client = new Client(this);
        this.client.local(host);
        this.client.hello();
        // ask everyone who was seated to say hello again (they reconnect on their own as well)
        host.players.forEach((p) => { if (!p.bot && p.pid !== host.me && host.net) host.net.send(p.pid, { t: 'rehello' }); });
        if (host.started) host.pump();
        else host.pushLobby();
      };
    },
    toast(text, kind) {
      const t = h(`<div class="toast gtoast ${kind || ''}">${esc(text)}</div>`);
      document.body.appendChild(t);
      setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2600);
    },
    sheet(html, opts) {
      opts = opts || {};
      const back = !opts.center && !opts.modal ? '<button class="sheetback" data-sheetback aria-label="Back">‹ Back</button>' : '';
      const s = h(`<div class="scrim${opts.center ? ' center' : ''}"><div class="sheet">${opts.center ? '' : '<div class="grab"></div>'}${back}${html}</div></div>`);
      s.addEventListener('click', (e) => { if (e.target === s && !opts.modal) close(); });
      const close = () => { s.remove(); opts.onClose && opts.onClose(); this.navSettle(); };
      s.close = close;
      s.modal = !!opts.modal;
      const bb = s.querySelector('[data-sheetback]');
      if (bb) bb.onclick = close;
      document.body.appendChild(s);
      this.navPush();
      return s;
    },
    /* the phone's Back button: close the open sheet, leave a table (after asking), or return home.
       Only on the home screen with nothing open does Back leave Darbar. */
    navIdle() { return this.atHome && !document.querySelector('.scrim'); },
    navPush() { if (!(history.state && history.state.darbar)) { try { history.pushState({ darbar: 1 }, ''); } catch (e) {} } },
    navSettle() { if (this.navIdle() && history.state && history.state.darbar) { this._ignorePop = true; history.back(); } },
    onBack() {
      if (this._ignorePop) { this._ignorePop = false; return; }
      const scrims = [...document.querySelectorAll('.scrim')];
      const top = scrims[scrims.length - 1];
      if (top) { if (!top.modal) (top.close || (() => top.remove()))(); }
      else if (this.gs && this.screen === this.gs.el) this.confirm('Leave this table?', () => this.gs.leave(), 'Leave');
      else if (!this.atHome) { const b = this.screen && this.screen.querySelector('[data-back]'); if (b) b.click(); else this.home(); }
      if (!this.navIdle()) this.navPush();
    },
    confirm(text, yes, label) {
      const s = this.sheet(`<h2 style="font-size:20px">${esc(text)}</h2><div class="row2" style="margin-top:16px"><button class="btn ghost" data-no>Cancel</button><button class="btn gold" data-yes>${esc(label || 'Confirm')}</button></div>`, { center: true });
      s.querySelector('[data-no]').onclick = () => s.close();
      s.querySelector('[data-yes]').onclick = () => { s.close(); yes(); };
    },

    /* ---------------- home ---------------- */
    home(msg) {
      this.teardown();
      const P = CR.profile;
      const tiles = CR.gameList.map((id) => {
        const g = CR.games[id];
        const art = g.art.map((a, i, arr) => {
          const ang = (i - (arr.length - 1) / 2) * 13;
          return CR.miniCard(a).replace('class="card mini"', `class="card" style="transform:translateX(-50%) rotate(${ang}deg)"`);
        }).join('');
        return `<button class="tile" data-g="${id}"><span class="pc">${g.min === g.max ? g.min : g.min + '–' + g.max} ${g.solo ? 'player' : 'players'}</span>${g.solo ? '<span class="solo">Solo</span>' : ''}<div class="art">${art}</div><div class="txt"><b>${esc(g.name)}</b><i>${esc(g.tag)}</i></div></button>`;
      }).join('');
      const fan = ['1S', '13H', '12D', '11C'].map((a, i) => CR.miniCard(a).replace('class="card mini"', `class="card" style="transform:translate(-50%,-50%) rotate(${(i - 1.5) * 14}deg)"`)).join('');
      const st = CR.store.stats;
      const played = Object.values(st).reduce((t, x) => t + x.played, 0), won = Object.values(st).reduce((t, x) => t + x.won, 0);
      const fav = Object.keys(st).sort((a, b) => st[b].played - st[a].played)[0];
      const el = h(`<div class="screen"><div class="wrap">
        <div class="brand">
          <div class="logo"><h1>DARBAR</h1><span>The royal card room <span class="suits4">${['S', 'H', 'D', 'C'].map((s) => `<svg class="${CR.isRed(s) ? 'r' : ''}" viewBox="0 0 100 100"><use href="#s-${s}"/></svg>`).join('')}</span></span></div>
          <button class="me-pill" data-profile>${CR.avatarHTML(P)}<div><b>${esc(P.name || 'Set your name')}</b><i>Profile</i></div></button>
        </div>
        <div class="hero"><div class="fan">${fan}</div>
          <h2>Pull up a chair.</h2>
          <p>Open a room for the family with a five-letter code, or play the bots whenever the table is empty.</p>
          <div class="row"><button class="btn gold" data-join>Join a room</button><button class="btn dark" data-tv>${ICON('tv')} Play on TV</button><button class="btn dark" data-settings>${ICON('gear')} Table &amp; cards</button></div>
        </div>
        <div class="sec"><h3>Choose a game</h3><span>${CR.gameList.length} tables</span></div>
        <div class="games">${tiles}</div>
        ${this.familyHTML()}
        ${played ? `<div class="sec" style="margin-top:28px"><h3>Your record</h3><span>on this device</span></div><div class="stats"><div class="stat"><b>${played}</b><i>Played</i></div><div class="stat"><b>${won}</b><i>Won</i></div><div class="stat"><b>${fav ? esc(CR.games[fav] ? CR.games[fav].name : fav) : '—'}</b><i>Favourite</i></div></div><div class="famfoot"><button class="linkbtn" data-record-reset>Clear record</button></div>` : ''}
        <div class="foot">DARBAR · made for family nights</div>
      </div></div>`);
      el.querySelectorAll('.tile').forEach((b) => (b.onclick = () => this.setupSheet(b.dataset.g)));
      el.querySelector('[data-join]').onclick = () => this.joinSheet();
      el.querySelector('[data-tv]').onclick = () => this.tvPicker();
      const fr = el.querySelector('[data-family-reset]');
      if (fr) fr.onclick = () => this.confirm('Clear the family scoreboard on this device?', () => { CR.store.family = { players: {}, nights: [] }; CR.save(); this.home(); }, 'Clear');
      const rr = el.querySelector('[data-record-reset]');
      if (rr) rr.onclick = () => this.confirm('Clear your record (games played, won and your favourite) on this device?', () => { CR.store.stats = {}; CR.store.history = []; CR.save(); this.home('Record cleared'); }, 'Clear');
      el.querySelector('[data-settings]').onclick = () => this.settingsSheet();
      el.querySelector('[data-profile]').onclick = () => this.profileSheet(() => this.home());
      this.show(el);
      this.atHome = true;
      this.navSettle();
      if (msg) this.toast(msg);
    },
    familyHTML() {
      const F = CR.store.family || { players: {}, nights: [] };
      const rows = Object.entries(F.players).sort((a, b) => b[1].won - a[1].won || b[1].won / b[1].played - a[1].won / a[1].played).slice(0, 8);
      if (!rows.length) return '';
      const today = new Date().toISOString().slice(0, 10);
      const night = F.nights.find((n) => n.d === today);
      const tonight = {};
      if (night) night.games.forEach((g) => g.w.forEach((n) => (tonight[n] = (tonight[n] || 0) + 1)));
      return `<div class="sec" style="margin-top:28px"><h3>Family scoreboard</h3><span>${F.nights.length} game night${F.nights.length === 1 ? '' : 's'}</span></div>
        <div class="family">${rows.map(([n, r], i) => `<div class="frow${i === 0 && r.won ? ' lead1' : ''}"><span class="rk">${i === 0 && r.won ? '👑' : i + 1}</span><b>${esc(n)}</b><i>${r.won} win${r.won === 1 ? '' : 's'} · ${r.played} played · ${Math.round((100 * r.won) / Math.max(1, r.played))}%</i>${tonight[n] ? `<em>+${tonight[n]} tonight</em>` : ''}</div>`).join('')}
        <button class="linkbtn" data-family-reset>Clear scoreboard</button></div>`;
    },
    tvPicker() {
      const list = CR.gameList.filter((id) => !CR.games[id].solo);
      const s = this.sheet(`<h2>Play on the TV</h2><p class="lead">Open Darbar on the TV (or a laptop plugged into it) and pick a game here. The TV shows the table; everyone joins on their phone by scanning the code, and plays from their own hand.</p>
        <div class="tvgames">${list.map((id) => `<button data-g="${id}"><b>${esc(CR.games[id].name)}</b><i>${CR.games[id].min === CR.games[id].max ? CR.games[id].min : CR.games[id].min + '–' + CR.games[id].max} players</i></button>`).join('')}</div>`);
      s.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { s.close(); this.setupSheet(b.dataset.g, 'tv'); }));
    },
    teardown() {
      CR.Wake.off();
      if (this.gs) { this.gs.destroy(); this.gs = null; }
      if (this.host) { this.host.close(); this.host = null; }
      if (this.client) { this.client.close(); this.client = null; }
      document.querySelectorAll('.scrim,.drawer,.reconnect').forEach((e) => e.remove());
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    },

    /* ---------------- setup ---------------- */
    optFields(g, opts, onChange, filterWhen) {
      return (g.options || []).filter((o) => !o.when || Object.keys(o.when).every((k) => String(opts[k]) === String(o.when[k]))).map((o) =>
        `<div class="field"><label>${esc(o.l)}</label><div class="seg" data-opt="${o.k}">${o.c.map(([v, l]) => `<button data-v="${esc(v)}" class="${String(opts[o.k]) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>`).join('');
    },
    setupSheet(id, forceMode) {
      const g = CR.games[id];
      const saved = CR.store.lastOpts[id] || {};
      const opts = {};
      (g.options || []).forEach((o) => (opts[o.k] = saved[o.k] != null ? saved[o.k] : o.d));
      let mode = g.solo ? 'solo' : forceMode || saved._mode || 'solo';
      let count = clamp(saved._n || g.def, g.min, g.max);
      let level = saved._lvl || 'medium';
      opts.timer = saved.timer != null ? saved.timer : 30;
      const s = this.sheet('<div data-body></div>');
      const body = s.querySelector('[data-body]');
      const render = () => {
        body.innerHTML = `<h2>${esc(g.full)}</h2><p class="lead">${esc(g.tag)}</p>
          ${g.solo ? '' : `<div class="field"><label>How to play</label><div class="seg" data-mode><button data-v="solo" class="${mode === 'solo' ? 'on' : ''}">With bots</button><button data-v="online" class="${mode === 'online' ? 'on' : ''}">Online room</button><button data-v="tv" class="${mode === 'tv' ? 'on' : ''}">TV + phones</button></div>${mode === 'tv' ? '<p class="hintline">This screen becomes the table. Family members scan the code with their phones to take a seat; empty seats can be bots.</p>' : ''}</div>`}
          ${mode === 'solo' && g.min !== g.max ? `<div class="field"><label>Players at the table</label><div class="stepper"><button data-dec>−</button><b>${count}</b><button data-inc>+</button><i>you + ${count - 1} bot${count - 1 === 1 ? '' : 's'}</i></div></div>` : ''}
          ${mode === 'solo' && !g.solo ? `<div class="field"><label>Bot skill</label><div class="seg" data-lvl>${['easy', 'medium', 'hard'].map((l) => `<button data-v="${l}" class="${level === l ? 'on' : ''}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div></div>` : ''}
          ${this.optFields(g, opts)}
          ${mode === 'online' || mode === 'tv' ? `<div class="field"><label>Turn timer</label><div class="seg" data-opt="timer">${[[0, 'Off'], [15, '15s'], [30, '30s'], [60, '60s']].map(([v, l]) => `<button data-v="${v}" class="${+opts.timer === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>` : ''}
          <button class="learn" data-tour><span>?</span><div><b>New to ${esc(g.name)}?</b><i>Take the one-minute tour${g.solo ? '' : ' · then use Coach while you play'}</i></div></button>
          <div class="stickgo"><button class="btn gold block" data-go style="height:50px;font-size:15px">${mode === 'online' ? 'Create room' : mode === 'tv' ? 'Open the TV table' : g.solo ? 'Deal' : 'Deal the cards'}</button></div>`;
        body.querySelector('[data-tour]').onclick = () => this.tour(id);
        body.querySelectorAll('[data-opt] button').forEach((b) => (b.onclick = () => { const k = b.parentNode.dataset.opt; const raw = b.dataset.v; opts[k] = isNaN(+raw) ? raw : +raw; render(); }));
        const md = body.querySelector('[data-mode]');
        if (md) md.querySelectorAll('button').forEach((b) => (b.onclick = () => { mode = b.dataset.v; render(); }));
        const lv = body.querySelector('[data-lvl]');
        if (lv) lv.querySelectorAll('button').forEach((b) => (b.onclick = () => { level = b.dataset.v; render(); }));
        const dec = body.querySelector('[data-dec]'), inc = body.querySelector('[data-inc]');
        if (dec) { dec.onclick = () => { count = Math.max(g.min, count - 1); render(); }; inc.onclick = () => { count = Math.min(g.max, count + 1); render(); }; }
        body.querySelector('[data-go]').onclick = async () => {
          CR.store.lastOpts[id] = Object.assign({}, opts, { _mode: mode, _n: count, _lvl: level });
          CR.save();
          s.close();
          if (mode === 'online') this.createRoom(id, opts);
          else if (mode === 'tv') this.createRoom(id, opts, true);
          else this.startSolo(id, opts, count, level);
        };
      };
      render();
    },
    startSolo(id, opts, count, level) {
      this.teardown();
      const host = (this.host = new CR.Host(id, Object.assign({}, opts, { timer: 0 }), 'solo'));
      const g = CR.games[id];
      for (let i = 1; i < (g.solo ? 1 : count); i++) host.addBot(level);
      this.client = new Client(this);
      this.client.local(host);
      this.client.hello();
      host.start();
    },
    /* step-by-step "how to play": the rules as short cards */
    tour(id) {
      const g = CR.games[id];
      const steps = g.tutorial || CR.splitRules(g.rules);
      let i = 0;
      const s = this.sheet('<div data-b></div>', { center: true });
      const b = s.querySelector('[data-b]');
      const render = () => {
        const st = steps[i];
        b.innerHTML = `<div class="tour"><div class="tstep">Step ${i + 1} of ${steps.length}</div><h2>${esc(st.t)}</h2><p>${esc(st.d)}</p>
          <div class="dots">${steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
          <div class="row2"><button class="btn ghost" data-prev ${i ? '' : 'disabled'}>Back</button><button class="btn gold" data-next>${i === steps.length - 1 ? (g.solo ? 'Got it' : 'Got it · Coach is in the game') : 'Next'}</button></div></div>`;
        b.querySelector('[data-prev]').onclick = () => { i--; render(); };
        b.querySelector('[data-next]').onclick = () => { if (i === steps.length - 1) { CR.store.toured = Object.assign(CR.store.toured || {}, { [id]: 1 }); CR.save(); s.close(); } else { i++; render(); } };
      };
      render();
    },
    async createRoom(id, opts, display) {
      if (!window.Peer && !window.supabase && !/net=local/.test(location.search)) return this.toast('Online play needs an internet connection', 'bad');
      this.teardown();
      const wait = this.sheet('<div style="text-align:center;padding:20px"><div class="spinner"></div>Opening your room…</div>', { center: true, modal: true });
      const host = (this.host = new CR.Host(id, opts, 'online', display));
      try { await host.open(); } catch (e) { wait.close(); this.host = null; return this.toast('Could not open a room: ' + (e.message || e.type || 'network error'), 'bad'); }
      wait.close();
      this.client = new Client(this);
      this.client.local(host);
      this.client.hello();
    },
    joinSheet(code) {
      const s = this.sheet(`<h2>Join a room</h2><p class="lead">Enter the five-letter code from the host.</p>
        <div class="field"><input class="input code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code || '')}" placeholder="•••••"></div>
        <button class="btn gold block" data-go style="height:50px">Join table</button>`);
      const inp = s.querySelector('input');
      setTimeout(() => inp.focus(), 300);
      const go = async () => {
        const c = inp.value.trim().toUpperCase();
        if (c.length < 5) return this.toast('Codes are five characters');
        s.close();
        this.teardown();
        const wait = this.sheet('<div style="text-align:center;padding:20px"><div class="spinner"></div>Connecting to ' + esc(c) + '…</div>', { center: true, modal: true });
        const cl = new Client(this);
        try { await cl.remote(c); } catch (e) { wait.close(); return this.home(e.message || 'Could not join'); }
        wait.close();
        this.client = cl;
        cl.hello();
      };
      s.querySelector('[data-go]').onclick = go;
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    },
    async reconnect() {
      const cl = this.client;
      if (!cl || cl.isHost || cl.reconnecting) return;
      cl.reconnecting = true;
      const ov = h('<div class="reconnect"><div><div class="spinner"></div>Reconnecting…</div></div>');
      document.body.appendChild(ov);
      const until = Date.now() + 150000;
      for (let i = 0; Date.now() < until; i++) {
        ov.querySelector('div').lastChild.textContent = i < 3 ? 'Reconnecting…' : 'Waiting for the host to come back…';
        try { await cl.remote(cl.code); cl.dropped = false; cl.reconnecting = false; ov.remove(); cl.hello(); return; } catch (e) { await new Promise((r) => setTimeout(r, Math.min(8000, 1500 + i * 1200))); }
      }
      ov.remove();
      cl.reconnecting = false;
      this.home('Lost connection to the room');
    },

    /* ---------------- messages ---------------- */
    onMsg(m) {
      switch (m.t) {
        case 'welcome': this.client.isHostRole = m.host; this.client.code = m.code || this.client.code; break;
        case 'lobby':
          this.lobbyData = m;
          if (!m.started) { if (this.gs) { this.gs.destroy(); this.gs = null; } this.lobby(m); }
          break;
        case 'state':
          if (!this.gs) { this.gs = new GameScreen(this); this.show(this.gs.el); }
          this.gs.update(m);
          break;
        case 'chat': if (this.gs) this.gs.onChat(m); else this.chatBuffer = (this.chatBuffer || []).concat([m]); break;
        case 'react': if (this.gs) this.gs.onReact(m); break;
        case 'sys': if (this.gs) this.gs.toast(m.text); else this.toast(m.text); if (this.gs) this.gs.onChat({ sys: true, text: m.text }); break;
        case 'err': if (this.gs) { this.gs.toast(m.text, 'bad'); CR.sfx('error'); this.gs.draw(); } else this.toast(m.text, 'bad'); break;
        case 'kick': this.home('The host removed you from the room'); break;
        case 'rehello': if (this.client) this.client.hello(); break;
      }
    },

    /* ---------------- lobby ---------------- */
    lobby(m) {
      const g = CR.games[m.game];
      const me = CR.profile.id;
      // on a TV table the TV runs the room, and the first family member to join can drive it from their phone
      const isHost = (this.client && this.client.isHost) || (m.display && m.captain === me);
      if (m.display && this.client && this.client.isHost) return this.tvLobby(m);
      CR.Wake.on();
      const url = location.origin + location.pathname + location.search + '#join=' + m.code;
      const optsTxt = (g.options || []).filter((o) => !o.when || Object.keys(o.when).every((k) => String(m.opts[k]) === String(o.when[k]))).map((o, i) => { const c = o.c.find(([v]) => String(v) === String(m.opts[o.k])); return c ? (i === 0 ? c[1] : o.l + ' ' + c[1]) : ''; }).filter(Boolean);
      if (+m.opts.timer) optsTxt.push(m.opts.timer + 's timer');
      const rows = m.players.map((p, i) => `<div class="prow">${CR.avatarHTML(p)}<div class="who"><b>${esc(p.name)}${p.pid === me ? ' · you' : ''}</b><i>${m.display ? (p.pid === m.captain ? 'Captain' : p.bot ? 'Bot' : 'Ready') : i === 0 ? 'Host' : p.bot ? 'Bot' : p.connected ? 'Ready' : 'Offline'}</i></div>
        ${p.bot && isHost ? `<div class="lvl" data-pid="${p.pid}">${['easy', 'medium', 'hard'].map((l) => `<button data-l="${l}" class="${p.level === l ? 'on' : ''}">${l[0].toUpperCase() + l.slice(1, 3)}</button>`).join('')}</div>` : ''}
        ${isHost && (i > 0 || m.display) && p.pid !== me ? `<button class="x" data-rm="${p.pid}">×</button>` : ''}</div>`).join('');
      const empty = Math.max(0, g.max - m.players.length);
      const el = h(`<div class="screen"><div class="wrap" style="max-width:560px">
        <div class="brand"><button class="iconbtn" data-back>${I.back}</button><div class="logo" style="align-items:center;flex:1"><h1 style="font-size:28px">${esc(g.full)}</h1></div><div style="width:40px"></div></div>
        ${m.display ? '<div class="tvnote">' + ICON('tv', 16) + ' The table is on the TV · your cards stay on this phone</div>' : ''}
        <div class="codebox"><i>Room code</i><div class="code">${esc(m.code)}</div>
          <div class="row"><button class="btn gold small" data-share>${I.share.replace('<svg', '<svg style="width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2"')} Invite family</button><button class="btn ghost small" data-copy>Copy link</button></div></div>
        <div class="optpills">${optsTxt.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
        <div class="sec"><h3>At the table</h3><span>${m.players.length}/${g.max}</span></div>
        <div class="players">${rows}${empty && !isHost ? '<div class="prow empty">Waiting for the host to start…</div>' : ''}</div>
        ${isHost ? `${empty ? `<div class="row2" style="margin-bottom:12px"><button class="btn ghost" data-addbot>+ Add a bot</button></div>` : ''}
          <button class="btn gold block" data-start style="height:52px;font-size:15px">${m.players.length < g.min ? 'Start · bots fill ' + (g.min - m.players.length) + ' seat' + (g.min - m.players.length > 1 ? 's' : '') : 'Start the game'}</button>` : ''}
        <div class="netnote">${esc(m.net)} · share the code, or send the invite link on WhatsApp</div>
      </div></div>`);
      el.querySelector('[data-back]').onclick = () => this.confirm(isHost ? 'Close this room?' : 'Leave this room?', () => { if (this.client && !this.client.isHost) this.client.send({ t: 'leave' }); this.home(); }, isHost ? 'Close room' : 'Leave');
      const text = `Join my ${g.full} table on Darbar — room code ${m.code}`;
      el.querySelector('[data-share]').onclick = async () => {
        if (navigator.share) { try { await navigator.share({ title: 'Darbar', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
        window.open('https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), '_blank');
      };
      el.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(url); this.toast('Invite link copied'); } catch (e) { this.toast(url); } };
      if (isHost) {
        const ab = el.querySelector('[data-addbot]');
        if (ab) ab.onclick = () => this.client.send({ t: 'addbot', level: 'medium' });
        el.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => this.client.send({ t: 'rm', pid: b.dataset.rm })));
        el.querySelectorAll('.lvl button').forEach((b) => (b.onclick = () => this.client.send({ t: 'botlevel', pid: b.parentNode.dataset.pid, level: b.dataset.l })));
        el.querySelector('[data-start]').onclick = () => this.client.send({ t: 'start' });
      }
      this.show(el);
    },
    /* the TV's own lobby: giant code + QR so phones can join from the sofa */
    tvLobby(m) {
      CR.Wake.on();
      const g = CR.games[m.game];
      const url = location.origin + location.pathname + location.search + '#join=' + m.code;
      const humans = m.players.filter((p) => !p.bot).length;
      const el = h(`<div class="screen tvlobby"><div class="wrap">
        <div class="brand"><button class="iconbtn" data-back>${I.back}</button><div class="logo"><h1>DARBAR</h1><span>${esc(g.full)} · TV table</span></div><div></div></div>
        <div class="tvjoin">
          <div class="qrbox">${CR.qrSVG ? CR.qrSVG(url) : ''}</div>
          <div class="tvinfo"><i>Scan with your phone camera, or open the site and enter</i><div class="code">${esc(m.code)}</div><div class="url">${esc(url.replace(/^https?:\/\//, ''))}</div></div>
        </div>
        <div class="sec"><h3>Around the table</h3><span>${m.players.length}/${g.max} seats</span></div>
        <div class="tvseats">${m.players.map((p) => `<div class="tvseat">${CR.avatarHTML(p)}<b>${esc(p.name)}</b><i>${p.bot ? 'Bot · ' + (p.level || 'medium') : p.pid === m.captain ? 'Captain' : 'Ready'}</i>${p.bot ? `<button class="x" data-rm="${p.pid}">×</button>` : ''}</div>`).join('')}
          ${Array.from({ length: Math.max(0, g.max - m.players.length) }, () => '<div class="tvseat empty"><div class="av" style="--c1:#222;--c2:#111">+</div><b>Open seat</b><i>Scan to join</i></div>').join('')}</div>
        <div class="row2" style="max-width:560px;margin:18px auto 0">${m.players.length < g.max ? '<button class="btn ghost" data-addbot>+ Add a bot</button>' : ''}<button class="btn gold" data-start style="height:52px">${humans ? (m.players.length < g.min ? 'Start · bots fill ' + (g.min - m.players.length) : 'Start the game') : 'Waiting for players…'}</button></div>
        <div class="netnote">The captain (first to join) can also start the game from their phone.</div>
      </div></div>`);
      el.querySelector('[data-back]').onclick = () => this.confirm('Close this TV table?', () => this.home(), 'Close');
      const ab = el.querySelector('[data-addbot]');
      if (ab) ab.onclick = () => this.client.send({ t: 'addbot', level: 'medium' });
      el.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => this.client.send({ t: 'rm', pid: b.dataset.rm })));
      el.querySelector('[data-start]').onclick = () => { if (!m.players.length) return this.toast('Add a bot or have someone join first'); this.client.send({ t: 'start' }); };
      this.show(el);
    },

    /* ---------------- settings & profile ---------------- */
    settingsSheet(onDone) {
      const S = CR.settings;
      const s = this.sheet('<div data-b></div>', { onClose: onDone });
      const b = s.querySelector('[data-b]');
      const render = () => {
        const tables = CR.THEMES.table.map(([k, l]) => `<button class="sw ${S.table === k ? 'on' : ''}" data-k="table" data-v="${k}"><div class="pv table-${k}" style="background:radial-gradient(90% 100% at 50% 40%, var(--felt1), var(--felt2))"></div><span>${l}</span></button>`).join('');
        const faces = CR.THEMES.face.map(([k, l]) => `<button class="sw ${S.face === k ? 'on' : ''}" data-k="face" data-v="${k}"><div class="pv face-${k}" style="background:#1a1c1a">${CR.miniCard('1S').replace('card mini', 'card')}</div><span>${l}</span></button>`).join('');
        const backs = CR.THEMES.back.map(([k, l]) => `<button class="sw ${S.back === k ? 'on' : ''}" data-k="back" data-v="${k}"><div class="pv back-${k}" style="background:#1a1c1a"><div class="card"><div class="ci"><div class="cb"></div></div></div></div><span>${l}</span></button>`).join('');
        b.innerHTML = `<h2>Table &amp; cards</h2><p class="lead">Changes apply instantly and only on this device.</p>
          <div class="field"><label>Table</label><div class="swatches">${tables}</div></div>
          <div class="field"><label>Card faces</label><div class="swatches">${faces}</div></div>
          <div class="field"><label>Card backs</label><div class="swatches">${backs}</div></div>
          <div class="field"><label>Graphics</label><div class="seg" data-gfx>${[['auto', 'Auto'], ['high', 'Full 3D'], ['low', 'Battery saver']].map(([v, l]) => `<button data-v="${v}" class="${(S.gfx || 'auto') === v ? 'on' : ''}">${l}</button>`).join('')}</div><p class="hintline">Battery saver turns off textures, the tilted table and heavy shadows — smoother on older phones.</p></div>
          <div class="field"><label>Game speed</label><div class="seg" data-speed>${[[0.8, 'Relaxed'], [1, 'Normal'], [1.6, 'Fast']].map(([v, l]) => `<button data-v="${v}" class="${S.speed === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
          <div class="toggle ${S.sound ? 'on' : ''}" data-t="sound"><span>Sound</span><div class="sw2"></div></div>
          <div class="toggle ${S.haptics ? 'on' : ''}" data-t="haptics"><span>Vibration</span><div class="sw2"></div></div>
          <button class="btn ghost block" data-done style="margin-top:12px">Done</button>`;
        b.querySelectorAll('.sw').forEach((x) => (x.onclick = () => { S[x.dataset.k] = x.dataset.v; CR.save(); CR.applyTheme(); render(); }));
        b.querySelectorAll('[data-gfx] button').forEach((x) => (x.onclick = () => { S.gfx = x.dataset.v; CR.save(); CR.applyTheme(); if (this.gs) this.gs.draw(true); render(); }));
        b.querySelectorAll('[data-speed] button').forEach((x) => (x.onclick = () => { S.speed = +x.dataset.v; CR.save(); if (this.gs) this.gs.table.speed = S.speed; render(); }));
        b.querySelectorAll('.toggle').forEach((x) => (x.onclick = () => { S[x.dataset.t] = !S[x.dataset.t]; CR.save(); render(); }));
        b.querySelector('[data-done]').onclick = () => s.close();
      };
      render();
    },
    profileSheet(after) {
      const P = CR.profile;
      let name = P.name || '', color = P.color || 0, emoji = P.emoji || '';
      const s = this.sheet('<div data-b></div>', { modal: !P.name });
      const b = s.querySelector('[data-b]');
      const render = () => {
        b.innerHTML = `<h2>${P.name ? 'Your profile' : 'Welcome to Darbar'}</h2><p class="lead">${P.name ? 'This is how the family sees you at the table.' : 'Pick the name the family will see at the table.'}</p>
          <div style="display:flex;justify-content:center;margin:6px 0 16px">${CR.avatarHTML({ name: name || '?', color, emoji }).replace('class="av"', 'class="av" style="width:72px;height:72px;font-size:28px"')}</div>
          <div class="field"><label>Name</label><input class="input" maxlength="16" value="${esc(name)}" placeholder="e.g. Papa, Didi, Rahul"></div>
          <div class="field"><label>Colour</label><div class="colors">${CR.AV_COLORS.map((c, i) => `<button data-c="${i}" class="${color === i ? 'on' : ''}" style="--c1:${c[0]};--c2:${c[1]}"></button>`).join('')}</div></div>
          <div class="field"><label>Avatar</label><div class="emojis">${AV_EMO.map((e) => `<button data-e="${e}" class="${emoji === e ? 'on' : ''}">${e || '<span style="font:700 13px Manrope">Aa</span>'}</button>`).join('')}</div></div>
          <button class="btn gold block" data-save style="height:50px">${P.name ? 'Save' : 'Let’s play'}</button>`;
        const inp = b.querySelector('input');
        inp.oninput = () => { name = inp.value; };
        b.querySelectorAll('[data-c]').forEach((x) => (x.onclick = () => { color = +x.dataset.c; name = inp.value; render(); }));
        b.querySelectorAll('[data-e]').forEach((x) => (x.onclick = () => { emoji = x.dataset.e; name = inp.value; render(); }));
        b.querySelector('[data-save]').onclick = () => {
          const nm = inp.value.trim();
          if (!nm) return inp.focus();
          Object.assign(P, { name: nm, color, emoji });
          CR.save();
          s.close();
          after && after();
        };
      };
      render();
    },
  };

  /* ================= client ================= */
  class Client {
    constructor(app) { this.app = app; this.pid = CR.profile.id; }
    local(host) { this.host = host; this.isHost = true; host.attachLocal((m) => this.app.onMsg(m)); this.send = (m) => setTimeout(() => host.handle(this.pid, m), 0); }
    async remote(code) {
      this.code = code;
      if (this.net) try { this.net.close(); } catch (e) {}
      this.net = CR.net.client();
      await this.net.connect(code, (m) => this.app.onMsg(m), () => { if (!this.closing) { this.dropped = true; this.app.reconnect(); } });
      this.send = (m) => this.net.send(m);
    }
    hello() { this.send({ t: 'hello', pid: this.pid, name: CR.profile.name || 'Guest', color: CR.profile.color, emoji: CR.profile.emoji }); }
    close() { this.closing = true; if (this.net) try { this.net.close(); } catch (e) {} }
  }

  /* ================= game screen ================= */
  class GameScreen {
    constructor(app) {
      this.app = app;
      this.sel = new Set(); this.local = {}; this.chatLog = (app.chatBuffer || []).slice(); app.chatBuffer = [];
      this.unread = 0; this.seatEls = []; this.bubbles = {};
      this.el = h(`<div class="game">
        <div class="topbar"><button class="iconbtn" data-menu>${I.menu}</button><div class="hud"></div><button class="iconbtn emo" data-react>😊</button><button class="iconbtn" data-chat>${I.chat}<span class="dot hidden"></span></button></div>
        <div class="stage"><div class="toasts"></div><div class="statusline"></div></div>
        <div class="actionbar"></div></div>`);
      this.stage = this.el.querySelector('.stage');
      this.hud = this.el.querySelector('.hud');
      this.bar = this.el.querySelector('.actionbar');
      this.status = this.el.querySelector('.statusline');
      this.toasts = this.el.querySelector('.toasts');
      this.table = new CR.TableView(this.stage, {
        tapCard: (u, pile) => this.tapCard(u, pile),
        tapPile: (pile) => this.tapPile(pile),
        reorder: (u, idx, joinRight) => { if (this.game.ui.reorder) { this.game.ui.reorder(this.view, u, idx, this.ctx(), joinRight); CR.sfx('flick'); this.draw(); return true; } return false; },
        // what the hand would look like with the card dropped here (groups and their verdicts included)
        reorderPreview: (u, idx, joinRight, pileId) => {
          const g = this.game;
          if (!g.ui.reorder) return null;
          try {
            const c = Object.assign(this.ctx(), { local: JSON.parse(JSON.stringify(this.local)), sel: new Set(this.sel) });
            g.ui.reorder(this.view, u, idx, c, joinRight);
            let lay = g.ui.layout(this.view, c);
            if (this.handMode) lay = this.handLayout(lay, this.view);
            return lay.piles.find((p) => p.id === pileId) || null;
          } catch (e) { return null; }
        },
        dropHint: (u) => (this.game.ui.dropHint ? this.game.ui.dropHint(this.view, u) : null),
        dropCard: (u, to) => {
          const r = this.game.ui.dropCard ? this.game.ui.dropCard(this.view, u, to, this.ctx()) : null;
          if (!r || !r.action) { CR.sfx('error'); return false; }
          if (r.confirm) { this.app.confirm(r.confirm, () => { this.sel.clear(); CR.haptic(10); this.act(r.action); }, r.label); return false; }
          this.sel.clear(); CR.haptic(10); this.act(r.action);
          return true;
        },
        dragStart: (pile, u) => (this.game.ui.dragStart ? this.game.ui.dragStart(this.view, pile, u) : null),
        drop: (from, idx, to) => { const a = this.game.ui.drop ? this.game.ui.drop(this.view, from, idx, to) : null; if (a) { this.act(a); return true; } CR.sfx('error'); return false; },
        resized: () => this.draw(true),
      });
      this.handLog = []; this.lastHand = null;
      CR.Wake.on();
      this.table.speed = CR.settings.speed || 1;
      this.stage.appendChild(this.status); this.stage.appendChild(this.toasts);
      this.el.querySelector('[data-menu]').onclick = () => this.menu();
      this.el.querySelector('[data-chat]').onclick = () => this.openChat();
      this.el.querySelector('[data-react]').onclick = () => this.toggleReact();
      this.raf = requestAnimationFrame(() => this.tickTimers());
      this.onResize = () => { this.table.size(); this.draw(true); };
      window.addEventListener('resize', this.onResize);
    }
    destroy() { if (this.replay) clearTimeout(this.replay.t); clearTimeout(this.coachT); cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.onResize); this.el.remove(); document.querySelectorAll('.drawer').forEach((d) => d.remove()); }
    get me() { return this.meta ? this.meta.seat : -1; }
    ctx() {
      const T = this.table;
      const cw = CR.cardW(T.W, T.H);
      const n = this.view.n, me = this.view.me;
      return { me, n, W: T.W, H: T.H, cwN: cw / T.W, local: this.local, sel: this.sel, spot: (s) => CR.seatSpot(n, me, s), redraw: () => this.draw(), handMode: this.handMode };
    }
    update(m) {
      if (this.replay) { this.pending = m; return; }
      const prev = this.view, pmeta = this.meta;
      const newGame = !pmeta || pmeta.game !== m.meta.game || m.meta.version < pmeta.version;
      this.view = m.v; this.meta = m.meta; this.game = CR.games[m.meta.game];
      if (newGame) {
        this.local = {}; this.sel.clear(); this.table.clear(); this.table.setMark(this.game.full); this.el.classList.toggle('solo', !!this.game.solo); this.seatEls.forEach((e) => e && e.remove()); this.seatEls = [];
        this.handLog = []; this.lastHand = null;
        // TV table: the TV shows everything; phones show just their own hand
        this.tvScreen = !!m.meta.tv && m.meta.seat < 0;
        this.handMode = !!m.meta.tv && m.meta.seat >= 0;
        this.el.classList.toggle('tv', this.tvScreen);
        this.el.classList.toggle('handmode', this.handMode);
        this.setupTopbar();
      }
      // remember this hand, so it can be replayed afterwards
      const endPh = (ph) => ph === 'roundEnd' || ph === 'gameOver';
      if (!endPh(m.v.phase)) { this.handLog.push({ v: m.v, meta: m.meta }); if (this.handLog.length > 500) this.handLog.shift(); }
      else if (!prev || !endPh(prev.phase)) { this.handLog.push({ v: m.v, meta: m.meta }); this.lastHand = this.handLog; this.handLog = []; }
      if (prev && prev.phase !== this.view.phase && (this.view.phase === 'play' || this.view.phase === 'draw' || this.view.phase === 'bet' || this.view.phase === 'pass')) {
        if (prev.phase === 'roundEnd' || prev.phase === 'gameOver') { this.sel.clear(); this.local = {}; }
      }
      if (m.meta.remain > 0) { this.deadline = Date.now() + m.meta.remain; this.total = m.meta.total; } else this.deadline = 0;
      // a new deal: sweep last hand's cards to the dealer, riffle, then deal
      let dealDelay = 0;
      this._collectMs = 0;
      if ((m.ev || []).some((e) => e.t === 'deal')) {
        this._collectMs = this.table.collect(this.spawnPt || { x: 0.5, y: 0.45 });
        dealDelay = this._collectMs + (!this.game.solo && !this.handMode && !document.body.classList.contains('lowfx') ? 560 : 120);
      }
      this.draw(false, dealDelay);
      this.events(m.ev || [], prev, pmeta);
      this.renderResult();
    }
    setupTopbar() {
      const tb = this.el.querySelector('.topbar');
      const old = tb.querySelector('.tvcode');
      if (old) old.remove();
      if (this.tvScreen && this.meta.code) {
        const url = location.origin + location.pathname + location.search + '#join=' + this.meta.code;
        const c = h(`<div class="tvcode"><div class="qr">${CR.qrSVG ? CR.qrSVG(url) : ''}</div><span>Join<br>code</span><b>${esc(this.meta.code)}</b></div>`);
        tb.insertBefore(c, tb.querySelector('[data-react]'));
      }
    }
    draw(instant, delay) {
      if (!this.view) return;
      this.table.size();
      const v = this.view, g = this.game, ctx = this.ctx();
      const T = this.table;
      const big = T.W > T.H * 1.2 && T.H > 520;
      this.el.classList.toggle('big', big);
      T.depth = !g.solo && !document.body.classList.contains('lowfx');
      let layout;
      try { layout = g.ui.layout(v, ctx); } catch (e) { console.error(e); return; }
      if (this.handMode) layout = this.handLayout(layout, v);
      // solitaires size cards by width; on wide screens fit them to the height and centre the columns
      if (layout.cwN && T.W > T.H * 1.05) {
        const f = Math.min(1, (T.H * 0.104) / (T.W * layout.cwN));
        if (f < 1) {
          layout.cwN *= f;
          layout.piles.forEach((p) => { p.x = 0.5 + (p.x - 0.5) * f * 1.08; });
          if (layout.spawn) layout.spawn = { x: 0.5 + (layout.spawn.x - 0.5) * f * 1.08, y: layout.spawn.y };
        }
      }
      // cards come off the dealer's deck, not out of thin air
      if (!g.solo && v.players && (!layout.spawn || (layout.spawn.x === 0.5 && layout.spawn.y === 0.45))) {
        const d = v.players.findIndex((p) => p && p.dealer);
        if (d >= 0 && !this.handMode) layout.spawn = CR.toward(this.seatPos(d), 0.22);
      }
      this.spawnPt = layout.spawn || { x: 0.5, y: 0.45 };
      // drop selections that are no longer selectable
      const selectable = new Set();
      layout.piles.forEach((p) => { if (p.selectable || p.reorder) p.cards.forEach((c) => selectable.add(c.u)); });
      [...this.sel].forEach((u) => { if (!selectable.has(u)) this.sel.delete(u); });
      this.table.lastSel = this.sel;
      this.table.render(layout, { sel: this.sel, instant, delay });
      // the status pill sits just above your hand and its group tags, whatever the screen
      const hp = this.table.pileRects.get('hand' + v.me);
      if (hp && !this.handMode && !this.tvScreen) {
        const tags = hp.p.groups ? 30 : 6;
        const top = hp.r.y0 - tags - (this.status.offsetHeight || 34) - 4;
        this.status.style.top = Math.max(this.table.H * 0.45, top) + 'px';
      } else this.status.style.top = '';
      this.renderSeats();
      this.renderTurnStrip();
      this.hud.innerHTML = (v.hud || []).map(([k, val]) => `<div class="hudchip"><i>${esc(k)}</i><b class="${/[♥♦]/.test(String(val)) ? 'red' : ''}">${esc(val)}</b></div>`).join('');
      let st = '';
      try { st = g.ui.status(v, ctx) || ''; } catch (e) {}
      if (this.tvScreen || st === 'Watching') st = '';
      if (!st && this.meta.turns.length && !this.meta.turns.includes(v.me) && !g.solo) {
        const who = this.meta.names[this.meta.turns[0]];
        if (who) st = (who.name || 'Player') + (this.meta.turns.length > 1 ? ' and others are' : ' is') + ' thinking…';
      }
      if (this.coachMsg) st = this.coachMsg;
      // "{s}" in a status counts down live
      this.statusTpl = st.includes('{s}') ? st : null;
      this.status.textContent = this.statusTpl ? st.replace('{s}', Math.max(0, Math.ceil(((this.deadline || Date.now()) - Date.now()) / 1000))) : st;
      this.renderButtons();
    }
    seatPos(s) {
      const v = this.view;
      if (this.game.solo) return { x: 0.5, y: 0.9 };
      if (s < 0) return { x: 0.5, y: 0.95 };
      if (s === v.me) return this.mySeatPos();
      return CR.seatSpot(v.n, v.me, s);
    }
    /* your own avatar: pick the first corner spot that does not sit on top of another player */
    mySeatPos() {
      const v = this.view, T = this.table, W = T.W, H = T.H;
      const key = [W | 0, H | 0, v.n, v.me].join(':');
      if (this._myKey === key) return this._myPos;
      const wide = W > H * 1.15;
      const sc = this.seatScale();
      const box = (p, me) => { const w = (me ? 66 : 92) * sc, h = (me ? 76 : 100) * sc; const x = p.x * W, y = p.y * H - 23 * sc; return { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h }; };
      const others = [];
      for (let s = 0; s < v.n; s++) if (s !== v.me) others.push(box(CR.seatSpot(v.n, v.me, s), false));
      const cands = wide
        ? [{ x: 0.2, y: 0.86 }, { x: 0.8, y: 0.86 }, { x: 0.07, y: 0.86 }, { x: 0.93, y: 0.86 }]
        : [{ x: 0.095, y: 0.655 }, { x: 0.905, y: 0.655 }, { x: 0.095, y: 0.73 }, { x: 0.905, y: 0.73 }, { x: 0.095, y: 0.79 }, { x: 0.905, y: 0.79 }];
      const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
      let best = cands[0], bestO = Infinity;
      for (const c of cands) {
        const b = box(c, true);
        const o = others.reduce((t, x) => t + overlap(b, x), 0);
        if (o < bestO - 1) { best = c; bestO = o; }
        if (o === 0) break;
      }
      this._myKey = key; this._myPos = best;
      return best;
    }
    seatScale() { const T = this.table; return T.W > T.H * 1.2 ? clamp(T.H / 560, 0.9, 1.8) : 1; }
    /* phone at a TV table: keep only your own hand and the piles you can act on */
    handLayout(layout, v) {
      const mine = 'hand' + v.me;
      // the TV shows opponents, tricks and won piles; the phone keeps only what you hold or can act on
      layout.piles = layout.piles.filter((p) => p.id === mine || !/^(hand|won|trick)\d+$/.test(p.id));
      layout.piles.forEach((p) => {
        if (p.id === mine) { p.scale = (p.scale || 1) * 1.18; p.y = Math.min(p.y, 0.82); p.maxW = 0.96; }
        else if (!p.tap && !p.drag && !p.selectable) p.faint = true;
      });
      layout.chips = (layout.chips || []).filter((c) => c.id === 'pot' || c.id.indexOf('bet' + v.me) === 0);
      return layout;
    }
    renderTurnStrip() {
      if (!this.handMode) { if (this.strip) { this.strip.remove(); this.strip = null; } return; }
      if (!this.strip) { this.strip = h('<div class="turnstrip"></div>'); this.stage.appendChild(this.strip); }
      const m = this.meta, v = this.view;
      this.strip.innerHTML = m.names.map((n, s) => `<span class="${m.turns.includes(s) ? 'on' : ''}">${CR.avatarHTML(n)}${s === v.me ? 'You' : esc(n.name)}${v.players && v.players[s] && v.players[s].score != null ? ' · ' + esc(v.players[s].score) : ''}</span>`).join('');
    }
    renderSeats() {
      const v = this.view, m = this.meta, T = this.table;
      if (this.game.solo) return;
      // spotlight the player who is acting
      const ts = m.turns.length === 1 ? m.turns[0] : -1;
      T.spotlight(ts >= 0 && !this.handMode ? CR.toward(this.seatPos(ts), ts === v.me ? 0.05 : 0.18) : null);
      if (this.handMode) { this.seatEls.forEach((e) => e && e.classList.add('hidden')); return; }
      const sc = this.seatScale();
      for (let s = 0; s < v.n; s++) {
        const info = m.names[s] || {}, pv = (v.players && v.players[s]) || {};
        let el = this.seatEls[s];
        const key = [info.name, info.color, info.emoji, info.bot, info.connected, pv.dealer, pv.team, s === v.me].join('|');
        if (!el) { el = h('<div class="seat"></div>'); T.seatsL.appendChild(el); this.seatEls[s] = el; el.onclick = () => this.seatTap(s); }
        if (el._key !== key) {
          el._key = key;
          el.innerHTML = `<div class="st hidden"></div>${CR.avatarHTML(info).replace('</div>', (info.bot ? '<span class="bot">AI</span>' : '') + (pv.dealer ? '<span class="dealer">D</span>' : '') + (!info.connected && !info.bot ? '<span class="off">AWAY</span>' : '') + '</div>')}<div class="nm">${esc(info.name)}</div><div class="sc"></div><div class="sub"></div>`;
        }
        const p = this.seatPos(s);
        el.style.transform = `translate(${p.x * T.W}px, ${p.y * T.H - 23}px)${sc !== 1 ? ` scale(${sc.toFixed(2)})` : ''}`;
        el.className = 'seat' + (s === v.me ? ' me' : '') + (m.turns.includes(s) ? ' turn' : '') + (pv.dim ? ' dim' : '') + (pv.team != null ? ' team' + ((pv.team - (v.me >= 0 ? v.me % 2 : 0) + 2) % 2) : '') + (this.throwing && s !== v.me ? ' target' : '');
        el.querySelector('.sc').textContent = pv.score != null ? pv.score : '';
        el.querySelector('.sub').textContent = pv.sub || '';
        const stEl = el.querySelector('.st');
        stEl.textContent = pv.status || '';
        stEl.classList.toggle('hidden', !pv.status);
      }
    }
    tickTimers() {
      this.raf = requestAnimationFrame(() => this.tickTimers());
      if (!this.view || !this.meta) return;
      const p = this.deadline ? clamp((this.deadline - Date.now()) / (this.total || 1), 0, 1) : 1;
      this.meta.turns.forEach((s) => { const el = this.seatEls[s]; if (el) el.style.setProperty('--p', p); });
      if (this.statusTpl) {
        const left = Math.max(0, (this.deadline || Date.now()) - Date.now());
        const t = this.statusTpl.replace('{s}', Math.ceil(left / 1000));
        if (this.status.textContent !== t) this.status.textContent = t;
        if (this.game.ui.autoAct) { const a = this.game.ui.autoAct(this.view, this.ctx(), left); if (a) this.act(a); }
      }
      if (this.countdownEl && this.nextAt) { const secs = Math.max(0, Math.ceil((this.nextAt - Date.now()) / 1000)); this.countdownEl.textContent = 'Next round in ' + secs + 's'; }
    }
    act(a) { if (this.app.client) this.app.client.send({ t: 'act', a }); }
    tapCard(u, pile) {
      if (this.throwing) return;
      const g = this.game, ctx = this.ctx();
      let r = g.ui.tapCard(this.view, u, ctx, pile);
      if (!r && g.ui.tapPile) r = g.ui.tapPile(this.view, pile, ctx);
      this.handleUI(r);
    }
    tapPile(pile) { const r = this.game.ui.tapPile(this.view, pile, this.ctx()); this.handleUI(r); }
    handleUI(r) {
      if (!r) return;
      if (r.shake != null) { this.table.shake(r.shake); CR.sfx('error'); return; }
      if (r.clear) this.sel.clear();
      if (r.action) { CR.haptic(8); this.act(r.action); }
      if (r.redraw || r.action) { CR.sfx('flick'); this.draw(); }
    }
    renderButtons() {
      const g = this.game;
      let bs = [];
      try { bs = g.ui.buttons(this.view, this.ctx()) || []; } catch (e) { console.error(e); }
      const bar = this.bar;
      bar.innerHTML = '';
      if (this.replay) return;
      // practice tools: Coach suggests your move, Undo takes it back (bots only)
      if (this.meta.mode === 'solo' && !g.solo && this.app.host) {
        const tools = [];
        if (this.meta.turns.includes(this.view.me)) tools.push({ label: 'Coach', hint: true, fn: () => this.coach() });
        if (this.meta.undo) tools.push({ label: 'Undo', hint: true, fn: () => this.app.client.send({ t: 'undo' }) });
        bs = tools.concat(bs);
      }

      const slider = bs.find((b) => b.slider);
      const ranksB = bs.find((b) => b.ranks);
      if (slider) {
        const sl = slider.slider;
        const val = this.sliderVal != null && this.sliderKey === sl.min + ':' + sl.max ? clamp(this.sliderVal, sl.min, sl.max) : sl.value;
        this.sliderKey = sl.min + ':' + sl.max; this.sliderVal = val;
        const el = h(`<div class="slider"><div class="val">${CR.fmt(val)}</div><input type="range" min="${sl.min}" max="${sl.max}" step="${sl.step || 1}" value="${val}"><div class="presets">${(sl.presets || []).filter((p) => p[1] >= sl.min && p[1] <= sl.max).map((p) => `<button class="btn ghost small" data-p="${p[1]}">${esc(p[0])}</button>`).join('')}</div></div>`);
        const rng = el.querySelector('input'), vEl = el.querySelector('.val');
        const set = (x) => { this.sliderVal = +x; vEl.textContent = CR.fmt(+x); rng.value = x; goBtn.textContent = slider.label + ' ' + CR.fmt(+x); };
        rng.oninput = () => set(rng.value);
        el.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => set(b.dataset.p)));
        bar.appendChild(el);
        var goBtn = h(`<button class="btn gold">${esc(slider.label)} ${CR.fmt(val)}</button>`);
        goBtn.onclick = () => { const a = slider.make(+this.sliderVal); this.sliderVal = null; this.act(a); };
        bs = bs.filter((b) => b !== slider);
        bs.forEach((b) => bar.appendChild(this.makeBtn(b)));
        bar.appendChild(goBtn);
        return;
      }
      if (ranksB && this.ranksOpen) {
        const el = h(`<div class="ranks"><div class="lab">Claim these cards as…</div>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((r) => `<button data-r="${r}" ${ranksB.disabled ? 'disabled' : ''}>${CR.rankCh(r)}</button>`).join('')}</div>`);
        el.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { this.ranksOpen = false; const a = ranksB.make(+b.dataset.r); this.sel.clear(); this.act(a); }));
        bar.appendChild(el);
      }
      const suits = bs.filter((b) => b.suit);
      if (suits.length) {
        suits.forEach((b) => { const e = h(`<button class="suitbtn" title="${esc(b.label)}">${suitSvg(b.suit)}</button>`); e.onclick = () => this.act(b.act); bar.appendChild(e); });
        return;
      }
      bs.forEach((b) => {
        if (b.ranks) { const e = h(`<button class="btn gold" ${b.disabled ? 'disabled' : ''}>${this.ranksOpen ? 'Cancel' : 'Claim rank…'}</button>`); e.onclick = () => { this.ranksOpen = !this.ranksOpen; this.renderButtons(); }; bar.appendChild(e); return; }
        bar.appendChild(this.makeBtn(b));
      });
    }
    coach() {
      const a = this.app.host && this.app.host.coach(this.view.me);
      if (!a) { this.toast('Coach is not sure here — trust your gut'); return; }
      const v = this.view;
      const uids = a.u != null ? [a.u] : a.uids || a.us || (a.cards ? a.cards : null);
      const findCard = (u) => { for (const k of Object.keys(v)) { const arr = v[k]; if (Array.isArray(arr)) for (const x of arr.flat ? arr.flat(2) : arr) if (x && x.u === u && x.r != null) return x; } return null; };
      if (uids && uids.length) {
        uids.forEach((u) => this.table.pulse(u));
        const c = findCard(uids[0]);
        const verb = { play: 'Play', discard: 'Discard', meld: 'Meld', knock: 'Knock with' }[a.type] || CR.cap(a.type);
        this.coachMsg = 'Coach: ' + verb + ' ' + (uids.length > 1 ? 'these ' + uids.length + ' cards' : c ? CR.cardName(c) : 'this card');
      } else this.coachMsg = 'Coach: ' + ((this.game.ui.describe && this.game.ui.describe(a, v)) || CR.describeAct(a));
      clearTimeout(this.coachT);
      this.coachT = setTimeout(() => { this.coachMsg = null; this.draw(); }, 3200);
      this.draw();
    }
    makeBtn(b) {
      const cls = b.gold ? 'gold' : b.primary ? 'solid' : b.danger ? 'danger' : 'ghost';
      const small = b.fn || b.hint || b.icon ? ' small' : '';
      const e = h(`<button class="btn ${cls}${small}" ${b.disabled ? 'disabled' : ''}>${esc(b.label)}</button>`);
      e.onclick = () => {
        const run = () => {
          if (b.fn) { b.fn(); CR.sfx('flick'); this.draw(); return; }
          if (b.local === 'newgame') { this.app.client.send({ t: 'restart' }); return; }
          const a = b.act || (b.make && b.make());
          if (b.clear) this.sel.clear();
          if (a) { CR.haptic(10); this.act(a); }
        };
        if (b.confirm) this.app.confirm(b.confirm, run, b.label); else run();
      };
      return e;
    }
    toast(text, kind) {
      const t = h(`<div class="toast ${kind || ''}">${esc(text)}</div>`);
      this.toasts.appendChild(t);
      while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
      setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2600);
    }
    events(ev, prev, pmeta) {
      const v = this.view, me = v.me;
      let dealt = false;
      for (const e of ev) {
        switch (e.t) {
          case 'toast': this.toast(e.text, e.kind); break;
          case 'deal': if (!dealt) {
            dealt = true;
            const w = this._collectMs || 0;
            setTimeout(() => { CR.sfx('shuffle'); if (!this.game.solo && !this.handMode) this.table.riffle(this.spawnPt || { x: 0.5, y: 0.45 }); }, w);
            setTimeout(() => CR.sfx('deal', 10), w + 520);
          } break;
          case 'shuffle': CR.sfx('shuffle'); break;
          case 'show': CR.sfx('pop'); CR.haptic(30); break;
          case 'draw': CR.sfx('flick'); break;
          case 'play': CR.sfx('place'); break;
          case 'collect': setTimeout(() => CR.sfx('flick'), 60); break;
          case 'chip': CR.sfx('chip'); break;
          case 'fold': CR.sfx('flick'); break;
          case 'flip': CR.sfx('flip'); break;
          case 'call': CR.sfx('pop'); break;
          case 'bust': if (e.seat === me) CR.sfx('lose'); break;
          case 'chips': {
            CR.sfx('chips');
            (e.to || []).forEach((s) => this.table.flyChips({ x: 0.5, y: 0.31 }, this.seatPos(s), 9));
            break;
          }
          case 'win': {
            const winners = (v.result && v.result.winners) || [e.seat];
            const mineWin = winners.includes(me) || (v.players && v.players[me] && v.players[me].team != null && winners.some((w) => w % 2 === me % 2));
            if (mineWin) { CR.sfx('win'); this.table.confetti(this.seatPos(me)); CR.haptic(40); }
            else if (!e.small) CR.sfx('lose');
            else CR.sfx('win');
            break;
          }
        }
      }
      const myTurn = this.meta.turns.includes(me) && !this.game.solo;
      const wasTurn = pmeta && pmeta.turns.includes(me);
      if (myTurn && !wasTurn) { CR.sfx('turn'); CR.haptic(25); }
    }
    renderResult() {
      const v = this.view, r = v.result;
      const isHost = this.app.client && this.app.client.isHost;
      const key = r ? this.meta.version + r.title : null;
      if (!r) {
        if (this.resultEl) { this.resultEl.remove(); this.resultEl = null; this.countdownEl = null; }
        this.resultKey = null;
        return;
      }
      if (this.resultKey && this.resultKey.split('|')[1] === r.title + v.phase) return;
      this.resultKey = this.meta.version + '|' + r.title + v.phase;
      if (this.resultEl) this.resultEl.remove();
      if (v.phase === 'gameOver') {
        const winners = r.winners || [];
        const won = winners.includes(v.me) || (v.players && v.players[v.me] && v.players[v.me].team != null && winners.some((w) => w % 2 === v.me % 2));
        if (!this.recorded) { this.recorded = true; if (!this.tvScreen) CR.recordResult(this.meta.game, won, 0, v.n); CR.recordFamily(this.meta.game, this.meta.names, winners, v.players); }
      } else this.recorded = false;
      if (r.compact && v.phase === 'roundEnd') {
        const b = h(`<div class="banner"><h3>${esc(r.title)}</h3>${r.sub ? '<p>' + esc(r.sub) + '</p>' : ''}</div>`);
        this.stage.appendChild(b);
        this.resultEl = b;
        return;
      }
      const winners = r.winners || [];
      const show = r.show ? `<div class="showgroups">${r.show.groups.map((g) => '<div class="g">' + g.map((c) => CR.miniCard(c.r + c.s)).join('') + '</div>').join('')}</div>` : '';
      const rowsHtml = (r.rows || []).map((row, i) => `<tr class="${winners.includes(i) && (r.head || []).length && row.length ? 'win' : ''}">${row.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
      const over = v.phase === 'gameOver';
      const online = this.meta.mode === 'online';
      const ctl = isHost || (this.meta.tv && this.meta.captain === CR.profile.id);
      const btns = ctl
        ? over ? `<div class="row2"><button class="btn ghost" data-home>${online ? 'Back to lobby' : 'Home'}</button><button class="btn gold" data-next>Play again</button></div>`
          : `<button class="btn gold block" data-next>Next round</button>`
        : `<div class="countdown">${over ? 'Waiting for the host…' : ''}</div>`;
      const s = h(`<div class="scrim center result"><div class="sheet">${over ? `<div class="trophy">${I.trophy.replace('<svg', '<svg style="stroke:#2a1d07;fill:none;stroke-width:1.8"')}</div>` : ''}<h2>${esc(r.title)}</h2>${r.sub ? `<p class="lead">${esc(r.sub)}</p>` : ''}${show}
        ${r.rows && r.rows.length ? `<table class="rtable">${r.head ? '<tr>' + r.head.map((x) => '<th>' + esc(x) + '</th>').join('') + '</tr>' : ''}${rowsHtml}</table>` : ''}
        ${btns}${this.lastHand && this.lastHand.length > 3 ? '<button class="btn ghost block" data-replay style="margin-top:10px">▶ Watch the hand again</button>' : ''}<div class="countdown" data-cd></div></div></div>`);
      document.body.appendChild(s);
      this.resultEl = s;
      this.countdownEl = over ? null : s.querySelector('[data-cd]');
      this.nextAt = this.meta.autoNext ? Date.now() + this.meta.autoNext : 0;
      const nb = s.querySelector('[data-next]');
      if (nb) nb.onclick = () => { this.app.client.send({ t: 'next' }); };
      const rb = s.querySelector('[data-replay]');
      if (rb) rb.onclick = () => this.startReplay();
      const hb = s.querySelector('[data-home]');
      if (hb) hb.onclick = () => { s.remove(); this.resultEl = null; if (online) this.app.client.send({ t: 'tolobby' }); else this.app.home(); };
      if (!isHost && over) { const lb = h('<button class="btn ghost block" style="margin-top:10px">Leave table</button>'); lb.onclick = () => this.leave(); s.querySelector('.sheet').appendChild(lb); }
    }
    /* ---------- replay the last hand ---------- */
    startReplay() {
      const frames = this.lastHand;
      if (!frames || !frames.length) return;
      if (this.app.host && this.meta.mode === 'solo') this.app.host.pauseAutoNext();
      const live = { v: this.view, meta: this.meta };
      if (this.resultEl) this.resultEl.style.display = 'none';
      this.replay = { i: 0, playing: true, live };
      const bar = h(`<div class="replaybar"><b>Replay</b><button class="iconbtn" data-pp>❚❚</button><input type="range" min="0" max="${frames.length - 1}" value="0"><button class="iconbtn" data-x>${I.close}</button></div>`);
      this.stage.appendChild(bar);
      const rng = bar.querySelector('input'), pp = bar.querySelector('[data-pp]');
      const show = (i, instant) => { const f = frames[i]; this.view = f.v; this.meta = f.meta; this.draw(instant); rng.value = i; };
      const step = () => {
        const R = this.replay; if (!R) return;
        if (R.playing) { if (R.i < frames.length - 1) { R.i++; show(R.i); CR.sfx('place'); } else { R.playing = false; pp.textContent = '▶'; } }
        R.t = setTimeout(step, 700 / (CR.settings.speed || 1));
      };
      this.table.clear(); show(0, true);
      this.replay.t = setTimeout(step, 600);
      pp.onclick = () => { const R = this.replay; if (R.i >= frames.length - 1) R.i = 0; R.playing = !R.playing; pp.textContent = R.playing ? '❚❚' : '▶'; };
      rng.oninput = () => { const R = this.replay; R.playing = false; pp.textContent = '▶'; R.i = +rng.value; show(R.i, true); };
      bar.querySelector('[data-x]').onclick = () => {
        const R = this.replay; clearTimeout(R.t); this.replay = null; bar.remove();
        this.view = R.live.v; this.meta = R.live.meta; this.table.clear(); this.draw(true);
        if (this.resultEl) this.resultEl.style.display = '';
        if (this.pending) { const p = this.pending; this.pending = null; this.update(p); }
      };
    }
    seatTap(s) {
      if (this.throwing) {
        const info = this.meta.names[s];
        if (!info || s === this.view.me) return;
        this.app.client.send({ t: 'react', k: 'throw', v: this.throwing, to: info.pid });
        this.endThrow();
      }
    }
    endThrow() { this.throwing = null; if (this.throwHint) { this.throwHint.remove(); this.throwHint = null; } this.renderSeats(); }
    toggleReact() {
      if (this.reactEl) { this.reactEl.remove(); this.reactEl = null; return; }
      const el = h(`<div class="reactpop"><div class="tabs"><button data-tab="emo" class="on">Emoji</button><button data-tab="say">Say</button><button data-tab="throw">Throw</button></div><div data-body></div></div>`);
      const body = el.querySelector('[data-body]');
      const tab = (t) => {
        el.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
        if (t === 'emo') body.innerHTML = `<div class="emogrid">${EMOJI.map((e) => `<button>${e}</button>`).join('')}</div>`;
        if (t === 'say') body.innerHTML = `<div class="phr">${PHRASES.map((p) => `<button>${esc(p)}</button>`).join('')}</div>`;
        if (t === 'throw') body.innerHTML = `<div class="emogrid">${THROWS.map(([e]) => `<button>${e}</button>`).join('')}</div><div style="font-size:11px;color:var(--muted);margin-top:6px;text-align:center">Pick something, then tap a player</div>`;
        body.querySelectorAll('button').forEach((b) => (b.onclick = () => {
          if (t === 'emo') this.app.client.send({ t: 'react', k: 'emo', v: b.textContent });
          if (t === 'say') this.app.client.send({ t: 'react', k: 'say', v: b.textContent });
          if (t === 'throw') {
            if (this.game.solo || this.view.n < 2) return;
            this.throwing = b.textContent;
            this.throwHint = h(`<div class="throwhint">Tap a player to throw ${b.textContent} · <u>cancel</u></div>`);
            this.throwHint.onclick = () => this.endThrow();
            this.stage.appendChild(this.throwHint);
            this.renderSeats();
          }
          el.remove(); this.reactEl = null;
        }));
      };
      el.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => tab(b.dataset.tab)));
      tab('emo');
      this.stage.appendChild(el);
      this.reactEl = el;
    }
    seatOfPid(pid) { return this.meta.names.findIndex((x) => x.pid === pid); }
    onReact(m) {
      const s = this.seatOfPid(m.from);
      const from = s >= 0 ? this.seatPos(s) : { x: 0.5, y: 0.95 };
      if (m.k === 'emo') { this.table.emoji(from, m.v); CR.sfx('pop'); }
      if (m.k === 'say') { this.bubble(s, m.v); CR.sfx('msg'); this.onChat({ from: m.from, name: s >= 0 ? this.meta.names[s].name : 'Guest', text: m.v, quick: true }, true); }
      if (m.k === 'throw') {
        const t = this.seatOfPid(m.to);
        if (t < 0) return;
        const col = (THROWS.find((x) => x[0] === m.v) || [0, '#e0443a'])[1];
        CR.sfx('whoosh');
        this.table.throwItem(from, this.seatPos(t), m.v, col);
        setTimeout(() => { CR.sfx(m.v === '🌹' || m.v === '💐' || m.v === '💋' ? 'pop' : 'splat'); if (t === this.view.me) CR.haptic(30); }, 820);
      }
    }
    bubble(s, text) {
      const el = this.seatEls[s];
      if (!el) return;
      if (this.bubbles[s]) this.bubbles[s].remove();
      const b = h(`<div class="bubble">${esc(text)}</div>`);
      el.appendChild(b);
      this.bubbles[s] = b;
      setTimeout(() => { if (this.bubbles[s] === b) { b.remove(); this.bubbles[s] = null; } }, 3200);
    }
    onChat(m, noBubble) {
      this.chatLog.push(m);
      if (this.chatLog.length > 150) this.chatLog.shift();
      if (m.sys) { this.renderChat(); return; }
      const s = this.seatOfPid(m.from);
      if (!noBubble && s >= 0) this.bubble(s, m.text);
      if (!noBubble) CR.sfx('msg');
      if (!this.chatEl && m.from !== CR.profile.id) { this.unread++; const d = this.el.querySelector('[data-chat] .dot'); d.textContent = this.unread; d.classList.remove('hidden'); }
      this.renderChat();
    }
    openChat() {
      if (this.chatEl) return;
      this.unread = 0;
      this.el.querySelector('[data-chat] .dot').classList.add('hidden');
      const d = h(`<div class="drawer"><header><b>Table talk</b><button class="iconbtn" data-x>${I.close}</button></header><div class="msgs"></div>
        <div class="quick">${PHRASES.map((p) => `<button>${esc(p)}</button>`).join('')}</div>
        <div class="compose"><input class="input" maxlength="240" placeholder="Message the table"><button class="btn gold">Send</button></div></div>`);
      document.body.appendChild(d);
      this.chatEl = d;
      const inp = d.querySelector('input');
      const send = (text, quick) => { text = text.trim(); if (!text) return; this.app.client.send({ t: 'chat', text, quick }); inp.value = ''; };
      d.querySelector('.compose .btn').onclick = () => send(inp.value);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(inp.value); });
      d.querySelectorAll('.quick button').forEach((b) => (b.onclick = () => send(b.textContent, true)));
      d.querySelector('[data-x]').onclick = () => { d.remove(); this.chatEl = null; };
      this.renderChat();
    }
    renderChat() {
      if (!this.chatEl) return;
      const box = this.chatEl.querySelector('.msgs');
      box.innerHTML = this.chatLog.map((m) => (m.sys ? `<div class="msg sys">${esc(m.text)}</div>` : `<div class="msg ${m.from === CR.profile.id ? 'mine' : ''}">${m.from === CR.profile.id ? '' : '<i>' + esc(m.name) + '</i>'}${esc(m.text)}</div>`)).join('') || '<div class="msg sys">Say hello to the table 👋</div>';
      box.scrollTop = box.scrollHeight;
    }
    menu() {
      const g = this.game;
      const isHost = this.app.client && this.app.client.isHost;
      const online = this.meta.mode === 'online';
      const s = this.app.sheet(`<h2>${esc(g.full)}</h2>${online ? `<p class="lead">Room ${esc(this.meta.code)}</p>` : '<p class="lead">Playing with bots</p>'}
        <div class="field"><label>Rules</label><div class="rules">${esc(g.rules)}</div></div>
        <button class="btn ghost block" data-tour style="margin-bottom:10px">Learn to play · step by step</button>
        <div class="row2" style="margin-bottom:10px"><button class="btn ghost" data-theme>Table &amp; cards</button>${online && isHost ? '<button class="btn ghost" data-share>Invite</button>' : ''}</div>
        ${isHost && g.solo ? '<button class="btn ghost block" data-new style="margin-bottom:10px">New game</button>' : ''}
        ${isHost && online ? '<button class="btn ghost block" data-lobby style="margin-bottom:10px">End game · back to lobby</button>' : ''}
        <button class="btn danger block" data-leave>${isHost && online ? 'Close room' : 'Leave table'}</button>`);
      s.querySelector('[data-tour]').onclick = () => { s.close(); this.app.tour(this.meta.game); };
      s.querySelector('[data-theme]').onclick = () => { s.close(); this.app.settingsSheet(() => this.draw(true)); };
      const sh = s.querySelector('[data-share]');
      if (sh) sh.onclick = () => { const url = location.origin + location.pathname + '#join=' + this.meta.code; const text = 'Join my ' + g.full + ' table on Darbar — code ' + this.meta.code; if (navigator.share) navigator.share({ title: 'Darbar', text, url }).catch(() => {}); else window.open('https://wa.me/?text=' + encodeURIComponent(text + '\n' + url)); };
      const nw = s.querySelector('[data-new]');
      if (nw) nw.onclick = () => { s.close(); this.app.client.send({ t: 'restart' }); };
      const lb = s.querySelector('[data-lobby]');
      if (lb) lb.onclick = () => { s.close(); this.app.confirm('End this game for everyone?', () => this.app.client.send({ t: 'tolobby' }), 'End game'); };
      s.querySelector('[data-leave]').onclick = () => { s.close(); this.app.confirm(isHost && online ? 'Close the room for everyone?' : 'Leave this table?', () => this.leave(), 'Leave'); };
    }
    leave() {
      if (this.resultEl) this.resultEl.remove();
      if (this.app.client && !this.app.client.isHost) this.app.client.send({ t: 'leave' });
      this.app.home();
    }
  }

  CR.App = App;
  window.addEventListener('DOMContentLoaded', () => App.init());
})();
