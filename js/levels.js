// Nebula Smash: levels, brick rendering and bosses. Overrides G.levels.
(function () {
  'use strict';

  const G = window.G;
  const W = G.W, H = G.H, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const C = { cyan: '#2ef2ff', violet: '#8a5cff', magenta: '#ff3df2', amber: '#ffb020', gold: '#ffd84a', danger: '#ff2050' };
  const TIER = [null, C.cyan, C.violet, C.magenta, C.amber];
  const STEEL = '#9fb0c2', BLAST = '#ff7a1a';
  const P = 6; // sprite padding for the neon glow

  // ---------- helpers ----------
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rgba(h, a) {
    const n = parseInt(h.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w); c.height = Math.ceil(h);
    return c;
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function chamfer(g, x, y, w, h, c) {
    g.beginPath();
    g.moveTo(x + c, y); g.lineTo(x + w - c, y); g.lineTo(x + w, y + c); g.lineTo(x + w, y + h - c);
    g.lineTo(x + w - c, y + h); g.lineTo(x + c, y + h); g.lineTo(x, y + h - c); g.lineTo(x, y + c); g.closePath();
  }
  function poly(g, pts) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
  }

  const glows = new Map();
  function glow(color) {
    let c = glows.get(color);
    if (!c) {
      const r = 32;
      c = mk(r * 2, r * 2);
      const g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, rgba(color, 1)); gr.addColorStop(0.35, rgba(color, 0.35)); gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
      glows.set(color, c);
    }
    return c;
  }
  function halo(ctx, x, y, s, color, a) {
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(glow(color), x - s, y - s, s * 2, s * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // ---------- brick sprites (cached) ----------
  const CRACKS = [
    [[0.5, 0], [0.44, 0.3], [0.55, 0.55], [0.47, 1]],
    [[0.78, 0], [0.7, 0.4], [0.82, 0.7], [0.74, 1]],
    [[0.2, 0], [0.28, 0.35], [0.16, 0.65], [0.25, 1]],
  ];
  function drawCracks(g, w, h, n, col) {
    for (let i = 0; i < n; i++) {
      for (const [lw, st] of [[2.6, '#000'], [1, col]]) {
        g.strokeStyle = st; g.lineWidth = lw; g.beginPath();
        CRACKS[i].forEach(([u, v], j) => (j ? g.lineTo(u * w, v * h) : g.moveTo(u * w, v * h)));
        g.stroke();
      }
    }
  }
  function rivet(g, x, y, r) {
    g.fillStyle = '#12151c'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = 'rgba(200,215,230,.55)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, TAU); g.fill();
  }

  const PAINT = {
    normal(g, w, h, tier, crack) {
      const col = TIER[tier];
      g.save(); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = '#0a0c18'; rr(g, 0, 0, w, h, 4); g.fill(); g.restore();
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#2b3252'); gr.addColorStop(0.55, '#151a33'); gr.addColorStop(1, '#0a0d1c');
      g.fillStyle = gr; rr(g, 0, 0, w, h, 4); g.fill();
      g.fillStyle = rgba(col, 0.13); rr(g, 3, 3, w - 6, h - 6, 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(10, 3, 1, h - 6); g.fillRect(w - 11, 3, 1, h - 6);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(4, 1.5, w - 8, 1);
      rivet(g, 5.5, h / 2, 1.5); rivet(g, w - 5.5, h / 2, 1.5);
      const pw = 9, ph = 4, gap = 3, tw = tier * pw + (tier - 1) * gap;
      g.fillStyle = rgba(col, 0.2); g.fillRect((w - tw) / 2 - 2, (h - ph) / 2 - 2, tw + 4, ph + 4);
      g.fillStyle = col;
      for (let i = 0; i < tier; i++) g.fillRect((w - tw) / 2 + i * (pw + gap), (h - ph) / 2, pw, ph);
      g.strokeStyle = col; g.lineWidth = 1.6; rr(g, 0.8, 0.8, w - 1.6, h - 1.6, 4); g.stroke();
      drawCracks(g, w, h, crack, col);
    },
    steel(g, w, h, _t, crack) {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#8996a6'); gr.addColorStop(0.5, '#4a5260'); gr.addColorStop(1, '#2a3039');
      g.fillStyle = gr; rr(g, 0, 0, w, h, 3); g.fill();
      g.save(); rr(g, 0, 0, w, h, 3); g.clip();
      g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 2; g.beginPath();
      for (let x = -h; x < w; x += 9) { g.moveTo(x, h); g.lineTo(x + h, 0); }
      g.stroke(); g.restore();
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1; g.strokeRect(3.5, 3.5, w - 7, h - 7);
      g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(w * 0.35, h / 2 - 2, w * 0.3, 4);
      rivet(g, 6, 6, 2); rivet(g, w - 6, 6, 2); rivet(g, 6, h - 6, 2); rivet(g, w - 6, h - 6, 2);
      g.strokeStyle = STEEL; g.lineWidth = 1.5; rr(g, 0.75, 0.75, w - 1.5, h - 1.5, 3); g.stroke();
      drawCracks(g, w, h, crack, '#ff8a30');
    },
    explosive(g, w, h) {
      g.save(); g.shadowColor = C.danger; g.shadowBlur = 8; g.fillStyle = '#16050a'; rr(g, 0, 0, w, h, 4); g.fill(); g.restore();
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#431018'); gr.addColorStop(1, '#16050a');
      g.fillStyle = gr; rr(g, 0, 0, w, h, 4); g.fill();
      g.save(); rr(g, 0, 0, w, h, 4); g.clip();
      for (const x0 of [0, w - 16]) {
        for (let i = -2; i < 4; i++) {
          g.fillStyle = i & 1 ? '#ffb020' : '#1a0d06';
          const x = x0 + i * 6;
          poly(g, [[x, h], [x + 6, h], [x + 6 + h * 0.4, 0], [x + h * 0.4, 0]]); g.fill();
        }
      }
      g.restore();
      g.fillStyle = '#1b0508'; g.strokeStyle = C.danger; g.lineWidth = 2;
      g.beginPath(); g.arc(w / 2, h / 2, h * 0.32, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#ff5a1a'; g.beginPath(); g.arc(w / 2, h / 2, h * 0.14, 0, TAU); g.fill();
      g.strokeStyle = C.danger; g.lineWidth = 1.6; rr(g, 0.8, 0.8, w - 1.6, h - 1.6, 4); g.stroke();
    },
    gold(g, w, h, _t, crack) {
      g.save(); g.shadowColor = C.gold; g.shadowBlur = 9; g.fillStyle = '#8a6410'; chamfer(g, 0, 0, w, h, 6); g.fill(); g.restore();
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#fff3a8'); gr.addColorStop(0.5, '#e0b020'); gr.addColorStop(1, '#8a6410');
      g.fillStyle = gr; chamfer(g, 0, 0, w, h, 6); g.fill();
      g.fillStyle = 'rgba(255,255,255,.38)'; poly(g, [[6, 0], [w - 6, 0], [w - 16, h * 0.38], [16, h * 0.38]]); g.fill();
      g.fillStyle = 'rgba(255,255,255,.16)'; poly(g, [[0, 6], [6, 0], [16, h * 0.38], [10, h * 0.5]]); g.fill();
      g.fillStyle = 'rgba(90,50,0,.35)'; poly(g, [[10, h * 0.62], [w - 10, h * 0.62], [w - 6, h], [6, h]]); g.fill();
      g.fillStyle = 'rgba(255,255,255,.75)'; poly(g, [[w / 2, h * 0.3], [w / 2 + 6, h / 2], [w / 2, h * 0.7], [w / 2 - 6, h / 2]]); g.fill();
      g.strokeStyle = '#fff0a0'; g.lineWidth = 1.3; chamfer(g, 0.7, 0.7, w - 1.4, h - 1.4, 6); g.stroke();
      drawCracks(g, w, h, crack, '#5a3600');
    },
  };

  const cache = new Map();
  function sprite(type, tier, crack, w, h) {
    const key = type + tier + '|' + crack + '|' + w + 'x' + h;
    let s = cache.get(key);
    if (!s) {
      s = mk(w + 2 * P, h + 2 * P);
      const g = s.getContext('2d');
      g.translate(P, P);
      PAINT[type](g, w, h, tier, crack);
      cache.set(key, s);
    }
    return s;
  }

  let shimmer = null;
  function drawBrick(ctx, b) {
    const maxHp = b.maxHp || b.hp;
    const tier = b.type === 'normal' ? clamp(b.hp, 1, 4) : 0;
    if (b.shy) halo(ctx, b.x + b.w / 2, b.y + b.h / 2, b.h * 1.5, C.gold, 0.25 + 0.2 * Math.sin(G.t * TAU));
    ctx.drawImage(sprite(b.type, tier, clamp(maxHp - b.hp, 0, 3), b.w, b.h), b.x - P, b.y - P);
    if (b.type === 'explosive') {
      halo(ctx, b.x + b.w / 2, b.y + b.h / 2, b.h * 0.9, BLAST, 0.3 + 0.3 * Math.sin(G.t * 4 + b.x * 0.05));
    } else if (b.type === 'gold') {
      const ph = (G.t * 0.45 + b.x * 0.004 + b.y * 0.003) % 2.2;
      if (ph < 1) {
        if (!shimmer) {
          shimmer = mk(24, 32);
          const g = shimmer.getContext('2d'), gr = g.createLinearGradient(0, 0, 24, 0);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.fillRect(0, 0, 24, 32);
        }
        ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
        ctx.drawImage(shimmer, b.x - 24 + ph * (b.w + 24), b.y, 24, b.h);
        ctx.restore();
      }
    }
    if (b.flash > 0) {
      ctx.globalAlpha = Math.min(1, b.flash / 0.15) * 0.75;
      ctx.fillStyle = '#fff'; ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
      ctx.globalAlpha = 1;
    }
  }

  // ---------- layouts ----------
  // make(C, R, rnd) -> { at(c, r) -> tone in (0,1] or 0, steel?(c, r) }
  const SHIP = [
    '......#......', '.....###.....', '....#####....', '..#########..', '.###########.',
    '#############', '#.##..#..##.#', '#.#.......#.#', '..#..###..#..', '..#...#...#..',
  ];
  const LAYOUTS = {
    diamond: { make: (C, R) => ({ at: (c, r) => { const s = Math.abs((c + 0.5) / C * 2 - 1) + Math.abs((r + 0.5) / R * 2 - 1); return s <= 1.02 ? 1 - s * 0.8 : 0; } }) },
    chevrons: { make: (C) => ({ at: (c, r) => ((r + Math.round(Math.abs((c + 0.5) / C * 2 - 1) * 3)) % 3 < 2 ? (1 + (r % 3)) / 3 : 0) }) },
    waves: {
      make: (C, R) => ({
        at: (c, r) => {
          if (Math.abs(r - (R * 0.3 + Math.sin(c * 0.65) * R * 0.2)) < 1.1) return 0.4;
          return Math.abs(r - (R * 0.72 + Math.sin(c * 0.65 + 1.6) * R * 0.18)) < 1.1 ? 0.9 : 0;
        },
      }),
    },
    rings: {
      grid: [11, 80, 34],
      make: (C, R) => ({
        at: (c, r) => {
          const d = Math.max(Math.abs((c + 0.5) / C * 2 - 1), Math.abs((r + 0.5) / R * 2 - 1));
          return Math.floor(d * 3) % 2 === 0 ? 1 - d * 0.7 : 0;
        },
      }),
    },
    spiral: {
      make: (C, R) => ({
        at: (c, r) => {
          const x = c + 0.5 - C / 2, y = (r + 0.5 - R / 2) * 2.2, rad = Math.hypot(x, y);
          const f = (((Math.atan2(y, x) / TAU) * 2 + rad * 0.16) % 1 + 1) % 1;
          return rad < C * 0.5 && rad > 0.6 && f < 0.42 ? 1 - (rad / (C * 0.5)) * 0.6 : 0;
        },
      }),
    },
    fortress: {
      make: (C, R) => {
        const wall = (c, r) => ((c === 1 || c === C - 2) && r < R - 1 && r % 3 !== 2) || (r === 0 && c >= 1 && c <= C - 2 && c !== (C >> 1));
        return {
          at: (c, r) => (wall(c, r) ? 0.5 : c >= 3 && c <= C - 4 && r >= 1 && r <= R - 2 ? 1 - Math.abs(c + 0.5 - C / 2) / C : 0),
          steel: wall,
        };
      },
    },
    checker: { make: (C, R) => ({ at: (c, r) => ((c + r) % 2 === 0 ? 0.2 + 0.8 * (r / Math.max(1, R - 1)) : 0) }) },
    pyramid: { make: (C, R) => ({ at: (c, r) => (Math.abs(c + 0.5 - C / 2) <= ((r + 1) / R) * (C / 2) ? 1 - (r / R) * 0.7 : 0) }) },
    columns: {
      grid: [9, 100, 28],
      make: (C, R) => ({ at: (c, r) => (c % 2 === 0 && r < Math.round(R * (0.5 + 0.5 * Math.abs(Math.sin(c * 1.1 + 0.4)))) ? 0.3 + (c / C) * 0.6 : 0) }),
    },
    ship: {
      make: (C, R) => ({
        at: (c, r) => {
          const row = SHIP[Math.min(9, Math.floor(r * 10 / R))];
          return row[c] === '#' ? (r >= R - 2 ? 0.9 : 0.3 + 0.5 * (1 - Math.abs(c - 6) / 6)) : 0;
        },
      }),
    },
    asteroids: {
      make: (C, R, rnd) => {
        const n = 3 + Math.floor(rnd() * 2), bl = [];
        for (let i = 0; i < n; i++) bl.push({ x: ((i + 0.5) / n) * C + (rnd() - 0.5) * 1.5, y: 1.2 + rnd() * (R - 2.4), r: 1.4 + rnd() * 1.3 });
        return {
          at: (c, r) => {
            let best = 0;
            for (const b of bl) { const d = Math.hypot(c + 0.5 - b.x, (r + 0.5 - b.y) * 1.1) / b.r; if (d < 1) best = Math.max(best, 1 - d * 0.7); }
            return best;
          },
        };
      },
    },
  };
  // consecutive non-boss levels always use different layouts; the first two are the gentlest shapes
  const ORDER = ['fortress', 'pyramid', 'chevrons', 'diamond', 'checker', 'waves', 'columns', 'rings', 'ship', 'asteroids', 'spiral'];

  const NAMES = ["LISIÈRE D'ARGON", "NÉBULEUSE D'ORION", 'CHAMP DE DÉBRIS ZÉNITH', 'AMAS DE LA LYRE', 'TROU DE VER ÉPSILON', 'COURANT DE PULSARS', 'ABYSSE CARMIN', 'FRONTIÈRE OMÉGA'];
  function levelName(n, boss) {
    const s = Math.floor((n - 1) / 5), sub = (n - 1) % 5 + 1;
    return 'SECTEUR ' + (s + 1) + '-' + sub + ' · ' + NAMES[s % 8] + (s >= 8 ? ' ' + (Math.floor(s / 8) + 1) : '') + (boss ? ' · BOSS' : '');
  }

  const NB4 = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  const NB8 = NB4.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);

  // Simulates clearing every non-steel cell from outside (below, or the side margins); returns the ones that can never be reached.
  function unreachable(cells, R, C) {
    const reach = cells.map(row => row.map(() => false));
    const open = (r, c) => r === R - 1 || c === 0 || c === C - 1 || NB4.some(([dc, dr]) => reach[r + dr] && reach[r + dr][c + dc]);
    for (let changed = true; changed;) {
      changed = false;
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const k = cells[r][c];
        if (reach[r][c] || (k && k.kind === 'steel')) continue;
        if (open(r, c)) { reach[r][c] = true; changed = true; }
      }
    }
    const out = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (cells[r][c] && cells[r][c].kind !== 'steel' && !reach[r][c]) out.push([r, c]);
    return out;
  }

  const brick = (x, y, w, h, hp, type, color) => ({ x, y, w, h, hp, type, color });
  const tierColor = hp => TIER[clamp(hp, 1, 4)];

  function buildGrid(n, skill, rnd, d) {
    const k = n - Math.floor(n / 5);
    const L = LAYOUTS[ORDER[k % ORDER.length]];
    const flip = Math.floor(k / ORDER.length) % 2 === 1;
    const [C0, pw, ph] = L.grid || [13, 70, 30];
    const R = clamp(Math.round((4 + d * 5) * 30 / ph), 3, Math.floor(334 / ph));
    const lay = L.make(C0, R, rnd);
    const x0 = (W - C0 * pw) / 2, y0 = 100;
    const cells = [];
    let count = 0;
    for (let r = 0; r < R; r++) {
      cells.push([]);
      for (let c = 0; c < C0; c++) {
        const cc = flip ? C0 - 1 - c : c, t = lay.at(cc, r);
        cells[r].push(t > 0 ? { t, kind: lay.steel && lay.steel(cc, r) ? 'steelwall' : 'normal' } : null);
        if (t > 0) count++;
      }
    }
    if (count < 6) for (let r = 0; r < Math.min(3, R); r++) for (let c = 0; c < C0; c++) cells[r][c] = { t: 0.5, kind: 'normal' };

    const all = () => { const a = []; for (let r = 0; r < R; r++) for (let c = 0; c < C0; c++) if (cells[r][c]) a.push([r, c, cells[r][c]]); return a; };

    // steel: theme walls (fortress) or a sprinkling from level 6; always repaired so nothing is walled in
    const steelOk = n >= 6;
    const wallP = 0.35 + 0.5 * d, share = steelOk ? d * 0.22 * (skill < 0.15 ? 0.4 : 1) : 0;
    for (const [, , cell] of all()) {
      if (cell.kind === 'steelwall') cell.kind = steelOk && rnd() < wallP ? 'steel' : 'normal';
      else if (rnd() < share) cell.kind = 'steel';
    }
    for (let guard = 0; guard < 20; guard++) {
      const stuck = unreachable(cells, R, C0);
      if (!stuck.length) break;
      let fixed = false;
      for (const [r, c] of stuck) for (const [dc, dr] of NB8) {
        const o = cells[r + dr] && cells[r + dr][c + dc];
        if (o && o.kind === 'steel') { o.kind = 'normal'; fixed = true; }
      }
      if (!fixed) for (const [, , cell] of all()) if (cell.kind === 'steel') cell.kind = 'normal';
    }

    // explosive trails: neighbours chain, so one hit cascades
    const trails = n < 2 ? 0 : skill < 0.3 ? 1 : 1 + Math.floor(d * 2.5);
    for (let i = 0; i < trails; i++) {
      const pool = all().filter(a => a[2].kind === 'normal');
      if (pool.length < 4) break;
      let [r, c, cell] = pool[Math.floor(rnd() * pool.length)];
      for (let len = 2 + Math.floor(rnd() * 3); len > 0; len--) {
        cell.kind = 'explosive';
        const nb = NB8.map(([dc, dr]) => [r + dr, c + dc]).filter(([rr2, cc2]) => cells[rr2] && cells[rr2][cc2] && cells[rr2][cc2].kind === 'normal');
        if (!nb.length) break;
        [r, c] = nb[Math.floor(rnd() * nb.length)];
        cell = cells[r][c];
      }
    }
    if (n >= 2) {
      for (let i = 1 + Math.floor(d * 3); i > 0; i--) {
        const pool = all().filter(a => a[2].kind === 'normal');
        if (pool.length < 4) break;
        pool[Math.floor(rnd() * pool.length)][2].kind = 'gold';
      }
    }

    const tierMax = n <= 2 ? 0 : Math.floor(d * 3.2);
    const bricks = [];
    for (const [r, c, cell] of all()) {
      const x = x0 + c * pw + 2, y = y0 + r * ph, w = pw - 4, h = ph - 4;
      let hp = 1, color;
      if (cell.kind === 'normal') { hp = 1 + Math.floor(clamp(cell.t * 0.55 + rnd() * 0.45, 0, 0.999) * (tierMax + 1)); color = tierColor(hp); }
      else if (cell.kind === 'steel') { hp = 3; color = STEEL; }
      else if (cell.kind === 'gold') { hp = 2; color = C.gold; }
      else color = BLAST;
      const b = brick(x, y, w, h, hp, cell.kind, color);
      b.row = r;
      bricks.push(b);
    }

    // some levels sway whole rows; amplitude is capped by the walls so rows never collide
    if (n >= 3 && (n % 4 === 3 || n % 7 === 0)) {
      const A = 10 + d * 14, ext = {};
      for (const b of bricks) { const e = ext[b.row] || (ext[b.row] = [1e9, -1e9]); e[0] = Math.min(e[0], b.x); e[1] = Math.max(e[1], b.x + b.w); }
      for (const b of bricks) { b.bx = b.x; b.sw = Math.max(0, Math.min(A, ext[b.row][0] - 3, W - 3 - ext[b.row][1])); }
    }
    return bricks;
  }

  function bossBricks(idx, d, rnd) {
    const rows = Math.min(3, idx - 1), out = [];
    for (let side = 0; side < 2; side++) for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) {
      const x = side ? W - 30 - 66 - c * 70 : 30 + c * 70;
      if (idx >= 3 && r === 0 && c === 0) { out.push(brick(x, 270, 66, 26, 2, 'gold', C.gold)); continue; }
      const hp = 1 + (d > 0.4 && rnd() < 0.5 ? 1 : 0);
      out.push(brick(x, 270 + r * 30, 66, 26, hp, 'normal', tierColor(hp)));
    }
    return out;
  }

  // ---------- boss framework ----------
  const shotSpeed = b => 150 + b.skill * 40 + Math.min(b.idx, 8) * 5;
  const phase = b => b.hp / b.maxHp;

  function tele(b, em, kind, opts) {
    b.tels.push(Object.assign({ em, kind, t: 0, dur: 0.95, tx: G.paddle.x, spread: [0], col: b.col }, opts));
  }

  function fire(b, tl) {
    const [ex, ey] = tl.em(), sp = shotSpeed(b);
    if (tl.kind === 'bomb') b.shots.push({ x: ex, y: ey, vx: 0, vy: sp * 0.85, r: 11, kind: 'bomb', col: tl.col, a: 0 });
    else {
      const base = Math.atan2(G.paddle.y - ey, tl.tx - ex);
      for (const s of tl.spread) {
        const a = base + s;
        b.shots.push({ x: ex, y: ey, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: tl.kind === 'shard' ? 8 : 9, kind: tl.kind, col: tl.col, a });
      }
    }
    G.fx.burst(ex, ey, tl.col, 8);
  }

  function stepShots(b, dt) {
    const p = G.paddle;
    for (let i = b.shots.length - 1; i >= 0; i--) {
      const s = b.shots[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.age = (s.age || 0) + dt;
      if (Math.abs(s.x - p.x) < p.w / 2 + s.r && s.y + s.r > p.y && s.y - s.r < p.y + p.h) {
        G.stunPaddle(0.4); G.fx.burst(s.x, s.y, s.col, 18); G.fx.shake(4);
        b.shots.splice(i, 1);
      } else if (s.y > H + 30 || s.x < -30 || s.x > W + 30) b.shots.splice(i, 1);
    }
  }

  function drawShots(ctx, b) {
    for (const s of b.shots) {
      halo(ctx, s.x, s.y, s.r * 2.6, s.col, 0.8);
      ctx.save(); ctx.translate(s.x, s.y);
      if (s.kind === 'bomb') {
        ctx.strokeStyle = s.col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, s.r * (0.9 + 0.1 * Math.sin(s.age * 6)), 0, TAU); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, s.r * 0.5, 0, TAU); ctx.fill();
      } else if (s.kind === 'bolt') {
        ctx.rotate(s.a);
        ctx.fillStyle = s.col; ctx.fillRect(-s.r * 1.8, -s.r * 0.45, s.r * 3.4, s.r * 0.9);
        ctx.fillStyle = '#fff'; ctx.fillRect(-s.r * 1.2, -s.r * 0.18, s.r * 2.6, s.r * 0.36);
      } else {
        ctx.rotate(s.a);
        poly(ctx, [[s.r * 1.6, 0], [0, -s.r * 0.7], [-s.r * 1.2, 0], [0, s.r * 0.7]]);
        ctx.fillStyle = s.col; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawTels(ctx, b) {
    for (const tl of b.tels) {
      const pr = tl.t / tl.dur, [ex, ey] = tl.em();
      halo(ctx, ex, ey, 8 + 16 * pr, tl.col, 0.3 + 0.5 * pr);
      ctx.strokeStyle = rgba(tl.col, 0.15 + 0.35 * pr); ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.moveTo(ex, ey);
      if (tl.kind === 'bomb') ctx.lineTo(ex, H - 60); else ctx.lineTo(tl.tx, G.paddle.y);
      ctx.stroke(); ctx.setLineDash([]);
    }
  }

  function drawBar(ctx, b) {
    const bw = 360, bx = (W - bw) / 2, by = 58, bh = 6;
    ctx.font = '700 11px Orbitron, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillStyle = rgba(b.col, 0.95); ctx.fillText(b.name, bx - 12, by + bh / 2 + 1);
    ctx.fillStyle = 'rgba(8,10,24,.85)'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.fillStyle = rgba(b.col, 0.45); ctx.fillRect(bx, by, bw * clamp(b.shown, 0, 1), bh);
    ctx.fillStyle = b.col; ctx.fillRect(bx, by, bw * clamp(b.hp / b.maxHp, 0, 1), bh);
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    for (let i = 1; i < 10; i++) ctx.fillRect(bx + (bw * i) / 10, by, 1, bh);
    if (b.flash > 0) { ctx.globalAlpha = Math.min(0.6, b.flash / 0.12 * 0.6); ctx.fillStyle = '#fff'; ctx.fillRect(bx, by, bw, bh); ctx.globalAlpha = 1; }
    ctx.strokeStyle = rgba(b.col, 0.8); ctx.lineWidth = 1; ctx.strokeRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
  }

  function flashOver(ctx, b, pathFn) {
    if (b.flash <= 0) return;
    ctx.globalAlpha = Math.min(0.55, b.flash / 0.12 * 0.55); ctx.fillStyle = '#fff'; pathFn(); ctx.fill(); ctx.globalAlpha = 1;
  }

  function makeBoss(n, skill, name, col, w, h, spec) {
    const idx = n / 5;
    const maxHp = Math.min(60, Math.round((14 + Math.min(idx - 1, 10) * 4) * (1 + 0.4 * skill)));
    const b = {
      name, col, x: (W - w) / 2, y: 104, w, h, hp: maxHp, maxHp, dead: false, flash: 0,
      idx, skill, t: 0, ph: 0, cool: 1.6, started: false, shots: [], tels: [], shown: 1,
    };
    b.update = function (dt) {
      if (!this.started) { this.started = true; G.sfx('boss'); }
      this.t += dt;
      spec.move(this, dt);
      this.x = clamp(this.x, 0, W - this.w);
      this.cool -= dt;
      if (this.cool <= 0) {
        spec.attack(this);
        this.cool = Math.max(1.3, 2.6 - skill * 0.7 - Math.min(idx, 8) * 0.07) * (phase(this) < 0.5 ? 0.85 : 1) * (0.85 + Math.random() * 0.3);
      }
      if (spec.tick) spec.tick(this, dt);
      for (let i = this.tels.length - 1; i >= 0; i--) {
        const tl = this.tels[i];
        tl.t += dt;
        if (tl.t >= tl.dur) { fire(this, tl); this.tels.splice(i, 1); }
      }
      stepShots(this, dt);
      this.shown += (this.hp / this.maxHp - this.shown) * Math.min(1, dt * 6);
    };
    b.draw = function (ctx) { spec.draw(ctx, this); drawTels(ctx, this); drawShots(ctx, this); drawBar(ctx, this); };
    b.onHit = function () { G.fx.burst(this.x + Math.random() * this.w, this.y + Math.random() * this.h, this.col, 6); };
    return b;
  }

  function hullGrad(ctx, y, h, top, bot) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    return g;
  }
  function crackLines(ctx, b, p) {
    if (p >= 0.5) return;
    ctx.strokeStyle = rgba(C.amber, 0.8); ctx.lineWidth = 1.4; ctx.beginPath();
    ctx.moveTo(b.x + b.w * 0.3, b.y); ctx.lineTo(b.x + b.w * 0.34, b.y + b.h * 0.4); ctx.lineTo(b.x + b.w * 0.29, b.y + b.h * 0.75);
    if (p < 0.25) { ctx.moveTo(b.x + b.w * 0.7, b.y + b.h); ctx.lineTo(b.x + b.w * 0.66, b.y + b.h * 0.5); ctx.lineTo(b.x + b.w * 0.72, b.y + b.h * 0.2); }
    ctx.stroke();
  }

  // 1. mothership sweeping side to side, dropping energy bombs
  function mothership(n, skill) {
    const bays = [-70, 0, 70];
    return makeBoss(n, skill, 'CROISEUR ÉCLIPSE', C.magenta, 220, 56, {
      move(b, dt) {
        b.ph += dt * (0.4 + 0.015 * b.idx + 0.08 * skill) * (phase(b) < 0.5 ? 1.25 : 1);
        b.x = (W - b.w) / 2 + ((W - b.w) / 2 - 16) * Math.sin(b.ph);
        b.y = 108 + 6 * Math.sin(b.t * 1.3);
      },
      attack(b) {
        const ids = [Math.floor(Math.random() * 3)];
        if (phase(b) < 0.5) ids.push((ids[0] + 1 + Math.floor(Math.random() * 2)) % 3);
        for (const i of ids) tele(b, () => [b.x + b.w / 2 + bays[i], b.y + b.h - 6], 'bomb', { bay: i });
      },
      draw(ctx, b) {
        const { x, y, w, h, col } = b, cx = x + w / 2, t = G.t, p = phase(b);
        halo(ctx, cx, y + h + 4, 70, col, 0.22);
        chamfer(ctx, x, y, w, h, 12);
        ctx.fillStyle = hullGrad(ctx, y, h, '#2f3758', '#0d1022'); ctx.fill();
        ctx.save(); chamfer(ctx, x, y, w, h, 12); ctx.clip();
        ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(x, y, 66, h); ctx.fillRect(x + w - 66, y, 66, h);
        ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i < 7; i++) { ctx.moveTo(x + i * 10, y); ctx.lineTo(x + i * 10 - 14, y + h); ctx.moveTo(x + w - i * 10, y); ctx.lineTo(x + w - i * 10 + 14, y + h); }
        ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x + 66, y, 1, h); ctx.fillRect(x + w - 67, y, 1, h);
        ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(x, y + 1, w, 2);
        ctx.restore();
        poly(ctx, [[cx - 40, y], [cx + 40, y], [cx + 26, y + 24], [cx - 26, y + 24]]);
        ctx.fillStyle = '#141a36'; ctx.fill(); ctx.strokeStyle = rgba(col, 0.7); ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = rgba(C.cyan, 0.6 + 0.3 * Math.sin(t * 1.4)); ctx.fillRect(cx - 20, y + 9, 40, 5);
        for (let i = 0; i < 3; i++) {
          const bx = cx + bays[i];
          ctx.fillStyle = '#05060e'; rr(ctx, bx - 14, y + h - 12, 28, 9, 3); ctx.fill();
          if (b.tels.some(tl => tl.bay === i)) halo(ctx, bx, y + h - 6, 22, col, 0.7);
        }
        ctx.fillStyle = col;
        for (let i = 0; i < 8; i++) {
          ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.6 + i * 0.8);
          ctx.fillRect(x + 22 + i * ((w - 44) / 7) - 1.5, y + 8, 3, 3);
        }
        ctx.globalAlpha = 1;
        chamfer(ctx, x, y, w, h, 12); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
        crackLines(ctx, b, p);
        flashOver(ctx, b, () => chamfer(ctx, x, y, w, h, 12));
      },
    });
  }

  // 2. rotating turret core with orbiting shield segments
  function sentinel(n, skill) {
    const aimAt = b => Math.atan2(G.paddle.y - (b.y + b.h / 2), G.paddle.x - (b.x + b.w / 2));
    return makeBoss(n, skill, 'NOYAU SENTINELLE', C.amber, 128, 128, {
      aim: Math.PI / 2,
      move(b, dt) {
        b.ph += dt * (0.45 + 0.02 * b.idx);
        b.x = (W - b.w) / 2 + 170 * Math.sin(b.ph);
        let da = aimAt(b) - (b.aim === undefined ? Math.PI / 2 : b.aim);
        da = Math.atan2(Math.sin(da), Math.cos(da));
        b.aim = (b.aim === undefined ? Math.PI / 2 : b.aim) + da * Math.min(1, dt * 3);
      },
      attack(b) {
        const p = phase(b);
        tele(b, () => [b.x + b.w / 2 + Math.cos(b.aim) * 58, b.y + b.h / 2 + Math.sin(b.aim) * 58], 'bolt',
          { dur: 1.05, spread: p < 0.33 ? [-0.3, 0, 0.3] : p < 0.66 ? [-0.2, 0.2] : [0] });
      },
      draw(ctx, b) {
        const { x, y, w, h, col } = b, cx = x + w / 2, cy = y + h / 2, t = G.t, aim = b.aim === undefined ? Math.PI / 2 : b.aim;
        chamfer(ctx, x, y, w, h, 28);
        ctx.fillStyle = hullGrad(ctx, y, h, '#2c3452', '#0b0e20'); ctx.fill();
        ctx.save(); chamfer(ctx, x, y, w, h, 28); ctx.clip();
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(cx, cy, 58, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.moveTo(cx, y); ctx.lineTo(cx, y + h); ctx.stroke();
        ctx.restore();
        ctx.lineCap = 'round';
        ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 7;
        for (let i = 0; i < 4; i++) { const a = t * 0.6 + (i * TAU) / 4; ctx.beginPath(); ctx.arc(cx, cy, 51, a, a + 1.1); ctx.stroke(); }
        ctx.strokeStyle = rgba(C.violet, 0.9); ctx.lineWidth = 4;
        for (let i = 0; i < 3; i++) { const a = -t * 0.9 + (i * TAU) / 3; ctx.beginPath(); ctx.arc(cx, cy, 38, a, a + 1.5); ctx.stroke(); }
        ctx.lineCap = 'butt';
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(aim);
        ctx.fillStyle = '#0a0c18'; ctx.fillRect(14, -6, 46, 12);
        ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = 1.5; ctx.strokeRect(14, -6, 46, 12);
        ctx.fillStyle = rgba(col, 0.9); ctx.fillRect(48, -3, 10, 6);
        ctx.restore();
        halo(ctx, cx, cy, 34, col, 0.5 + 0.2 * Math.sin(t * 2));
        ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(cx, cy, 9, 0, TAU); ctx.fill();
        for (const [rx, ry] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]]) rivet(ctx, x + rx, y + ry, 3);
        chamfer(ctx, x, y, w, h, 28); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
        crackLines(ctx, b, phase(b));
        flashOver(ctx, b, () => chamfer(ctx, x, y, w, h, 28));
      },
    });
  }

  // 3. twin-pod carrier: each pod fires on its own, then both split their aim
  function carrier(n, skill) {
    const pod = (b, i) => () => [b.x + (i ? b.w - 46 : 46), b.y + b.h - 8];
    return makeBoss(n, skill, 'TRANSPORTEUR JUMEAU', C.cyan, 300, 64, {
      side: 0,
      move(b, dt) {
        b.ph += dt * (0.5 + 0.02 * b.idx);
        b.x = (W - b.w) / 2 + 240 * Math.sin(b.ph + 1);
      },
      attack(b) {
        if (phase(b) >= 0.5) { b.side ^= 1; tele(b, pod(b, b.side), 'bolt', { pod: b.side }); }
        else for (const i of [0, 1]) tele(b, pod(b, i), 'bolt', { pod: i, tx: G.paddle.x + (i ? 110 : -110) });
      },
      draw(ctx, b) {
        const { x, y, w, h, col } = b, cy = y + h / 2, t = G.t;
        chamfer(ctx, x, y, w, h, 8);
        ctx.fillStyle = hullGrad(ctx, y, h, '#2b3556', '#0c1022'); ctx.fill();
        ctx.save(); chamfer(ctx, x, y, w, h, 8); ctx.clip();
        ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(x + 92, y, w - 184, h);
        ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y + 1, w, 2);
        ctx.fillStyle = '#05060e';
        for (let i = 0; i < 4; i++) ctx.fillRect(x + 112 + i * 24, y + 16, 12, 5);
        ctx.fillStyle = rgba(C.violet, 0.6 + 0.2 * Math.sin(t * 1.5)); ctx.fillRect(x + 112, y + 40, w - 224, 4);
        ctx.restore();
        for (let i = 0; i < 2; i++) {
          const px = x + (i ? w - 46 : 46);
          ctx.fillStyle = '#080a18'; ctx.beginPath(); ctx.arc(px, cy, 27, 0, TAU); ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.strokeStyle = rgba(C.violet, 0.9); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, cy, 18, t * (i ? -1 : 1), t * (i ? -1 : 1) + 4); ctx.stroke();
          halo(ctx, px, cy, 22, col, b.tels.some(tl => tl.pod === i) ? 0.9 : 0.4 + 0.15 * Math.sin(t * 2 + i));
          ctx.fillStyle = '#e6fdff'; ctx.beginPath(); ctx.arc(px, cy, 5, 0, TAU); ctx.fill();
        }
        chamfer(ctx, x, y, w, h, 8); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
        crackLines(ctx, b, phase(b));
        flashOver(ctx, b, () => chamfer(ctx, x, y, w, h, 8));
      },
    });
  }

  // 4. crystal leviathan: shard fans, and it grows minion bricks below itself
  function leviathan(n, skill) {
    const MIN_W = 66, MIN_H = 26;
    return makeBoss(n, skill, 'LÉVIATHAN CRISTAL', C.violet, 200, 120, {
      spawnT: 3,
      move(b, dt) {
        b.ph += dt * (0.3 + 0.01 * b.idx);
        b.x = (W - b.w) / 2 + 160 * Math.sin(b.ph);
        b.y = 104;
      },
      attack(b) {
        tele(b, () => [b.x + b.w / 2, b.y + b.h - 10], 'shard', { spread: phase(b) < 0.5 ? [-0.5, -0.25, 0, 0.25, 0.5] : [-0.28, 0, 0.28] });
      },
      tick(b, dt) {
        b.spawnT = (b.spawnT === undefined ? 3 : b.spawnT) - dt;
        if (b.spawnT > 0) return;
        b.spawnT = 7.5 - 2 * skill;
        let alive = 0;
        for (const k of G.bricks) if (k.alive && k.minion) alive++;
        for (let want = 1 + (skill > 0.5 ? 1 : 0) + (phase(b) < 0.5 ? 1 : 0); want > 0 && alive < 6; want--) {
          for (let tries = 0; tries < 30; tries++) {
            const x = 40 + Math.random() * (W - 80 - MIN_W), y = 250 + Math.random() * 130;
            if (G.bricks.some(k => k.alive && x < k.x + k.w + 4 && x + MIN_W + 4 > k.x && y < k.y + k.h + 4 && y + MIN_H + 4 > k.y)) continue;
            const hp = skill > 0.5 || phase(b) < 0.5 ? 2 : 1;
            G.bricks.push(Object.assign(brick(x, y, MIN_W, MIN_H, hp, 'normal', tierColor(hp)), { alive: true, maxHp: hp, flash: 0, minion: true }));
            G.fx.burst(x + MIN_W / 2, y + MIN_H / 2, C.violet, 12);
            alive++;
            break;
          }
        }
      },
      draw(ctx, b) {
        const { x, y, w, h, col } = b, cx = x + w / 2, cy = y + h / 2, t = G.t, c = 30;
        const V = [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]];
        chamfer(ctx, x, y, w, h, c);
        ctx.fillStyle = hullGrad(ctx, y, h, '#3a1c6e', '#0c0620'); ctx.fill();
        ctx.save(); chamfer(ctx, x, y, w, h, c); ctx.clip();
        for (let i = 0; i < 8; i++) {
          const a = V[i], d = V[(i + 1) % 8];
          poly(ctx, [[cx, cy], a, d]);
          ctx.fillStyle = i & 1 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.2)'; ctx.fill();
        }
        ctx.strokeStyle = rgba(C.magenta, 0.35); ctx.lineWidth = 1; ctx.beginPath();
        for (let i = 0; i < 8; i++) { const a = V[i]; ctx.moveTo(cx, cy); ctx.lineTo(a[0], a[1]); }
        ctx.stroke();
        const sh = ((t * 0.25) % 2) - 0.5;
        ctx.fillStyle = 'rgba(255,255,255,.09)';
        poly(ctx, [[x + sh * w, y], [x + sh * w + 26, y], [x + sh * w - 14, y + h], [x + sh * w - 40, y + h]]); ctx.fill();
        ctx.restore();
        halo(ctx, cx, cy, 52, C.magenta, 0.4 + 0.2 * Math.sin(t * 1.5));
        poly(ctx, [[cx, cy - 22], [cx + 16, cy], [cx, cy + 22], [cx - 16, cy]]);
        ctx.fillStyle = '#ffd6fb'; ctx.fill();
        chamfer(ctx, x, y, w, h, c); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.strokeStyle = rgba(C.magenta, 0.6); ctx.lineWidth = 1; chamfer(ctx, x + 5, y + 5, w - 10, h - 10, c - 4); ctx.stroke();
        crackLines(ctx, b, phase(b));
        flashOver(ctx, b, () => chamfer(ctx, x, y, w, h, c));
      },
    });
  }

  const BOSSES = [mothership, sentinel, carrier, leviathan];

  // ---------- public API ----------
  G.levels = {
    build(n, skill) {
      skill = clamp(skill === undefined ? 0.3 : skill, 0, 1);
      const rnd = rng(n * 7919 + 13);
      const d = n <= 2 ? 0 : clamp(((n - 1) / 32) * (0.4 + 0.6 * skill) + skill * 0.2, 0, 1);
      if (n % 5 === 0) {
        const idx = n / 5;
        return { name: levelName(n, true), bricks: bossBricks(idx, d, rnd), boss: BOSSES[(idx - 1) % 4](n, skill) };
      }
      return { name: levelName(n, false), bricks: buildGrid(n, skill, rnd, d), boss: null };
    },
    update() {
      const t = G.t;
      for (const b of G.bricks) if (b.sw) b.x = b.bx + b.sw * Math.sin(t * 0.8 + b.row * 0.9) * (b.row & 1 ? -1 : 1);
    },
    drawBrick,
  };
})();
