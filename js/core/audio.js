/* Synthesised sound design — no audio files needed */
(function () {
  const CR = window.CR;
  let ctx = null, master = null, noiseBuf = null;
  function init() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) { return false; }
  }
  function noise(t, dur, f1, f2, q, vol, type) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.02);
  }
  function tone(t, freq, dur, vol, type, glide) {
    const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  const S = {
    flick(t) { noise(t, 0.09, 5200, 1600, 0.9, 0.35); },
    place(t) { noise(t, 0.06, 2600, 900, 0.7, 0.4); tone(t, 140, 0.06, 0.12, 'sine', 80); },
    deal(t, n) { for (let i = 0; i < Math.min(n || 8, 14); i++) S.flick(t + i * 0.06); },
    shuffle(t) { for (let i = 0; i < 18; i++) noise(t + i * 0.028, 0.05, 4200 + Math.random() * 1500, 2000, 1.1, 0.18); },
    chip(t) { tone(t, 2600, 0.08, 0.12, 'triangle'); tone(t + 0.035, 3300, 0.07, 0.09, 'triangle'); noise(t, 0.03, 6000, 4000, 2, 0.08); },
    chips(t) { for (let i = 0; i < 6; i++) S.chip(t + i * 0.05 + Math.random() * 0.02); },
    turn(t) { tone(t, 880, 0.16, 0.08, 'sine'); tone(t + 0.09, 1320, 0.22, 0.06, 'sine'); },
    win(t) { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(t + i * 0.09, f, 0.5, 0.09, 'triangle')); },
    lose(t) { tone(t, 330, 0.3, 0.08, 'triangle', 220); },
    pop(t) { tone(t, 600, 0.09, 0.1, 'sine', 1200); },
    splat(t) { noise(t, 0.25, 900, 120, 0.6, 0.45, 'lowpass'); tone(t, 90, 0.18, 0.2, 'sine', 50); },
    whoosh(t) { noise(t, 0.35, 400, 3000, 0.8, 0.18); },
    error(t) { tone(t, 180, 0.12, 0.08, 'square', 150); },
    msg(t) { tone(t, 1240, 0.08, 0.06, 'sine'); tone(t + 0.07, 1660, 0.1, 0.05, 'sine'); },
    flip(t) { noise(t, 0.07, 3000, 6000, 1.2, 0.25); },
  };
  CR.sfx = function (name, arg) {
    if (!CR.settings || !CR.settings.sound) return;
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    const f = S[name];
    if (f) try { f(ctx.currentTime + 0.01, arg); } catch (e) {}
  };
  CR.haptic = function (ms) { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; if (CR.settings && CR.settings.haptics && navigator.vibrate) try { navigator.vibrate(ms || 12); } catch (e) {} };
  CR.unlockAudio = function () { if (init() && ctx.state === 'suspended') ctx.resume(); };
})();
