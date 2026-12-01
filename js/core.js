// Nebula Smash: game core. Other modules plug into window.G by overriding the default hooks below.
(function () {
  'use strict';

  const W = 960, H = 720, TOP = 48;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // control feel knobs (logical px). TOUCH_SENS / MOUSE_SENS: paddle px per finger / mouse px moved.
  // RELATIVE_MAX_SPEED caps locked mouse/touchpad moves (macOS acceleration), never the finger; HELP_AFTER: seconds without a hit before a helper capsule.
  const TOUCH_SENS = 1.0, MOUSE_SENS = 0.6, RELATIVE_MAX_SPEED = 1000, PADDLE_MAX_SPEED = 1300, KEY_SPEED = 750;
  const HELP_AFTER = 6;
  const INTRO = 1.9, FLY = 0.75;  // level assembly: total seconds, seconds per brick flight
  const easeOutBack = t => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);

  const G = window.G = {
    W, H, TOP, clamp,
    canvas: null, ctx: null,
    state: 'menu',        // menu | shop | play | clear | over
    paused: false,
    t: 0,                 // seconds since start
    stateT: 0,            // seconds since last state change
    timeScale: 1,         // ball speed multiplier (slow-mo power-up)
    level: 1, score: 0, lives: 3, runCoins: 0, combo: 0,
    lostLifeThisLevel: false,
    paddle: null, balls: [], bricks: [], boss: null,
    shield: 0,            // bounces left on the bottom energy shield
    intro: 0,             // seconds left of the bricks fly-in animation
    launchTimer: 0,
    mouse: { x: W / 2, y: H / 2, active: false },  // UI pointer (crosshair, hover); mouse only
    target: null,         // x the paddle glides toward (free mouse cursor); null = hold position
    nudge: 0,             // finger drag accumulated since last frame, applied 1:1
    mouseNudge: 0,        // locked mouse/touchpad move since last frame, speed-capped
    sinceHit: 0,          // seconds since a ball last damaged a brick or the boss
    dryHits: 0,           // paddle bounces since a ball last damaged a brick or the boss
    hitStop: 0,           // seconds of frozen balls (impact micro-freeze)
    finale: 0,            // seconds of victory slow-motion left
    bossCore: null,       // { off, t }: weak spot on the boss's lower edge, x relative to boss.x
    comboHeat: 0,         // smoothed 0..1 combo level that warms the ball trail
    keys: {},
    save: { best: 0, bestLevel: 1, coins: 0, skill: 0.3, owned: ['default'], paddleSkin: 'default', ballSkin: 'default', muted: false },

    // ---------- hooks (overridden by other modules) ----------
    bg: { update() {}, draw(ctx) { ctx.fillStyle = '#05030f'; ctx.fillRect(0, 0, W, H); }, setWarp() {}, setSector() {} },
    fx: { burst() {}, ring() {}, text() {}, shake() {}, flash() {}, update() {}, draw() {}, reset() {}, getShake() { return [0, 0]; } },
    sfx() {},
    audio: { unlock() {}, setMuted() {} },
    music: { setMode() {}, setIntensity() {} },  // 'menu' | 'play' | 'boss' | 'off'
    levels: {
      build(n) {
        const bricks = [];
        for (let r = 0; r < 5; r++) for (let c = 0; c < 12; c++)
          bricks.push({ x: 60 + c * 72, y: 100 + r * 30, w: 68, h: 26, hp: 1 + (r < 2 ? 1 : 0), type: 'normal' });
        return { name: 'Secteur ' + n, bricks, boss: null };
      },
      update() {},
      drawBrick(ctx, b) { ctx.fillStyle = b.hp > 1 ? '#a0f' : '#0ff'; ctx.fillRect(b.x, b.y, b.w, b.h); },
    },
    powerups: { maybeDrop() {}, update() {}, draw() {}, reset() {} },
    events: { update() {}, draw() {}, reset() {} },
    ui: {
      drawMenu(ctx) { txt(ctx, 'NEBULA SMASH', W / 2, H / 2 - 40, 64, '#fff'); txt(ctx, 'PRESS START', W / 2, H / 2 + 40, 24, '#0ff'); },
      drawShop() {}, menuClick() { return false; }, shopClick() {}, shopKey() {},
      drawHUD(ctx) { txt(ctx, `SCORE ${G.score}   SECTEUR ${G.level}   VIES ${G.lives}   ◆ ${G.save.coins}`, W / 2, 30, 18, '#fff'); },
      drawPaddle(ctx, p) { ctx.fillStyle = '#0ff'; ctx.fillRect(p.x - p.w / 2, p.y, p.w, p.h); },
      drawBall(ctx, b) { ctx.fillStyle = b.fire ? '#f80' : '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); },
      drawClear(ctx) { txt(ctx, 'SECTEUR NETTOYÉ', W / 2, H / 2, 48, '#0ff'); },
      drawOver(ctx) { txt(ctx, 'GAME OVER', W / 2, H / 2 - 20, 64, '#f36'); txt(ctx, 'clique pour rejouer', W / 2, H / 2 + 40, 22, '#fff'); },
      drawPause(ctx) { txt(ctx, 'PAUSE', W / 2, H / 2, 64, '#fff'); },
      drawLevelTitle(ctx) {},
    },
  };

  function txt(ctx, s, x, y, size, color) {
    ctx.font = `700 ${size}px Orbitron, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  G.txt = txt;

  // ---------- persistence ----------
  G.persist = function () {
    try { localStorage.setItem('nebula-smash', JSON.stringify(G.save)); } catch (e) { /* storage blocked: play without saving */ }
  };
  function loadSave() {
    try {
      const s = JSON.parse(localStorage.getItem('nebula-smash'));
      if (s && typeof s === 'object') Object.assign(G.save, s);
    } catch (e) { /* corrupted or blocked storage */ }
  }

  // ---------- difficulty ----------
  // skill in [0,1]: drops fast when the player struggles, rises slowly when they do well
  G.adjustSkill = function (d) { G.save.skill = clamp(G.save.skill + d, 0, 1); };
  G.ballSpeed = () => (330 + Math.min(G.level, 30) * 6 + G.save.skill * 150);
  G.paddleBaseW = () => 150 - G.save.skill * 40;

  // ---------- entities ----------
  G.addBall = function (x, y, vx, vy, extra) {
    const b = Object.assign({ x, y, vx, vy, r: 9, stuck: false, offset: 0, fire: false, trail: [] }, extra);
    G.balls.push(b);
    return b;
  };

  function resetPaddle() {
    const w = G.paddleBaseW();
    G.paddle = { x: W / 2, y: H - 50, w, baseW: w, h: 16, vx: 0, magnet: false, laser: false, stun: 0, squash: 0 };
    G.target = null; G.nudge = 0; G.mouseNudge = 0;
  }

  function serveBall() {
    G.balls = [];
    G.addBall(G.paddle.x, G.paddle.y - 10, 0, 0, { stuck: true, offset: 0 });
    G.launchTimer = 3.5;
  }

  G.launch = function () {
    const s = G.ballSpeed();
    let any = false;
    for (const b of G.balls) {
      if (!b.stuck) continue;
      const r = clamp(b.offset / (G.paddle.w / 2), -1, 1) * 0.6, a = (r < 0 || (!r && Math.random() < 0.5) ? -1 : 1) * Math.max(Math.abs(r), 0.2 + Math.random() * 0.3);
      b.vx = Math.sin(a) * s; b.vy = -Math.cos(a) * s; b.stuck = false; any = true;
    }
    if (any) { G.sfx('launch'); for (const b of G.balls) G.fx.burst(b.x, b.y, '#2ef2ff', 10, 0.6); }
  };

  G.stunPaddle = function (sec) { G.paddle.stun = Math.max(G.paddle.stun, sec); G.sfx('stun'); };

  G.addScore = function (n, x, y) {
    const mult = 1 + Math.min(G.combo, 20) * 0.1;
    const pts = Math.round(n * mult);
    G.score += pts;
    if (x !== undefined && pts >= 50) G.fx.text(x, y, '+' + pts, '#fff', 16);
    return pts;
  };

  G.addCoins = function (n, x, y) {
    G.runCoins += n; G.save.coins += n;
    if (x !== undefined) G.fx.text(x, y, '+' + n + ' ◆', '#ffd84a', 18);
    G.sfx('coin');
  };

  G.addLife = function () {
    if (G.lives < 5) { G.lives++; G.sfx('extraLife'); G.fx.text(W / 2, H / 2, '+1 VIE', '#4fffa0', 36); }
    else G.addCoins(25, W / 2, H / 2);
  };

  // dmg: number, or Infinity to destroy regardless of hp. Steel only breaks with force=true (fire ball, explosions of size).
  G.damageBrick = function (b, dmg, force) {
    if (!b.alive) return;
    if (b.type === 'steel' && !force) { b.flash = 0.15; G.sfx('steel'); return; }
    b.hp -= dmg; b.flash = 0.15; G.sinceHit = 0; G.dryHits = 0;
    if (b.hp > 0) { G.sfx('brick'); G.fx.burst(b.x + b.w / 2, b.y + b.h / 2, b.color || '#0ff', 6, 0.6); return; }
    b.alive = false;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    G.combo++;
    G.addScore(10 * (b.maxHp || 1) * (b.type === 'steel' ? 5 : 1), cx, cy);
    G.fx.burst(cx, cy, b.color || '#0ff', 14);
    G.sfx('brickBreak', G.combo);
    if (G.combo === 10 || G.combo === 20) G.fx.ring(cx, cy, G.combo === 10 ? '#ff4fd8' : '#ffd84a');
    if (G.combo === 3 || (G.combo >= 5 && G.combo % 5 === 0)) G.fx.text(cx, cy - 20, 'COMBO x' + G.combo, '#ff4fd8', 20 + Math.min(G.combo, 20) * 0.6);
    if (b.type === 'gold') G.addCoins(10, cx, cy); else if (Math.random() < 0.35) G.addCoins(1);
    if (b.type === 'explosive') {
      freeze(0.06); G.sfx('explosion'); G.fx.shake(8); G.fx.burst(cx, cy, '#ff7a1a', 40);
      // delay so the chain reaction reads as a cascade
      setTimeout(() => {
        for (const o of G.bricks) {
          if (!o.alive || o === b) continue;
          if (Math.abs(o.x + o.w / 2 - cx) < b.w * 1.6 && Math.abs(o.y + o.h / 2 - cy) < b.h * 2.2) G.damageBrick(o, Infinity, false);
        }
      }, 90);
    }
    G.powerups.maybeDrop(cx, cy, b);
  };

  G.hitBoss = function (dmg) {
    const boss = G.boss;
    if (!boss || boss.dead) return;
    boss.hp -= dmg; boss.flash = 0.12; G.sinceHit = 0; G.dryHits = 0;
    if (boss.onHit) boss.onHit(dmg);
    G.addScore(25 * dmg);
    G.sfx('bossHit'); G.fx.shake(3); freeze(0.04);
    if (boss.hp <= 0) {
      boss.dead = true; G.bossCore = null; freeze(0.12);
      const cx = boss.x + boss.w / 2, cy = boss.y + boss.h / 2;
      G.addScore(5000, cx, cy); G.addCoins(50, cx, cy + 30);
      G.fx.burst(cx, cy, '#ff4fd8', 120); G.fx.burst(cx, cy, '#ffd84a', 80); G.fx.shake(20);
      G.sfx('bossDown');
      G.addLife();
    }
  };

  // a freeze never retriggers within 0.3 s, so a chain of impacts can't stutter the game
  let lastFreeze = -9;
  function freeze(s) { if (G.t - lastFreeze < 0.3) return; lastFreeze = G.t; G.hitStop = s; }

  // ---------- state machine ----------
  function setState(s) {
    G.state = s; G.stateT = 0;
    if (s !== 'play' && s !== 'clear' && locked()) document.exitPointerLock();  // menus need the free cursor
  }
  G.setState = setState;

  G.startGame = function (level, score, lives) {
    G.level = level || 1; G.score = score || 0; G.lives = lives || 3; G.runCoins = 0;
    loadLevel();
    setState('play');
  };

  // the run resumes at the start of the current level, so quitting or closing the app never loses progress;
  // saves from before this existed fall back to the furthest sector reached
  G.savedRun = () => G.save.run || { level: G.save.bestLevel || 1, score: 0, lives: 3 };
  G.continueGame = () => { const r = G.savedRun(); G.startGame(r.level, r.score, r.lives); };

  function loadLevel() {
    G.save.run = { level: G.level, score: G.score, lives: G.lives }; G.persist();
    G.combo = 0; G.timeScale = 1; G.shield = 0; G.lostLifeThisLevel = false; G.sinceHit = 0;
    G.dryHits = 0; G.hitStop = 0; G.finale = 0; G.bossCore = null; G.comboHeat = 0; shy = false;
    resetPaddle();
    const data = G.levels.build(G.level, G.save.skill);
    G.bricks = data.bricks.map(b => Object.assign({ alive: true, maxHp: b.hp, flash: 0 }, b));
    const far = Math.hypot(W / 2, H / 2);
    for (const b of G.bricks) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, side = cx < W / 2 ? -1 : 1;
      b.inT = Math.hypot(cx - W / 2, cy - 200) / far * (INTRO - FLY - 0.25) + Math.random() * 0.2;
      b.fromX = side * (W / 2 + 120 + Math.random() * 160) + (W / 2 - cx) * 0.3;
      b.fromY = -(cy + 120 + Math.random() * 180);
      b.spin = side * (1.5 + Math.random() * 2.5);
    }
    G.boss = data.boss || null;
    G.levelName = data.name || ('Secteur ' + G.level);
    G.powerups.reset(); G.events.reset(); G.fx.reset();
    G.bg.setSector(Math.floor((G.level - 1) / 5));
    G.bg.setWarp(0);
    G.music.setMode(G.boss ? 'boss' : 'play');
    G.intro = INTRO;
    serveBall();
  }
  G.loadLevel = loadLevel;

  function loseLife() {
    G.lives--; G.combo = 0; G.lostLifeThisLevel = true;
    G.adjustSkill(-0.12);
    G.fx.shake(14); G.fx.flash('#ff2050');
    G.sfx('lifeLost');
    G.powerups.reset();
    if (G.lives <= 0) {
      G.save.best = Math.max(G.save.best, G.score);
      G.save.bestLevel = Math.max(G.save.bestLevel, G.level);
      G.save.run = { level: G.level, score: 0, lives: 3 };  // same as the game-over retry
      G.persist();
      G.music.setMode('menu');
      G.sfx('gameOver');
      setState('over');
      return;
    }
    // mercy: shrink speed for this new life via skill already lowered, re-widen paddle
    const w = G.paddleBaseW();
    G.paddle.w = G.paddle.baseW = w;
    serveBall();
  }

  function levelCleared() {
    if (!G.lostLifeThisLevel) G.adjustSkill(0.05);
    G.save.bestLevel = Math.max(G.save.bestLevel, G.level + 1);
    G.save.best = Math.max(G.save.best, G.score);
    G.persist();
    G.addScore(500 + G.lives * 100);
    G.sfx('levelClear');
    G.bg.setWarp(1);
    G.balls = [];
    setState('clear');
  }


  // ---------- update ----------
  function update(dt) {
    G.t += dt; G.stateT += dt;
    G.bg.update(dt);
    G.fx.update(G.finale > 0 ? dt * 0.35 : dt);
    if (G.state === 'play' && !G.paused) updatePlay(dt);
    G.nudge = G.mouseNudge = 0;  // consumed (or ignored while paused / in menus)
    if (G.state === 'clear' && G.stateT > 2.6) {
      G.level++; loadLevel(); setState('play');
    }
  }

  function updatePlay(dt) {
    const p = G.paddle;
    if (G.intro > 0) {
      G.intro -= dt;
      const el = INTRO - G.intro;
      for (const b of G.bricks) if (b.inT !== undefined && !b.landed && el >= b.inT + FLY) {
        b.landed = true; G.fx.burst(b.x + b.w / 2, b.y + b.h / 2, b.color, 6, 0.5);
      }
    }
    for (const b of G.balls) if (!b.stuck && Math.random() < dt * 25) G.fx.burst(b.x, b.y, b.fire ? '#ff7a1a' : '#9feaff', 1, 0.3);

    // paddle movement
    const prevX = p.x;
    if (p.stun > 0) p.stun -= dt;
    else {
      const left = G.keys.ArrowLeft || G.keys.KeyA || G.keys.KeyQ;
      const right = G.keys.ArrowRight || G.keys.KeyD;
      if (left || right) { G.target = null; p.x += (right ? 1 : -1) * KEY_SPEED * dt; }
      else if (G.nudge || G.mouseNudge) {
        // touchpad excess beyond the cap is dropped, not queued (a queue made the paddle drift on); the finger stays glued 1:1
        const max = RELATIVE_MAX_SPEED * dt;
        p.x += G.nudge + clamp(G.mouseNudge, -max, max);
      }
      else if (G.target !== null) {
        G.target = clamp(G.target, p.w / 2, W - p.w / 2);
        const max = PADDLE_MAX_SPEED * dt;
        p.x += clamp((G.target - p.x) * Math.min(1, dt * 14), -max, max);
      }
    }
    p.x = clamp(p.x, p.w / 2, W - p.w / 2);
    p.vx = (p.x - prevX) / dt;

    if (p.squash > 0) p.squash = Math.max(0, p.squash - dt / 0.18);
    if (G.hitStop > 0) G.hitStop -= dt;
    G.comboHeat += (Math.min(G.combo, 15) / 15 - G.comboHeat) * Math.min(1, dt / 0.3);
    G.music.setIntensity(Math.min(1, G.combo / 10));
    for (const b of G.bricks) if (b.flash > 0) b.flash -= dt;
    if (G.boss && G.boss.flash > 0) G.boss.flash -= dt;

    G.levels.update(dt);
    shyBricks(dt);
    updateCore(dt);
    if (G.boss && !G.boss.dead && G.intro <= 0) G.boss.update(dt);
    G.powerups.update(dt);
    if (G.intro <= 0) G.events.update(dt);

    // stuck balls follow the paddle
    let stuck = false;
    for (const b of G.balls) if (b.stuck) { stuck = true; b.x = p.x + b.offset; b.y = p.y - b.r - 1; }
    if (stuck && G.intro <= 0) { G.launchTimer -= dt; if (G.launchTimer <= 0) G.launch(); }

    // stuck hunting the last bricks: drop a helper right above the paddle, alternating fireball (reaches any brick) / multi-ball
    if (!stuck && G.intro <= 0 && G.finale <= 0 && (G.sinceHit += dt) > HELP_AFTER && G.powerups.spawn) {
      G.sinceHit = 0;
      G.helpN = (G.helpN || 0) + 1;
      const x = clamp(p.x, 60, W - 60);
      G.powerups.spawn(G.helpN % 2 ? 'fire' : 'multi', x, p.y - 260);
      G.fx.text(x, p.y - 290, 'RENFORT !', '#4fffa0', 24);
      G.sfx('event');
    }

    if (G.hitStop <= 0) {
      const bdt = (G.finale > 0 ? dt * 0.25 : dt) * G.timeScale, cap = 24 + Math.round(G.comboHeat * 24);
      for (const b of G.balls) if (!b.stuck) moveBall(b, bdt);
      for (const b of G.balls) { b.trail.push(b.x, b.y); while (b.trail.length > cap) b.trail.splice(0, 2); }
    }

    G.balls = G.balls.filter(b => b.y < H + 40);
    if (G.balls.length === 0 && G.finale <= 0) { loseLife(); return; }

    if (G.finale > 0) { if ((G.finale -= dt) <= 0) { G.finale = 0; levelCleared(); } return; }
    const remaining = G.bricks.some(b => b.alive && b.type !== 'steel');
    if (!remaining && (!G.boss || G.boss.dead) && G.intro <= 0) G.finale = 0.8;
  }

  // the last 1-3 bricks drift toward an easy spot; once started it keeps going even though the helper capsule resets sinceHit
  let shy = false;
  function shyBricks(dt) {
    if (G.intro > 0 || (G.boss && !G.boss.dead)) return;
    const live = G.bricks.filter(b => b.alive && b.type !== 'steel');
    if (!live.length || live.length > 3 || (!shy && G.sinceHit <= 3)) return;
    shy = true;
    const hits = (a, o) => a.x < o.x + o.w && a.x + a.w > o.x && a.y < o.y + o.h && a.y + a.h > o.y;
    const free = (k, x, y) => { const a = { x, y, w: k.w, h: k.h }; return !G.bricks.some(o => o !== k && o.alive && hits(a, o)); };
    const step = 35 * dt;
    for (const k of live) {
      k.shy = true; k.sw = 0;
      const nx = k.x + clamp(W / 2 - k.w / 2 - k.x, -step, step);
      if (free(k, nx, k.y)) k.x = nx;
      const ny = k.y + Math.min(step, Math.max(0, 300 - k.y));
      if (free(k, k.x, ny)) k.y = ny;
    }
  }

  function updateCore(dt) {
    const boss = G.boss, p = G.paddle;
    if (!boss || boss.dead || G.intro > 0 || G.finale > 0) { G.bossCore = null; return; }
    const lim = x => clamp(x, 24, boss.w - 24);
    if (!G.bossCore) { if (G.sinceHit > 4) G.bossCore = { off: lim(p.x - boss.x), t: 5 }; return; }
    const c = G.bossCore;
    c.off = lim(c.off + clamp(lim(p.x - boss.x) - c.off, -80 * dt, 80 * dt));
    if ((c.t -= dt) <= 0) G.bossCore = null;
  }

  function moveBall(b, dt) {
    const p = G.paddle;
    const target = G.ballSpeed();
    // keep the speed on target and the angle away from horizontal (avoids endless side-to-side loops)
    let s = Math.hypot(b.vx, b.vy) || target;
    b.vx *= target / s; b.vy *= target / s; s = target;
    if (Math.abs(b.vy) < s * 0.28) { b.vy = Math.sign(b.vy || -1) * s * 0.28; b.vx = Math.sign(b.vx) * Math.sqrt(s * s - b.vy * b.vy); }
    // and never near-vertical: a ball stuck in one cleared column is pure waiting
    if (Math.abs(b.vx) < s * 0.22) { b.vx = (b.vx < 0 || (!b.vx && Math.random() < 0.5) ? -1 : 1) * s * 0.22; b.vy = Math.sign(b.vy || -1) * Math.sqrt(s * s - b.vx * b.vx); }

    const steps = Math.max(1, Math.ceil((s * dt) / (b.r * 0.5)));
    const sdt = dt / steps;
    for (let i = 0; i < steps; i++) {
      const px = b.x, py = b.y;
      b.x += b.vx * sdt; b.y += b.vy * sdt;

      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); wallHit(b, 0, b.y); }
      if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); wallHit(b, W, b.y); }
      if (b.y < TOP + b.r) { b.y = TOP + b.r; b.vy = Math.abs(b.vy); wallHit(b, b.x, TOP); }

      if (G.shield > 0 && b.vy > 0 && b.y + b.r > H - 14) {
        b.y = H - 14 - b.r; b.vy = -Math.abs(b.vy); G.shield--; G.sfx('shield'); G.fx.burst(b.x, H - 14, '#4fc3ff', 10);
      }

      // paddle
      if (b.vy > 0 && b.y + b.r >= p.y && b.y - b.r <= p.y + p.h && b.x >= p.x - p.w / 2 - b.r && b.x <= p.x + p.w / 2 + b.r && py <= p.y + 2) {
        const rel = clamp((b.x - p.x) / (p.w / 2), -1, 1);
        let a = (rel < 0 || (!rel && Math.random() < 0.5) ? -1 : 1) * (0.22 + 0.83 * Math.abs(rel));  // centre hit still angles off
        b.y = p.y - b.r;
        if (G.dryHits++ >= 2) { a = nudgeAim(a, b.x, p.y); G.fx.burst(b.x, p.y, '#ffd84a', 8, 0.7); }
        b.vx = Math.sin(a) * s; b.vy = -Math.cos(a) * s;
        G.combo = 0; p.squash = 1;
        G.sfx('paddle', rel);
        G.fx.burst(b.x, p.y, b.fire ? '#ff7a1a' : '#2ef2ff', 10, 0.7);
        if (p.magnet) { b.stuck = true; b.offset = b.x - p.x; G.launchTimer = 2; return; }
        continue;
      }

      // boss
      const boss = G.boss;
      if (boss && !boss.dead && G.intro <= 0 && hitRect(b, px, py, boss.x, boss.y, boss.w, boss.h)) {
        const c = G.bossCore, crit = c && Math.abs(b.x - (boss.x + c.off)) < Math.max(28, boss.w * 0.15);
        if (crit) { G.bossCore = null; G.fx.burst(b.x, b.y, '#ff4fd8', 30); G.fx.burst(b.x, b.y, '#ffd84a', 20); G.fx.text(b.x, b.y + 30, 'CRITIQUE !', '#ffd84a', 22); }
        G.hitBoss((b.fire ? 3 : 1) * (crit ? 2 : 1));
        continue;
      }

      // bricks: at most one bounce per substep
      for (const k of G.bricks) {
        if (!k.alive) continue;
        if (b.fire && k.type !== 'steel') {
          if (overlap(b, k.x, k.y, k.w, k.h)) G.damageBrick(k, Infinity, false);
          continue;
        }
        if (hitRect(b, px, py, k.x, k.y, k.w, k.h)) { G.damageBrick(k, 1, b.fire); break; }
      }
    }
  }

  // ping-pong breaker: bend the rebound 30% toward the bricks' (or boss's) centre of mass, keeping the side the player chose
  function nudgeAim(a, x, y) {
    let tx = 0, ty = 0, n = 0;
    if (G.boss && !G.boss.dead) { tx = G.boss.x + G.boss.w / 2; ty = G.boss.y + G.boss.h / 2; n = 1; }
    else for (const k of G.bricks) if (k.alive && k.type !== 'steel') { tx += k.x + k.w / 2; ty += k.y + k.h / 2; n++; }
    if (!n) return a;
    const s0 = Math.sign(a);
    let r = a * 0.7 + Math.atan2(tx / n - x, y - ty / n) * 0.3;
    if (r * s0 <= 0) r = s0 * 0.22;
    return s0 * clamp(Math.abs(r), 0.22, 1.05);
  }

  function wallHit(b, x, y) { G.sfx('wall'); G.fx.burst(x, y, b.fire ? '#ff7a1a' : '#9feaff', 6, 0.55); }

  function overlap(b, x, y, w, h) {
    const cx = clamp(b.x, x, x + w), cy = clamp(b.y, y, y + h);
    return (b.x - cx) ** 2 + (b.y - cy) ** 2 < b.r * b.r;
  }

  // circle vs rect; reflects the ball on the axis it came from. px/py = position before this substep.
  function hitRect(b, px, py, x, y, w, h) {
    if (!overlap(b, x, y, w, h)) return false;
    const fromSide = px + b.r <= x || px - b.r >= x + w;
    const fromTopBottom = py + b.r <= y || py - b.r >= y + h;
    if (fromSide && !fromTopBottom) { b.vx = -b.vx; b.x = px; }
    else if (fromTopBottom && !fromSide) { b.vy = -b.vy; b.y = py; }
    else { b.vx = -b.vx; b.vy = -b.vy; b.x = px; b.y = py; }
    return true;
  }
  G.hitRect = hitRect;
  G.overlapRect = overlap;

  // ---------- draw ----------
  function draw() {
    const ctx = G.ctx;
    ctx.save();
    const [sx, sy] = G.fx.getShake();
    ctx.translate(sx, sy);
    G.bg.draw(ctx);

    if (G.state === 'menu') G.ui.drawMenu(ctx);
    else if (G.state === 'shop') G.ui.drawShop(ctx);
    else if (G.state === 'clear') {
      // dive: the cleared field rushes past the camera toward the warp's vanishing point
      const f = clamp(G.stateT / 2.6, 0, 1), z = 1 + 2.2 * f * f * f;
      ctx.save();
      ctx.globalAlpha = clamp(1 - f * 1.6, 0, 1);
      ctx.translate(W / 2, H * 0.42); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.42);
      drawField(ctx);
      ctx.restore();
      G.ui.drawClear(ctx);
    } else {
      drawField(ctx);
      if (G.state === 'over') G.ui.drawOver(ctx);
      if (G.paused) G.ui.drawPause(ctx);
    }
    G.fx.draw(ctx);
    ctx.restore();
  }

  function drawCore(ctx) {
    const boss = G.boss, c = G.bossCore, x = boss.x + c.off, y = boss.y + boss.h, r = Math.max(28, boss.w * 0.15);
    const pulse = 0.5 + 0.5 * Math.sin(G.t * 7), g = ctx.createRadialGradient(x, y, 0, x, y, r * (0.8 + 0.2 * pulse));
    g.addColorStop(0, '#fff'); g.addColorStop(0.25, '#ffd84a'); g.addColorStop(0.6, 'rgba(255,79,216,.55)'); g.addColorStop(1, 'rgba(255,79,216,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(c.t / 0.5, 0, 1);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  function drawField(ctx) {
    // assembly: each brick flies in from a top corner, spinning, and snaps into its slot
    const el = INTRO - G.intro;
    for (const b of G.bricks) {
      if (!b.alive) continue;
      const f = G.intro > 0 && b.inT !== undefined ? clamp((el - b.inT) / FLY, 0, 1) : 1;
      if (f >= 1) { G.levels.drawBrick(ctx, b); continue; }
      if (f <= 0) continue;
      const e = 1 - easeOutBack(f), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      ctx.save();
      ctx.globalAlpha = Math.min(1, f * 4);
      ctx.translate(cx + b.fromX * e, cy + b.fromY * e); ctx.rotate(b.spin * (1 - f) * (1 - f));
      ctx.translate(-cx, -cy);
      G.levels.drawBrick(ctx, b);
      ctx.restore();
    }
    const k = G.intro > 0 ? Math.pow(G.intro / INTRO, 2) : 0;
    if (G.boss && !G.boss.dead) { ctx.save(); ctx.translate(0, -k * 420); G.boss.draw(ctx); if (G.bossCore) drawCore(ctx); ctx.restore(); }
    G.powerups.draw(ctx);
    G.events.draw(ctx);
    if (G.shield > 0) {
      ctx.fillStyle = 'rgba(79,195,255,' + (0.35 + 0.15 * Math.sin(G.t * 6)) + ')';
      ctx.fillRect(0, H - 14, W, 4);
    }
    if (G.state === 'play' || G.state === 'over') G.ui.drawPaddle(ctx, G.paddle);
    for (const b of G.balls) G.ui.drawBall(ctx, b);
    G.ui.drawHUD(ctx);
    if (G.intro > 0) G.ui.drawLevelTitle(ctx, G.levelName, G.intro / INTRO);
  }

  // ---------- input ----------
  function toCanvas(e) {
    const r = G.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }

  function onAction(x, y) {
    G.audio.unlock();
    if (G.state === 'menu') { if (!G.ui.menuClick(x, y)) G.continueGame(); }
    else if (G.state === 'shop') G.ui.shopClick(x, y);
    else if (G.state === 'over') { if (G.stateT > 1) G.startGame(G.level); }  // retry the same level, never replay cleared ones
    else if (G.state === 'play') {
      if (!G.paused) { if (G.intro <= 0) G.launch(); }
      else if (G.ui.pauseClick(x, y) === 'menu') G.quitToMenu();
      else G.paused = false;
    }
  }

  // Mouse/touchpad: follows the cursor until the first click in play, then pointer lock = relative movement
  // (cursor can't leave the window, sensitivity tunable). Touch/pen: relative drag from anywhere on screen
  // (no jump to the finger, finger never hides the paddle), and in play a short tap launches.
  let drag = null, wake = null;
  function pause() { G.paused = true; G.sfx('menu'); if (locked()) document.exitPointerLock(); }  // free cursor for the pause buttons
  G.quitToMenu = function () {
    G.save.best = Math.max(G.save.best, G.score); G.persist();
    G.paused = false; G.balls = [];
    G.music.setMode('menu'); setState('menu'); G.sfx('menu');
  };
  // iPad in a Safari tab: go fullscreen and keep the screen awake. Needs a pointerup (iOS user activation).
  function immersive() {
    if (navigator.wakeLock && !wake) navigator.wakeLock.request('screen').then(l => { wake = l; l.onrelease = () => { wake = null; }; }).catch(() => {});
    const d = document.documentElement, fs = d.requestFullscreen || d.webkitRequestFullscreen;
    if (!fs || document.fullscreenElement || document.webkitFullscreenElement || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return;
    try { const r = fs.call(d); if (r && r.catch) r.catch(() => {}); } catch (e) { /* refused: stay windowed */ }
  }
  function locked() { return !!G.canvas && document.pointerLockElement === G.canvas; }
  function requestLock() {
    if (!G.canvas.requestPointerLock || locked()) return;
    try { const r = G.canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* unsupported: stay absolute */ }
  }
  function bindInput() {
    document.addEventListener('pointerlockchange', () => { if (!locked() && G.state === 'play') G.paused = true; });
    // touch follows one finger by pointerId, the latest one down: a resting palm or second hand can't freeze the paddle
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && locked()) {
        G.target = null;
        G.mouseNudge += e.movementX * MOUSE_SENS * W / G.canvas.getBoundingClientRect().width;
        return;
      }
      const p = toCanvas(e);
      if (e.pointerType === 'mouse') { G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.active = true; G.target = p.x; return; }
      if (!drag || e.pointerId !== drag.id) return;
      G.target = null;
      G.nudge += (p.x - drag.lastX) * TOUCH_SENS;
      drag.lastX = p.x;
      drag.moved = Math.max(drag.moved, Math.abs(p.x - drag.x0), Math.abs(p.y - drag.y0));
    });
    window.addEventListener('pointerdown', e => {
      e.preventDefault();
      const p = toCanvas(e);
      if (e.pointerType === 'mouse') {
        if (G.state === 'play' && !G.paused && !locked() && G.ui.hitPause(p.x, p.y)) { pause(); return; }
        // while locked, clientX is frozen where the lock started: don't let it move the paddle
        if (!locked()) { G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.active = true; G.target = p.x; }
        onAction(p.x, p.y);
        if (G.state === 'play') requestLock();
        return;
      }
      G.mouse.active = false;
      drag = { id: e.pointerId, x0: p.x, y0: p.y, lastX: p.x, t: performance.now(), moved: 0 };
      G.target = null;
      if (G.state !== 'play' && e.isPrimary) onAction(p.x, p.y);  // a two-finger tap must not select-then-buy in the hangar
    });
    window.addEventListener('pointerup', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag, tap = d.moved < 15 && performance.now() - d.t < 350;
      drag = null;
      G.audio.unlock();
      immersive();  // iOS Safari only unlocks audio on touchend/click, not pointerdown
      // decided on release so a drag that starts in the corner still moves the paddle
      if (tap && G.state === 'play') { if (!G.paused && G.ui.hitPause(d.x0, d.y0)) pause(); else onAction(d.x0, d.y0); }
    });
    window.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      G.keys[e.code] = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      G.audio.unlock();
      if (e.code === 'KeyM') { G.save.muted = !G.save.muted; G.audio.setMuted(G.save.muted); G.persist(); return; }
      if (G.state === 'shop') { G.ui.shopKey(e.code); return; }
      // Escape only pauses: it also releases the pointer lock, which pauses too, and a toggle would cancel out
      if (G.state === 'play' && e.code === 'Escape') { G.paused = true; return; }
      if (G.state === 'play' && e.code === 'KeyP') { if (G.paused) G.paused = false; else pause(); return; }
      if (G.state === 'over' && e.code === 'Escape') { setState('menu'); return; }
      if (G.state === 'menu' && e.code === 'KeyS') { setState('shop'); G.sfx('menu'); return; }
      if (G.state === 'menu' && e.code === 'KeyN') { G.audio.unlock(); G.startGame(1); return; }
      if (['Space', 'Enter', 'ArrowUp'].includes(e.code) || (G.state !== 'play' && G.state !== 'menu')) onAction(-1, -1);
    });
    window.addEventListener('keyup', e => { G.keys[e.code] = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') G.paused = true; });
  }

  // iOS home-screen apps can settle their viewport after load or rotation without a resize event: re-check each frame
  let fitW = 0, fitH = 0;
  function fit() {
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    const box = document.getElementById('wrap') || document.body;
    if (box.clientWidth !== fitW || box.clientHeight !== fitH) { fitW = box.clientWidth; fitH = box.clientHeight; resize(); }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = document.getElementById('wrap') || document.body;  // area inside the iPad safe insets
    const scale = Math.min(box.clientWidth / W, box.clientHeight / H);
    G.canvas.style.width = Math.floor(W * scale) + 'px';
    G.canvas.style.height = Math.floor(H * scale) + 'px';
    G.canvas.width = Math.floor(W * scale * dpr);
    G.canvas.height = Math.floor(H * scale * dpr);
    G.ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }

  G.update = update; G.draw = draw;  // exposed for headless test runs

  // ---------- boot ----------
  // logo and capsule icons are cached on offscreen canvases: wait for Orbitron so they don't freeze the fallback font.
  // Timeout so offline / file:// still starts.
  window.addEventListener('load', () => {
    const font = document.fonts ? document.fonts.load('700 64px Orbitron').catch(() => {}) : null;
    Promise.race([font, new Promise(r => setTimeout(r, 1500))]).then(boot);
  });

  function boot() {
    G.canvas = document.getElementById('game');
    G.ctx = G.canvas.getContext('2d');
    loadSave();
    resetPaddle();
    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('fullscreenchange', resize);
    document.addEventListener('webkitfullscreenchange', resize);
    bindInput();
    G.audio.setMuted(G.save.muted);
    if (G.init) G.init.forEach(f => f());
    let last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      if (now - last < 1000 / 90) return;  // 120 Hz iPads: steady 60 fps, same game speed, half the work
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      fit();
      update(dt);
      G.ctx.save(); draw(); G.ctx.restore();
    }
    requestAnimationFrame(frame);
  }

  // modules register boot callbacks here (run after canvas + save are ready)
  G.init = [];
})();
