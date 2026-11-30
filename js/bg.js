// Nebula Smash: parallax starfield, drifting nebulae, passing planets, hyperspace warp.
(function () {
  'use strict';
  const G = window.G;
  const W = G.W, H = G.H;

  // hue, sat, light per nebula color; 3 colors per sector palette
  const PAL = [
    [[265, 80, 55], [185, 90, 50], [290, 70, 45]], // violet / cyan
    [[350, 85, 50], [35, 95, 52], [10, 80, 40]],   // crimson / amber
    [[150, 75, 42], [175, 85, 45], [120, 60, 35]], // emerald / teal
    [[310, 85, 52], [235, 80, 55], [280, 75, 45]], // magenta / indigo
    [[48, 95, 55], [335, 75, 55], [20, 85, 50]],   // gold / rose
  ];
  const HUE_SHIFT = 30;

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function blob(h, s, l) {
    const c = canvas(128, 128), g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    const col = `hsla(${h},${s}%,${l}%,`;
    r.addColorStop(0, col + '0.9)'); r.addColorStop(0.4, col + '0.4)'); r.addColorStop(1, col + '0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return c;
  }

  // blobs[palette][color][variant]; variant 1 is hue-shifted, crossfaded over time for the slow hue drift
  const blobs = PAL.map(p => p.map(([h, s, l]) => [blob(h, s, l), blob(h + HUE_SHIFT, s, l)]));

  const glow = (() => {
    const c = canvas(128, 128), g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(210,245,255,0.9)'); r.addColorStop(0.3, 'rgba(120,200,255,0.3)'); r.addColorStop(1, 'rgba(120,200,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return c;
  })();

  const base = (() => {
    const c = canvas(W, H), g = c.getContext('2d');
    const r = g.createLinearGradient(0, 0, 0, H);
    r.addColorStop(0, '#03020a'); r.addColorStop(0.6, '#07041a'); r.addColorStop(1, '#0b0524');
    g.fillStyle = r; g.fillRect(0, 0, W, H);
    return c;
  })();

  // vignette + thin cockpit frame, drawn last
  const frame = (() => {
    const c = canvas(W, H), g = c.getContext('2d');
    const r = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(1,0,8,0.7)');
    g.fillStyle = r; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(46,242,255,0.22)'; g.lineWidth = 2;
    const m = 8, L = 34;
    g.beginPath();
    for (const [x, y, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
      g.moveTo(x + dx * L, y); g.lineTo(x, y); g.lineTo(x, y + dy * L);
    }
    g.stroke();
    return c;
  })();

  // planets: banded giant, teal rocky world, ringed violet giant
  function planet(kind) {
    const S = 240, R = 90, c = canvas(S, S), g = c.getContext('2d');
    const cx = S / 2, cy = S / 2;
    const hue = [[30, 80], [175, 60], [265, 65]][kind];
    if (kind === 2) { // back half of the ring
      g.strokeStyle = 'hsla(285,40%,70%,0.5)'; g.lineWidth = 8;
      g.beginPath(); g.ellipse(cx, cy, 118, 26, -0.35, Math.PI, Math.PI * 2); g.stroke();
    }
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
    g.fillStyle = `hsl(${hue[0]},${hue[1]}%,40%)`; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 14; i++) {
      const y = cy - R + (i / 14) * R * 2;
      g.fillStyle = `hsla(${hue[0] + (i % 3) * 14},${hue[1]}%,${kind === 1 ? 25 + (i % 4) * 8 : 28 + (i % 3) * 14}%,0.55)`;
      g.fillRect(0, y, S, R * 2 / 14 * (0.5 + (i % 4) * 0.3));
    }
    const sh = g.createRadialGradient(cx - 38, cy - 34, R * 0.2, cx + 12, cy + 10, R * 1.15);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.55, 'rgba(2,1,12,0.55)'); sh.addColorStop(1, 'rgba(2,1,12,0.96)');
    g.fillStyle = sh; g.fillRect(0, 0, S, S);
    g.restore();
    g.strokeStyle = `hsla(${hue[0]},90%,70%,0.35)`; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, R - 1, -2.6, -0.9); g.stroke();
    if (kind === 2) { // front half of the ring
      g.strokeStyle = 'hsla(285,40%,70%,0.55)'; g.lineWidth = 8;
      g.beginPath(); g.ellipse(cx, cy, 118, 26, -0.35, 0, Math.PI); g.stroke();
    }
    return c;
  }
  const planets = [planet(0), planet(1), planet(2)];

  // stars: [count, speed px/s, size, alpha, twinkle share]
  const LAYERS = [[70, 14, 1, 0.45, 0.05], [45, 34, 1.6, 0.65, 0.15], [24, 80, 2.4, 0.85, 0.3]].map(([n, speed, size, alpha, tw]) => ({
    speed, size, alpha,
    stars: Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      s: size * (0.7 + Math.random() * 0.6),
      ph: Math.random() * 6.28, tw: Math.random() < tw,
      c: Math.random() < 0.15 ? '#9fe8ff' : Math.random() < 0.1 ? '#ffb8f6' : '#dfe6ff',
    })),
  }));

  const NB = Array.from({ length: 6 }, (_, i) => ({
    x: Math.random() * W, y: Math.random() * H,
    size: 420 + Math.random() * 320,
    vx: (Math.random() - 0.5) * 6, vy: 5 + Math.random() * 5,
    col: i % 3, ph: Math.random() * 6.28, a: 0.5 + Math.random() * 0.5,
  }));

  let t = 0, warp = 0, warpTarget = 0, menuMix = 0;
  // warp tunnel: stars streaming out of the vanishing point, so a cleared level feels like diving forward
  const VX = W / 2, VY = H * 0.42;
  const RS = Array.from({ length: 160 }, () => ({ a: Math.random() * 6.2832, z: Math.random(), c: Math.random() < 0.3 ? '#ff7af0' : '#bfeaff' }));
  let from = 0, to = 0, fade = 1;
  let pl = null, planetTimer = 4;

  G.bg = {
    setWarp(v) { warpTarget = G.clamp(v, 0, 1); },

    setSector(i) {
      const p = (((i | 0) % PAL.length) + PAL.length) % PAL.length;
      if (p === to) return;
      from = to; to = p; fade = 0;
    },

    update(dt) {
      t += dt;
      warp += (warpTarget - warp) * Math.min(1, dt * 2.5);
      menuMix += ((G.state === 'menu' || G.state === 'shop' ? 1 : 0) - menuMix) * Math.min(1, dt * 1.5);
      if (fade < 1) fade = Math.min(1, fade + dt / 2.5);
      const sp = 1 + warp * 18;
      if (warp > 0.02) for (const r of RS) { r.z -= dt * (0.25 + warp * 1.6); if (r.z <= 0.04) { r.z += 1; r.a = Math.random() * 6.2832; } }
      for (const n of NB) {
        n.x += n.vx * dt; n.y += n.vy * dt * (1 + warp * 5);
        if (n.y - n.size / 2 > H) { n.y = -n.size / 2; n.x = Math.random() * W; }
        if (n.x < -n.size) n.x = W + n.size / 2; else if (n.x > W + n.size) n.x = -n.size / 2;
      }
      for (const L of LAYERS) {
        for (const s of L.stars) {
          s.y += L.speed * sp * dt;
          if (s.y > H + 4) { s.y -= H + 8; s.x = Math.random() * W; }
        }
      }
      if (pl) {
        pl.y += 9 * (1 + warp * 6) * dt; pl.x += pl.vx * dt;
        if (pl.y - 130 * pl.sc > H) pl = null;
      } else if ((planetTimer -= dt) <= 0) {
        pl = { img: planets[(Math.random() * 3) | 0], x: 140 + Math.random() * (W - 280), y: -120, sc: 0.6 + Math.random() * 0.7, vx: (Math.random() - 0.5) * 4 };
        planetTimer = 45 + Math.random() * 40;
      }
    },

    draw(ctx) {
      ctx.drawImage(base, 0, 0);

      if (pl) {
        const s = 240 * pl.sc;
        ctx.globalAlpha = 0.55;
        ctx.drawImage(pl.img, pl.x - s / 2, pl.y - s / 2, s, s);
        ctx.globalAlpha = 1;
      }

      // nebulae: low alpha during play so bricks stay readable, stronger in the menu
      const strength = 0.2 + 0.22 * menuMix;
      const d = 0.5 + 0.5 * Math.sin(t * 0.08);
      ctx.globalCompositeOperation = 'lighter';
      for (const n of NB) {
        const breathe = strength * n.a * (0.8 + 0.2 * Math.sin(t * 0.3 + n.ph));
        const s = n.size * (1 + 0.04 * Math.sin(t * 0.17 + n.ph));
        for (let k = 0; k < 2; k++) {
          const pw = k ? fade : 1 - fade;
          if (pw < 0.01) continue;
          const pair = blobs[k ? to : from][n.col];
          ctx.globalAlpha = breathe * pw * (1 - d);
          ctx.drawImage(pair[0], n.x - s / 2, n.y - s / 2, s, s);
          ctx.globalAlpha = breathe * pw * d;
          ctx.drawImage(pair[1], n.x - s / 2, n.y - s / 2, s, s);
        }
      }

      if (warp > 0.02) {
        ctx.globalAlpha = 0.22 * warp;
        ctx.drawImage(glow, W / 2 - 380, H * 0.42 - 380, 760, 760);
      }

      // faint perspective floor grid, scrolling toward us
      const gridA = 0.05 + 0.04 * menuMix;
      const vy = 250, ph = (t * (0.12 + warp * 1.5)) % 1;
      ctx.globalAlpha = gridA;
      ctx.strokeStyle = '#8a5cff'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const u = (k + ph) / 10, y = vy + (H - vy) * u * u;
        ctx.moveTo(0, y); ctx.lineTo(W, y);
      }
      for (let i = -8; i <= 8; i++) { ctx.moveTo(W / 2, vy); ctx.lineTo(W / 2 + i * 130, H); }
      ctx.stroke();

      // stars (additive so they glow on the nebulae)
      const stretch = warp * 0.055;
      const sp = 1 + warp * 18;
      for (let li = 0; li < LAYERS.length; li++) {
        const L = LAYERS[li];
        const ox = Math.sin(t * 0.2) * menuMix * (li + 1) * 10;
        const len = L.speed * sp * stretch;
        for (const s of L.stars) {
          let a = L.alpha;
          if (s.tw) a *= 0.45 + 0.55 * Math.sin(t * 1.6 + s.ph);
          ctx.globalAlpha = Math.max(0, Math.min(1, a * (1 - warp * 0.75)));
          ctx.fillStyle = warp > 0.3 ? '#bfeaff' : s.c;
          ctx.fillRect(s.x + ox - s.s / 2, s.y - len, s.s, s.s + len);
        }
      }
      if (warp > 0.02) {
        // tunnel rings: smooth fade in and out, no flashing
        for (let i = 0; i < 6; i++) {
          const u = (i / 6 + t * 0.7) % 1;
          ctx.globalAlpha = warp * 0.28 * Math.sin(Math.PI * u);
          ctx.strokeStyle = i % 2 ? '#8a5cff' : '#2ef2ff'; ctx.lineWidth = 1 + u * 5;
          ctx.beginPath(); ctx.ellipse(VX, VY, 20 + u * u * 820, 14 + u * u * 600, 0, 0, 6.2832); ctx.stroke();
        }
        ctx.lineCap = 'round';
        for (const r of RS) {
          const d0 = 36 / r.z, d1 = 36 / Math.min(1, r.z + 0.02 + warp * 0.1);
          const cs = Math.cos(r.a), sn = Math.sin(r.a);
          ctx.globalAlpha = warp * Math.min(1, (1 - r.z) * 1.4);
          ctx.strokeStyle = r.c; ctx.lineWidth = 0.6 + (1 - r.z) * 2.2;
          ctx.beginPath(); ctx.moveTo(VX + cs * d1, VY + sn * d1); ctx.lineTo(VX + cs * d0, VY + sn * d0); ctx.stroke();
        }
        ctx.lineCap = 'butt';
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      ctx.drawImage(frame, 0, 0);
    },
  };
})();
