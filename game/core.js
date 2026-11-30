// Hexfield 1: the shared simulation. The Worker's arena runs it as the authority; the page runs the same code to
// predict its own player and to play offline against bots. Plain script, no imports: build.mjs inlines it in both.
const HX = (() => {
  const W = 1600, CS = 10, G = W / CS, C0 = W / 2;
  const P_R = 11, SPEED = 200, ACC = 1700, FRIC = 14, JUMP_V = 340, GRAV = 1050, STUN_CTRL = 0.25;
  const SHOVE_CD = 0.65, SHOVE_REACH = 52, SHOVE_IMP = 300, BOLT_CD = 1.7, BOLT_V = 660, BOLT_LIFE = 0.7, BOLT_IMP = 240, BOLT_R = 15;
  const FALL_T = 0.75, WARN = 1.6, WARMUP = 10, END_T = 7, ROOM_START = 25, ROOM_END = 170, ROOM_MIN = 75, MIN_PLAYERS = 8, MAX_PLAYERS = 24;
  // characters: pixel elements, each with one ability (cooldowns in seconds)
  const CHARS = [
    { key: "ember", name: "Ember", ab: "Flare", cd: 18 }, { key: "tide", name: "Tide", ab: "Surge", cd: 8 }, { key: "gale", name: "Gale", ab: "Dash", cd: 5 },
    { key: "stone", name: "Stone", ab: "Anchor", cd: 12 }, { key: "volt", name: "Volt", ab: "Blink", cd: 9 }, { key: "frost", name: "Frost", ab: "Bridge", cd: 14 },
    { key: "shade", name: "Shade", ab: "Cloak", cd: 16 },
  ];
  const LIVE_PAINTERS = 5, PAINTER_V = 150, TABLE_R = 740;
  // escape: one real exit among identical doors, diodes that tell only you which way it is, and sight limited to VIS
  const VIS = 290, HINT_T = 7, N_DOORS = 4, N_DIODES = 10, DOOR_R = 11, DIODE_R = 10;
  // cell byte: bits 0-1 state (0 void, 1 solid, 2 crumbling), bits 2-5 colour
  const ST = v => v & 3, COL = v => (v >> 2) & 15;

  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const cellAt = (x, y) => { const cx = Math.floor(x / CS), cy = Math.floor(y / CS); return cx < 0 || cy < 0 || cx >= G || cy >= G ? -1 : cy * G + cx; };
  const solidAt = (w, x, y) => { const i = cellAt(x, y); return i >= 0 && ST(w.cells[i]) !== 0; };
  const inRoom = (w, x, y, m) => !w.room || (x >= w.room.x0 + m && x <= w.room.x1 - m && y >= w.room.y0 + m && y <= w.room.y1 - m);
  // ----- floor and walls. Each trail is one floor material for the round; walls sit on solid cells.
  // wall byte: bits 0-1 height class (0 none, 1 railing, 2 cover, 3 pillar), bit 2 jump pad
  const MATS = ["stone", "ice", "moss", "ember"];
  const MATF = [
    { spd: 1, acc: 1, fric: 14, knock: 1 },
    { spd: 1.06, acc: 0.2, fric: 1.1, knock: 1.15 },
    { spd: 0.72, acc: 1, fric: 20, knock: 0.55 },
    { spd: 1.3, acc: 1.15, fric: 12, knock: 1.35 },
  ];
  const WALL_H = [0, 18, 42, 80], PAD_V = 1.5;
  const matAt = (w, x, y) => { const k = cellAt(x, y); return k < 0 || !w || !w.mats ? 0 : w.mats[COL(w.cells[k])] || 0; };
  const wallAt = (w, k) => k < 0 || !w || !w.walls || ST(w.cells[k]) === 0 ? 0 : WALL_H[w.walls[k] & 3];
  const padAt = (w, k) => k >= 0 && w && w.walls && ST(w.cells[k]) !== 0 && (w.walls[k] & 4) !== 0;
  // does a body at (x, y), at height z, overlap a wall taller than it?
  function blocked(w, x, y, z) {
    const r = P_R * 0.8, x0 = Math.floor((x - r) / CS), x1 = Math.floor((x + r) / CS), y0 = Math.floor((y - r) / CS), y1 = Math.floor((y + r) / CS);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      if (cx < 0 || cy < 0 || cx >= G || cy >= G) continue;
      const h = wallAt(w, cy * G + cx); if (!h || z >= h - 2) continue;
      const nx = Math.max(cx * CS, Math.min(x, cx * CS + CS)), ny = Math.max(cy * CS, Math.min(y, cy * CS + CS));
      if ((nx - x) ** 2 + (ny - y) ** 2 < r * r) return true;
    }
    return false;
  }

  // ----- the map: billiard particles in a round table that never take the same heading twice in a cell paint walkways
  function paintDisk(w, x, y, rad, col, life) {
    const r = Math.ceil(rad / CS), cx = Math.floor(x / CS), cy = Math.floor(y / CS);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= G || Y >= G) continue;
      if ((i * i + j * j) * CS * CS > rad * rad) continue;
      const k = Y * G + X, d = Math.hypot((X + 0.5) * CS - C0, (Y + 0.5) * CS - C0);
      if (d > TABLE_R + 20) continue;
      if (w.room && w.phase === "play" && !inRoom(w, (X + 0.5) * CS, (Y + 0.5) * CS, 0)) continue;
      const was = w.cells[k];
      w.expire[k] = w.t + life * (0.85 + 0.3 * w.rnd());
      if (ST(was) !== 1) { w.cells[k] = 1 | (col << 2); w.diffs.push(k, w.cells[k]); }
    }
  }
  function stepPainter(w, p, dist) {
    const steps = Math.max(1, Math.ceil(dist / 4));
    for (let s = 0; s < steps; s++) {
      p.x += p.vx * dist / steps; p.y += p.vy * dist / steps;
      const dx = p.x - C0, dy = p.y - C0, d = Math.hypot(dx, dy);
      if (d > TABLE_R) { const nx = dx / d, ny = dy / d, vn = p.vx * nx + p.vy * ny; p.vx -= 2 * vn * nx; p.vy -= 2 * vn * ny; p.x = C0 + nx * (TABLE_R - 1); p.y = C0 + ny * (TABLE_R - 1); }
      // the no-repeat rule: a coarse cell refuses a heading it has already given out and the path turns instead
      const ci = Math.floor(p.y / 40) * 40 + Math.floor(p.x / 40);
      if (ci !== p.cell) {
        p.cell = ci; let a = Math.atan2(p.vy, p.vx), b = ((Math.floor((a + Math.PI) / (Math.PI / 6)) % 12) + 12) % 12;
        const m = w.heads[ci] || 0;
        if ((m >> b) & 1) { for (let k = 1; k <= 6; k++) { const nb = (b + k * p.spin + 12) % 12; if (!((m >> nb) & 1)) { a += k * p.spin * Math.PI / 6; b = nb; break; } } p.vx = Math.cos(a); p.vy = Math.sin(a); }
        w.heads[ci] = ((w.heads[ci] || 0) | (1 << b)) === 0xfff ? 0 : (w.heads[ci] || 0) | (1 << b);
        if (w.cross) w.cross[ci]++;
      }
      paintDisk(w, p.x, p.y, p.w, p.col, p.life);
    }
  }
  function newWorld(seed) {
    const w = { seed, rnd: rng(seed), t: 0, cells: new Uint8Array(G * G), walls: new Uint8Array(G * G), mats: new Uint8Array(16), cross: new Uint16Array(40 * 40), expire: new Float32Array(G * G).fill(1e9), heads: new Uint16Array(40 * 40), diffs: [], players: new Map(), bolts: [], feed: [], phase: "warmup", phaseT: 0, room: null, scan: 0, crumbles: [], round: 0, winner: null };
    const r = w.rnd;
    // a hub in the middle, then a dozen painters run 1,400 steps each
    paintDisk(w, C0, C0, 55, 0, 200 + r() * 40);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, p = { x: C0 + Math.cos(a) * 200 * r(), y: C0 + Math.sin(a) * 200 * r(), vx: 0, vy: 0, spin: r() < 0.5 ? 1 : -1, cell: -1, col: 1 + (i % 11), w: 11 + r() * 5, life: 70 + r() * 110 };
      const h = r() * Math.PI * 2; p.vx = Math.cos(h); p.vy = Math.sin(h);
      stepPainter(w, p, 950 * 4);
    }
    w.diffs.length = 0;
    buildFloorAndWalls(w);
    w.cross = null;
    w.painters = Array.from({ length: LIVE_PAINTERS }, (_, i) => { const a = r() * Math.PI * 2; return { x: C0 + Math.cos(a) * 300, y: C0 + Math.sin(a) * 300, vx: Math.cos(a + 2), vy: Math.sin(a + 2), spin: i % 2 ? 1 : -1, cell: -1, col: 12 + (i % 3), w: 12, life: 60 }; });
    // colour 15 is Frost's bridges: always ice
    w.mats[15] = 1;
    return w;
  }
  // floor: each trail gets a material (the hub stays stone); walls grow out of the field's own structure
  function buildFloorAndWalls(w) {
    const r = w.rnd, S1 = k => ST(w.cells[k]) !== 0, at = (cx, cy) => cx >= 0 && cy >= 0 && cx < G && cy < G ? cy * G + cx : -1;
    const solidC = (cx, cy) => { const k = at(cx, cy); return k >= 0 && S1(k); };
    for (let c = 1; c < 16; c++) { const v = r(); w.mats[c] = v < 0.45 ? 0 : v < 0.63 ? 1 : v < 0.81 ? 2 : 3; }
    w.mats[0] = 0;
    const open = (cx, cy, rad) => { for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) if (!solidC(cx + i, cy + j)) return false; return true; };
    const free = (cx, cy, rad) => { for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const k = at(cx + i, cy + j); if (k >= 0 && w.walls[k]) return false; } return true; };
    // pillars where many paths crossed: the field's knots
    const knots = [];
    for (let ci = 0; ci < 40 * 40; ci++) if (w.cross[ci] >= 3) knots.push([w.cross[ci] + r() * 0.5, ci]);
    knots.sort((a, b) => b[0] - a[0]);
    let pillars = 0;
    for (const [, ci] of knots) {
      if (pillars >= 18) break;
      // the most solid 2×2 spot inside the knot's 4×4 cell area
      let cx = -1, cy = -1;
      for (let j = 0; j < 3 && cx < 0; j++) for (let i = 0; i < 3 && cx < 0; i++) { const X = (ci % 40) * 4 + i, Y = Math.floor(ci / 40) * 4 + j; if (open(X, Y, 1) && open(X + 1, Y + 1, 1)) { cx = X; cy = Y; } }
      if (cx < 0) continue;
      if (Math.hypot((cx + 1) * CS - C0, (cy + 1) * CS - C0) < 70) continue;
      if (!free(cx, cy, 6)) continue;
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) w.walls[at(cx + i, cy + j)] = 3;
      pillars++;
    }
    // railings along stretches of wide walkways' edges; narrow ones stay open so nothing gets sealed off
    const band = (cx, cy) => Math.sin(cx * 0.21 + w.seed % 7) + Math.sin(cy * 0.17 + w.seed % 5) + Math.sin((cx + cy) * 0.11);
    for (let cy = 1; cy < G - 1; cy++) for (let cx = 1; cx < G - 1; cx++) {
      const k = cy * G + cx; if (!S1(k) || w.walls[k]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (solidC(cx + dx, cy + dy)) continue;
        if (solidC(cx - dx, cy - dy) && solidC(cx - 2 * dx, cy - 2 * dy) && solidC(cx - 3 * dx, cy - 3 * dy) && solidC(cx - 4 * dx, cy - 4 * dy) && band(cx, cy) > 1.1) { w.walls[k] = 1; break; }
      }
    }
    // cover blocks and jump pads out in the open
    let covers = 0, pads = 0;
    for (let t = 0; t < 4000 && (covers < 20 || pads < 12); t++) {
      const cx = 3 + Math.floor(r() * (G - 6)), cy = 3 + Math.floor(r() * (G - 6));
      if (!open(cx, cy, 2) || !free(cx, cy, 4)) continue;
      if (covers < 20 && r() < 0.6) { const horiz = r() < 0.5; for (let q = -1; q <= 1; q++) w.walls[at(cx + (horiz ? q : 0), cy + (horiz ? 0 : q))] = 2; covers++; }
      else if (pads < 12) { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) w.walls[at(cx + i, cy + j)] = 4; pads++; }
    }
  }
  // ----- players
  function addPlayer(w, id, name, bot, ch) {
    const p = { id, name, bot, ch: ch >= 0 && ch < CHARS.length ? ch | 0 : Math.floor(w.rnd() * CHARS.length), abCd: 0, flare: 0, anchor: 0, cloak: 0, dash: 0, abFx: -9, hue: Math.floor(w.rnd() * 360), x: C0, y: C0, z: 0, vz: 0, vx: 0, vy: 0, aim: 0, alive: w.phase !== "play", falling: 0, escaped: 0, used: new Set(), hint: null, diodeFx: -9, stun: 0, shoveCd: 0, boltCd: 0, shoveFx: -9, kills: 0, lastHit: null, inp: { mx: 0, my: 0, aim: 0, j: 0, s: 0, b: 0 }, seen: { j: 0, s: 0, b: 0 }, spect: w.phase === "play" };
    if (p.alive) spawnAt(w, p, id % 12, 12);
    w.players.set(id, p); return p;
  }
  function spawnAt(w, p, k, n) {
    // solid ground spread evenly round the field, so nobody starts in reach of anybody
    n = n || 12;
    const rr0 = w.rnd;
    for (let tries = 0; tries < 900; tries++) {
      // the ring first; after that anywhere on the field
      let a = (k / n) * Math.PI * 2 + (tries % 7 - 3) * 0.05, rr = 420 - Math.floor(tries / 7) * 6 + (k % 2) * 60;
      if (tries >= 200) { a = rr0() * Math.PI * 2; rr = Math.sqrt(rr0()) * TABLE_R * 0.92; }
      const x = C0 + Math.cos(a) * rr, y = C0 + Math.sin(a) * rr;
      if (solidAt(w, x, y) && solidAt(w, x + 8, y) && solidAt(w, x - 8, y) && solidAt(w, x, y + 8) && solidAt(w, x, y - 8) && !blocked(w, x, y, 0) && !padAt(w, cellAt(x, y)) && (tries > 850 || !(w.phase === "play" && w.doors && w.doors.some(d => Math.hypot(d.x - x, d.y - y) < (d.real ? 520 : VIS + 40))))) { p.x = x; p.y = y; return; }
    }
    p.x = C0; p.y = C0;
  }
  // one player's movement, shared by the server and the page's prediction
  // w needs cells, walls and mats (the page passes its own copies)
  function movePlayer(w, p, dt) {
    const ctrl = p.stun > 0 ? STUN_CTRL : 1, m = Math.hypot(p.inp.mx, p.inp.my), mx = m > 1 ? p.inp.mx / m : p.inp.mx, my = m > 1 ? p.inp.my / m : p.inp.my;
    const F = p.z > 0 ? MATF[0] : MATF[matAt(w, p.x, p.y)], air = p.z > 0 ? 0.45 : 1, spd = SPEED * F.spd * (p.anchor > 0 ? 0.6 : 1);
    p.anchor = Math.max(0, (p.anchor || 0) - dt);
    // a dash carries you at its own speed for a moment; nothing steers or slows it
    if (p.dash > 0) p.dash = Math.max(0, p.dash - dt);
    else {
      const k = Math.min(1, ACC * F.acc / spd * dt) * ctrl * air;
      p.vx += (mx * spd - p.vx) * k; p.vy += (my * spd - p.vy) * k;
      if (p.stun > 0) { const f = Math.exp(-(F.fric < 5 ? 1.5 : 6) * dt); p.vx *= f; p.vy *= f; }
      else if (!m && p.z === 0) { const f = Math.exp(-F.fric * dt); p.vx *= f; p.vy *= f; }
    }
    // walls: move one axis at a time and stop at whatever is taller than you; a body already inside one can always leave
    const inside = w && blocked(w, p.x, p.y, p.z);
    const nx = p.x + p.vx * dt; if (!w || inside || !blocked(w, nx, p.y, p.z)) p.x = nx; else if (p.z === 0) p.vx *= -0.15;
    const ny = p.y + p.vy * dt; if (!w || inside || !blocked(w, p.x, ny, p.z)) p.y = ny; else if (p.z === 0) p.vy *= -0.15;
    if (p.z > 0 || p.vz > 0) { p.z += p.vz * dt; p.vz -= GRAV * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; } }
    // jump pads throw you high
    p.padCd = Math.max(0, (p.padCd || 0) - dt);
    if (w && p.z === 0 && !p.padCd && padAt(w, cellAt(p.x, p.y))) { p.vz = JUMP_V * PAD_V; p.padCd = 0.5; }
    p.x = Math.max(0, Math.min(W, p.x)); p.y = Math.max(0, Math.min(W, p.y));
  }
  function hit(w, p, by, dx, dy, imp, stun) {
    if ((p.safe && w.t < p.safe) || p.anchor > 0) return;
    imp *= p.z > 0 ? 1 : MATF[matAt(w, p.x, p.y)].knock;
    const d = Math.hypot(dx, dy) || 1; p.vx += dx / d * imp; p.vy += dy / d * imp; p.stun = Math.max(p.stun, stun); p.lastHit = { by: by.id, t: w.t };
  }
  function step(w, dt) {
    w.t += dt; w.phaseT += dt;
    const ps = [...w.players.values()];
    // bots keep the arena full; humans replace them between rounds
    const humans = ps.filter(p => !p.bot).length;
    if (w.phase === "warmup") {
      if (humans && w.phaseT > WARMUP) startRound(w);
    } else if (w.phase === "play") {
      moveRoom(w);
      const alive = ps.filter(p => p.alive);
      // the round ends when nobody is left on the field, or the field has fully collapsed
      if ((!alive.length && w.phaseT > 2) || w.phaseT > ROOM_END + 12) {
        for (const p of alive) eliminate(w, p);
        w.phase = "end"; w.phaseT = 0; w.winner = w.firstOut || null; w.feed.push({ k: "win", a: w.winner });
      }
    } else if (w.phase === "end" && w.phaseT > END_T) return "next";
    for (const p of ps) {
      if (p.bot) p.inp = botInput(w, p);
      if (!p.alive) continue;
      p.stun = Math.max(0, p.stun - dt); p.shoveCd = Math.max(0, p.shoveCd - dt); p.abCd = Math.max(0, p.abCd - dt); p.flare = Math.max(0, p.flare - dt); p.cloak = Math.max(0, p.cloak - dt);
      p.aim = p.inp.aim;
      if (p.falling) { p.falling += dt; p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx * dt; p.y += p.vy * dt; if (p.falling > FALL_T) eliminate(w, p); continue; }
      if (p.inp.j !== p.seen.j) { p.seen.j = p.inp.j; if (p.z === 0) p.vz = JUMP_V; }
      if (p.inp.s !== p.seen.s) { p.seen.s = p.inp.s; if (p.shoveCd <= 0) shove(w, p, ps); }
      if (p.inp.b !== p.seen.b) { p.seen.b = p.inp.b; if (w.phase !== "end") useAbility(w, p, ps); }
      movePlayer(w, p, dt);
      if (w.phase === "play" && p.z === 0 && !p.falling) touchObjectives(w, p);
      if (!p.alive) continue;
      // caught by a moving wall: squished
      if (w.room && w.phase === "play" && !inRoom(w, p.x, p.y, P_R * 0.4)) { eliminate(w, p, "squish"); continue; }
      if (p.z === 0 && !solidAt(w, p.x, p.y) && w.phase !== "warmup") p.falling = 1e-6;
      if (p.z === 0 && !solidAt(w, p.x, p.y) && w.phase === "warmup") spawnAt(w, p, p.id % 12, 12);
    }
    // players push each other apart
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j]; if (!a.alive || !b.alive || a.falling || b.falling || Math.abs(a.z - b.z) > 20) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < 2 * P_R) { const o = (2 * P_R - d) / 2, nx = dx / d, ny = dy / d; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; }
    }
    for (const b of w.bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (wallAt(w, cellAt(b.x, b.y))) { b.life = 0; continue; }
      for (const p of ps) { if (!p.alive || p.falling || p.id === b.by || p.z > 30) continue; if (Math.hypot(p.x - b.x, p.y - b.y) < BOLT_R) { hit(w, p, { id: b.by }, b.vx, b.vy, BOLT_IMP, 0.35); b.life = 0; break; } }
    }
    w.bolts = w.bolts.filter(b => b.life > 0);
    // the field stays live: painters lay new walkways, old ones expire, the room's walls crush the rest
    if (w.phase === "play") for (const p of w.painters) stepPainter(w, p, PAINTER_V * dt);
    const per = Math.ceil(G * G / 30);
    for (let n = 0; n < per; n++) {
      const k = w.scan; w.scan = (w.scan + 1) % (G * G);
      if (ST(w.cells[k]) !== 1 || w.phase === "warmup") continue;
      if (w.t > w.expire[k]) { w.cells[k] = (w.cells[k] & ~3) | 2; w.diffs.push(k, w.cells[k]); w.crumbles.push([k, w.t + WARN]); }
    }
    while (w.crumbles.length && w.crumbles[0][1] <= w.t) { const [k] = w.crumbles.shift(); if (ST(w.cells[k]) === 2) { w.cells[k] = 0; w.walls[k] = 0; w.diffs.push(k, 0); } }
    return null;
  }
  // doors and diodes are placed on open, wall-free ground and their floor never expires (the walls can still crush it)
  function placeObjectives(w) {
    const r = w.rnd, clear = (x, y, rad) => { for (let j = -rad; j <= rad; j += CS) for (let i = -rad; i <= rad; i += CS) { const k = cellAt(x + i, y + j); if (k < 0 || ST(w.cells[k]) === 0 || w.walls[k]) return false; } return true; };
    const protect = (x, y) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = cellAt(x + i * CS, y + j * CS); if (k >= 0) w.expire[k] = 1e9; } };
    w.doors = []; w.diodes = [];
    for (let t = 0; t < 6000 && w.doors.length < N_DOORS; t++) {
      const a = r() * Math.PI * 2, rr = 140 + r() * 500, x = C0 + Math.cos(a) * rr, y = C0 + Math.sin(a) * rr;
      if (!clear(x, y, 16) || w.doors.some(d => Math.hypot(d.x - x, d.y - y) < 330)) continue;
      w.doors.push({ id: w.doors.length, x, y, real: false }); protect(x, y);
    }
    if (w.doors.length) w.doors[Math.floor(r() * w.doors.length)].real = true;
    for (let t = 0; t < 6000 && w.diodes.length < N_DIODES; t++) {
      const a = r() * Math.PI * 2, rr = 60 + r() * 600, x = C0 + Math.cos(a) * rr, y = C0 + Math.sin(a) * rr;
      if (!clear(x, y, 10) || w.diodes.some(d => Math.hypot(d.x - x, d.y - y) < 150) || w.doors.some(d => Math.hypot(d.x - x, d.y - y) < 140)) continue;
      w.diodes.push({ id: w.diodes.length, x, y }); protect(x, y);
    }
  }
  const gone = (w, o) => ST(w.cells[cellAt(o.x, o.y)] || 0) === 0;
  function touchObjectives(w, p) {
    for (const d of w.doors) {
      if (Math.hypot(d.x - p.x, d.y - p.y) > DOOR_R || gone(w, d)) continue;
      if (d.real) {
        // through the exit: off the field, placed in the order people got out
        p.alive = false; p.escaped = ++w.escapes; if (!w.firstOut) w.firstOut = p.id;
        w.feed.push({ k: "esc", a: p.id, n: p.escaped }); return;
      }
      // a false door is one-way: it drops you somewhere far off, and only you are told
      for (let t = 0; t < 300; t++) { const a = w.rnd() * Math.PI * 2, rr = w.rnd() * TABLE_R, x = C0 + Math.cos(a) * rr, y = C0 + Math.sin(a) * rr; if (Math.hypot(x - d.x, y - d.y) > 380 && solidAt(w, x, y) && !blocked(w, x, y, 0) && inRoom(w, x, y, 60)) { p.x = x; p.y = y; break; } }
      p.vx = 0; p.vy = 0; p.safe = w.t + 1; w.feed.push({ k: "false", to: p.id });
      if (p.botS) p.botS.fake.add(d.id);
      return;
    }
    for (const d of w.diodes) {
      if (p.used.has(d.id) || Math.hypot(d.x - p.x, d.y - p.y) > DIODE_R || gone(w, d)) continue;
      // a diode passes a signal one way: the way to the exit, to whoever stepped on it
      const ex = w.doors.find(o => o.real); p.used.add(d.id); p.diodeFx = w.t;
      if (ex) p.hint = { t: w.t, a: Math.atan2(ex.y - p.y, ex.x - p.x) };
    }
  }
  function shove(w, p, ps) {
    p.shoveCd = SHOVE_CD; p.shoveFx = w.t;
    const ax = Math.cos(p.aim), ay = Math.sin(p.aim);
    for (const q of ps) {
      if (q === p || !q.alive || q.falling || Math.abs(q.z - p.z) > 26) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (d > SHOVE_REACH + P_R || d === 0) continue;
      if ((dx * ax + dy * ay) / d < 0.15) continue;
      hit(w, q, p, dx + ax * d * 0.6, dy + ay * d * 0.6, SHOVE_IMP, 0.4);
    }
  }
  function eliminate(w, p, how) {
    p.alive = false; p.falling = 0;
    if (how === "squish") { w.feed.push({ k: "squish", a: p.id }); return; }
    const by = p.lastHit && w.t - p.lastHit.t < 5 ? w.players.get(p.lastHit.by) : null;
    if (by && by !== p) by.kills++;
    w.feed.push({ k: "out", a: p.id, by: by && by !== p ? by.id : null });
  }
  // ----- the room: a rectangle whose walls close in. The front is the crusher at the end of the belt, then the side pistons,
  // then the back. Everything outside is crushed; it ends as a small room near the exit.
  function makeRoom(w, ex) {
    const r = w.rnd, lo = C0 - TABLE_R - 30, hi = C0 + TABLE_R + 30, cx = (ex ? ex.x : C0) + (r() - 0.5) * 90, cy = (ex ? ex.y : C0) + (r() - 0.5) * 90;
    const front = Math.floor(r() * 4);
    w.room = { x0: lo, y0: lo, x1: hi, y1: hi, front, start: [lo, lo, hi, hi], end: [cx - ROOM_MIN, cy - ROOM_MIN, cx + ROOM_MIN, cy + ROOM_MIN] };
    w.rb = [0, 0, G - 1, G - 1];
  }
  function moveRoom(w) {
    const R = w.room; if (!R) return;
    const k = (t0, t1) => Math.max(0, Math.min(1, (w.phaseT - t0) / (t1 - t0)));
    // edges: 0 left (x0), 1 right (x1), 2 top (y0), 3 bottom (y1); the front moves first, its opposite last
    const opp = [1, 0, 3, 2][R.front];
    const sched = e => e === R.front ? k(ROOM_START, ROOM_END) : e === opp ? k(ROOM_START + 65, ROOM_END) : k(ROOM_START + 20, ROOM_END);
    const v = [0, 1, 2, 3].map(e => { const i = [0, 2, 1, 3][e]; return R.start[i] + (R.end[i] - R.start[i]) * sched(e); });
    R.x0 = v[0]; R.x1 = v[1]; R.y0 = v[2]; R.y1 = v[3];
    // crush the cells the walls have just passed
    const nb = [Math.ceil(R.x0 / CS - 0.5), Math.ceil(R.y0 / CS - 0.5), Math.floor(R.x1 / CS - 0.5), Math.floor(R.y1 / CS - 0.5)].map(v => Math.max(0, Math.min(G - 1, v)));
    const ob = w.rb, crush = (cx, cy) => { const q = cy * G + cx; if (w.cells[q]) { w.cells[q] = 0; w.walls[q] = 0; w.diffs.push(q, 0); } };
    for (let cx = ob[0]; cx < nb[0]; cx++) for (let cy = ob[1]; cy <= ob[3]; cy++) crush(cx, cy);
    for (let cx = ob[2]; cx > nb[2]; cx--) for (let cy = ob[1]; cy <= ob[3]; cy++) crush(cx, cy);
    for (let cy = ob[1]; cy < nb[1]; cy++) for (let cx = ob[0]; cx <= ob[2]; cx++) crush(cx, cy);
    for (let cy = ob[3]; cy > nb[3]; cy--) for (let cx = ob[0]; cx <= ob[2]; cx++) crush(cx, cy);
    w.rb = nb;
  }
  // ----- abilities
  function useAbility(w, p, ps) {
    if (p.abCd > 0 || p.falling || !p.alive) return;
    const C = CHARS[p.ch]; p.abCd = C.cd; p.abFx = w.t;
    const ax = Math.cos(p.aim), ay = Math.sin(p.aim), m = Math.hypot(p.inp.mx, p.inp.my), dx = m > 0.2 ? p.inp.mx / m : ax, dy = m > 0.2 ? p.inp.my / m : ay;
    if (C.key === "ember") p.flare = 5;
    else if (C.key === "tide") {
      // a wide wave: everyone in a broad cone ahead is pushed
      for (const q of ps) { if (q === p || !q.alive || q.falling || Math.abs(q.z - p.z) > 30) continue; const qx = q.x - p.x, qy = q.y - p.y, d = Math.hypot(qx, qy); if (d === 0 || d > 95 + P_R || (qx * ax + qy * ay) / d < -0.1) continue; hit(w, q, p, qx + ax * d, qy + ay * d, SHOVE_IMP * 1.25, 0.45); }
    }
    else if (C.key === "gale") { p.vx = dx * 560; p.vy = dy * 560; p.dash = 0.22; }
    else if (C.key === "stone") p.anchor = 3;
    else if (C.key === "volt") {
      let ok = false;
      for (const dist of [105, 85, 65]) { const x = p.x + dx * dist, y = p.y + dy * dist; if (solidAt(w, x, y) && !blocked(w, x, y, 0) && inRoom(w, x, y, P_R)) { p.x = x; p.y = y; p.z = 0; p.vz = 0; ok = true; break; } }
      if (!ok) p.abCd = 1;
    }
    else if (C.key === "frost") {
      // an ice bridge across whatever is ahead, three cells wide, for eight seconds
      for (let i = 1; i <= 10; i++) for (let l = -1; l <= 1; l++) {
        const x = p.x + dx * i * CS - dy * l * CS * 0.9, y = p.y + dy * i * CS + dx * l * CS * 0.9, k = cellAt(x, y);
        if (k < 0 || !inRoom(w, x, y, 0) || ST(w.cells[k]) !== 0) continue;
        w.cells[k] = 1 | (15 << 2); w.walls[k] = 0; w.expire[k] = w.t + 8; w.diffs.push(k, w.cells[k]);
      }
    }
    else if (C.key === "shade") p.cloak = 4;
  }
  function startRound(w) {
    const ps = [...w.players.values()];
    w.phase = "play"; w.phaseT = 0; w.round++; w.winner = null;

    // the room closes toward the exit: early on that tells nobody anything, late in the round it gives the area away
    placeObjectives(w);
    makeRoom(w, w.doors.find(d => d.real));
    w.escapes = 0; w.firstOut = null;
    ps.forEach((p, k) => { p.alive = true; p.spect = false; p.falling = 0; p.stun = 0; p.z = 0; p.vz = 0; p.vx = 0; p.vy = 0; p.kills = 0; p.lastHit = null; p.safe = w.t + 3; p.escaped = 0; p.used = new Set(); p.hint = null; p.diodeFx = -9; p.abCd = 3; p.flare = p.anchor = p.cloak = p.dash = 0; if (p.botS) p.botS.fake = new Set(); spawnAt(w, p, k, ps.length); });
    w.feed.push({ k: "start" });
  }
  function fillBots(w, nextId) {
    const ps = [...w.players.values()], humans = ps.filter(p => !p.bot).length;
    let bots = ps.filter(p => p.bot);
    const want = humans ? Math.max(0, MIN_PLAYERS - humans) : 0;
    while (bots.length > want) { const b = bots.pop(); w.players.delete(b.id); }
    const ids = [];
    while (bots.length < want) { const id = nextId(); const b = addPlayer(w, id, BOT_NAMES[id % BOT_NAMES.length], true); bots.push(b); ids.push(id); }
    return ids;
  }
  const BOT_NAMES = ["vector", "refusal", "echo", "layer", "knot", "spiral", "lattice", "ray", "arc", "pocket", "bundle", "cave", "void", "chord", "weave", "braid"];
  // ----- bots: chase the nearest rival on solid ground, jump gaps they can clear, shove when close, keep clear of the walls
  function botInput(w, p) {
    const s = p.botS || (p.botS = { t: 0, dir: w.rnd() * Math.PI * 2, j: 0, sh: 0, b: 0, think: 0, aggr: 0.25 + w.rnd() * 0.75, goal: null, goalT: 0, fake: new Set() });
    const inp = { mx: 0, my: 0, aim: p.aim, j: p.inp.j, s: p.inp.s, b: p.inp.b };
    if (!p.alive || p.falling) return inp;
    s.think -= 1 / 20;
    let tgt = null, best = 1e9;
    for (const q of w.players.values()) { if (q === p || !q.alive || q.falling || q.cloak > 0) continue; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < best) { best = d; tgt = q; } }
    // temperament: hunters chase from further away; the rest roam between solid points and fight what comes close
    if (!s.goal || w.t > s.goalT || Math.hypot(s.goal[0] - p.x, s.goal[1] - p.y) < 30) {
      // late in the round the room itself says where the exit must be: roam its middle
      const R = w.room, late = R && w.phaseT > 70, mx0 = late ? (R.x0 + R.x1) / 2 : C0, my0 = late ? (R.y0 + R.y1) / 2 : C0, span = late ? Math.max(60, Math.min(R.x1 - R.x0, R.y1 - R.y0) * 0.4) : TABLE_R * 0.85;
      for (let k = 0; k < 40; k++) { const an = w.rnd() * Math.PI * 2, rr = Math.sqrt(w.rnd()) * span, x = mx0 + Math.cos(an) * rr, y = my0 + Math.sin(an) * rr; if (solidAt(w, x, y) && inRoom(w, x, y, 50)) { s.goal = [x, y]; break; } }
      s.goalT = w.t + 5 + w.rnd() * 5;
    }
    // what a bot can see, like a player: a door in sight is worth trying, a fresh signal points the way, a diode is worth stepping on
    if (w.phase === "play" && w.doors) {
      let door = null, dd = VIS; for (const d of w.doors) { if (s.fake.has(d.id) || gone(w, d)) continue; const q = Math.hypot(d.x - p.x, d.y - p.y); if (q < dd) { dd = q; door = d; } }
      let diode = null, di = VIS; for (const d of w.diodes) { if (p.used.has(d.id) || gone(w, d)) continue; const q = Math.hypot(d.x - p.x, d.y - p.y); if (q < di) { di = q; diode = d; } }
      if (door) { s.goal = [door.x, door.y]; s.goalT = w.t + 1; }
      else if (p.hint && w.t - p.hint.t < HINT_T + 6) { s.goal = [p.x + Math.cos(p.hint.a) * 220, p.y + Math.sin(p.hint.a) * 220]; s.goalT = w.t + 1.5; }
      else if (diode) { s.goal = [diode.x, diode.y]; s.goalT = w.t + 1; }
    }
    const chase = tgt && best < 50 + 110 * s.aggr;
    let gx = chase ? tgt.x : s.goal ? s.goal[0] : C0, gy = chase ? tgt.y : s.goal ? s.goal[1] : C0;
    // keep clear of the walls
    if (w.room && !inRoom(w, p.x, p.y, 70)) { gx = (w.room.x0 + w.room.x1) / 2; gy = (w.room.y0 + w.room.y1) / 2; }
    let a = Math.atan2(gy - p.y, gx - p.x);
    if (w.phase === "warmup") a = s.dir + Math.sin(w.t * 0.7 + p.id) * 1.2;
    // footing: a corridor as wide as the body must be solid; take the safe heading closest to where we want to go
    const ok = (x, y) => { const k = cellAt(x, y); return k >= 0 && ST(w.cells[k]) !== 0 && !w.walls[k]; };
    const safe = (b, reach) => { const ca = Math.cos(b), sa = Math.sin(b); for (let r = 8; r <= reach; r += 9) { const x = p.x + ca * r, y = p.y + sa * r; if (!ok(x, y) || !ok(x - sa * 7, y + ca * 7) || !ok(x + sa * 7, y - ca * 7)) return false; } return true; };
    let pick = null, pv = -2, narrow = false;
    for (const reach of [40, 22]) { for (let k = 0; k < 16; k++) { const b = k / 16 * Math.PI * 2, v = Math.cos(b - a); if (v > pv && safe(b, reach)) { pv = v; pick = b; } } if (pick !== null) { narrow = reach < 40; break; } }
    let sp = narrow ? 0.4 : 0.7;
    if (pick === null || pv < 0.2) {
      // no good ground that way: jump a gap toward the goal if the far side is close enough and we're lined up
      let jumped = false;
      // a jump carries about 90-120 units at running speed, so the whole landing strip has to be solid
      if (p.z === 0) {
        const ca = Math.cos(a), sa = Math.sin(a);
        let edge = 0; for (let r = 4; r <= 80; r += 4) if (!solidAt(w, p.x + ca * r, p.y + sa * r)) { edge = r; break; }
        const land = edge && [85, 97, 109, 121].every(r => ok(p.x + ca * (r + edge - 8), p.y + sa * (r + edge - 8)));
        if (land) {
          const v = Math.hypot(p.vx, p.vy), lined = Math.cos(Math.atan2(p.vy, p.vx) - a) > 0.95;
          // jump at the lip with speed, take a run-up if there's room, otherwise back off to make room
          if (edge <= 16 && v > 150 && lined) { inp.j = p.inp.j + 1; pick = a; sp = 1; }
          else if (edge > 16 || (lined && v > 120)) { pick = a; sp = 1; }
          else { pick = a + Math.PI; sp = 0.6; }
          jumped = true;
        }
      }
      if (!jumped && pick === null) { pick = a; sp = 0; }
    }
    // momentum: if the way we're already sliding runs out of ground, brake before turning
    const vm = Math.hypot(p.vx, p.vy), vd = Math.atan2(p.vy, p.vx);
    if (p.z === 0 && sp < 1 && vm > 50 && Math.cos(vd - pick) < 0.9 && !safe(vd, 12 + vm * 0.12)) sp = 0;
    if (p.z > 0) { pick = vd; sp = 1; }
    a = pick;
    inp.mx = Math.cos(a) * sp; inp.my = Math.sin(a) * sp;
    // abilities, when they fit the moment
    if (p.abCd <= 0 && w.phase === "play") {
      const k = CHARS[p.ch].key, r = w.rnd();
      if ((k === "tide" || k === "stone") && tgt && best < 75 && r < 0.2) inp.b = p.inp.b + 1;
      else if (k === "ember" && r < 0.01) inp.b = p.inp.b + 1;
      else if (k === "shade" && tgt && best < 150 && r < 0.03) inp.b = p.inp.b + 1;
      else if ((k === "gale" || k === "volt") && sp >= 0.7 && safe(a, 120) && r < 0.02) inp.b = p.inp.b + 1;
      else if (k === "frost" && sp === 0 && r < 0.2) inp.b = p.inp.b + 1;
    }
    if (tgt) {
      inp.aim = Math.atan2(tgt.y - p.y, tgt.x - p.x);
      if (best < SHOVE_REACH && p.shoveCd <= 0 && w.t > (p.safe || 0) && w.rnd() < 0.05 * s.aggr) inp.s = p.inp.s + 1;
    }
    return inp;
  }
  // ----- what goes over the wire
  // what everyone gets this tick: the map changes, public events, the phase and the room
  function common(w) {
    const pub = [], priv = []; for (const e of w.feed) (e.to != null ? priv : pub).push(e);
    let left = 0; for (const p of w.players.values()) if (p.alive) left++;
    const c = { tm: Math.round(w.t * 1000) / 1000, ph: w.phase, pt: Math.round(w.phaseT * 10) / 10, z: null, rm: w.room ? [Math.round(w.room.x0), Math.round(w.room.y0), Math.round(w.room.x1), Math.round(w.room.y1), w.room.front] : null, d: w.diffs, pub, priv, win: w.winner, left, esc: w.escapes || 0 };
    w.diffs = []; w.feed = [];
    return c;
  }
  // what one player may know: players, doors and diodes within sight (everything once they're off the field), their own signal
  function view(w, vid, c) {
    const me = w.players.get(vid), all = !me || !me.alive || w.phase !== "play", ox = me ? me.x : C0, oy = me ? me.y : C0, R = me && me.flare > 0 ? VIS * 1.8 : VIS;
    const sees = (x, y) => all || Math.hypot(x - ox, y - oy) < R;
    const ps = [];
    // cloaked players are left out of everyone else's view
    for (const p of w.players.values()) if (p.id === vid || (p.alive && sees(p.x, p.y) && (!(p.cloak > 0) || all))) ps.push([p.id, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z), Math.round(p.aim * 100) / 100, (p.alive ? 1 : 0) | (p.falling ? 2 : 0) | (p.stun > 0 ? 4 : 0) | (w.t - p.shoveFx < 0.18 ? 8 : 0) | (w.t - p.diodeFx < 0.8 ? 16 : 0) | (p.anchor > 0 ? 32 : 0) | (p.dash > 0 ? 64 : 0) | (p.cloak > 0 ? 128 : 0) | (p.flare > 0 ? 256 : 0) | (w.t - p.abFx < 0.35 ? 512 : 0), p.kills, Math.round(p.vx), Math.round(p.vy), p.escaped || 0]);
    const doors = (w.doors || []).filter(d => !gone(w, d) && sees(d.x, d.y)).map(d => [d.id, Math.round(d.x), Math.round(d.y)]);
    const diodes = (w.diodes || []).filter(d => !gone(w, d) && sees(d.x, d.y)).map(d => [d.id, Math.round(d.x), Math.round(d.y), me && me.used && me.used.has(d.id) ? 1 : 0]);
    const hint = me && me.hint && w.t - me.hint.t < HINT_T ? [Math.round(me.hint.a * 100) / 100, Math.round((w.t - me.hint.t) * 10) / 10] : null;
    const ex = w.phase === "end" && w.doors ? w.doors.find(d => d.real) : null;
    return { t: "s", tm: c.tm, ph: c.ph, pt: c.pt, z: c.z, rm: c.rm, ab: me ? Math.round(me.abCd * 10) / 10 : 0, ps, b: [], d: c.d, f: c.pub.concat(c.priv.filter(e => e.to === vid)), win: c.win, left: c.left, esc: c.esc, doors, diodes, hint, reveal: ex ? [Math.round(ex.x), Math.round(ex.y)] : null, vis: R };
  }
  function snapshot(w) {
    const ps = [];
    for (const p of w.players.values()) ps.push([p.id, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z), Math.round(p.aim * 100) / 100, (p.alive ? 1 : 0) | (p.falling ? 2 : 0) | (p.stun > 0 ? 4 : 0) | (w.t - p.shoveFx < 0.18 ? 8 : 0), p.kills, Math.round(p.vx), Math.round(p.vy)]);
    const out = { t: "s", tm: Math.round(w.t * 1000) / 1000, ph: w.phase, pt: Math.round(w.phaseT * 10) / 10, z: w.zone ? [Math.round(w.zone.x), Math.round(w.zone.y), Math.round(w.zone.r)] : null, ps, b: w.bolts.map(b => [Math.round(b.x), Math.round(b.y)]), d: w.diffs, f: w.feed, win: w.winner };
    w.diffs = []; w.feed = [];
    return out;
  }
  function roster(w) { return { t: "r", list: [...w.players.values()].map(p => [p.id, p.name, p.hue, p.bot ? 1 : 0, p.ch]) }; }
  function mapMsg(w) {
    let s = ""; const c = w.cells; for (let i = 0; i < c.length; i += 8192) s += String.fromCharCode.apply(null, c.subarray(i, i + 8192));
    const wl = []; for (let k = 0; k < G * G; k++) if (w.walls[k]) wl.push(k, w.walls[k]);
    return { t: "m", seed: w.seed, round: w.round, cells: btoa(s), wl, mats: Array.from(w.mats) };
  }
  return { CHARS, ROOM_END, inRoom, useAbility, VIS, common, view, MATS, MATF, WALL_H, matAt, wallAt, padAt, blocked, W, CS, G, C0, P_R, MAX_PLAYERS, ST, COL, rng, newWorld, addPlayer, step, fillBots, botInput, snapshot, roster, mapMsg, movePlayer, solidAt, cellAt, spawnAt, JUMP_V, SHOVE_REACH, SHOVE_CD, BOLT_CD, TABLE_R };
})();
