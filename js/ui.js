// Nebula Smash: UI layer (menu, hangar shop, HUD, overlays, paddle and ball skins). Overrides G.ui.
(function () {
  'use strict';

  const G = window.G;
  const W = G.W, H = G.H;
  const TAU = Math.PI * 2;
  const clamp = G.clamp;
  const C = { cyan: '#2ef2ff', mag: '#ff3df2', vio: '#8a5cff', amber: '#ffb020', gold: '#ffd84a', green: '#4fffa0', red: '#ff2050', dim: '#7f8fc0' };

  // ---------- helpers ----------
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const font = (size, wt) => `${wt || 700} ${size}px Orbitron, sans-serif`;
  const hsl = (h, s, l) => `hsl(${((h % 360) + 360) % 360},${s}%,${l}%)`;
  const fmt = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  // level number -> "sector-sub" (5 levels per sector)
  const sec = n => `${Math.floor((n - 1) / 5) + 1}-${((n - 1) % 5) + 1}`;
  const ease = v => v * v * (3 - 2 * v);
  const rnd = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  const wrap = f => (ctx, ...a) => { ctx.save(); f(ctx, ...a); ctx.restore(); };

  function txt(ctx, s, x, y, size, color, align, wt, ls) {
    ctx.font = font(size, wt); ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    if (ls) ctx.letterSpacing = ls + 'px'; // ignored by browsers without letterSpacing
    ctx.fillStyle = color; ctx.fillText(s, x, y);
    if (ls) ctx.letterSpacing = '0px';
  }

  function fit(ctx, s, size, maxW, wt) {
    ctx.font = font(size, wt);
    let out = s;
    while (out.length > 1 && ctx.measureText(out).width > maxW) out = out.slice(0, -1);
    return out === s ? s : out.slice(0, -1) + '…';
  }

  function cutRect(ctx, x, y, w, h, c) {
    ctx.beginPath();
    ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c); ctx.closePath();
  }

  // glow by stacking wider translucent strokes: no shadowBlur per frame
  function neon(ctx, color, lw, a) {
    a = a === undefined ? 1 : a;
    const g = ctx.globalAlpha;
    ctx.strokeStyle = color;
    ctx.globalAlpha = g * 0.12 * a; ctx.lineWidth = lw + 6; ctx.stroke();
    ctx.globalAlpha = g * 0.3 * a; ctx.lineWidth = lw + 2.5; ctx.stroke();
    ctx.globalAlpha = g * a; ctx.lineWidth = lw; ctx.stroke();
    ctx.globalAlpha = g;
  }

  function bigText(ctx, s, x, y, size, top, bot, glow, ls) {
    ctx.font = font(size, 900); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (ls) ctx.letterSpacing = ls + 'px';
    const g0 = ctx.globalAlpha;
    ctx.strokeStyle = glow;
    ctx.globalAlpha = g0 * 0.18; ctx.lineWidth = size * 0.22; ctx.strokeText(s, x, y);
    ctx.globalAlpha = g0 * 0.35; ctx.lineWidth = size * 0.08; ctx.strokeText(s, x, y);
    ctx.globalAlpha = g0;
    const g = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.47, top); g.addColorStop(0.53, bot); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillText(s, x, y);
    if (ls) ctx.letterSpacing = '0px';
  }

  function cursor(ctx) {
    if (!G.mouse.active) return;
    const x = G.mouse.x, y = G.mouse.y;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); neon(ctx, C.cyan, 1.3, 0.9);
    ctx.beginPath();
    ctx.moveTo(x - 13, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 13, y);
    ctx.moveTo(x, y - 13); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 13);
    ctx.strokeStyle = C.cyan; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.restore();
  }

  // ---------- skins ----------
  const PADDLES = [
    { id: 'default', name: 'Coque standard', price: 0 },
    { id: 'plasma', name: 'Lame plasma', price: 150 },
    { id: 'chrome', name: 'Intercepteur chrome', price: 300 },
    { id: 'magma', name: 'Forge magma', price: 500 },
    { id: 'stealth', name: 'Furtif noir et rouge', lvl: 6 },
    { id: 'gold', name: 'Royal doré', price: 900 },
    { id: 'prism', name: 'Prisme arc-en-ciel', price: 1200 },
    { id: 'void', name: 'Cristal du vide', price: 1500 },
  ];
  const BALLS = [
    { id: 'default', name: 'Orbe plasma', price: 0 },
    { id: 'comet', name: 'Comète', price: 120 },
    { id: 'photon', name: 'Photon', price: 250 },
    { id: 'magma', name: 'Cœur de magma', price: 400 },
    { id: 'emerald', name: 'Émeraude', price: 600 },
    { id: 'neutron', name: 'Étoile à neutrons', lvl: 8 },
    { id: 'rainbow', name: 'Arc-en-ciel', price: 1000 },
    { id: 'blackhole', name: 'Trou noir', price: 1500 },
  ];
  const LISTS = { paddle: PADDLES, ball: BALLS };
  const SAVEKEY = { paddle: 'paddleSkin', ball: 'ballSkin' };

  function curId(cat) {
    const id = G.save[SAVEKEY[cat]];
    return LISTS[cat].some(s => s.id === id) ? id : 'default';
  }
  function isOwned(cat, s) {
    if (!s.price && !s.lvl) return true;
    if (s.lvl && G.save.bestLevel >= s.lvl) return true;
    return Array.isArray(G.save.owned) && G.save.owned.includes(cat + ':' + s.id);
  }

  // ---------- paddle rendering (local origin = top-left of hull) ----------
  const PC = {
    default: { top: '#8af3ff', mid: '#2a8fd0', bot: '#10285a', edge: '#2ef2ff', eng: '#2ef2ff' },
    plasma: { top: '#e2b8ff', mid: '#8a3cf0', bot: '#2a0e6a', edge: '#ff3df2', eng: '#ff3df2' },
    chrome: { top: '#ffffff', mid: '#98a6c0', bot: '#363d52', edge: '#dbe6ff', eng: '#8fd0ff' },
    magma: { top: '#ffc040', mid: '#ff4a10', bot: '#3a0a05', edge: '#ffb020', eng: '#ff6a1a' },
    stealth: { top: '#34343f', mid: '#15151c', bot: '#050508', edge: '#ff2050', eng: '#ff2050' },
    gold: { top: '#fff4a8', mid: '#ffd84a', bot: '#9a5e00', edge: '#ffe27a', eng: '#ffd84a' },
    void: { top: '#6a3ad0', mid: '#2a1070', bot: '#080214', edge: '#8a5cff', eng: '#8a5cff' },
  };
  function pcol(id, t) {
    if (id === 'prism') { const h = t * 40; return { edge: hsl(h + 30, 100, 70), eng: hsl(h + 30, 100, 65), h }; }
    return PC[id] || PC.default;
  }

  function hull(ctx, w, h) {
    const s = h * 0.75;
    ctx.beginPath();
    ctx.moveTo(s, 0); ctx.lineTo(w - s, 0); ctx.lineTo(w, h * 0.65); ctx.lineTo(w - h * 0.45, h);
    ctx.lineTo(h * 0.45, h); ctx.lineTo(0, h * 0.65); ctx.closePath();
  }

  function sweep(ctx, w, h, t, speed, a) {
    const x = ((t * speed) % 1.6 - 0.3) * w;
    const g = ctx.createLinearGradient(x - 20, 0, x + 20, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 20, 0, 40, h);
  }

  function crack(ctx, w, h, pts, t, k) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0] * w, p[1] * h) : ctx.moveTo(p[0] * w, p[1] * h)));
    ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 2.2 + k);
    ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function paintPaddle(ctx, id, w, h, t, vx) {
    const c = pcol(id, t);
    // engines (behind the hull)
    const boost = clamp(Math.abs(vx || 0) / 900, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ex of [w * 0.2, w * 0.8]) {
      const len = 8 + 3 * Math.sin(t * 14 + ex) + boost * 8;
      const g = ctx.createRadialGradient(ex, h + 3, 1, ex, h + 3, 18);
      g.addColorStop(0, c.eng); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.5; ctx.fillStyle = g; ctx.fillRect(ex - 18, h - 12, 36, 34);
      ctx.globalAlpha = 0.85; ctx.fillStyle = c.eng;
      ctx.beginPath(); ctx.moveTo(ex - 4, h - 1); ctx.lineTo(ex, h + len); ctx.lineTo(ex + 4, h - 1); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(ex - 1.8, h - 1); ctx.lineTo(ex, h + len * 0.55); ctx.lineTo(ex + 1.8, h - 1); ctx.fill();
    }
    ctx.restore();

    hull(ctx, w, h);
    let g;
    if (id === 'prism') {
      g = ctx.createLinearGradient(0, 0, w, 0);
      for (let i = 0; i <= 4; i++) g.addColorStop(i / 4, hsl(c.h + i * 70, 90, 58));
    } else {
      g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, c.top); g.addColorStop(0.5, c.mid); g.addColorStop(1, c.bot);
    }
    ctx.fillStyle = g; ctx.fill();

    ctx.save();
    ctx.clip();
    switch (id) {
      case 'plasma':
        sweep(ctx, w, h, t, 0.7, 0.6);
        ctx.globalAlpha = 0.6 + 0.3 * Math.sin(t * 2); ctx.fillStyle = '#ffd0fb';
        ctx.fillRect(h * 0.8, h * 0.5 - 1, w - h * 1.6, 2); ctx.globalAlpha = 1;
        break;
      case 'chrome':
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, h * 0.55, w, 1.5);
        sweep(ctx, w, h, t, 0.5, 0.7);
        break;
      case 'magma':
        crack(ctx, w, h, [[0.1, 0.95], [0.18, 0.45], [0.28, 0.7], [0.36, 0.15]], t, 0);
        crack(ctx, w, h, [[0.9, 0.95], [0.8, 0.5], [0.7, 0.75], [0.62, 0.2]], t, 2);
        break;
      case 'stealth':
        ctx.strokeStyle = C.red; ctx.globalAlpha = 0.25; ctx.lineWidth = 1;
        for (const i of [0.2, 0.4, 0.6, 0.8]) { ctx.beginPath(); ctx.moveTo(w * i - 6, h); ctx.lineTo(w * i + 6, 0); ctx.stroke(); }
        ctx.globalAlpha = 0.4 + 0.3 * Math.sin(t * 2); ctx.fillStyle = C.red;
        ctx.fillRect(h, h * 0.5, w - h * 2, 1); ctx.globalAlpha = 1;
        break;
      case 'gold':
        ctx.fillStyle = 'rgba(120,70,0,.5)';
        for (let i = 1; i <= 4; i++) ctx.fillRect(w * i / 5 - 0.5, 2, 1, h - 4);
        sweep(ctx, w, h, t, 0.35, 0.55);
        break;
      case 'void': {
        ctx.strokeStyle = C.vio; ctx.globalAlpha = 0.4; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.5); ctx.lineTo(w * 0.15, 0);
        ctx.moveTo(w * 0.5, h * 0.5); ctx.lineTo(w * 0.85, 0);
        ctx.moveTo(w * 0.5, h * 0.5); ctx.lineTo(w * 0.3, h);
        ctx.moveTo(w * 0.5, h * 0.5); ctx.lineTo(w * 0.7, h);
        ctx.moveTo(w * 0.5, h * 0.5); ctx.lineTo(0, h * 0.65);
        ctx.moveTo(w * 0.5, h * 0.5); ctx.lineTo(w, h * 0.65);
        ctx.stroke();
        for (let k = 0; k < 3; k++) {
          ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 1.5 + k * 2);
          ctx.fillStyle = '#fff'; ctx.fillRect(((k * 0.37 + t * 0.05 * (k + 1)) % 1) * w, h * (0.3 + 0.2 * k), 1.5, 1.5);
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'prism':
        sweep(ctx, w, h, t, 0.45, 0.45);
        break;
      default:
        ctx.fillStyle = 'rgba(46,242,255,.5)'; ctx.fillRect(h * 0.9, h * 0.5, w - h * 1.8, 1.5);
    }
    // gloss
    const gl = ctx.createLinearGradient(0, 0, 0, h);
    gl.addColorStop(0, 'rgba(255,255,255,.35)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,0,0,.3)');
    ctx.fillStyle = gl; ctx.fillRect(0, 0, w, h);
    ctx.restore();

    hull(ctx, w, h); neon(ctx, c.edge, 1.5);

    // canopy
    ctx.beginPath();
    ctx.moveTo(w / 2 - h * 0.7, h * 0.8); ctx.lineTo(w / 2 - h * 0.35, h * 0.18);
    ctx.lineTo(w / 2 + h * 0.35, h * 0.18); ctx.lineTo(w / 2 + h * 0.7, h * 0.8); ctx.closePath();
    ctx.fillStyle = 'rgba(4,6,24,.75)'; ctx.fill();
    ctx.strokeStyle = c.edge; ctx.globalAlpha = 0.8; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = c.edge; ctx.fillRect(w / 2 - 1.5, h * 0.42, 3, 2);

    if (id === 'gold') {
      ctx.beginPath();
      ctx.moveTo(w / 2 - 14, 0); ctx.lineTo(w / 2 - 14, -4); ctx.lineTo(w / 2 - 7, -1.5); ctx.lineTo(w / 2, -5.5);
      ctx.lineTo(w / 2 + 7, -1.5); ctx.lineTo(w / 2 + 14, -4); ctx.lineTo(w / 2 + 14, 0); ctx.closePath();
      ctx.fillStyle = C.gold; ctx.fill(); ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 0.8; ctx.stroke();
    }
  }

  function drawPaddle(ctx, p) {
    const t = G.t, w = p.w, h = p.h;
    const sq = p.squash || 0;  // visual only, anchored at the bottom edge
    ctx.translate(p.x, p.y + h); ctx.scale(1 + 0.06 * sq, 1 - 0.18 * sq); ctx.translate(-w / 2, -h);
    if (p.magnet) {
      ctx.save();
      ctx.setLineDash([6, 8]); ctx.lineDashOffset = -t * 20;
      ctx.globalAlpha = 0.28 + 0.1 * Math.sin(t * 3);
      ctx.beginPath(); ctx.ellipse(w / 2, 4, w * 0.58, 30, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.strokeStyle = C.vio; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }
    const stun = p.stun > 0;
    if (stun) ctx.globalAlpha = 0.55;
    paintPaddle(ctx, curId('paddle'), w, h, t, p.vx);
    if (p.laser) {
      for (const x of [3, w - 9]) {
        ctx.fillStyle = '#9aa6c8'; ctx.fillRect(x, -7, 6, 9);
        ctx.fillStyle = C.red; ctx.fillRect(x + 2, -10, 2, 4);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 4);
        const g = ctx.createRadialGradient(x + 3, -9, 0, x + 3, -9, 8);
        g.addColorStop(0, C.red); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 6, -18, 18, 18); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    if (stun) {
      const seed = Math.floor(t * 8);
      ctx.lineJoin = 'round';
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        const x0 = rnd(seed * 7 + b) * w, x1 = rnd(seed * 13 + b + 5) * w;
        for (let i = 0; i <= 5; i++) {
          const f = i / 5;
          ctx.lineTo(x0 + (x1 - x0) * f, h * 0.5 + (rnd(seed + b * 11 + i) - 0.5) * (i === 0 || i === 5 ? 6 : 22));
        }
        neon(ctx, '#aef6ff', 1.2, 0.9);
      }
    }
  }

  // ---------- ball rendering (local origin = ball centre) ----------
  const TR = {
    default: ['#2ef2ff', 0.9, 0.5], comet: ['#ffb020', 1.3, 0.8], photon: ['#8fc8ff', 0.9, 0.5], magma: ['#ff5a10', 0.9, 0.55],
    emerald: ['#4fffa0', 0.9, 0.5], neutron: ['#8a5cff', 0.9, 0.5], rainbow: ['#fff', 0.9, 0.55], blackhole: ['#6a2aff', 1, 0.35], fire: ['#ff7a1a', 1.2, 0.8],
  };

  function trailLine(ctx, trail, i, lw, a) {
    ctx.globalAlpha = a; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(trail[i * 2 - 2], trail[i * 2 - 1]); ctx.lineTo(trail[i * 2], trail[i * 2 + 1]); ctx.stroke();
  }

  function drawTrail(ctx, id, trail, r, t, heat) {
    const n = trail ? trail.length >> 1 : 0;
    if (n < 2) return;
    const T = TR[id] || TR.default;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const f = i / (n - 1);
      ctx.strokeStyle = id === 'rainbow' ? hsl(t * 70 - i * 16, 100, 60) : id === 'fire' ? (f < 0.5 ? '#ff2a10' : '#ffb020') : T[0];
      if (id === 'comet') trailLine(ctx, trail, i, r * 3 * f, f * f * 0.12);
      trailLine(ctx, trail, i, r * 2 * f * T[1], f * f * T[2]);
      if (id === 'comet' || id === 'fire') { ctx.strokeStyle = '#fff3d0'; trailLine(ctx, trail, i, r * 0.7 * f, f * f * 0.7); }
    }
    if (heat > 0.03) {  // warm overlay on top of the skin: pink toward gold as the combo builds
      ctx.strokeStyle = hsl(330 + 75 * heat, 100, 60);
      for (let i = 1; i < n; i++) { const f = i / (n - 1); trailLine(ctx, trail, i, r * 1.6 * f * (0.6 + 0.4 * heat), f * f * 0.7 * heat); }
    }
    ctx.restore();
  }

  function glow(ctx, color, rad, a) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function orb(ctx, r, c0, c1, c2) {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
    g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  }

  function paintBall(ctx, id, x, y, r, t, trail, heat) {
    ctx.save();
    drawTrail(ctx, id, trail, r, t, heat);
    ctx.translate(x, y);
    switch (id) {
      case 'fire':
        glow(ctx, '#ff6a1a', r * 3.4, 0.7 + 0.15 * Math.sin(t * 9));
        orb(ctx, r, '#ffffff', '#ffd060', '#ff4010');
        break;
      case 'comet':
        glow(ctx, '#ff7a1a', r * 3.2, 0.55);
        orb(ctx, r, '#ffffff', '#ffd070', '#ff7a1a');
        break;
      case 'photon': {
        glow(ctx, '#6aa8ff', r * 3, 0.6);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.2 * Math.sin(t * 3); ctx.fillStyle = '#cfe4ff';
        ctx.fillRect(-r * 3, -0.5, r * 6, 1); ctx.fillRect(-0.5, -r * 3, 1, r * 6);
        ctx.restore();
        orb(ctx, r, '#ffffff', '#d4e6ff', '#6aa8ff');
        break;
      }
      case 'magma':
        glow(ctx, '#ff4a10', r * 3, 0.5);
        orb(ctx, r, '#ffd24a', '#ff4a10', '#5a0d04');
        ctx.strokeStyle = '#2a0602'; ctx.lineWidth = r * 0.3; ctx.globalAlpha = 0.7;
        for (let k = 0; k < 3; k++) { const a = t * 1.2 + k * 2.1; ctx.beginPath(); ctx.arc(0, 0, r * 0.65, a, a + 0.7); ctx.stroke(); }
        break;
      case 'emerald': {
        glow(ctx, '#4fffa0', r * 2.6, 0.5);
        const rot = t * 1.2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) { const a = rot + i * TAU / 6; ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15); }
        ctx.closePath();
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#d8ffe9'); g.addColorStop(0.5, '#4fffa0'); g.addColorStop(1, '#0f8a50');
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < 6; i += 2) { const a = rot + i * TAU / 6; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15); }
        ctx.stroke();
        ctx.strokeStyle = '#b6ffd6'; ctx.lineWidth = 1.2; ctx.stroke();
        break;
      }
      case 'neutron':
        glow(ctx, '#8a5cff', r * 3, 0.55);
        for (let k = 0; k < 2; k++) {
          const ph = (t * 0.8 + k * 0.5) % 1;
          ctx.globalAlpha = (1 - ph) * 0.7;
          ctx.beginPath(); ctx.arc(0, 0, r * (1 + ph * 2.2), 0, TAU);
          ctx.strokeStyle = '#b79cff'; ctx.lineWidth = 1.5; ctx.stroke();
        }
        ctx.globalAlpha = 1;
        orb(ctx, r * 0.85, '#ffffff', '#d8ccff', '#8a5cff');
        break;
      case 'rainbow': {
        const h = t * 70;
        glow(ctx, hsl(h, 100, 55), r * 3, 0.55);
        orb(ctx, r, '#ffffff', hsl(h, 100, 60), hsl(h + 80, 100, 45));
        break;
      }
      case 'blackhole':
        glow(ctx, '#8a3cff', r * 2.6, 0.45);
        ctx.rotate(-0.35);
        ctx.strokeStyle = C.amber; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.9, r * 0.55, 0, Math.PI, TAU); ctx.stroke();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#ff8ae8'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.strokeStyle = C.amber; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.9, r * 0.55, 0, 0, Math.PI); ctx.stroke();
        break;
      default: {
        glow(ctx, C.cyan, r * 3, 0.6);
        orb(ctx, r, '#ffffff', '#7ff6ff', '#1ba6d8');
        ctx.strokeStyle = C.cyan; ctx.globalAlpha = 0.6; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.5, t * 3, t * 3 + 1.6); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---------- menu ----------
  let logo = null, fontsHooked = false, fontChk = 0;
  const fontOk = () => { try { return !document.fonts || document.fonts.check('900 40px Orbitron'); } catch (e) { return true; } };

  function buildLogo(ok) {
    const w = 900, h = 170, s = 'NEBULA SMASH';
    const body = mk(w, h), glowC = mk(w, h);
    const b = body.getContext('2d'), g = glowC.getContext('2d');
    b.font = font(100, 900);
    const size = Math.min(100, (800 / b.measureText(s).width) * 100);
    for (const x of [b, g]) { x.font = font(size, 900); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; }
    const cy = h / 2;
    g.shadowColor = C.mag; g.shadowBlur = 36; g.fillStyle = C.mag; g.fillText(s, w / 2, cy);
    g.shadowColor = C.cyan; g.shadowBlur = 18; g.fillText(s, w / 2, cy);
    b.strokeStyle = '#1a0a50'; b.lineWidth = 7; b.strokeText(s, w / 2, cy);
    const grad = b.createLinearGradient(0, cy - size * 0.5, 0, cy + size * 0.5);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.42, '#8fe9ff'); grad.addColorStop(0.5, '#1b3a8a');
    grad.addColorStop(0.53, '#ff9af0'); grad.addColorStop(1, '#8a5cff');
    b.fillStyle = grad; b.fillText(s, w / 2, cy);
    b.strokeStyle = 'rgba(200,250,255,.85)'; b.lineWidth = 1.5; b.strokeText(s, w / 2, cy);
    logo = { body, glow: glowC, ok };
    if (!fontsHooked) {
      fontsHooked = true;
      try { document.fonts.ready.then(() => { logo = null; }); } catch (e) { /* no FontFaceSet */ }
    }
  }

  const BTN = { x: W / 2 - 120, y: 588, w: 240, h: 54 };
  // top-left corner, away from the "tap anywhere to continue" area, so a stray tap never wipes the run
  const NEW_BTN = { x: 24, y: 16, w: 230, h: 40 };
  const canContinue = () => G.savedRun().level > 1;

  function drawMenu(ctx) {
    const t = G.t;
    if (!logo || (!logo.ok && G.t - fontChk > 0.5 && ((fontChk = G.t), fontOk()))) buildLogo(fontOk());

    const bob = Math.sin(t * 1.2) * 4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 1.5);
    ctx.drawImage(logo.glow, W / 2 - 450, 118 + bob);
    ctx.restore();
    ctx.drawImage(logo.body, W / 2 - 450, 118 + bob);

    // underline
    const ug = ctx.createLinearGradient(W / 2 - 330, 0, W / 2 + 330, 0);
    ug.addColorStop(0, 'rgba(46,242,255,0)'); ug.addColorStop(0.2, C.cyan); ug.addColorStop(0.5, C.mag); ug.addColorStop(0.8, C.cyan); ug.addColorStop(1, 'rgba(46,242,255,0)');
    ctx.fillStyle = ug; ctx.fillRect(W / 2 - 330, 232 + bob, 660, 2);
    txt(ctx, 'CASSE-BRIQUES SPATIAL', W / 2, 262, 13, C.vio, 'center', 700, 8);

    // PRESS START: smooth 0.5 Hz fade
    const pa = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(t * Math.PI));
    ctx.globalAlpha = pa;
    const cont = canContinue();
    txt(ctx, cont ? 'CONTINUER' : 'PRESS START', W / 2, 330, 28, '#ffffff', 'center', 700, 5);
    ctx.fillStyle = C.cyan; ctx.fillRect(W / 2 - 220, 330, 60, 1); ctx.fillRect(W / 2 + 160, 330, 60, 1);
    ctx.globalAlpha = 1;
    if (cont) {
      txt(ctx, 'SECTEUR ' + sec(G.savedRun().level), W / 2, 366, 16, C.green, 'center', 700, 3);
      const nh = G.mouse.active && inRect(G.mouse.x, G.mouse.y, NEW_BTN);
      cutRect(ctx, NEW_BTN.x, NEW_BTN.y, NEW_BTN.w, NEW_BTN.h, 10);
      ctx.fillStyle = nh ? 'rgba(255,80,120,.3)' : 'rgba(255,80,120,.1)'; ctx.fill(); neon(ctx, C.red, 1, 0.7);
      txt(ctx, 'NOUVELLE PARTIE', NEW_BTN.x + NEW_BTN.w / 2, NEW_BTN.y + NEW_BTN.h / 2 + 1, 14, '#fff', 'center', 700, 2);
    }

    const stats = [['RECORD', fmt(G.save.best), C.cyan], ['SECTEUR MAX', sec(G.save.bestLevel || 1), C.green], ['CRISTAUX', '◆ ' + fmt(G.save.coins), C.gold]];
    stats.forEach((s, i) => {
      const x = W / 2 + (i - 1) * 230;
      cutRect(ctx, x - 100, 398, 200, 66, 10); ctx.fillStyle = 'rgba(10,6,40,.6)'; ctx.fill(); neon(ctx, s[2], 1, 0.45);
      txt(ctx, s[0], x, 416, 10, C.dim, 'center', 700, 3);
      txt(ctx, s[1], x, 444, 24, s[2]);
    });

    txt(ctx, 'SOURIS / FLÈCHES : bouger   ·   CLIC ou ESPACE : lancer', W / 2, 500, 13, '#a9b6e6');
    txt(ctx, 'TABLETTE : glisse le doigt   ·   tape pour lancer   ·   bouton en haut à droite : pause', W / 2, 526, 13, '#a9b6e6');

    const hov = G.mouse.active && inRect(G.mouse.x, G.mouse.y, BTN);
    cutRect(ctx, BTN.x, BTN.y, BTN.w, BTN.h, 14);
    ctx.fillStyle = hov ? 'rgba(138,92,255,.4)' : 'rgba(138,92,255,.18)'; ctx.fill();
    neon(ctx, hov ? '#c9b4ff' : C.vio, hov ? 2 : 1.5);
    txt(ctx, 'HANGAR', BTN.x + BTN.w / 2 - 14, BTN.y + BTN.h / 2 + 1, 22, '#fff', 'center', 700, 3);
    cutRect(ctx, BTN.x + BTN.w - 44, BTN.y + 15, 26, 24, 5); neon(ctx, C.cyan, 1, 0.8);
    txt(ctx, 'S', BTN.x + BTN.w - 31, BTN.y + 28, 14, C.cyan);
    txt(ctx, 'PERSONNALISE TON VAISSEAU ET TA BALLE', W / 2, 666, 10, C.dim, 'center', 700, 2);
    cursor(ctx);
  }

  function menuClick(x, y) {
    if (canContinue() && inRect(x, y, NEW_BTN)) { G.startGame(1); return true; }
    if (!inRect(x, y, BTN)) return false;
    G.setState('shop'); G.sfx('select');
    return true;
  }

  // ---------- shop ----------
  const shop = { sel: 0, lt: 1e9, msg: '', msgT: -99 };
  const CW = 205, CH = 212;
  const cardRect = i => ({ x: 40 + (i % 4) * (CW + 20), y: 146 + (i >> 2) * (CH + 14), w: CW, h: CH });
  const tabRect = k => ({ x: W / 2 - 205 + k * 210, y: 84, w: 200, h: 40 });
  const BACK = { x: 24, y: 16, w: 150, h: 40 };
  const ACT = { x: W - 40 - 270, y: 618, w: 270, h: 54 };
  const say = s => { shop.msg = s; shop.msgT = G.t; };
  const selItem = () => { const cat = shop.sel < 8 ? 'paddle' : 'ball'; return { cat, s: LISTS[cat][shop.sel & 7] }; };

  function activate() {
    const { cat, s } = selItem();
    if (isOwned(cat, s)) {
      if (curId(cat) === s.id) { G.sfx('menu'); return; }
      G.save[SAVEKEY[cat]] = s.id; G.persist(); G.sfx('select'); say('ÉQUIPÉ : ' + s.name.toUpperCase());
    } else if (s.lvl) {
      G.sfx('error'); say('ATTEINS LE SECTEUR ' + sec(s.lvl) + ' POUR LE DÉBLOQUER');
    } else if (G.save.coins >= s.price) {
      if (!Array.isArray(G.save.owned)) G.save.owned = ['default'];
      G.save.coins -= s.price; G.save.owned.push(cat + ':' + s.id); G.save[SAVEKEY[cat]] = s.id;
      G.persist(); G.sfx('buy'); say('ACHETÉ ET ÉQUIPÉ !');
    } else {
      G.sfx('error'); say('IL TE MANQUE ' + fmt(s.price - G.save.coins) + ' ◆');
    }
  }

  function status(cat, s) {
    if (curId(cat) === s.id) return { txt: 'ÉQUIPÉ', col: C.green };
    if (isOwned(cat, s)) return { txt: s.lvl ? 'DÉBLOQUÉ' : 'POSSÉDÉ', col: C.cyan };
    if (s.lvl) return { txt: 'SECTEUR ' + sec(s.lvl), col: C.amber, lock: true };
    return { txt: '◆ ' + fmt(s.price), col: G.save.coins >= s.price ? C.gold : '#8a7a50' };
  }

  function preview(ctx, cat, s, r, t) {
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x + 6, r.y + 6, r.w - 12, 118); ctx.clip();
    const bg = ctx.createLinearGradient(0, r.y + 6, 0, r.y + 124);
    bg.addColorStop(0, 'rgba(14,8,50,.9)'); bg.addColorStop(1, 'rgba(4,2,18,.95)');
    ctx.fillStyle = bg; ctx.fillRect(r.x + 6, r.y + 6, r.w - 12, 118);
    const cx = r.x + r.w / 2, cy = r.y + 65;
    if (cat === 'paddle') {
      ctx.translate(cx - 60, cy - 8 + Math.sin(t * 1.5) * 3);
      paintPaddle(ctx, s.id, 120, 16, t, 0);
    } else {
      ctx.translate(cx, cy); ctx.scale(2, 2);
      const pos = u => [Math.cos(u * 1.3) * 24, Math.sin(u * 2.1) * 8];
      const trail = [];
      for (let j = 0; j < 12; j++) trail.push(...pos(t - (11 - j) * 0.045));
      const p = pos(t);
      paintBall(ctx, s.id, p[0], p[1], 9, t, trail);
    }
    ctx.restore();
  }

  function drawShop(ctx) {
    const t = G.t;
    if (G.stateT < shop.lt) {
      const i = PADDLES.findIndex(s => s.id === curId('paddle'));
      shop.sel = i < 0 ? 0 : i;
    }
    shop.lt = G.stateT;

    ctx.fillStyle = 'rgba(3,1,14,.72)'; ctx.fillRect(0, 0, W, H);

    // header
    cutRect(ctx, BACK.x, BACK.y, BACK.w, BACK.h, 10);
    const bh = G.mouse.active && inRect(G.mouse.x, G.mouse.y, BACK);
    ctx.fillStyle = bh ? 'rgba(46,242,255,.25)' : 'rgba(46,242,255,.08)'; ctx.fill(); neon(ctx, C.cyan, 1.2, 0.8);
    ctx.beginPath(); ctx.moveTo(BACK.x + 26, BACK.y + 12); ctx.lineTo(BACK.x + 16, BACK.y + 20); ctx.lineTo(BACK.x + 26, BACK.y + 28);
    ctx.strokeStyle = C.cyan; ctx.lineWidth = 2; ctx.stroke();
    txt(ctx, 'RETOUR', BACK.x + 92, BACK.y + 21, 14, '#fff', 'center', 700, 2);
    bigText(ctx, 'HANGAR', W / 2, 38, 34, C.cyan, '#2a4fd0', C.vio, 6);
    txt(ctx, '◆ ' + fmt(G.save.coins), W - 40, 36, 22, C.gold, 'right');
    txt(ctx, 'CRISTAUX', W - 40, 14, 9, C.dim, 'right', 700, 2);

    // tabs
    const cur = shop.sel >> 3;
    ['VAISSEAUX', 'SPHÈRES'].forEach((label, k) => {
      const r = tabRect(k), on = cur === k;
      cutRect(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.fillStyle = on ? 'rgba(46,242,255,.18)' : 'rgba(10,6,40,.5)'; ctx.fill();
      if (on) neon(ctx, C.cyan, 1.4); else { ctx.strokeStyle = 'rgba(127,143,192,.4)'; ctx.lineWidth = 1; ctx.stroke(); }
      txt(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 15, on ? '#fff' : C.dim, 'center', 700, 3);
    });

    // cards
    const cat = cur === 0 ? 'paddle' : 'ball';
    const hover = G.mouse.active ? LISTS[cat].findIndex((_, i) => inRect(G.mouse.x, G.mouse.y, cardRect(i))) : -1;
    LISTS[cat].forEach((s, i) => {
      const r = cardRect(i), sel = shop.sel === cur * 8 + i, st = status(cat, s);
      cutRect(ctx, r.x, r.y, r.w, r.h, 14);
      ctx.fillStyle = sel ? 'rgba(46,242,255,.1)' : 'rgba(10,6,40,.62)'; ctx.fill();
      if (sel) neon(ctx, C.cyan, 2);
      else { ctx.strokeStyle = hover === i ? 'rgba(138,92,255,.9)' : 'rgba(138,92,255,.4)'; ctx.lineWidth = 1.2; ctx.stroke(); }
      preview(ctx, cat, s, r, t);
      if (s.lvl && !isOwned(cat, s)) { ctx.fillStyle = 'rgba(3,1,14,.45)'; ctx.fillRect(r.x + 6, r.y + 6, r.w - 12, 118); }
      if (st.lock) { // padlock
        const lx = r.x + r.w - 26, ly = r.y + 22;
        ctx.fillStyle = C.amber; ctx.fillRect(lx - 7, ly - 2, 14, 11);
        ctx.beginPath(); ctx.arc(lx, ly - 2, 5, Math.PI, TAU); ctx.strokeStyle = C.amber; ctx.lineWidth = 2; ctx.stroke();
      }
      txt(ctx, fit(ctx, s.name, 12, r.w - 16), r.x + r.w / 2, r.y + r.h - 62, 12, '#fff');
      txt(ctx, st.txt, r.x + r.w / 2, r.y + r.h - 32, 15, st.col, 'center', 700, 1);
    });

    // detail + action
    const { cat: c2, s } = selItem(), owned = isOwned(c2, s);
    txt(ctx, fit(ctx, s.name.toUpperCase(), 22, 560), 40, 632, 22, '#fff', 'left', 700, 2);
    const desc = owned ? (curId(c2) === s.id ? 'Équipé actuellement' : 'Prêt à équiper')
      : s.lvl ? 'Atteins le secteur ' + sec(s.lvl) + ' pour le débloquer' : 'Prix : ◆ ' + fmt(s.price);
    txt(ctx, desc, 40, 660, 13, C.dim, 'left');
    const age = t - shop.msgT;
    if (age < 2.2) { ctx.globalAlpha = 1 - clamp((age - 1.6) / 0.6, 0, 1); txt(ctx, shop.msg, W / 2, 602, 13, C.amber, 'center', 700, 2); ctx.globalAlpha = 1; }

    let label, col, dis = false;
    if (curId(c2) === s.id) { label = 'ÉQUIPÉ'; col = C.green; dis = true; }
    else if (owned) { label = 'ÉQUIPER'; col = C.cyan; }
    else if (s.lvl) { label = 'VERROUILLÉ'; col = '#8a7a50'; dis = true; }
    else if (G.save.coins >= s.price) { label = 'ACHETER  ◆ ' + fmt(s.price); col = C.gold; }
    else { label = '◆ ' + fmt(s.price) + '  (MANQUE ' + fmt(s.price - G.save.coins) + ')'; col = '#8a7a50'; dis = true; }
    cutRect(ctx, ACT.x, ACT.y, ACT.w, ACT.h, 14);
    const ah = !dis && G.mouse.active && inRect(G.mouse.x, G.mouse.y, ACT);
    ctx.fillStyle = dis ? 'rgba(10,6,40,.6)' : ah ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.08)'; ctx.fill();
    ctx.globalAlpha = dis ? 0.6 : 1; neon(ctx, col, 1.6); ctx.globalAlpha = 1;
    txt(ctx, fit(ctx, label, 16, ACT.w - 20), ACT.x + ACT.w / 2, ACT.y + ACT.h / 2 + 1, 16, col, 'center', 700, 1);

    txt(ctx, '← → ↑ ↓ choisir  ·  ENTRÉE acheter / équiper  ·  TAB catégorie  ·  ÉCHAP retour', W / 2, 700, 10, C.dim, 'center', 700, 1);
    cursor(ctx);
  }

  function shopClick(x, y) {
    if (inRect(x, y, BACK)) { G.sfx('select'); G.setState('menu'); return; }
    for (let k = 0; k < 2; k++) {
      if (inRect(x, y, tabRect(k))) { if (shop.sel >> 3 !== k) { shop.sel = (shop.sel & 7) + k * 8; G.sfx('menu'); } return; }
    }
    if (inRect(x, y, ACT)) { activate(); return; }
    const base = shop.sel & ~7;
    for (let i = 0; i < 8; i++) {
      if (!inRect(x, y, cardRect(i))) continue;
      if (shop.sel === base + i) activate(); else { shop.sel = base + i; G.sfx('menu'); }
      return;
    }
  }

  function shopKey(code) {
    const move = d => { shop.sel = (shop.sel + d + 16) % 16; G.sfx('menu'); };
    if (code === 'ArrowLeft') move(-1);
    else if (code === 'ArrowRight') move(1);
    else if (code === 'ArrowUp') move(-4);
    else if (code === 'ArrowDown') move(4);
    else if (code === 'Tab') { shop.sel = (shop.sel + 8) % 16; G.sfx('menu'); }
    else if (code === 'Enter' || code === 'Space') activate();
    else if (code === 'Escape' || code === 'Backspace') { G.sfx('select'); G.setState('menu'); }
  }

  // ---------- HUD ----------
  let hudFrame = null, shownScore = 0, lastT = 0, bigCombo = 0, bigAlpha = 0, bigPulse = 0, prevCombo = 0;

  function buildHud() {
    const c = mk(W, 60), x = c.getContext('2d');
    x.beginPath();
    x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W, 40); x.lineTo(W - 14, 48); x.lineTo(14, 48); x.lineTo(0, 40); x.closePath();
    const bg = x.createLinearGradient(0, 0, 0, 48);
    bg.addColorStop(0, 'rgba(6,3,26,.94)'); bg.addColorStop(1, 'rgba(16,8,52,.86)');
    x.fillStyle = bg; x.fill();
    const lg = x.createLinearGradient(0, 0, W, 0);
    lg.addColorStop(0, C.cyan); lg.addColorStop(0.5, C.vio); lg.addColorStop(1, C.cyan);
    x.beginPath(); x.moveTo(0, 40); x.lineTo(14, 48); x.lineTo(W - 14, 48); x.lineTo(W, 40);
    x.lineJoin = 'round'; x.strokeStyle = lg;
    x.globalAlpha = 0.12; x.lineWidth = 8; x.stroke();
    x.globalAlpha = 0.3; x.lineWidth = 4; x.stroke();
    x.globalAlpha = 1; x.lineWidth = 1.2; x.stroke();
    x.strokeStyle = 'rgba(138,92,255,.4)'; x.lineWidth = 1;
    for (const sx of [236, 402, 686]) { x.beginPath(); x.moveTo(sx + 4, 8); x.lineTo(sx - 4, 40); x.stroke(); }
    return c;
  }

  function shipIcon(ctx, x, y, on) {
    ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + 16, y + 11); ctx.lineTo(x + 8, y + 8); ctx.lineTo(x, y + 11); ctx.closePath();
    if (on) { ctx.fillStyle = 'rgba(46,242,255,.25)'; ctx.fill(); neon(ctx, C.cyan, 1.2); }
    else { ctx.strokeStyle = 'rgba(127,143,192,.35)'; ctx.lineWidth = 1; ctx.stroke(); }
  }

  function drawHUD(ctx) {
    const t = G.t;
    if (!hudFrame) hudFrame = buildHud();
    ctx.drawImage(hudFrame, 0, 0);
    const sx = ((t * 0.12) % 1.4 - 0.2) * W;
    const sg = ctx.createLinearGradient(sx - 120, 0, sx + 120, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,.8)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg; ctx.fillRect(sx - 120, 47, 240, 2);

    // score (eased count-up)
    const dt = clamp(t - lastT, 0, 0.1); lastT = t;
    if (G.score < shownScore || Math.abs(G.score - shownScore) < 1) shownScore = G.score;
    else shownScore += (G.score - shownScore) * Math.min(1, dt * 9);
    txt(ctx, 'SCORE', 24, 14, 9, C.dim, 'left', 700, 2);
    txt(ctx, fmt(shownScore), 24, 32, 22, '#e6fcff', 'left');
    // big side counter: pops on every break, fades out softly when the combo drops
    if (G.combo > prevCombo) bigPulse = 1;
    prevCombo = G.combo;
    if (G.combo >= 3) bigCombo = G.combo;
    bigAlpha = clamp(bigAlpha + (G.combo >= 3 ? 1 : -1) * dt / 0.4, 0, 1);
    bigPulse = Math.max(0, bigPulse - dt / 0.25);
    if (bigAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = bigAlpha * 0.4;
      txt(ctx, 'x' + bigCombo, W - 70, H / 2, 54 * (1 + 0.25 * ease(bigPulse)), bigCombo >= 10 ? C.gold : bigCombo >= 5 ? C.mag : C.cyan);
      ctx.restore();
    }
    if (G.combo >= 3) {
      const col = G.combo >= 20 ? C.gold : G.combo >= 10 ? C.mag : C.amber;
      txt(ctx, 'COMBO', 205, 14, 9, col, 'center', 700, 2);
      txt(ctx, 'x' + G.combo, 205, 32, 17, col);
    }

    txt(ctx, fit(ctx, (G.levelName || '').split('·')[0].trim(), 13, 150), 319, 25, 13, G.boss ? C.red : C.cyan);

    const act = G.powerups && G.powerups.active;
    if (act) {
      let i = 0;
      for (const k in act) {
        const p = act[k];
        if (!p || !(p.t > 0) || i >= 4) continue;
        const x = 414 + i * 68, col = p.color || C.cyan, f = clamp(p.t / (p.dur || p.t), 0, 1);
        if (G.powerups.drawIcon) G.powerups.drawIcon(ctx, k, x + 29, 14, 7, col);
        else txt(ctx, fit(ctx, String(p.label || k).toUpperCase(), 9, 62), x, 15, 9, col, 'left', 700, 1);
        ctx.fillStyle = 'rgba(127,143,192,.2)'; ctx.fillRect(x, 26, 58, 5);
        ctx.fillStyle = col; ctx.globalAlpha = 0.25; ctx.fillRect(x - 1, 25, 58 * f + 2, 7);
        ctx.globalAlpha = f < 0.25 ? 0.6 + 0.4 * (f / 0.25) : 1; ctx.fillRect(x, 26, 58 * f, 5);
        ctx.globalAlpha = 1;
        i++;
      }
    }

    txt(ctx, 'VIES', 694, 14, 9, C.dim, 'left', 700, 2);
    const slots = Math.max(3, Math.min(5, G.lives));
    for (let i = 0; i < slots; i++) shipIcon(ctx, 694 + i * 22, 22, i < G.lives);

    if (G.state === 'play' && !G.paused) drawPauseButton(ctx);

    txt(ctx, 'CRISTAUX', 912, 14, 9, C.dim, 'right', 700, 2);
    txt(ctx, '◆ ' + fmt(G.save.coins), 912, 32, 16, C.gold, 'right');
    if (G.save.muted) {
      ctx.fillStyle = C.red; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(924, 19); ctx.lineTo(928, 19); ctx.lineTo(933, 14); ctx.lineTo(933, 34); ctx.lineTo(928, 29); ctx.lineTo(924, 29); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = C.red; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(937, 19); ctx.lineTo(947, 29); ctx.moveTo(947, 19); ctx.lineTo(937, 29); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // ---------- overlays ----------
  function drawLevelTitle(ctx, name, k) {
    const inn = ease(clamp((1 - k) / 0.18, 0, 1)), out = clamp(k / 0.28, 0, 1);
    const a = inn * ease(out), off = (1 - inn) * -70 + (1 - out) * 70;
    if (a <= 0.01) return;
    const t = G.t, cx = W / 2 + off;
    ctx.globalAlpha = a;
    if (G.boss) {
      const bg = ctx.createLinearGradient(0, 0, W, 0);
      bg.addColorStop(0, 'rgba(255,32,80,0)'); bg.addColorStop(0.5, 'rgba(255,32,80,.2)'); bg.addColorStop(1, 'rgba(255,32,80,0)');
      ctx.fillStyle = bg; ctx.fillRect(0, 270, W, 130);
      ctx.fillStyle = C.red; ctx.fillRect(W * 0.1, 270, W * 0.8, 1.5); ctx.fillRect(W * 0.1, 400, W * 0.8, 1.5);
      const pulse = 0.8 + 0.2 * Math.sin(t * 5);
      ctx.globalAlpha = a * pulse;
      bigText(ctx, 'ALERTE · VAISSEAU AMIRAL', cx, 315, 34, '#ff7a90', C.red, C.red, 3);
      ctx.globalAlpha = a;
      txt(ctx, fit(ctx, name, 26, 700, 700), cx, 366, 26, '#fff', 'center', 700, 3);
      for (const dx of [-1, 1]) {
        const tx = W / 2 + dx * 400;
        ctx.beginPath(); ctx.moveTo(tx, 300); ctx.lineTo(tx + 14, 326); ctx.lineTo(tx - 14, 326); ctx.closePath();
        ctx.strokeStyle = C.red; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = C.red; ctx.fillRect(tx - 1, 308, 2, 8);
      }
    } else {
      txt(ctx, 'ENTRÉE DANS LE SECTEUR', cx, 296, 12, C.vio, 'center', 700, 6);
      bigText(ctx, fit(ctx, name, 46, 820, 900), cx, 344, 46, '#8fe9ff', '#2a4fd0', C.cyan, 2);
      const lg = ctx.createLinearGradient(cx - 200, 0, cx + 200, 0);
      lg.addColorStop(0, 'rgba(255,61,242,0)'); lg.addColorStop(0.5, C.mag); lg.addColorStop(1, 'rgba(255,61,242,0)');
      ctx.fillStyle = lg; ctx.fillRect(cx - 200 * inn, 382, 400 * inn, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawClear(ctx) {
    const s = G.stateT, a = clamp(s / 0.35, 0, 1);
    ctx.fillStyle = `rgba(2,4,20,${0.35 * a})`; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a;
    bigText(ctx, 'SECTEUR NETTOYÉ', W / 2, 300, 54, '#b6ffd6', '#0f9a58', C.green, 3);
    const lg = ctx.createLinearGradient(W / 2 - 300, 0, W / 2 + 300, 0);
    lg.addColorStop(0, 'rgba(79,255,160,0)'); lg.addColorStop(0.5, C.green); lg.addColorStop(1, 'rgba(79,255,160,0)');
    ctx.fillStyle = lg; ctx.fillRect(W / 2 - 300, 346, 600, 2);
    txt(ctx, 'PASSAGE EN HYPERESPACE...', W / 2, 392, 18, C.cyan, 'center', 700, 4);
    const f = clamp(s / 2.6, 0, 1);
    cutRect(ctx, W / 2 - 160, 420, 320, 10, 4); ctx.strokeStyle = 'rgba(46,242,255,.5)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = C.cyan; ctx.fillRect(W / 2 - 158, 422, 316 * f, 6);
    txt(ctx, 'SCORE ' + fmt(G.score), W / 2, 462, 14, C.dim, 'center', 700, 3);
    ctx.globalAlpha = 1;
  }

  function drawOver(ctx) {
    const s = G.stateT, t = G.t, a = clamp(s / 0.5, 0, 1);
    ctx.fillStyle = `rgba(3,1,12,${0.62 * a})`; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = a;
    bigText(ctx, 'GAME OVER', W / 2, 180, 76, '#ff8aa0', C.red, C.red, 4);

    cutRect(ctx, 280, 250, 400, 200, 18);
    ctx.fillStyle = 'rgba(14,6,40,.7)'; ctx.fill(); neon(ctx, C.vio, 1.3, 0.8);
    txt(ctx, 'SCORE', W / 2, 280, 11, C.dim, 'center', 700, 4);
    txt(ctx, fmt(G.score), W / 2, 318, 40, '#fff');
    if (G.score > 0 && G.score === G.save.best) {
      ctx.globalAlpha = a * (0.7 + 0.3 * Math.sin(t * Math.PI * 1.2));
      txt(ctx, 'NOUVEAU RECORD', W / 2, 374, 22, C.amber, 'center', 700, 3);
      ctx.globalAlpha = a;
    } else {
      txt(ctx, 'RECORD  ' + fmt(G.save.best), W / 2, 374, 18, C.cyan, 'center', 700, 2);
    }
    txt(ctx, '+' + fmt(G.runCoins) + ' ◆ gagnés', W / 2, 422, 18, C.gold);

    txt(ctx, 'Reprise au secteur ' + sec(G.level), W / 2, 500, 20, C.green, 'center', 700, 2);

    if (s > 1) {
      const pa = clamp((s - 1) / 0.5, 0, 1) * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * TAU * 0.7)));
      ctx.globalAlpha = pa;
      txt(ctx, 'CLIQUE OU APPUIE SUR UNE TOUCHE POUR REPARTIR', W / 2, 570, 17, '#fff', 'center', 700, 2);
      ctx.globalAlpha = a;
      txt(ctx, 'Échap : menu', W / 2, 610, 13, C.dim);
    }
    ctx.globalAlpha = 1;
    cursor(ctx);
  }

  // ---------- pause: on-screen button (touch has no P key) + resume / main menu ----------
  const PAUSE_BTN = { x: 902, y: 56, w: 46, h: 36 };
  const RESUME_BTN = { x: W / 2 - 150, y: 360, w: 300, h: 64 };
  const MENU_BTN = { x: W / 2 - 150, y: 452, w: 300, h: 54 };
  // generous hit zone around the small drawn button, for small fingers
  const hitPause = (x, y) => x >= 860 && y >= 48 && y <= 120;

  function drawPauseButton(ctx) {
    const b = PAUSE_BTN;
    cutRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fillStyle = 'rgba(46,242,255,.12)'; ctx.fill(); neon(ctx, C.cyan, 1.2, 0.7);
    ctx.fillStyle = C.cyan;
    ctx.fillRect(b.x + 15, b.y + 10, 5, 16); ctx.fillRect(b.x + 26, b.y + 10, 5, 16);
  }

  function button(ctx, r, label, size, col, fill) {
    cutRect(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.fillStyle = fill; ctx.fill(); neon(ctx, col, 1.6);
    txt(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, size, '#fff', 'center', 700, 3);
  }

  function drawPause(ctx) {
    ctx.fillStyle = 'rgba(2,1,12,.7)'; ctx.fillRect(0, 0, W, H);
    bigText(ctx, 'PAUSE', W / 2, 270, 76, '#8fe9ff', '#2a4fd0', C.cyan, 8);
    button(ctx, RESUME_BTN, 'REPRENDRE', 24, C.cyan, 'rgba(46,242,255,.2)');
    button(ctx, MENU_BTN, 'MENU PRINCIPAL', 18, C.vio, 'rgba(138,92,255,.18)');
    txt(ctx, 'Touche n\'importe où pour reprendre   ·   P pause   ·   M son', W / 2, 560, 13, C.dim);
    cursor(ctx);
  }

  const pauseClick = (x, y) => (inRect(x, y, MENU_BTN) ? 'menu' : 'resume');

  Object.assign(G.ui, {
    drawMenu: wrap(drawMenu), menuClick,
    drawShop: wrap(drawShop), shopClick, shopKey,
    drawPaddle: wrap(drawPaddle),
    drawBall: wrap((ctx, b) => paintBall(ctx, b.fire ? 'fire' : curId('ball'), b.x, b.y, b.r, G.t, b.trail, G.comboHeat)),
    drawHUD: wrap(drawHUD),
    drawLevelTitle: wrap(drawLevelTitle),
    drawClear: wrap(drawClear),
    drawOver: wrap(drawOver),
    drawPause: wrap(drawPause), pauseClick, hitPause,
  });
})();
