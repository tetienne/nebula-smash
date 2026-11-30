// Nebula Smash: power-up capsules and random space events.
(function () {
  'use strict';
  const G = window.G;
  const W = G.W, H = G.H, TOP = G.TOP;
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));

  function sprite(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'));
    return c;
  }

  // ---------- power-ups ----------
  const TYPES = {
    multi:  { label: 'MULTIBALLE',   color: '#2ef2ff', icon: 'x3', w: 22 },
    large:  { label: 'RAQUETTE XL',  color: '#4fffa0', icon: 'XL', w: 15, dur: 15 },
    laser:  { label: 'LASER',        color: '#ff3df2', icon: 'LA', w: 13, dur: 10 },
    fire:   { label: 'BOULE DE FEU', color: '#ffb020', icon: 'FB', w: 10, dur: 8 },
    shield: { label: 'BOUCLIER',     color: '#4fc3ff', icon: 'SH', w: 11 },
    magnet: { label: 'AIMANT',       color: '#8a5cff', icon: 'AI', w: 10, dur: 15 },
    slow:   { label: 'RALENTI',      color: '#9fb4ff', icon: 'SL', w: 10, dur: 10 },
    life:   { label: '+1 VIE',       color: '#ffffff', icon: '+1', w: 2 },
    treasure: { label: 'TRÉSOR',     color: '#ffd84a', icon: '◆',  w: 8 },
    mini:   { label: 'MINI RAQUETTE', color: '#ff2050', icon: 'MN', w: 4, dur: 6, bad: true },
  };
  const CW = 80, CH = 48;

  function pill(ctx, x0, y0, x1, y1) {
    const r = (y1 - y0) / 2;
    ctx.beginPath();
    ctx.arc(x0 + r, y0 + r, r, Math.PI / 2, Math.PI * 1.5);
    ctx.arc(x1 - r, y0 + r, r, Math.PI * 1.5, Math.PI * 2.5);
    ctx.closePath();
  }

  // Vector icon per power-up, drawn in a -10..10 box centred on (cx, cy) scaled to half-size `s`.
  function drawIcon(ctx, id, cx, cy, s, color) {
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(s / 10, s / 10);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const line = (...pts) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.stroke(); };
    const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
    switch (id) {
      case 'multi': dot(0, -5.5, 3.6); dot(-6, 4.5, 3.6); dot(6, 4.5, 3.6); break;
      case 'large':
        ctx.fillRect(-5, -2, 10, 4);
        line(-6, 0, -10, 0); line(-7.5, -3, -10.5, 0, -7.5, 3);
        line(6, 0, 10, 0); line(7.5, -3, 10.5, 0, 7.5, 3); break;
      case 'mini':
        ctx.fillRect(-2.5, -2, 5, 4);
        line(-10, 0, -5, 0); line(-8, -3, -5, 0, -8, 3);
        line(10, 0, 5, 0); line(8, -3, 5, 0, 8, 3); break;
      case 'laser':
        ctx.fillRect(-9, 6, 18, 3);
        line(-5, 5, -5, -6); line(5, 5, 5, -6);
        dot(-5, -8, 2); dot(5, -8, 2); break;
      case 'fire':
        ctx.beginPath();
        ctx.moveTo(0, -10); ctx.bezierCurveTo(4, -4, 8, -1, 7, 4); ctx.bezierCurveTo(6, 8, 3, 10, 0, 10);
        ctx.bezierCurveTo(-3, 10, -6, 8, -7, 4); ctx.bezierCurveTo(-7, 0, -3, -2, -2, -6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff6d0';
        ctx.beginPath(); ctx.moveTo(0, -1); ctx.bezierCurveTo(3, 2, 4, 5, 2.5, 7.5); ctx.lineTo(-2.5, 7.5); ctx.bezierCurveTo(-4, 5, -2, 3, 0, -1); ctx.fill(); break;
      case 'shield':
        ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(8, -7); ctx.lineTo(8, 0); ctx.quadraticCurveTo(8, 7, 0, 10);
        ctx.quadraticCurveTo(-8, 7, -8, 0); ctx.lineTo(-8, -7); ctx.closePath(); ctx.stroke();
        ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1;
        line(0, -6, 0, 6); break;
      case 'magnet':
        ctx.lineWidth = 4.5; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(-6, -9); ctx.lineTo(-6, 0); ctx.arc(0, 0, 6, Math.PI, 0, true); ctx.lineTo(6, -9); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; line(-6, -10, -6, -6.5); line(6, -10, 6, -6.5); break;
      case 'slow':
        line(-7, -9, 7, -9); line(-7, 9, 7, 9);
        line(-6, -9, 6, 9); line(6, -9, -6, 9);
        ctx.beginPath(); ctx.moveTo(-3, 7.5); ctx.lineTo(3, 7.5); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill(); break;
      case 'life':
        ctx.beginPath(); ctx.moveTo(0, 9);
        ctx.bezierCurveTo(-12, 1, -9, -10, 0, -4); ctx.bezierCurveTo(9, -10, 12, 1, 0, 9); ctx.fill(); break;
      case 'treasure':
        ctx.beginPath(); ctx.moveTo(-9, -3); ctx.lineTo(-5, -8); ctx.lineTo(5, -8); ctx.lineTo(9, -3); ctx.lineTo(0, 9); ctx.closePath();
        ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 1.6; ctx.stroke();
        line(-9, -3, 9, -3); line(-3, -3, 0, 9, 3, -3); line(-5, -8, -3, -3, 0, -8, 3, -3, 5, -8); break;
    }
    ctx.restore();
  }

  // built at boot, after core has waited for the Orbitron font
  G.init.push(() => { for (const id in TYPES) {
    const T = TYPES[id];
    T.img = sprite(CW, CH, ctx => {
      pill(ctx, 12, 10, CW - 12, CH - 10);
      ctx.fillStyle = '#0a0620'; ctx.fill();
      ctx.shadowColor = T.color; ctx.shadowBlur = 12;
      ctx.lineWidth = 2; ctx.strokeStyle = T.color; ctx.stroke();
      ctx.shadowBlur = 0;
      pill(ctx, 15, 13, CW - 15, CH - 13);
      ctx.fillStyle = T.color; ctx.globalAlpha = 0.22; ctx.fill(); ctx.globalAlpha = 1;
      drawIcon(ctx, id, CW / 2, CH / 2, 9.5, T.color);
    });
  } });

  let capsules = [], bolts = [];
  let laserT = 0, wasFire = false, wasSlow = false;
  const active = {};

  function timed(id, dur) {
    const T = TYPES[id];
    const e = active[id] || (active[id] = { t: 0, dur: 0, label: T.label, color: T.color });
    e.t = Math.max(e.t, dur);
    e.dur = Math.max(e.dur, e.t);
  }

  function multiball() {
    const s = G.ballSpeed(), p = G.paddle;
    for (const b of G.balls.slice()) {
      const a = b.stuck ? -Math.PI / 2 : Math.atan2(b.vy, b.vx);
      const sp = b.stuck ? s : (Math.hypot(b.vx, b.vy) || s);
      for (const d of [-0.4, 0.4]) {
        if (G.balls.length >= 12) return;
        G.addBall(b.x, b.stuck ? p.y - 12 : b.y, Math.cos(a + d) * sp, Math.sin(a + d) * sp, { fire: !!active.fire });
      }
    }
  }

  function apply(id, x, y) {
    const T = TYPES[id], p = G.paddle;
    if (T.dur) timed(id, T.dur);
    else if (id === 'multi') multiball();
    else if (id === 'shield') G.shield = 3;
    else if (id === 'life') G.addLife();
    else if (id === 'treasure') G.addCoins(20, x, p.y - 50);
    G.sfx('powerup');
    G.fx.text(p.x, p.y - 30, T.label, T.color, 20);
    G.fx.burst(x, p.y, T.color, 16);
  }

  function maybeDrop(x, y) {
    if (capsules.length >= 6) return;
    const skill = G.save.skill;
    if (Math.random() > 0.12 + (1 - skill) * 0.06) return;
    let total = 0;
    const pool = [];
    for (const id in TYPES) {
      const T = TYPES[id];
      if (T.bad) continue;  // no power-downs for young players
      if (id === 'multi' && G.balls.length >= 12) continue;
      pool.push(id); total += T.w;
    }
    let r = Math.random() * total, pick = pool[0];
    for (const id of pool) { r -= TYPES[id].w; if (r <= 0) { pick = id; break; } }
    capsules.push({ id: pick, x, y, ph: Math.random() * TAU });
  }

  function spawn(id, x, y) { capsules.push({ id, x, y, ph: Math.random() * TAU }); }

  function syncEffects(dt) {
    const p = G.paddle;
    if (p) {
      const target = p.baseW * (active.large ? 1.5 : 1) * (active.mini ? 0.7 : 1);
      p.w += (target - p.w) * Math.min(1, dt * 8);
      p.laser = !!active.laser;
      p.magnet = !!active.magnet;
    }
    const slow = !!active.slow;
    if (slow !== wasSlow) { G.timeScale = slow ? 0.65 : 1; wasSlow = slow; }
    const fire = !!active.fire;
    if (fire) for (const b of G.balls) b.fire = true;
    else if (wasFire) for (const b of G.balls) b.fire = false;
    wasFire = fire;
  }

  function updatePowerups(dt) {
    const p = G.paddle;
    for (const k in active) { active[k].t -= dt; if (active[k].t <= 0) delete active[k]; }
    syncEffects(dt);

    for (let i = capsules.length - 1; i >= 0; i--) {
      const c = capsules[i];
      c.y += 160 * dt;
      if (c.y > H + 30) { capsules.splice(i, 1); continue; }
      if (G.state === 'play' && c.y + 14 >= p.y && c.y - 14 <= p.y + p.h && Math.abs(c.x - p.x) <= p.w / 2 + 28) {
        capsules.splice(i, 1);
        apply(c.id, c.x, c.y);
      }
    }

    if (active.laser && G.intro <= 0) {
      laserT -= dt;
      if (laserT <= 0) {
        laserT = 0.3;
        bolts.push({ x: p.x - p.w / 2 + 6, y: p.y - 4 }, { x: p.x + p.w / 2 - 6, y: p.y - 4 });
        G.sfx('laser');
      }
    } else laserT = 0;

    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.y -= 720 * dt;
      let hit = b.y < TOP;
      if (!hit) {
        for (const k of G.bricks) {
          if (k.alive && b.x >= k.x - 2 && b.x <= k.x + k.w + 2 && b.y <= k.y + k.h && b.y + 16 >= k.y) {
            G.damageBrick(k, 1); G.fx.burst(b.x, b.y, '#ff3df2', 4); hit = true; break;
          }
        }
        const bs = G.boss;
        if (!hit && bs && !bs.dead && b.x >= bs.x && b.x <= bs.x + bs.w && b.y <= bs.y + bs.h && b.y + 16 >= bs.y) {
          G.hitBoss(1); G.fx.burst(b.x, b.y, '#ff3df2', 4); hit = true;
        }
      }
      if (hit) bolts.splice(i, 1);
    }
  }

  function drawPowerups(ctx) {
    for (const c of capsules) {
      const T = TYPES[c.id];
      const sx = 0.82 + 0.18 * Math.abs(Math.cos(G.t * 3 + c.ph));
      const pulse = 1 + 0.05 * Math.sin(G.t * 6 + c.ph);
      ctx.drawImage(T.img, c.x - CW * sx * pulse / 2, c.y - CH * pulse / 2, CW * sx * pulse, CH * pulse);
    }
    for (const b of bolts) {
      ctx.fillStyle = 'rgba(255,61,242,0.35)'; ctx.fillRect(b.x - 3, b.y, 6, 18);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(b.x - 1, b.y, 2, 18);
    }
    const p = G.paddle;
    if (active.laser && p) {
      ctx.fillStyle = '#ff3df2';
      ctx.fillRect(p.x - p.w / 2 + 3, p.y - 6, 6, 7);
      ctx.fillRect(p.x + p.w / 2 - 9, p.y - 6, 6, 7);
    }
  }

  function resetPowerups() {
    capsules = []; bolts = []; laserT = 0;
    for (const k in active) delete active[k];
    const p = G.paddle;
    if (p) { p.w = p.baseW; p.magnet = false; p.laser = false; }
    for (const b of G.balls) b.fire = false;
    wasFire = false; wasSlow = false;
    G.timeScale = 1; G.shield = 0;
  }

  G.powerups = {
    active, maybeDrop, spawn, timed, drawIcon,
    update: updatePowerups, draw: drawPowerups, reset: resetPowerups,
  };

  // ---------- events ----------
  const KINDS = {
    meteors:  { name: 'PLUIE DE MÉTÉORES', done: 'FIN DE LA PLUIE', color: '#ffb020', dur: [9, 11] },
    blackhole: { name: 'TROU NOIR', done: 'TROU NOIR REFERMÉ', color: '#8a5cff', dur: [9, 12] },
    stars:    { name: "PLUIE D'ÉTOILES", done: 'FIN DE LA PLUIE', color: '#ffd84a', dur: [8, 10] },
    comet:    { name: 'COMÈTE DORÉE', done: 'LA COMÈTE EST PARTIE', color: '#ffd84a', dur: [9, 11] },
    surcharge: { name: 'SURCHARGE', done: 'SURCHARGE TERMINÉE', color: '#ff3df2', dur: [5, 5] },
  };
  const WARN = 2, END = 1.6;
  const HOLE_R = 44, HOLE_PULL = 280;

  let ev = null, nextT = 0, lastKind = '';
  let meteors = [], stars = [], comets = [], hole = null;

  function scheduleNext() { nextT = rnd(25, 45) * (G.boss ? 1.8 : 1); }

  function startEvent() {
    const ids = Object.keys(KINDS).filter(k => k !== lastKind);
    const kind = ids[Math.floor(Math.random() * ids.length)];
    const K = KINDS[kind];
    lastKind = kind;
    ev = { kind, K, t: 0, run: rnd(K.dur[0], K.dur[1]), acc: 0, n: 0, started: false };
    G.sfx('event');
  }

  function strength() { // 0..1 fade for the black hole
    const runEnd = WARN + ev.run;
    return cl((ev.t - WARN) / 1, 0, 1) * cl((runEnd - ev.t) / 1, 0, 1);
  }

  function spawnComet() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    comets.push({ x: dir > 0 ? -40 : W + 40, y: 85, y0: rnd(75, 110), vx: dir * 250, ph: rnd(0, TAU), dir });
  }

  function onStart() {
    if (ev.kind === 'blackhole') hole = { x: W / 2 + rnd(-180, 180), y: rnd(480, 540) };
    if (ev.kind === 'comet') { spawnComet(); ev.n = 1; }
    if (ev.kind === 'surcharge') G.powerups.timed('fire', 5);
  }

  function updateEvents(dt) {
    if (!ev) {
      nextT -= dt;
      if (nextT <= 0) startEvent();
    } else {
      ev.t += dt;
      const runEnd = WARN + ev.run;
      if (ev.t >= WARN && !ev.started) { ev.started = true; onStart(); }
      if (ev.t >= WARN && ev.t < runEnd) runEvent(dt);
      if (ev.t >= runEnd + END) { clearEntities(); ev = null; scheduleNext(); }
    }
    stepEntities(dt);
  }

  function runEvent(dt) {
    ev.acc += dt;
    if (ev.kind === 'meteors' && ev.acc > 0.6) {
      ev.acc = 0;
      const dir = Math.random() < 0.5 ? 1 : -1;
      meteors.push({ x: rnd(80, W - 80), y: TOP - 10, vx: dir * rnd(180, 260), vy: rnd(320, 400), hits: 0 });
    } else if (ev.kind === 'stars' && ev.acc > 0.5) {
      ev.acc = 0;
      stars.push({ x: rnd(40, W - 40), y: TOP, vy: rnd(150, 220), ph: rnd(0, TAU), rot: rnd(0, TAU) });
    } else if (ev.kind === 'comet' && ev.n < 2 && comets.length === 0 && ev.t < WARN + ev.run - 4) {
      spawnComet(); ev.n++;
    }
  }

  function stepEntities(dt) {
    const p = G.paddle;

    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.x += m.vx * dt; m.y += m.vy * dt;
      let dead = m.y > H + 40 || m.x < -60 || m.x > W + 60;
      for (const k of G.bricks) {
        if (dead) break;
        if (!k.alive) continue;
        const dx = m.x - cl(m.x, k.x, k.x + k.w), dy = m.y - cl(m.y, k.y, k.y + k.h);
        if (dx * dx + dy * dy < 100) {
          G.damageBrick(k, Infinity);
          G.fx.burst(m.x, m.y, '#ffb020', 12);
          if (++m.hits >= 2) dead = true;
        }
      }
      if (dead) meteors.splice(i, 1);
    }

    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.y += s.vy * dt; s.rot += dt * 2;
      s.x += Math.sin(G.t * 2 + s.ph) * 20 * dt;
      if (s.y > H + 20) { stars.splice(i, 1); continue; }
      if (G.state === 'play' && s.y + 10 >= p.y && s.y - 10 <= p.y + p.h && Math.abs(s.x - p.x) <= p.w / 2 + 10) {
        stars.splice(i, 1);
        G.addCoins(1);
        G.fx.burst(s.x, p.y, '#ffd84a', 6);
      }
    }

    for (let i = comets.length - 1; i >= 0; i--) {
      const c = comets[i];
      c.x += c.vx * dt;
      c.y = c.y0 + Math.sin(c.x / 90 + c.ph) * 14;
      let hit = false;
      for (const b of G.balls) {
        if (b.stuck) continue;
        if ((b.x - c.x) ** 2 + (b.y - c.y) ** 2 < (18 + b.r) ** 2) { hit = true; break; }
      }
      if (hit) {
        G.addScore(1000, c.x, c.y);
        G.addCoins(15, c.x, c.y + 26);
        G.fx.burst(c.x, c.y, '#ffd84a', 60); G.fx.burst(c.x, c.y, '#ffffff', 25);
        G.fx.text(c.x, c.y - 28, 'JACKPOT !', '#ffd84a', 30);
        G.fx.shake(6); G.sfx('powerup');
        comets.splice(i, 1);
      } else if (c.x < -200 || c.x > W + 200) comets.splice(i, 1);
    }

    // pull is capped and zero inside HOLE_R, so a ball is bent but never captured
    if (hole && ev) {
      const s = strength();
      if (s > 0) {
        for (const b of G.balls) {
          if (b.stuck) continue;
          const dx = hole.x - b.x, dy = hole.y - b.y, d = Math.hypot(dx, dy);
          if (d < 1 || d > HOLE_PULL) continue;
          const a = d < HOLE_R ? -600 : 1500 * (1 - d / HOLE_PULL);
          b.vx += dx / d * a * s * dt;
          b.vy += dy / d * a * s * dt;
        }
      }
    }
  }

  function clearEntities() { meteors = []; stars = []; comets = []; hole = null; }

  function starPath(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  const cometHead = sprite(64, 64, ctx => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, '#ffd84a');
    g.addColorStop(0.6, 'rgba(255,176,32,0.35)'); g.addColorStop(1, 'rgba(255,176,32,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
  const starGlow = sprite(48, 48, ctx => {
    const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, 'rgba(255,216,74,0.5)'); g.addColorStop(1, 'rgba(255,216,74,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 48, 48);
  });

  function drawHole(ctx) {
    const s = strength();
    if (s <= 0) return;
    ctx.save();
    ctx.translate(hole.x, hole.y);
    ctx.globalAlpha = s;
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 120);
    g.addColorStop(0, 'rgba(138,92,255,0.35)'); g.addColorStop(1, 'rgba(138,92,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-120, -120, 240, 240);
    ctx.save();
    ctx.scale(1, 0.38);
    ctx.lineCap = 'round';
    const cols = ['255,61,242', '138,92,255', '46,242,255', '255,176,32'];
    for (let i = 0; i < 4; i++) {
      const r = (46 + i * 16) * (0.6 + 0.4 * s);
      ctx.lineWidth = 6 - i;
      for (let j = 0; j < 10; j++) {
        const a0 = G.t * (1.6 - i * 0.3) + j * TAU / 10;
        ctx.strokeStyle = 'rgba(' + cols[i] + ',' + (0.25 + 0.5 * ((j + i) % 3) / 2) + ')';
        ctx.beginPath(); ctx.arc(0, 0, r, a0, a0 + 0.45); ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, 26 * s, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(200,170,255,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  function banner(ctx, text, color, a) {
    const y = 600, h = 44;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(5,3,15,0.72)'; ctx.fillRect(0, y - h / 2, W, h);
    ctx.fillStyle = color; ctx.fillRect(0, y - h / 2, W, 2); ctx.fillRect(0, y + h / 2 - 2, W, 2);
    G.txt(ctx, text, W / 2, y + 1, 24, color);
    ctx.restore();
  }

  function drawEvents(ctx) {
    if (hole) drawHole(ctx);

    for (const m of meteors) {
      const L = 0.14;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,176,32,0.25)'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(m.x - m.vx * L, m.y - m.vy * L); ctx.lineTo(m.x, m.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,230,160,0.8)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(m.x - m.vx * L * 0.6, m.y - m.vy * L * 0.6); ctx.lineTo(m.x, m.y); ctx.stroke();
      ctx.fillStyle = '#fff4d0'; ctx.beginPath(); ctx.arc(m.x, m.y, 6, 0, TAU); ctx.fill();
    }

    for (const s of stars) {
      ctx.drawImage(starGlow, s.x - 24, s.y - 24);
      starPath(ctx, s.x, s.y, 10, s.rot);
      ctx.fillStyle = '#ffd84a'; ctx.fill();
    }

    for (const c of comets) {
      for (let i = 12; i >= 1; i--) {
        ctx.globalAlpha = 0.5 * (1 - i / 13);
        const r = 16 * (1 - i / 14);
        ctx.fillStyle = '#ffb020';
        ctx.beginPath(); ctx.arc(c.x - c.dir * i * 16, c.y + Math.sin((c.x - c.dir * i * 16) / 90 + c.ph) * 14 - Math.sin(c.x / 90 + c.ph) * 14, r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(cometHead, c.x - 32, c.y - 32);
    }

    if (ev) {
      const runEnd = WARN + ev.run;
      if (ev.t < WARN) banner(ctx, '⚠ ' + ev.K.name, ev.K.color, cl(Math.min(ev.t, WARN - ev.t) / 0.3, 0, 1));
      else if (ev.t > runEnd) banner(ctx, ev.K.done, ev.K.color, cl(Math.min(ev.t - runEnd, runEnd + END - ev.t) / 0.3, 0, 1));
    }
  }

  function resetEvents() { ev = null; clearEntities(); scheduleNext(); nextT = Math.max(nextT, 10); }

  G.events = { update: updateEvents, draw: drawEvents, reset: resetEvents };
  scheduleNext();
})();
