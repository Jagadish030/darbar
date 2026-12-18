/* Local settings, profile, stats */
(function () {
  const CR = window.CR;
  const KEY = 'darbar.v1';
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const COLORS = [['#c9a45c', '#7a5a22'], ['#d0566a', '#7a1f30'], ['#4f8fd6', '#1d3f7a'], ['#4fb487', '#1b5a3e'], ['#a575d6', '#4a2a7a'], ['#e08a4f', '#7a3d14'], ['#5bbdc4', '#1d5a60'], ['#8c8f96', '#3a3c40']];
  CR.AV_COLORS = COLORS;
  const def = {
    profile: { id: 'p' + Math.random().toString(36).slice(2, 10), name: '', color: CR.rint ? CR.rint(COLORS.length) : 0, emoji: '' },
    settings: { table: 'emerald', face: 'classic', back: 'royal', sound: true, haptics: true, speed: 1, gfx: 'auto' },
    stats: {}, history: [], lastOpts: {}, family: { players: {}, nights: [] }, toured: {},
  };
  const data = Object.assign({}, def, ls.get(KEY) || {});
  data.profile = Object.assign({}, def.profile, data.profile || {});
  data.settings = Object.assign({}, def.settings, data.settings || {});
  // testing on one device (?net=local): each tab is its own player
  if (/[?&]net=local/.test(location.search)) {
    let t = sessionStorage.getItem('darbar.tab');
    if (!t) { t = Math.random().toString(36).slice(2, 6); sessionStorage.setItem('darbar.tab', t); }
    data.profile = Object.assign({}, data.profile, { id: data.profile.id + '-' + t });
  }
  CR.store = data;
  CR.settings = data.settings;
  CR.profile = data.profile;
  CR.save = function () { ls.set(KEY, data); };
  /* Auto graphics: older / low-memory phones get the battery-saver look */
  CR.lowEnd = function () {
    const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
    return mem <= 2 || cores <= 2 || (mem <= 3 && cores <= 4);
  };
  CR.applyTheme = function () {
    const s = data.settings, b = document.body;
    b.className = b.className.replace(/\b(table|face|back)-\S+/g, '').trim();
    b.classList.add('table-' + s.table, 'face-' + s.face, 'back-' + s.back);
    const low = s.gfx === 'low' || ((s.gfx || 'auto') === 'auto' && CR.lowEnd());
    b.classList.toggle('lowfx', low);
  };
  /* Family scoreboard: every finished game is recorded for the people (not bots) at the table */
  CR.recordFamily = function (gameId, names, winners, players) {
    const F = (data.family = data.family || { players: {}, nights: [] });
    const teamGame = players && players.some((p) => p && p.team != null);
    const isWin = (s) => winners.includes(s) || (teamGame && players[s] && winners.some((w) => players[w] && players[w].team === players[s].team));
    const humans = names.map((n, s) => ({ n, s })).filter((x) => x.n && !x.n.bot && x.n.name);
    if (!humans.length) return;
    const wonNames = [];
    humans.forEach(({ n, s }) => {
      const r = (F.players[n.name] = F.players[n.name] || { played: 0, won: 0 });
      r.played++;
      if (isWin(s)) { r.won++; wonNames.push(n.name); }
    });
    const d = new Date().toISOString().slice(0, 10);
    let night = F.nights.find((x) => x.d === d);
    if (!night) { night = { d, games: [] }; F.nights.unshift(night); F.nights = F.nights.slice(0, 60); }
    night.games.push({ g: gameId, w: wonNames, p: humans.map((x) => x.n.name) });
    CR.save();
  };
  CR.recordResult = function (gameId, won, place, players) {
    const st = (data.stats[gameId] = data.stats[gameId] || { played: 0, won: 0 });
    st.played++; if (won) st.won++;
    data.history.unshift({ g: gameId, won: !!won, t: Date.now(), p: players });
    data.history = data.history.slice(0, 40);
    CR.save();
  };
  CR.initials = function (name) {
    const p = (name || '?').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase();
  };
  CR.avatarHTML = function (pl) {
    const c = COLORS[(pl.color || 0) % COLORS.length];
    return `<div class="av" style="--c1:${c[0]};--c2:${c[1]}">${pl.emoji ? '<span class="em">' + pl.emoji + '</span>' : CR.initials(pl.name)}</div>`;
  };
})();
