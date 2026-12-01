// Nebula Smash: particles, floating texts, screen shake and soft flash.
(function () {
  'use strict';
  const G = window.G;
  const MAX_P = 700, MAX_T = 40;

  let parts = [], texts = [], rings = [];
  let shakeAmt = 0;
  let flashColor = '#fff', flashA = 0, lastFlash = -9, clock = 0;

  // Glow sprites cached per color: drawing one drawImage per particle is far cheaper than shadowBlur.
  const sprites = new Map();
  function sprite(color) {
    let c = sprites.get(color);
    if (c) return c;
    if (sprites.size > 48) sprites.clear();
    c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    let r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, '#fff'); r.addColorStop(0.2, color); r.addColorStop(1, color);
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    // soft alpha falloff without parsing the color string
    g.globalCompositeOperation = 'destination-in';
    r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.35, 'rgba(0,0,0,0.5)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    sprites.set(color, c);
    return c;
  }

  G.fx = {
    burst(x, y, color, count, scale = 1) {  // scale < 1: smaller, slower sparks
      color = color || '#2ef2ff';
      const n = Math.min(count | 0, 150);
      for (let i = 0; i < n && parts.length < MAX_P; i++) {
        const a = Math.random() * 6.2832;
        const debris = i % 3 === 0;
        const sp = (debris ? 40 + Math.random() * 180 : 90 + Math.random() * 360) * scale;
        const life = debris ? 0.6 + Math.random() * 0.6 : 0.3 + Math.random() * 0.5;
        parts.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life, max: life, color, debris,
          size: (debris ? 12 + Math.random() * 14 : 6 + Math.random() * 8) * scale,
        });
      }
    },

    text(x, y, str, color, size) {
      if (texts.length >= MAX_T) texts.shift();
      texts.push({ x: G.clamp(x, 50, G.W - 50), y, str, color: color || '#fff', size: size || 18, t: 0 });
    },

    ring(x, y, color) { if (rings.length < 8) rings.push({ x, y, color, t: 0 }); },

    shake(intensity) { shakeAmt = Math.min(30, Math.max(shakeAmt, intensity || 0)); },

    getShake() {
      if (shakeAmt < 0.15) return [0, 0];
      return [(Math.random() * 2 - 1) * shakeAmt, (Math.random() * 2 - 1) * shakeAmt];
    },

    // one soft tint at most every 0.34 s so repeated hits can never strobe
    flash(color) {
      if (clock - lastFlash < 0.34) return;
      lastFlash = clock; flashColor = color || '#fff'; flashA = 0.28;
    },

    update(dt) {
      clock += dt;
      shakeAmt *= Math.exp(-9 * dt);
      if (flashA > 0) flashA = Math.max(0, flashA - dt * (0.28 / 0.4));
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
        const drag = Math.exp(-(p.debris ? 1.5 : 3) * dt);
        p.vx *= drag; p.vy = p.vy * drag + (p.debris ? 220 : 60) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].t += dt) >= 0.5) rings.splice(i, 1);
      for (let i = texts.length - 1; i >= 0; i--) {
        const t = texts[i];
        t.t += dt;
        if (t.t >= 1) { texts.splice(i, 1); continue; }
        t.y -= 55 * (1 - t.t) * dt;
      }
    },

    draw(ctx) {
      if (parts.length) {
        ctx.globalCompositeOperation = 'lighter';
        for (const p of parts) {
          const k = p.life / p.max;
          const s = p.size * (0.4 + 0.6 * k);
          ctx.globalAlpha = k * k;
          ctx.drawImage(sprite(p.color), p.x - s / 2, p.y - s / 2, s, s);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      if (rings.length) {
        ctx.globalCompositeOperation = 'lighter';
        for (const r of rings) {
          const k = r.t / 0.5;
          ctx.globalAlpha = (1 - k) * 0.7; ctx.lineWidth = 1 + 5 * (1 - k); ctx.strokeStyle = r.color;
          ctx.beginPath(); ctx.arc(r.x, r.y, 14 + 90 * (1 - (1 - k) * (1 - k)), 0, 6.2832); ctx.stroke();
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }

      if (texts.length) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        for (const t of texts) {
          const a = t.t < 0.12 ? t.t / 0.12 : 1 - Math.pow((t.t - 0.12) / 0.88, 2);
          const pop = t.t < 0.12 ? 0.7 + 0.3 * (t.t / 0.12) : 1;
          ctx.font = `700 ${Math.round(t.size * pop)}px Orbitron, sans-serif`;
          ctx.globalAlpha = a;
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,3,20,0.85)';
          ctx.strokeText(t.str, t.x, t.y);
          ctx.fillStyle = t.color; ctx.fillText(t.str, t.x, t.y);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = a * 0.35;
          ctx.fillText(t.str, t.x, t.y);
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.globalAlpha = 1;
      }

      if (flashA > 0) {
        ctx.globalAlpha = flashA;
        ctx.fillStyle = flashColor;
        ctx.fillRect(-40, -40, G.W + 80, G.H + 80);
        ctx.globalAlpha = 1;
      }
    },

    reset() { parts = []; texts = []; rings = []; shakeAmt = 0; flashA = 0; },
  };
})();
