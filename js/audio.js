// Nebula Smash: synthesized sfx + procedural music (Web Audio, no assets).
(function () {
  'use strict';
  const G = window.G;

  let ctx = null, master, sfxBus, musicBus, noiseBuf;
  let muted = false, mode = 'off', timer = null;
  const modeGain = {};
  const lastFire = {};
  let voices = [];           // end times of live sfx, to cap polyphony
  const MAX_VOICES = 24;

  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // ---------- primitives ----------
  function tone(dest, type, f0, f1, t, dur, vol, att, lp) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const a = att || 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = o;
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = lp;
      o.connect(f); out = f;
    }
    out.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dest, ftype, f0, f1, t, dur, vol) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = ftype;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5, dur + 0.02);
  }

  // notes in semitones from `base`, one blip each `gap` seconds
  function arp(type, base, steps, t, gap, len, vol) {
    steps.forEach((s, i) => tone(sfxBus, type, hz(base + s), 0, t + i * gap, len, vol));
  }

  // ---------- sfx (each returns its approximate duration) ----------
  const PENTA = [0, 2, 4, 7, 9];
  const SFX = {
    launch: t => { tone(sfxBus, 'sine', 300, 1000, t, 0.14, 0.4); noise(sfxBus, 'highpass', 3000, 6000, t, 0.08, 0.1); return 0.15; },
    paddle: t => { tone(sfxBus, 'triangle', 260, 120, t, 0.09, 0.55); tone(sfxBus, 'square', 520, 300, t, 0.04, 0.12); return 0.1; },
    wall: t => { tone(sfxBus, 'triangle', 540, 420, t, 0.05, 0.22); return 0.06; },
    brick: t => { tone(sfxBus, 'square', 760, 560, t, 0.07, 0.2); noise(sfxBus, 'highpass', 4000, 0, t, 0.03, 0.15); return 0.08; },
    brickBreak: (t, c) => {
      const i = Math.min(Math.max((c | 0) - 1, 0), 10);          // 2 octaves of pentatonic, then capped
      const m = 72 + Math.floor(i / 5) * 12 + PENTA[i % 5];
      tone(sfxBus, 'square', hz(m), 0, t, 0.13, 0.22);
      tone(sfxBus, 'triangle', hz(m + 12), 0, t, 0.17, 0.2);
      noise(sfxBus, 'bandpass', 2500, 800, t, 0.07, 0.25);
      return 0.18;
    },
    steel: t => { tone(sfxBus, 'sine', 1250, 1200, t, 0.12, 0.3); tone(sfxBus, 'sine', 1870, 1850, t, 0.09, 0.2); noise(sfxBus, 'highpass', 5000, 0, t, 0.03, 0.2); return 0.13; },
    explosion: t => {
      noise(sfxBus, 'lowpass', 3000, 90, t, 0.55, 0.9);
      tone(sfxBus, 'sine', 130, 35, t, 0.45, 0.8);
      return 0.6;
    },
    powerup: t => { arp('square', 72, [0, 4, 7, 12], t, 0.055, 0.1, 0.2); return 0.3; },
    powerdown: t => { tone(sfxBus, 'sawtooth', 600, 120, t, 0.35, 0.22, 0.004, 2000); return 0.36; },
    laser: t => { tone(sfxBus, 'sawtooth', 1600, 260, t, 0.1, 0.18, 0.003, 4000); return 0.11; },
    shield: t => { tone(sfxBus, 'sine', 500, 1100, t, 0.18, 0.35); tone(sfxBus, 'triangle', 1000, 2200, t, 0.14, 0.15); return 0.2; },
    coin: t => { tone(sfxBus, 'square', hz(83), 0, t, 0.06, 0.18); tone(sfxBus, 'square', hz(88), 0, t + 0.06, 0.16, 0.18); return 0.24; },
    extraLife: t => { arp('square', 72, [0, 4, 7, 12, 16, 19], t, 0.075, 0.14, 0.2); arp('triangle', 60, [0, 4, 7, 12, 16, 19], t, 0.075, 0.2, 0.25); return 0.65; },
    lifeLost: t => { tone(sfxBus, 'sawtooth', 500, 50, t, 0.55, 0.3, 0.005, 1500); noise(sfxBus, 'lowpass', 1500, 100, t, 0.4, 0.4); return 0.6; },
    levelClear: t => { arp('square', 67, [0, 4, 7, 12, 7, 12, 16, 19], t, 0.09, 0.16, 0.2); arp('triangle', 55, [0, 4, 7, 12, 7, 12, 16, 19], t, 0.09, 0.22, 0.25); return 1; },
    gameOver: t => { arp('sawtooth', 64, [0, -2, -4, -7, -12], t, 0.2, 0.35, 0.18); return 1.3; },
    boss: t => {
      tone(sfxBus, 'sawtooth', 70, 45, t, 1.1, 0.4, 0.05, 500);
      for (let i = 0; i < 3; i++) tone(sfxBus, 'square', i % 2 ? 330 : 440, 0, t + i * 0.3, 0.22, 0.14, 0.01, 1500);
      noise(sfxBus, 'lowpass', 200, 800, t, 1, 0.3);
      return 1.2;
    },
    bossHit: t => { noise(sfxBus, 'bandpass', 1800, 500, t, 0.12, 0.5); tone(sfxBus, 'square', 260, 70, t, 0.14, 0.35, 0.003, 1800); return 0.15; },
    bossDown: t => {
      noise(sfxBus, 'lowpass', 4000, 60, t, 1.2, 1);
      tone(sfxBus, 'sine', 150, 30, t, 1, 0.9);
      arp('square', 60, [0, 4, 7, 12, 16, 19, 24], t + 0.4, 0.09, 0.3, 0.22);
      return 1.5;
    },
    stun: t => {
      const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 90;
      l.frequency.value = 28; lg.gain.value = 40;
      l.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g); g.connect(sfxBus);
      o.start(t); l.start(t); o.stop(t + 0.37); l.stop(t + 0.37);
      return 0.37;
    },
    event: t => { for (let i = 0; i < 2; i++) { tone(sfxBus, 'triangle', 620, 0, t + i * 0.16, 0.12, 0.3); tone(sfxBus, 'triangle', 830, 0, t + i * 0.16 + 0.07, 0.1, 0.25); } return 0.4; },
    menu: t => { tone(sfxBus, 'sine', 640, 700, t, 0.05, 0.25); return 0.06; },
    select: t => { arp('square', 76, [0, 7], t, 0.06, 0.1, 0.2); return 0.2; },
    buy: t => { arp('square', 79, [0, 5, 12], t, 0.06, 0.12, 0.2); noise(sfxBus, 'highpass', 6000, 0, t, 0.05, 0.12); return 0.3; },
    error: t => { tone(sfxBus, 'square', 170, 0, t, 0.1, 0.2, 0.004, 1200); tone(sfxBus, 'square', 130, 0, t + 0.12, 0.16, 0.2, 0.004, 1200); return 0.3; },
    start: t => { tone(sfxBus, 'sawtooth', 200, 900, t, 0.3, 0.2, 0.01, 3000); arp('square', 72, [0, 4, 7, 12], t + 0.25, 0.07, 0.25, 0.2); return 0.7; },
  };
  const MIN_GAP = { wall: 0.04, brick: 0.03, brickBreak: 0.03, coin: 0.05, laser: 0.05, paddle: 0.04, steel: 0.04, menu: 0.03 };

  G.sfx = function (name, arg) {
    try {
      const fn = SFX[name];
      if (!ctx || !fn || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (now - (lastFire[name] || -1) < (MIN_GAP[name] || 0.02)) return;
      voices = voices.filter(e => e > now);
      if (voices.length >= MAX_VOICES) return;
      lastFire[name] = now;
      voices.push(now + fn(now + 0.005, arg));
    } catch (e) { /* audio must never break the game */ }
  };

  // ---------- music ----------
  const MIN = [0, 3, 7], MAJ = [0, 4, 7];
  const m_ = r => [r, MIN], M_ = r => [r, MAJ];
  const SONGS = {
    play: {
      bpm: 120,
      prog: [
        [m_(57), M_(53), M_(60), M_(55), m_(57), M_(53), M_(55), M_(55)],
        [M_(53), M_(55), m_(57), m_(57), M_(53), M_(55), M_(60), M_(52)],
      ],
    },
    boss: {
      bpm: 140,
      prog: [
        [m_(50), M_(46), m_(55), M_(57), m_(50), M_(46), M_(48), M_(57)],
        [m_(50), m_(50), M_(46), M_(46), m_(43), m_(43), M_(45), M_(45)],
      ],
    },
    menu: {
      bpm: 96,
      prog: [
        [m_(57), m_(57), M_(53), M_(53), M_(60), M_(60), M_(55), M_(55)],
        [M_(53), M_(53), M_(55), M_(55), m_(57), m_(57), m_(52), m_(52)],
      ],
    },
  };
  // lead motifs: [step, chord tone index (3 = octave of the root), length in steps]
  const LEAD = [
    [[0, 2, 3], [3, 1, 1], [4, 2, 2], [6, 3, 2], [8, 2, 3], [11, 1, 1], [12, 0, 4]],
    [[0, 3, 2], [2, 2, 2], [4, 1, 3], [8, 2, 2], [10, 3, 2], [12, 2, 4]],
  ];

  const kick = (d, t, v) => { tone(d, 'sine', 150, 45, t, 0.17, v); };
  const snare = (d, t, v) => { noise(d, 'bandpass', 1900, 0, t, 0.13, v); tone(d, 'triangle', 200, 130, t, 0.08, v * 0.5); };
  const hat = (d, t, v) => { noise(d, 'highpass', 7500, 0, t, 0.035, v); };

  function playStep(name, s, t, sd, d) {
    const song = SONGS[name];
    const bar = Math.floor(s / 16), st = s % 16;
    const [root, q] = song.prog[Math.floor(bar / 8) % 2][bar % 8];
    const tones = [q[0], q[1], q[2], 12].map(i => root + i);
    let bm = root; while (bm >= 44) bm -= 12;
    const fill = bar % 8 === 7 && st >= 12;

    if (name === 'play') {
      if (st % 4 === 0) kick(d, t, 0.9);
      if (st === 4 || st === 12) { snare(d, t, 0.45); noise(d, 'highpass', 1200, 0, t, 0.1, 0.2); }
      if (fill && st % 2 === 0) snare(d, t, 0.25);
      if (st % 4 === 2) hat(d, t, 0.2); else if (bar % 4 === 3 && st % 2) hat(d, t, 0.1);
      if (st % 2 === 0) tone(d, 'sawtooth', hz(bm + [0, 0, 12, 0, 0, 12, 0, 12][st / 2]), 0, t, sd * 1.9, 0.5, 0.004, 700);
      tone(d, 'square', hz(tones[[0, 1, 2, 1][st % 4]] + 12), 0, t, sd * 0.8, 0.12, 0.003, 2500);
      if (st === 0) tones.slice(0, 3).forEach(m => tone(d, 'triangle', hz(m), 0, t, sd * 16, 0.12, 0.25));
      if (bar % 8 >= 4) for (const [ls, ti, len] of LEAD[bar % 2]) if (ls === st) tone(d, 'square', hz(tones[ti] + 12), 0, t, sd * len * 0.9, 0.2, 0.01, 3500);
    } else if (name === 'boss') {
      if (st % 4 === 0 || (bar % 2 && st === 10)) kick(d, t, 1);
      if (st === 4 || st === 12) { snare(d, t, 0.5); noise(d, 'highpass', 1200, 0, t, 0.1, 0.25); }
      if (fill && st % 2 === 0) snare(d, t, 0.3);
      if (st % 2 === 0) hat(d, t, 0.22); else hat(d, t, 0.08);
      tone(d, 'sawtooth', hz(bm + (st % 8 === 7 ? 12 : 0)), 0, t, sd * 0.85, 0.55, 0.003, 600);
      tone(d, 'sawtooth', hz(tones[[0, 1, 2, 3][st % 4]] + 12), 0, t, sd * 0.6, 0.1, 0.003, 2200);
      if (st === 0) tones.slice(0, 3).forEach(m => tone(d, 'triangle', hz(m), 0, t, sd * 16, 0.12, 0.15));
      if (bar % 4 >= 2 && [0, 3, 6, 10, 12].includes(st)) tone(d, 'square', hz(tones[st % 3] + 12), 0, t, sd * 2, 0.18, 0.005, 3000);
    } else {
      if (st % 8 === 0) kick(d, t, 0.5);
      if (st % 4 === 2) hat(d, t, 0.1);
      if (st === 0) tone(d, 'sawtooth', hz(bm), 0, t, sd * 14, 0.35, 0.05, 400);
      if (st === 0) tones.slice(0, 3).forEach(m => tone(d, 'triangle', hz(m), 0, t, sd * 16, 0.14, 0.4));
      if (st % 2 === 0) {
        const m = tones[[0, 1, 2, 3, 2, 3, 1, 2][st / 2]] + 12;
        tone(d, 'triangle', hz(m), 0, t, sd * 1.8, 0.3, 0.004);
        tone(d, 'sine', hz(m), 0, t + sd * 3, sd * 1.8, 0.12, 0.004);
      }
    }
  }

  let step = 0, nextT = 0, scheduledMode = 'off';
  function schedule() {
    if (!ctx || mode === 'off') return;
    const now = ctx.currentTime;
    if (ctx.state !== 'running') { nextT = 0; return; }
    if (scheduledMode !== mode || nextT < now - 0.3) { scheduledMode = mode; step = 0; nextT = now + 0.05; }
    const sd = 60 / SONGS[mode].bpm / 4;
    while (nextT < now + 0.1) {
      playStep(mode, step++, nextT, sd, modeGain[mode]);
      nextT += sd;
    }
  }

  function applyMode() {
    if (!ctx) return;
    for (const k in modeGain) modeGain[k].gain.setTargetAtTime(k === mode ? 1 : 0, ctx.currentTime, 0.35);
  }

  G.music.setMode = function (m) {
    if (m !== 'menu' && m !== 'play' && m !== 'boss') m = 'off';
    mode = m;
    applyMode();
  };

  // ---------- audio context ----------
  function applyMute() {
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
  }

  G.audio.setMuted = function (b) { muted = !!b; applyMute(); };

  G.audio.unlock = function () {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        // iOS: play even when the silent switch is on
        if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch (e) { /* older iOS */ }
        ctx = G.audio.ctx = new AC();
        master = ctx.createGain();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 6;
        comp.attack.value = 0.003; comp.release.value = 0.15;
        sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9;
        musicBus = ctx.createGain(); musicBus.gain.value = 0.22;
        sfxBus.connect(master); musicBus.connect(master);
        master.connect(comp); comp.connect(ctx.destination);
        const n = ctx.sampleRate | 0;
        noiseBuf = ctx.createBuffer(1, n, n);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        for (const k in SONGS) { modeGain[k] = ctx.createGain(); modeGain[k].gain.value = 0; modeGain[k].connect(musicBus); }
        applyMute(); applyMode();
        timer = setInterval(schedule, 25);
      }
      // iOS also reports 'interrupted' after backgrounding
      if (ctx.state !== 'running') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* no audio available: stay silent */ }
  };

  G.audio.ctx = null;
})();
