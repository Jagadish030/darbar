/* Transports: PeerJS (default, zero setup) or Supabase Realtime (if configured) */
(function () {
  const CR = window.CR;
  const PREFIX = 'darbar-room-';
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  CR.newCode = () => Array.from({ length: 5 }, () => ALPHA[CR.rint(ALPHA.length)]).join('');
  const cfg = () => window.DARBAR_CONFIG || {};
  const ice = () => {
    const c = cfg();
    const list = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
    (c.turn || []).forEach((t) => list.push(t));
    return list;
  };
  const useSupabase = () => { const c = cfg(); return !!(c.supabaseUrl && c.supabaseKey && window.supabase); };

  /* ---------- PeerJS ---------- */
  class PeerHost {
    constructor() { this.conns = new Map(); }
    start(code, onMsg, onLeave) {
      this.onMsg = onMsg; this.onLeave = onLeave;
      return new Promise((res, rej) => {
        const p = (this.peer = new Peer(PREFIX + code, { config: { iceServers: ice() }, debug: 0 }));
        let opened = false;
        p.on('open', () => { opened = true; res(code); });
        p.on('error', (e) => { if (!opened) rej(e); else console.warn('peer', e.type); });
        p.on('disconnected', () => { try { p.reconnect(); } catch (e) {} });
        p.on('connection', (conn) => {
          conn.on('data', (m) => {
            if (m && m.t === 'hello') { conn._pid = m.pid; const old = this.conns.get(m.pid); if (old && old !== conn) try { old.close(); } catch (e) {} this.conns.set(m.pid, conn); }
            if (conn._pid) this.onMsg(conn._pid, m);
          });
          conn.on('close', () => { if (conn._pid && this.conns.get(conn._pid) === conn) { this.conns.delete(conn._pid); this.onLeave(conn._pid); } });
          conn.on('error', () => {});
        });
      });
    }
    send(pid, m) { const c = this.conns.get(pid); if (c && c.open) try { c.send(m); } catch (e) {} }
    close() { try { this.peer && this.peer.destroy(); } catch (e) {} }
  }
  class PeerClient {
    connect(code, onMsg, onClose) {
      return new Promise((res, rej) => {
        const p = (this.peer = new Peer(undefined, { config: { iceServers: ice() }, debug: 0 }));
        let done = false;
        const fail = (msg) => { if (!done) { done = true; rej(new Error(msg)); try { p.destroy(); } catch (e) {} } };
        const timer = setTimeout(() => fail('Could not reach the room. Check the code and your connection.'), 15000);
        p.on('error', (e) => { if (e.type === 'peer-unavailable') fail('Room ' + code + ' not found.'); else if (!done) fail('Connection problem (' + e.type + ').'); else if (onClose) onClose(e.type); });
        p.on('open', () => {
          const c = (this.conn = p.connect(PREFIX + code, { reliable: true, serialization: 'json' }));
          c.on('open', () => { clearTimeout(timer); done = true; res(); });
          c.on('data', (m) => onMsg(m));
          c.on('close', () => onClose && onClose('closed'));
          c.on('error', () => {});
        });
      });
    }
    send(m) { if (this.conn && this.conn.open) try { this.conn.send(m); } catch (e) {} }
    close() { try { this.peer && this.peer.destroy(); } catch (e) {} }
  }

  /* ---------- Supabase Realtime broadcast ---------- */
  let sb = null;
  const client = () => (sb = sb || window.supabase.createClient(cfg().supabaseUrl, cfg().supabaseKey));
  class SbHost {
    start(code, onMsg, onLeave) {
      this.ch = client().channel(PREFIX + code, { config: { broadcast: { self: false }, presence: { key: 'host' } } });
      this.ch.on('broadcast', { event: 'c2h' }, ({ payload }) => onMsg(payload.from, payload.m));
      this.ch.on('presence', { event: 'leave' }, ({ key }) => { if (key !== 'host') onLeave(key); });
      return new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('Realtime connection timed out')), 12000);
        this.ch.subscribe((s) => { if (s === 'SUBSCRIBED') { clearTimeout(t); this.ch.track({ host: true }); res(code); } else if (s === 'CHANNEL_ERROR') { clearTimeout(t); rej(new Error('Realtime error')); } });
      });
    }
    send(pid, m) { this.ch.send({ type: 'broadcast', event: 'h2c', payload: { to: pid, m } }); }
    close() { try { client().removeChannel(this.ch); } catch (e) {} }
  }
  class SbClient {
    connect(code, onMsg, onClose) {
      const pid = CR.profile.id;
      this.pid = pid;
      this.ch = client().channel(PREFIX + code, { config: { broadcast: { self: false }, presence: { key: pid } } });
      this.ch.on('broadcast', { event: 'h2c' }, ({ payload }) => { if (payload.to === pid || payload.to === '*') onMsg(payload.m); });
      this.ch.on('presence', { event: 'leave' }, ({ key }) => { if (key === 'host' && onClose) onClose('host left'); });
      return new Promise((res, rej) => {
        let ok = false;
        const t = setTimeout(() => { if (!ok) rej(new Error('Room ' + code + ' not found.')); }, 9000);
        this.ch.on('presence', { event: 'sync' }, () => {
          const st = this.ch.presenceState();
          if (st.host && !ok) { ok = true; clearTimeout(t); res(); }
        });
        this.ch.subscribe((s) => { if (s === 'SUBSCRIBED') this.ch.track({ pid }); });
      });
    }
    send(m) { this.ch && this.ch.send({ type: 'broadcast', event: 'c2h', payload: { from: this.pid, m } }); }
    close() { try { client().removeChannel(this.ch); } catch (e) {} }
  }

  /* ---------- same-device tabs (BroadcastChannel) — add ?net=local to the URL ---------- */
  class BCHost {
    start(code, onMsg, onLeave) {
      this.ch = new BroadcastChannel(PREFIX + code);
      this.ch.onmessage = (e) => { const d = e.data; if (d.dir === 'c2h') onMsg(d.from, d.m); else if (d.dir === 'bye') onLeave(d.from); else if (d.dir === 'ping') this.ch.postMessage({ dir: 'pong' }); };
      return Promise.resolve(code);
    }
    send(pid, m) { this.ch.postMessage({ dir: 'h2c', to: pid, m }); }
    close() { try { this.ch.postMessage({ dir: 'hostbye' }); this.ch.close(); } catch (e) {} }
  }
  class BCClient {
    connect(code, onMsg, onClose) {
      this.pid = CR.profile.id;
      this.ch = new BroadcastChannel(PREFIX + code);
      return new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('Room ' + code + ' not found.')), 2500);
        this.ch.onmessage = (e) => {
          const d = e.data;
          if (d.dir === 'pong') { clearTimeout(t); res(); }
          else if (d.dir === 'h2c' && d.to === this.pid) onMsg(d.m);
          else if (d.dir === 'hostbye') onClose && onClose('host');
        };
        this.ch.postMessage({ dir: 'ping' });
      });
    }
    send(m) { this.ch.postMessage({ dir: 'c2h', from: this.pid, m }); }
    close() { try { this.ch.postMessage({ dir: 'bye', from: this.pid }); this.ch.close(); } catch (e) {} }
  }
  const useBC = () => /[?&]net=local/.test(location.search);

  CR.net = {
    host() { return useBC() ? new BCHost() : useSupabase() ? new SbHost() : new PeerHost(); },
    client() { return useBC() ? new BCClient() : useSupabase() ? new SbClient() : new PeerClient(); },
    kind() { return useBC() ? 'Same-device tabs' : useSupabase() ? 'Supabase Realtime' : 'Peer-to-peer'; },
  };
})();
