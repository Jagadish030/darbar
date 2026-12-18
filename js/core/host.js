/* Room host — runs the authoritative game in the host's browser */
(function () {
  const CR = window.CR;
  const BOT_NAMES = ['Arjun', 'Meera', 'Kabir', 'Isha', 'Rohan', 'Tara', 'Vikram', 'Zoya', 'Dev', 'Anaya', 'Neel', 'Riya'];
  const BOT_EMO = ['', '', '', ''];
  class Host {
    constructor(gameId, opts, mode, display) {
      this.gameId = gameId; this.game = CR.games[gameId];
      this.opts = Object.assign({}, opts); this.mode = mode;
      this.me = CR.profile.id;
      // display = this screen is the shared TV table: it runs the game but has no seat
      this.display = !!display;
      this.players = this.display ? [] : [{ pid: this.me, name: CR.profile.name || 'You', color: CR.profile.color, emoji: CR.profile.emoji, bot: false, connected: true }];
      this.spect = new Set(this.display ? [this.me] : []);
      this.undoStack = [];
      this.started = false; this.state = null; this.version = 0;
      this.timers = []; this.lastReact = {};
      this.local = null; this.net = null; this.code = null;
    }
    async open(reuseCode) {
      if (this.mode !== 'online') return;
      // resuming keeps the same code (the old peer id can take a few seconds to free up)
      const tries = reuseCode ? 10 : 4;
      for (let t = 0; t < tries; t++) {
        const code = reuseCode || CR.newCode();
        const n = CR.net.host();
        try { await n.start(code, (pid, m) => this.handle(pid, m), (pid) => this.leave(pid)); this.net = n; this.code = code; return; }
        catch (e) { n.close(); if (t === tries - 1) throw e; if (reuseCode) await new Promise((r) => setTimeout(r, 2500)); }
      }
    }
    /* ---- save / resume, so a host whose phone slept or reloaded can bring the room back ---- */
    snapshot() {
      return { gameId: this.gameId, opts: this.opts, mode: this.mode, display: this.display, code: this.code, players: this.players, seatPids: this.seatPids, state: this.state, version: this.version, started: this.started, t: Date.now() };
    }
    persist() {
      if (this.mode !== 'online' || this.closed) return;
      clearTimeout(this.saveT);
      this.saveT = setTimeout(() => { try { localStorage.setItem('darbar.room', JSON.stringify(this.snapshot())); } catch (e) {} }, 300);
    }
    static saved() {
      try { const r = JSON.parse(localStorage.getItem('darbar.room')); if (r && Date.now() - r.t < 3 * 3600e3 && CR.games[r.gameId]) return r; } catch (e) {}
      return null;
    }
    static fromSnapshot(r) {
      const h = new Host(r.gameId, r.opts, r.mode, r.display);
      Object.assign(h, { players: r.players.map((p) => Object.assign(p, { connected: p.bot || p.pid === h.me })), seatPids: r.seatPids, state: r.state, version: r.version + 1, started: r.started });
      return h;
    }
    /* ---- practice helpers (solo games with bots) ---- */
    canUndo() { return this.mode === 'solo' && !this.game.solo && this.undoStack.length > 0; }
    undo() {
      const snap = this.undoStack.pop();
      if (!snap) return;
      this.clearTimers();
      this.state = snap; this.state.ev = []; this.state.wait = 0;
      this.version++;
      this.pump();
    }
    coach(seat) {
      if (!this.state || seat < 0) return null;
      try { return this.game.bot(this.game.view(this.state, seat), 'hard'); } catch (e) { console.error(e); return null; }
    }
    isCaptain(pid) { return this.display && this.players.length && this.players.find((p) => !p.bot && p.connected) && this.players.find((p) => !p.bot && p.connected).pid === pid; }
    attachLocal(fn) { this.local = fn; }
    sendTo(pid, m) {
      if (pid === this.me) { if (this.local) { const lm = m; Promise.resolve().then(() => this.local(lm)); } }
      else if (this.net) this.net.send(pid, m);
    }
    humans() { return this.players.filter((p) => !p.bot && p.connected).map((p) => p.pid).concat([...this.spect]); }
    broadcast(m) { this.humans().forEach((pid) => this.sendTo(pid, m)); }
    usedNames() { return new Set(this.players.map((p) => p.name)); }
    addBot(level) {
      if (this.players.length >= this.game.max) return;
      const used = this.usedNames();
      const name = BOT_NAMES.find((n) => !used.has(n)) || 'Bot ' + this.players.length;
      this.players.push({ pid: 'bot-' + Math.random().toString(36).slice(2, 8), name, color: CR.rint(CR.AV_COLORS.length), emoji: '', bot: true, level: level || 'medium', connected: true });
    }
    lobby() {
      const cap = this.display ? this.players.find((p) => !p.bot && p.connected) : null;
      return { t: 'lobby', code: this.code, game: this.gameId, opts: this.opts, hostPid: this.me, display: this.display, captain: cap ? cap.pid : null, started: this.started, mode: this.mode, net: this.mode === 'online' ? CR.net.kind() : '', players: this.players.map((p) => ({ pid: p.pid, name: p.name, color: p.color, emoji: p.emoji, bot: p.bot, level: p.level, connected: p.connected })) };
    }
    pushLobby() { this.broadcast(this.lobby()); }
    handle(pid, m) {
      if (!m || !m.t) return;
      const isHost = pid === this.me;
      const seat = this.started ? this.seatPids.indexOf(pid) : -1;
      switch (m.t) {
        case 'hello': {
          const prof = { name: String(m.name || 'Guest').slice(0, 18), color: m.color | 0, emoji: m.emoji || '' };
          let p = this.players.find((x) => x.pid === pid);
          if (this.display && pid === this.me) { /* the TV itself only watches */ }
          else if (this.started) {
            if (p) { const was = p.connected; Object.assign(p, prof, { connected: true }); if (!was) this.sysToast(p.name + ' is back'); }
            else this.spect.add(pid);
          } else if (p) Object.assign(p, prof, { connected: true });
          else if (this.players.length < this.game.max) { this.players.push(Object.assign({ pid, bot: false, connected: true }, prof)); this.sysToast(prof.name + ' joined'); }
          else this.spect.add(pid);
          this.sendTo(pid, { t: 'welcome', pid, host: isHost, code: this.code });
          this.pushLobby();
          if (this.started) this.pump(true);
          break;
        }
        case 'act':
          if (seat >= 0 && !this.waiting) {
            // practice undo: remember the table just before each of your own moves
            if (this.mode === 'solo' && !this.game.solo && !this.isBot(seat) && !(m.a && m.a.type === 'arrange')) { this.undoStack.push(CR.clone(this.state)); if (this.undoStack.length > 30) this.undoStack.shift(); }
            if (this.apply(seat, m.a) && this.mode === 'solo') this.undoStack.pop();
          } else if (seat >= 0 && m.a && m.a.type === 'see') this.apply(seat, m.a);
          break;
        case 'chat': {
          const p = this.players.find((x) => x.pid === pid);
          const text = String(m.text || '').slice(0, 240).trim();
          if (text) this.broadcast({ t: 'chat', from: pid, name: p ? p.name : 'Guest', text, ts: Date.now(), quick: !!m.quick });
          break;
        }
        case 'react': {
          const now = Date.now();
          if (now - (this.lastReact[pid] || 0) < 500) return;
          this.lastReact[pid] = now;
          this.broadcast({ t: 'react', from: pid, k: m.k, v: String(m.v || '').slice(0, 60), to: m.to || null });
          break;
        }
        case 'leave': this.leave(pid, true); break;
        default:
          // on a TV table, the first family member who joined can also run the room from their phone
          if (!isHost && !this.isCaptain(pid)) return;
          this.hostCmd(m);
      }
    }
    hostCmd(m) {
      switch (m.t) {
        case 'opts': this.opts = Object.assign({}, this.opts, m.opts); this.pushLobby(); break;
        case 'addbot': this.addBot(m.level); this.pushLobby(); break;
        case 'botlevel': { const p = this.players.find((x) => x.pid === m.pid); if (p && p.bot) p.level = m.level; this.pushLobby(); break; }
        case 'rm': {
          const i = this.players.findIndex((x) => x.pid === m.pid);
          if (i > 0 && !this.started) { const p = this.players[i]; this.players.splice(i, 1); if (!p.bot) this.sendTo(p.pid, { t: 'kick' }); this.pushLobby(); }
          break;
        }
        case 'start': this.start(); break;
        case 'undo': this.undo(); break;
        case 'next': this.next(); break;
        case 'restart': this.restart(); break;
        case 'tolobby': this.clearTimers(); this.started = false; this.state = null; this.players = this.players.filter((p) => p.bot || p.connected); this.pushLobby(); break;
      }
    }
    leave(pid, voluntary) {
      this.spect.delete(pid);
      const p = this.players.find((x) => x.pid === pid);
      if (!p) return;
      if (!this.started) { this.players = this.players.filter((x) => x !== p); this.sysToast(p.name + ' left'); this.pushLobby(); return; }
      p.connected = false;
      this.sysToast(p.name + (voluntary ? ' left — a bot takes over' : ' disconnected — a bot is covering'));
      this.pump(true);
    }
    sysToast(text) { this.broadcast({ t: 'sys', text }); }
    toastState() { return { ev: (this._pendingEv = this._pendingEv || []) }; }
    start() {
      const g = this.game;
      if (this.started) return;
      while (this.players.length < g.min) this.addBot('medium');
      if (this.players.length > g.max) this.players = this.players.slice(0, g.max);
      this.seatPids = this.players.map((p) => p.pid);
      this.started = true;
      this.state = g.setup(this.opts, this.players.map((p) => ({ name: p.name })));
      this.version++;
      this.pushLobby();
      this.pump();
    }
    restart() {
      if (!this.started) return this.start();
      this.clearTimers();
      this.undoStack = [];
      this.state = this.game.setup(this.opts, this.seatPids.map((pid) => ({ name: this.players.find((p) => p.pid === pid).name })));
      this.version++;
      this.pump();
    }
    next() {
      if (!this.state) return;
      if (this.state.phase === 'roundEnd') { this.undoStack = []; this.game.next(this.state); this.version++; this.pump(); }
      else if (this.state.phase === 'gameOver') this.restart();
    }
    apply(seat, a) {
      if (!this.state || !a) return;
      let err;
      try { err = this.game.act(this.state, seat, a); } catch (e) { console.error(e); err = 'Something went wrong'; }
      if (err) { this.sendTo(this.seatPids[seat], { t: 'err', text: err }); return err; }
      this.version++;
      this.pump();
      return null;
    }
    botMove(s, lvl) {
      const g = this.game, st = this.state;
      for (const level of [lvl, 'easy', 'medium']) {
        let a = null;
        try { a = g.bot(g.view(st, s), level); } catch (e) { console.error('bot', e); }
        if (!a) continue;
        const ver = this.version;
        const err = this.apply(s, a);
        if (!err || this.version !== ver) return true;
      }
      // never let a stuck bot freeze the table: try again shortly
      this.timers.push(setTimeout(() => this.pump(true), 1500));
      return false;
    }
    clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; clearTimeout(this.alarmT); clearTimeout(this.waitT); clearTimeout(this.turnT); clearTimeout(this.nextT); this.waiting = false; }
    seatPlayer(s) { return this.players.find((p) => p.pid === this.seatPids[s]); }
    isBot(s) { const p = this.seatPlayer(s); return !p || p.bot || !p.connected; }
    speed() { return CR.settings.speed || 1; }
    pump(resendOnly) {
      const g = this.game, st = this.state;
      if (!st) return;
      this.timers.forEach(clearTimeout); this.timers = [];
      const ev = resendOnly ? [] : (st.ev || []).concat(this._pendingEv || []);
      if (!resendOnly) st.ev = [];
      this._pendingEv = [];
      if (!resendOnly && st.wait) {
        const w = st.wait; st.wait = 0;
        this.waiting = true;
        clearTimeout(this.waitT);
        this.waitT = setTimeout(() => { this.waiting = false; try { g.tick(st); } catch (e) { console.error(e); } this.version++; this.pump(); }, w / this.speed());
      }
      if (!resendOnly) {
        clearTimeout(this.alarmT);
        if (st.alarm) {
          const ver = this.version;
          this.alarmT = setTimeout(() => {
            if (ver !== this.version || !st.alarm) return;
            st.alarm = 0;
            try { g.tick(st); } catch (e) { console.error(e); }
            this.version++; this.pump();
          }, Math.max(0, st.alarm - Date.now()));
        }
      }
      const turns = this.waiting ? [] : g.turn(st);
      // turn timer for humans
      const T = +this.opts.timer || 0;
      const humanTurns = turns.filter((s) => !this.isBot(s));
      const key = this.version + ':' + turns.join(',');
      if (!resendOnly) {
        clearTimeout(this.turnT);
        this.deadline = null;
        if (T > 0 && humanTurns.length && this.mode === 'online') {
          this.deadline = Date.now() + T * 1000;
          const ver = this.version;
          this.turnT = setTimeout(() => {
            if (ver !== this.version) return;
            for (const s of g.turn(st)) if (!this.isBot(s)) {
              this.sysToast('Time up — auto move for ' + this.seatPlayer(s).name);
              this.botMove(s, 'medium');
              break;
            }
          }, T * 1000 + 300);
        }
      }
      // round end → auto next
      if (!resendOnly) {
        clearTimeout(this.nextT);
        this.autoNextAt = null;
        if (st.phase === 'roundEnd') {
          const d = (st.result && st.result.compact ? 4200 : 13000) / this.speed();
          this.autoNextAt = Date.now() + d;
          const ver = this.version;
          this.nextT = setTimeout(() => { if (ver === this.version) this.next(); }, d);
        }
      }
      const meta = {
        game: this.gameId, opts: this.opts, code: this.code, mode: this.mode, version: this.version, tv: this.display, undo: this.canUndo(),
        names: this.seatPids.map((pid) => { const p = this.players.find((x) => x.pid === pid) || {}; return { name: p.name, color: p.color, emoji: p.emoji, bot: !!p.bot, connected: p.connected !== false, pid }; }),
        turns, remain: this.deadline ? this.deadline - Date.now() : st.alarm ? Math.max(0, st.alarm - Date.now()) : 0, total: this.deadline ? T * 1000 : st.alarm ? st.alarmTotal || 1 : T * 1000,
        autoNext: this.autoNextAt ? this.autoNextAt - Date.now() : 0, hostPid: this.me,
        captain: this.display ? (this.players.find((p) => !p.bot && p.connected) || {}).pid || null : null,
      };
      if (!resendOnly) this.persist();
      for (const pid of this.humans()) {
        const seat = this.seatPids.indexOf(pid);
        let v;
        try { v = g.view(st, seat); } catch (e) { console.error(e); continue; }
        this.sendTo(pid, { t: 'state', v, ev, meta: Object.assign({ seat }, meta) });
      }
      if (resendOnly && !this.waiting) { /* fall through to reschedule bots */ }
      // schedule bots
      const sp = this.speed();
      turns.forEach((s, i) => {
        if (!this.isBot(s)) return;
        const p = this.seatPlayer(s);
        const lvl = p && p.bot ? p.level : 'medium';
        const ver = this.version;
        const base = st.phase === 'bet' || st.phase === 'pass' ? 500 + i * 380 : 720 + Math.random() * 650;
        this.timers.push(setTimeout(() => {
          if (ver !== this.version) return;
          this.botMove(s, lvl);
        }, base / sp));
      });
      if (g.botReact && !this.waiting) {
        for (let s = 0; s < st.n; s++) {
          if (turns.includes(s) || !this.isBot(s)) continue;
          const p = this.seatPlayer(s);
          const ver = this.version;
          this.timers.push(setTimeout(() => {
            if (ver !== this.version) return;
            let a = null;
            try { a = g.botReact(g.view(st, s), p && p.bot ? p.level : 'medium'); } catch (e) {}
            if (a) this.apply(s, a);
          }, (600 + Math.random() * 1400) / sp));
        }
      }
    }
    pauseAutoNext() { clearTimeout(this.nextT); this.autoNextAt = null; }
    close() { this.closed = true; clearTimeout(this.saveT); try { localStorage.removeItem('darbar.room'); } catch (e) {} this.clearTimers(); if (this.net) this.net.close(); }
  }
  CR.Host = Host;
})();
