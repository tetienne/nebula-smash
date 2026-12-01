// Nebula Smash: synthesized space-battle sfx + procedural synth-orchestra music (Web Audio, no assets).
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

  function noise(dest, ftype, f0, f1, t, dur, vol, att, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = ftype;
    if (q) f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (att) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); }
    else g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5, dur + 0.02);
  }

  // detuned sawtooth ensemble: brass when the filter opens fast, strings with a slow swell
  function ens(dest, m, t, dur, vol, att, lp, open) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.Q.value = 1.2;
    if (open) {
      f.frequency.setValueAtTime(lp * 0.15, t);
      f.frequency.linearRampToValueAtTime(lp, t + open);
      f.frequency.exponentialRampToValueAtTime(lp * 0.4, t + dur);
    } else f.frequency.value = lp;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + att);
    g.gain.setValueAtTime(vol, t + Math.max(att, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(dest);
    for (const det of [-10, 0, 9]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.02);
    }
  }
  const brass = (d, m, t, dur, vol) => ens(d, m, t, dur, vol, 0.03, 3200, 0.08);
  const strings = (d, m, t, dur, vol) => ens(d, m, t, dur, vol, Math.min(0.5, dur * 0.3), 1500, 0);

  // notes in semitones from `base`, one blip each `gap` seconds
  function arp(type, base, steps, t, gap, len, vol) {
    steps.forEach((s, i) => tone(sfxBus, type, hz(base + s), 0, t + i * gap, len, vol));
  }
  function fanfare(base, steps, t, gap, len, vol) {
    steps.forEach((s, i) => brass(sfxBus, base + s, t + i * gap, len, vol));
  }

  // explosion: noise blast + sub drop + debris crackle
  function boom(t, size) {
    noise(sfxBus, 'lowpass', 3500, 60, t, 0.5 + size * 0.5, 0.5 + size * 0.4);
    tone(sfxBus, 'sine', 120, 28, t, 0.35 + size * 0.4, 0.5 + size * 0.4);
    for (let i = 0; i < 2 + size * 5; i++) noise(sfxBus, 'bandpass', 1500 + Math.random() * 3500, 0, t + 0.05 + Math.random() * 0.35 * (1 + size), 0.03, 0.12 + size * 0.1, 0, 4);
  }

  // ---------- sfx (each returns its approximate duration) ----------
  const PENTA = [0, 2, 4, 7, 9];
  const SFX = {
    // blaster shot
    launch: t => {
      tone(sfxBus, 'sawtooth', 1900, 220, t, 0.16, 0.2, 0.002, 5000);
      tone(sfxBus, 'square', 1400, 180, t, 0.12, 0.08, 0.002, 3500);
      tone(sfxBus, 'sine', 130, 50, t, 0.12, 0.35);
      return 0.17;
    },
    // deflector shield on the paddle
    // rel: -1..1 across the paddle, edges a touch higher
    paddle: (t, rel) => {
      const k = 1 + 0.15 * Math.abs(rel || 0);
      tone(sfxBus, 'sine', 230 * k, 90 * k, t, 0.12, 0.5);
      tone(sfxBus, 'sawtooth', 760 * k, 360 * k, t, 0.08, 0.09, 0.003, 2600);
      noise(sfxBus, 'bandpass', 1400, 500, t, 0.06, 0.12, 0, 2);
      return 0.13;
    },
    wall: t => { tone(sfxBus, 'triangle', 880, 620, t, 0.05, 0.13); return 0.06; },
    // armour plate dented
    brick: t => {
      noise(sfxBus, 'bandpass', 1500, 600, t, 0.08, 0.32, 0, 3);
      tone(sfxBus, 'square', 300, 150, t, 0.08, 0.13, 0.002, 1800);
      return 0.09;
    },
    // small explosion; pitch still climbs with the combo so chains feel rewarding
    brickBreak: (t, c) => {
      const i = Math.min(Math.max((c | 0) - 1, 0), 10);
      const m = 72 + Math.floor(i / 5) * 12 + PENTA[i % 5];
      noise(sfxBus, 'lowpass', 3200, 150, t, 0.26, 0.38);
      tone(sfxBus, 'sine', 150, 40, t, 0.2, 0.42);
      tone(sfxBus, 'sawtooth', hz(m), 0, t, 0.12, 0.09, 0.003, 3500);
      tone(sfxBus, 'triangle', hz(m + 12), 0, t, 0.15, 0.13);
      return 0.27;
    },
    // ricochet off armour
    steel: t => { tone(sfxBus, 'sine', 2600, 900, t, 0.2, 0.17); noise(sfxBus, 'highpass', 5000, 0, t, 0.03, 0.2); return 0.21; },
    explosion: t => { boom(t, 1); return 1; },
    powerup: t => { fanfare(67, [0, 4, 7, 12], t, 0.06, 0.18, 0.12); arp('triangle', 79, [0, 4, 7, 12], t, 0.06, 0.12, 0.12); return 0.4; },
    powerdown: t => { tone(sfxBus, 'sawtooth', 600, 120, t, 0.35, 0.22, 0.004, 2000); return 0.36; },
    // twin blaster cannons
    laser: t => {
      tone(sfxBus, 'sawtooth', 2400, 300, t, 0.11, 0.14, 0.002, 6000);
      tone(sfxBus, 'square', 1800, 240, t + 0.015, 0.09, 0.07, 0.002, 4000);
      return 0.12;
    },
    // force field
    shield: t => {
      tone(sfxBus, 'sine', 300, 900, t, 0.3, 0.28);
      tone(sfxBus, 'sine', 304, 912, t, 0.3, 0.22);
      noise(sfxBus, 'bandpass', 800, 3000, t, 0.25, 0.08, 0.05, 2);
      return 0.31;
    },
    coin: t => { tone(sfxBus, 'square', hz(83), 0, t, 0.06, 0.18); tone(sfxBus, 'square', hz(88), 0, t + 0.06, 0.16, 0.18); return 0.24; },
    extraLife: t => {
      fanfare(60, [0, 4, 7], t, 0.1, 0.2, 0.13);
      [72, 76, 79].forEach(m => brass(sfxBus, m, t + 0.3, 0.6, 0.09));
      return 0.95;
    },
    // hull hit: rumble and power drop, not scary
    lifeLost: t => {
      noise(sfxBus, 'lowpass', 2500, 80, t, 0.7, 0.55);
      tone(sfxBus, 'sawtooth', 420, 45, t, 0.7, 0.26, 0.005, 1200);
      return 0.72;
    },
    // jump to hyperspace: rising whoosh, then a victory brass call
    levelClear: t => {
      noise(sfxBus, 'bandpass', 200, 6000, t, 1.6, 0.3, 1.0, 1.5);
      tone(sfxBus, 'sawtooth', 70, 900, t, 1.4, 0.14, 0.8, 2200);
      fanfare(67, [0, 5, 9, 12], t + 0.1, 0.11, 0.2, 0.12);
      [72, 76, 79].forEach(m => brass(sfxBus, m, t + 0.55, 0.9, 0.08));
      return 1.6;
    },
    gameOver: t => {
      fanfare(52, [12, 10, 8, 7], t, 0.32, 0.45, 0.13);
      tone(sfxBus, 'sine', hz(40) * 1.04, hz(40), t + 1.28, 1.2, 0.6);
      return 2.4;
    },
    // red alert klaxon + war drums
    boss: t => {
      for (let i = 0; i < 3; i++) {
        tone(sfxBus, 'sawtooth', 500, 760, t + i * 0.42, 0.34, 0.14, 0.03, 2200);
        tone(sfxBus, 'sine', 140, 60, t + i * 0.42, 0.35, 0.6);
      }
      tone(sfxBus, 'sawtooth', 55, 42, t, 1.4, 0.3, 0.05, 400);
      return 1.4;
    },
    bossHit: t => {
      noise(sfxBus, 'lowpass', 3000, 200, t, 0.2, 0.5);
      tone(sfxBus, 'square', 200, 60, t, 0.16, 0.26, 0.003, 1500);
      tone(sfxBus, 'sine', 90, 40, t, 0.2, 0.45);
      return 0.21;
    },
    // chain of explosions, then the victory fanfare
    bossDown: t => {
      boom(t, 1); boom(t + 0.3, 0.6); boom(t + 0.65, 1);
      fanfare(60, [0, 4, 7, 12], t + 1, 0.12, 0.24, 0.14);
      [64, 67, 72, 76].forEach(m => brass(sfxBus, m, t + 1.48, 1.2, 0.08));
      return 2.7;
    },
    // EMP buzz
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
    // incoming transmission
    event: t => {
      noise(sfxBus, 'bandpass', 2000, 900, t, 0.12, 0.12, 0, 6);
      for (let i = 0; i < 2; i++) { tone(sfxBus, 'square', 1046, 0, t + 0.1 + i * 0.16, 0.08, 0.12, 0.003, 3000); tone(sfxBus, 'square', 784, 0, t + 0.18 + i * 0.16, 0.08, 0.12, 0.003, 3000); }
      return 0.45;
    },
    menu: t => { tone(sfxBus, 'sine', 640, 700, t, 0.05, 0.25); return 0.06; },
    select: t => { arp('square', 76, [0, 7], t, 0.06, 0.1, 0.2); return 0.2; },
    buy: t => { arp('square', 79, [0, 5, 12], t, 0.06, 0.12, 0.2); noise(sfxBus, 'highpass', 6000, 0, t, 0.05, 0.12); return 0.3; },
    error: t => { tone(sfxBus, 'square', 170, 0, t, 0.1, 0.2, 0.004, 1200); tone(sfxBus, 'square', 130, 0, t + 0.12, 0.16, 0.2, 0.004, 1200); return 0.3; },
    // engines ignite, then a brass stab
    start: t => {
      noise(sfxBus, 'bandpass', 150, 1500, t, 0.7, 0.3, 0.4, 1.5);
      tone(sfxBus, 'sawtooth', 60, 240, t, 0.7, 0.22, 0.3, 900);
      [57, 64, 69].forEach(m => brass(sfxBus, m, t + 0.55, 0.5, 0.11));
      return 1.05;
    },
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

  // ---------- music: synth orchestra (brass, strings, war drums) ----------
  const MIN = [0, 3, 7], MAJ = [0, 4, 7];
  const m_ = r => [r, MIN], M_ = r => [r, MAJ];
  const SONGS = {
    play: {
      bpm: 116,
      prog: [
        [m_(57), M_(53), M_(60), M_(55), m_(57), M_(53), M_(55), M_(55)],
        [M_(53), M_(55), m_(57), m_(57), M_(53), M_(55), M_(60), M_(52)],
      ],
    },
    boss: {
      bpm: 138,
      prog: [
        [m_(50), M_(46), m_(55), M_(57), m_(50), M_(46), M_(48), M_(57)],
        [m_(50), m_(50), M_(46), M_(46), m_(43), m_(43), M_(45), M_(45)],
      ],
    },
    menu: {
      bpm: 84,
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

  const taiko = (d, t, v, f) => { tone(d, 'sine', (f || 70) * 2.2, f || 70, t, 0.4, v); noise(d, 'lowpass', 900, 120, t, 0.14, v * 0.5); };
  const snare = (d, t, v) => { noise(d, 'bandpass', 1700, 0, t, 0.18, v); tone(d, 'triangle', 200, 130, t, 0.08, v * 0.5); };
  const timp = (d, t, v, m) => { tone(d, 'sine', hz(m) * 1.04, hz(m), t, 0.9, v); noise(d, 'lowpass', 500, 80, t, 0.25, v * 0.35); };

  let intensity = 0, shown = 0;  // combo-driven target / smoothed value

  // combo layers on the sequencer grid, faded in over 0.15 of intensity so they never pop
  function layers(st, tones, t, sd, d) {
    const L = lo => Math.min(1, Math.max(0, (shown - lo) / 0.15));
    if (L(0.35) > 0) noise(d, 'highpass', 7000, 0, t, 0.04, (st % 4 === 2 ? 0.1 : 0.05) * L(0.35), 0, 0);
    if (L(0.75) > 0) tone(d, 'triangle', hz(tones[[0, 1, 2, 3, 2, 1, 3, 2][st % 8]] + 24), 0, t, sd * 1.6, 0.08 * L(0.75), 0.004);
  }

  function playStep(name, s, t, sd, d) {
    const song = SONGS[name];
    const bar = Math.floor(s / 16), st = s % 16;
    const [root, q] = song.prog[Math.floor(bar / 8) % 2][bar % 8];
    const tones = [q[0], q[1], q[2], 12].map(i => root + i);
    let bm = root; while (bm >= 44) bm -= 12;
    const fill = bar % 8 === 7 && st >= 12;
    if (name !== 'menu') layers(st, tones, t, sd, d);

    if (name === 'play') {
      // war drums: DUM . . . . . DUM . DUM, snare on 2 and 4, tom roll into each phrase
      if (st === 0 || st === 6 || st === 8) taiko(d, t, st === 0 ? 0.9 : 0.6);
      if (st === 4 || st === 12) snare(d, t, 0.32);
      if (fill) taiko(d, t, 0.35 + (st - 12) * 0.1, 140 - (st - 12) * 20);
      // low strings gallop: da-da-dum on every beat
      if (st % 4 !== 1) tone(d, 'sawtooth', hz(bm + (st % 4 === 0 ? 12 : 0)), 0, t, sd * 0.9, 0.42, 0.004, 900);
      if (st === 0) {
        tones.slice(0, 3).forEach(m => strings(d, m, t, sd * 16, 0.05));
        tones.slice(0, 3).forEach(m => brass(d, m, t, sd * 2.5, 0.06));
      }
      if (st === 14 && bar % 2) tones.slice(0, 3).forEach(m => brass(d, m, t, sd * 1.5, 0.05));
      if (bar % 8 >= 4) for (const [ls, ti, len] of LEAD[bar % 2]) if (ls === st) brass(d, tones[ti] + 12, t, sd * len * 0.95, 0.09);
    } else if (name === 'boss') {
      if ([0, 3, 6, 8, 12].includes(st) || (bar % 2 && st === 10)) taiko(d, t, st % 8 === 0 ? 1 : 0.6, 60);
      if (st === 4 || st === 12) snare(d, t, 0.4);
      if (fill) snare(d, t, 0.25);
      // relentless 16th ostinato with a menacing half-step
      tone(d, 'sawtooth', hz(bm + [0, 0, 12, 0, 0, 12, 0, 1][st % 8]), 0, t, sd * 0.85, 0.42, 0.003, 700);
      if (st === 0) tones.slice(0, 3).forEach(m => strings(d, m, t, sd * 16, 0.05));
      if (st === 2 || st === 10) tones.slice(0, 3).forEach(m => brass(d, m, t, sd * 1.2, 0.06));
      if (bar % 4 >= 2 && [0, 3, 6, 10, 12].includes(st)) brass(d, tones[st % 3] + 12, t, sd * 2, 0.08);
    } else {
      // menu: slow, wide and heroic
      if (st === 0) timp(d, t, 0.55, bm + 12);
      if (bar % 4 === 3 && st >= 12) timp(d, t, 0.2 + (st - 12) * 0.08, bm + 12);
      if (st === 0) tones.slice(0, 3).forEach(m => strings(d, m, t, sd * 16, 0.06));
      if (st === 0) tone(d, 'sawtooth', hz(bm), 0, t, sd * 14, 0.3, 0.05, 400);
      if (bar % 4 >= 2) for (const [ls, ti, len] of LEAD[bar % 2]) if (ls === st) brass(d, tones[ti], t, sd * len * 0.95, 0.08);
      if (st % 2 === 0) tone(d, 'triangle', hz(tones[[0, 1, 2, 3, 2, 3, 1, 2][st / 2]] + 24), 0, t, sd * 1.8, 0.1, 0.004);
    }
  }

  let step = 0, nextT = 0, scheduledMode = 'off', lastSched = 0;
  function schedule() {
    if (!ctx || mode === 'off') return;
    const now = ctx.currentTime;
    if (ctx.state !== 'running') { nextT = 0; return; }
    shown += (intensity - shown) * (1 - Math.exp(-Math.min(now - lastSched, 0.1) / (intensity > shown ? 1 : 3)));
    lastSched = now;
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

  G.music.setIntensity = function (v) { intensity = Math.min(1, Math.max(0, v || 0)); };

  G.music.setMode = function (m) {
    if (m !== 'menu' && m !== 'play' && m !== 'boss') m = 'off';
    mode = m;
    applyMode();
  };

  // ---------- audio context ----------
  function applyMute() {
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.6, ctx.currentTime, 0.02);  // overall volume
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

  // the 'playback' session above lets iOS keep playing in the background: silence the game when it is hidden
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    try {
      const p = document.hidden ? ctx.suspend() : ctx.resume();  // if iOS refuses the resume, the next tap's unlock() retries
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* audio must never break the game */ }
  });

  G.audio.ctx = null;
})();
