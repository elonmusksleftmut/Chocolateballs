// Hexfield 1: the shared simulation. The Worker's arena runs it as the authority; the page runs the same code to
// predict its own runner and to play offline against bots. Plain script, no imports: build.mjs inlines it in both.
//
// A vertical wipeout course: you run forward on your own, steer left and right, and jump. The Hexfield sim carves
// the course each round. Fall and you're set back to a checkpoint; the lava rising behind you is what takes you out.
// Five doors wait at the finish. Only the first runner through the secret winning door wins, and nobody is told who.
const HX = (() => {
  const CS = 40, COLS = 11, ROWS = 230, W = COLS * CS, L = ROWS * CS;
  // the grid is turned 45°: cells are diamonds in course space, so in isometric view the course runs straight up the
  // screen. Course point (x across, y along) sits at grid point X = (x + y)/√2, Y = (y - x)/√2 + W/√2.
  const R2 = Math.SQRT2, GX = Math.ceil((W + L) / R2 / CS) + 2, GY = Math.ceil((W + L) / R2 / CS) + 2, G = GX;
  const toX = (x, y) => (x + y) / R2, toY = (x, y) => (y - x) / R2 + W / R2;
  const fromXY = (X, Y) => { const a = X * R2, b = (Y - W / R2) * R2; return [(a - b) / 2, (a + b) / 2]; };
  const P_R = 12, RUN = 245, RUN_ACC = 520, STEER = 235, STEER_ACC = 1500, JUMP_V = 370, GRAV = 1150;
  const WARMUP = 8, END_T = 9, LAVA_START = 5, LAVA_V0 = 135, LAVA_V1 = 300, LAVA_RAMP = 70, MIN_PLAYERS = 8, MAX_PLAYERS = 24;
  const N_DOORS = 5, DOOR_ROW = ROWS - 4, PILLAR_H = 70, FALL_T = 0.55;
  const MATS = ["stone", "ice", "moss", "ember"];
  const MATF = [{ run: 1, steer: 1 }, { run: 1, steer: 0.28 }, { run: 0.8, steer: 1 }, { run: 1.22, steer: 1.05 }];
  // characters: pixel elements, each with one passive perk
  const CHARS = [
    { key: "ember", name: "Ember", ab: "Heat-proof", desc: "the lava has to get closer before it takes you" },
    { key: "tide", name: "Tide", ab: "Wade", desc: "moss doesn't slow you" },
    { key: "gale", name: "Gale", ab: "Tailwind", desc: "you run a little faster" },
    { key: "stone", name: "Stone", ab: "Heavy", desc: "sweepers and other runners barely move you" },
    { key: "volt", name: "Volt", ab: "Spring", desc: "your jumps carry further" },
    { key: "frost", name: "Frost", ab: "Grip", desc: "ice doesn't make you slide" },
    { key: "shade", name: "Shade", ab: "Quick return", desc: "you're back on the course faster after a fall" },
  ];
  // cell byte: bit 0 floor, bit 1 pillar, bit 2 pad, bits 3-6 colour of the trail that carved (or bordered) it
  const FLOOR = 1, PILLAR = 2, PAD = 4, COL = v => (v >> 3) & 15;

  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const cellAt = (x, y) => { const cx = Math.floor(toX(x, y) / CS), cy = Math.floor(toY(x, y) / CS); return cx < 0 || cy < 0 || cx >= GX || cy >= GY ? -1 : cy * GX + cx; };
  const cellCentre = k => fromXY((k % GX + 0.5) * CS, (Math.floor(k / GX) + 0.5) * CS);
  const floorAt = (w, x, y) => { const k = cellAt(x, y); return k >= 0 && (w.cells[k] & FLOOR) !== 0; };
  const pillarAt = (w, x, y) => { const k = cellAt(x, y); return k >= 0 && (w.cells[k] & PILLAR) !== 0; };
  const matAt = (w, y) => w.band[Math.max(0, Math.min(ROWS - 1, Math.floor(y / CS)))] || 0;

  // ----- the course: billiard painters bounce across the strip, never taking a heading twice in a coarse cell,
  // and cut gaps where they pass. Then it's made playable: no run of gaps too long to jump, a way through every row.
  function newWorld(seed) {
    const r = rng(seed), N = GX * GY, cells = new Uint8Array(N), band = new Uint8Array(ROWS), CW = Math.ceil(COLS / 2), cross = new Uint8Array(CW * Math.ceil(ROWS / 2));
    const w = { seed, rnd: r, t: 0, cells, band, players: new Map(), feed: [], phase: "warmup", phaseT: 0, round: 0, lava: -400, sweepers: [], diodes: [], doors: [], winDoor: 0, winner: null, finished: 0 };
    // every diamond whose centre is on the course is floor
    const onCourse = [];
    // the diamonds reach a little past the rails, so the course itself is solid all the way to its edges
    for (let k = 0; k < N; k++) { const [x, y] = cellCentre(k); if (x >= -18 && x <= W + 18 && y >= -18 && y <= L + 18) { cells[k] = FLOOR; onCourse.push(k); } }
    const set = (x, y, v) => { const k = cellAt(x, y); if (k >= 0 && cells[k]) cells[k] = v; };
    const heads = new Uint16Array(cross.length);
    const carve = (x, y, col) => { if (y < 7 * CS || y > (DOOR_ROW - 6) * CS) return; const k = cellAt(x, y); if (k >= 0 && cells[k]) cells[k] = col << 3; };
    for (let i = 0; i < 9; i++) {
      // each painter works one stretch of the course, travelling mostly across it
      const y0 = (10 + r() * (ROWS - 40)) * CS, span = (18 + r() * 22) * CS, col = 1 + (i % 12), spin = r() < 0.5 ? 1 : -1;
      let x = r() * W, y = y0, a = (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 1.2, cell = -1;
      for (let s = 0; s < 900 && y < y0 + span && y > y0 - CS * 4; s++) {
        x += Math.cos(a) * 6; y += Math.sin(a) * 6;
        if (x < 0 || x > W) { a = Math.PI - a; x = Math.max(0, Math.min(W, x)); }
        const ci = Math.floor(y / (CS * 2)) * CW + Math.floor(x / (CS * 2));
        if (ci !== cell && ci >= 0 && ci < heads.length) {
          cell = ci; cross[ci] = Math.min(255, cross[ci] + 1);
          let b = ((Math.floor((a + Math.PI) / (Math.PI / 6)) % 12) + 12) % 12;
          if ((heads[ci] >> b) & 1) { for (let q = 1; q <= 6; q++) { const nb = (b + q * spin + 12) % 12; if (!((heads[ci] >> nb) & 1)) { a += q * spin * Math.PI / 6; b = nb; break; } } }
          heads[ci] = (heads[ci] | (1 << b)) === 0xfff ? 0 : heads[ci] | (1 << b);
        }
        carve(x, y, col);
      }
    }
    // playable: along any line up the course, no gap longer than a jump; every stretch has floor somewhere across
    const fill = (x, y) => { const k = cellAt(x, y); if (k >= 0 && !(cells[k] & FLOOR) && cells[k] !== 0) cells[k] = FLOOR | (cells[k] & 0x78); };
    const isGap = (x, y) => { const k = cellAt(x, y); return k >= 0 && cells[k] !== 0 && !(cells[k] & FLOOR); };
    for (let x = 4; x <= W - 4; x += 8) { let run = 0; for (let y = 0; y < L; y += 8) { if (isGap(x, y)) { run += 8; if (run > 96) { fill(x, y); run = 0; } } else run = 0; } }
    // and after every gap, a landing strip: 150 units of solid ground along any line up the course
    for (let x = 4; x <= W - 4; x += 8) { let was = false, land = 0; for (let y = 0; y < L; y += 8) { const g = isGap(x, y); if (was && !g) land = 150; if (land > 0) { if (g) fill(x, y); land -= 8; was = false; continue; } was = g; } }
    for (let y = 0; y < L; y += 20) { let any = false; for (let x = 10; x < W; x += 20) if (floorAt(w, x, y)) { any = true; break; } if (!any) fill(r() * W, y); }
    // material bands
    for (let row = 0; row < ROWS;) { const len = 18 + Math.floor(r() * 20), v = r(), m = row < 10 || row > DOOR_ROW - 10 ? 0 : v < 0.45 ? 0 : v < 0.62 ? 1 : v < 0.79 ? 2 : 3; for (let q = 0; q < len && row < ROWS; q++, row++) band[row] = m; }
    // pillars where painters crossed most, never where they'd leave too little room across
    const order = [...cross.keys()].filter(i => cross[i] >= 2).sort((a, b) => cross[b] - cross[a]);
    let pillars = 0;
    for (const ci of order) {
      if (pillars >= 26) break;
      const y = (Math.floor(ci / CW) * 2 + 0.5 + r()) * CS, x = ((ci % CW) * 2 + 0.5 + r()) * CS;
      if (y < 9 * CS || y > (DOOR_ROW - 8) * CS || x > W) continue;
      const k = cellAt(x, y); if (k < 0 || !(cells[k] & FLOOR) || cells[k] & PILLAR) continue;
      let free = 0; for (let q = 10; q < W; q += 20) { const kk = cellAt(q, y); if (kk >= 0 && (cells[kk] & FLOOR) && !(cells[kk] & PILLAR)) free++; }
      if (free < 12) continue;
      cells[k] |= PILLAR; pillars++;
    }
    // jump pads, sweepers, diodes
    for (let n = 0, t = 0; n < 8 && t < 400; t++) { const k = cellAt(r() * W, (12 + r() * (DOOR_ROW - 24)) * CS); if (k >= 0 && (cells[k] & FLOOR) && !(cells[k] & (PILLAR | PAD))) { cells[k] |= PAD; n++; } }
    for (let n = 0, t = 0; n < 5 && t < 200; t++) {
      const row = 20 + Math.floor(r() * (DOOR_ROW - 40)); if (w.sweepers.some(s => Math.abs(s.row - row) < 14)) continue;
      // a sweeper turns over solid ground
      const y = (row + 0.5) * CS; for (let yy = y - 70; yy <= y + 70; yy += 8) for (let x = 4; x < W; x += 8) { const k = cellAt(x, yy); if (k >= 0 && cells[k]) cells[k] = FLOOR | (cells[k] & 0x78); }
      w.sweepers.push({ row, y, x: W / 2, len: W * (0.36 + r() * 0.1), w: (r() < 0.5 ? -1 : 1) * (1.3 + r() * 0.9), a0: r() * Math.PI * 2 }); n++;
    }
    for (let n = 0, t = 0; n < 7 && t < 400; t++) { const row = 14 + Math.floor(r() * (DOOR_ROW - 30)), x = r() < 0.5 ? 20 + r() * 50 : W - 20 - r() * 50, y = (row + 0.5) * CS, k = cellAt(x, y); if (k >= 0 && (cells[k] & FLOOR) && !(cells[k] & (PILLAR | PAD)) && !w.diodes.some(d => Math.abs(d.row - row) < 12)) { w.diodes.push({ id: w.diodes.length, row, x, y }); n++; } }
    // the finish: solid ground, then a wall with five doors in it
    for (let y = (DOOR_ROW - 6) * CS; y < L; y += 8) for (let x = 4; x < W; x += 8) { const k = cellAt(x, y); if (k >= 0 && cells[k]) cells[k] = FLOOR | (cells[k] & 0x78); }
    const span = W / N_DOORS;
    for (let i = 0; i < N_DOORS; i++) w.doors.push({ i, x: span * (i + 0.5), y: DOOR_ROW * CS });
    for (let x = 4; x < W; x += 8) if (!w.doors.some(d => Math.abs(d.x - x) < CS * 0.75)) { const k = cellAt(x, DOOR_ROW * CS); if (k >= 0 && cells[k]) cells[k] |= PILLAR; }
    w.winDoor = Math.floor(r() * N_DOORS);
    return w;
  }
  // ----- players
  function addPlayer(w, id, name, bot, ch) {
    const p = { id, name, bot, ch: ch >= 0 && ch < CHARS.length ? ch | 0 : Math.floor(w.rnd() * CHARS.length), hue: Math.floor(w.rnd() * 360),
      x: W / 2, y: CS * 2, z: 0, vx: 0, vy: 0, vz: 0, alive: true, falling: 0, back: 0, done: 0, finishT: 0, cp: CS * 2, stun: 0, padCd: 0,
      inp: { mx: 0, j: 0 }, seen: { j: 0 }, hints: new Set(), used: new Set(), place: 0, won: 0 };
    lineUp(w, p, w.players.size);
    w.players.set(id, p); return p;
  }
  function lineUp(w, p, k) { const lane = k % COLS, row = 1 + Math.floor(k / COLS); p.x = (lane + 0.5) * CS; p.y = (row + 0.5) * CS; p.cp = p.y; p.vx = p.vy = p.vz = p.z = 0; }
  const perk = (p, key) => CHARS[p.ch].key === key;
  // one runner's movement, shared by the server and the page's prediction (w needs cells and band)
  function movePlayer(w, p, dt) {
    const m = MATF[p.z > 0 ? 0 : matAt(w, p.y)];
    let run = RUN * m.run * (perk(p, "gale") ? 1.06 : 1); if (perk(p, "tide") && m.run < 1) run = RUN;
    const steerK = perk(p, "frost") ? 1 : m.steer, air = p.z > 0 ? 0.5 : 1, ctl = p.stun > 0 ? 0.3 : 1;
    p.stun = Math.max(0, p.stun - dt);
    if (p.z === 0) p.vy += (run - p.vy) * Math.min(1, RUN_ACC / RUN * dt) * ctl;
    const s = Math.max(-1, Math.min(1, p.inp.mx || 0));
    p.vx += (s * STEER - p.vx) * Math.min(1, STEER_ACC / STEER * dt) * steerK * air * ctl;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    // pillars and the finish wall: you can't run through them
    if (p.z < PILLAR_H && pillarAt(w, nx, ny)) {
      if (!pillarAt(w, p.x, ny)) { p.y = ny; p.vx *= -0.3; }
      else if (!pillarAt(w, nx, p.y)) { p.x = nx; p.vy = -60; p.stun = 0.25; }
      else { p.vy = -60; p.stun = 0.25; }
    } else { p.x = nx; p.y = ny; }
    // rails along both sides of the course
    if (p.x < P_R) { p.x = P_R; p.vx = Math.max(0, p.vx); } else if (p.x > W - P_R) { p.x = W - P_R; p.vx = Math.min(0, p.vx); }
    if (p.z > 0 || p.vz > 0) { p.z += p.vz * dt; p.vz -= GRAV * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; } }
    p.padCd = Math.max(0, p.padCd - dt);
    const k = cellAt(p.x, p.y);
    if (p.z === 0 && !p.padCd && k >= 0 && (w.cells[k] & PAD)) { p.vz = JUMP_V * 1.55; p.padCd = 0.4; }
  }
  const sweepAngle = (s, t) => s.a0 + s.w * t;
  function step(w, dt) {
    w.t += dt; w.phaseT += dt;
    const ps = [...w.players.values()];
    const humans = ps.filter(p => !p.bot).length;
    if (w.phase === "warmup") { if (humans && w.phaseT > WARMUP) startRound(w); }
    else if (w.phase === "play") {
      // the lava starts slow and speeds up
      if (w.phaseT > LAVA_START) { const k = Math.min(1, (w.phaseT - LAVA_START) / LAVA_RAMP); w.lava += (LAVA_V0 + (LAVA_V1 - LAVA_V0) * k) * dt; }
      const running = ps.filter(p => p.alive && !p.done);
      if ((!running.length && w.phaseT > 3) || w.lava > DOOR_ROW * CS) endRound(w);
    } else if (w.phase === "end" && w.phaseT > END_T) return "next";
    for (const p of ps) {
      if (p.bot) p.inp = botInput(w, p);
      if (!p.alive || p.done) continue;
      if (w.phase !== "play") { p.vx = p.vy = 0; continue; }
      // set back after a fall: a moment in the dark, then on solid ground a few rows back (never inside the lava)
      if (p.back > 0) { p.back -= dt; if (p.back <= 0) respawn(w, p); continue; }
      if (p.falling) { p.falling += dt; p.z -= 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt * 0.5; if (p.falling > FALL_T) { p.falling = 0; p.back = perk(p, "shade") ? 0.35 : 0.9; w.feed.push({ k: "fall", a: p.id }); } continue; }
      if (p.inp.j !== p.seen.j) { p.seen.j = p.inp.j; if (p.z === 0) p.vz = JUMP_V * (perk(p, "volt") ? 1.12 : 1); }
      movePlayer(w, p, dt);
      // off the edge or into a gap
      if (p.z === 0 && !floorAt(w, p.x, p.y)) { p.falling = 1e-6; continue; }
      if (p.z === 0 && Math.floor(p.y / CS) > Math.floor(p.cp / CS) + 2) p.cp = p.y;
      // sweepers knock you sideways
      for (const s of w.sweepers) {
        if (Math.abs(p.y - s.y) > s.len + 20 || p.z > 26) continue;
        const a = sweepAngle(s, w.t), ux = Math.cos(a), uy = Math.sin(a), dx = p.x - s.x, dy = p.y - s.y, along = Math.max(-s.len, Math.min(s.len, dx * ux + dy * uy));
        const ex = dx - ux * along, ey = dy - uy * along, d = Math.hypot(ex, ey);
        if (d < P_R + 7 && p.stun <= 0) { const f = perk(p, "stone") ? 0.35 : 1, tv = s.w * along; p.vx += -uy * tv * 2.2 * f; p.vy += ux * tv * 0.6 * f; p.stun = 0.35; }
      }
      // diodes: a private signal crossing off one wrong door
      for (const d of w.diodes) {
        if (p.used.has(d.id) || Math.hypot(d.x - p.x, d.y - p.y) > 22 || p.z > 30) continue;
        p.used.add(d.id);
        const wrong = [...Array(N_DOORS).keys()].filter(i => i !== w.winDoor && !p.hints.has(i));
        if (wrong.length) { const i = wrong[Math.floor(w.rnd() * wrong.length)]; p.hints.add(i); w.feed.push({ k: "hint", to: p.id, door: i }); }
      }
      // the doors: whoever goes in is out of sight; first one through the winning door wins
      if (p.y >= DOOR_ROW * CS - 4) {
        const d = w.doors.find(o => Math.abs(o.x - p.x) < CS * 0.6);
        if (d) { p.done = d.i + 1; p.finishT = w.t; p.x = d.x; p.y = DOOR_ROW * CS + CS; p.vx = p.vy = 0; w.finished++; p.place = w.finished; w.feed.push({ k: "door", to: p.id, door: d.i }); }
      }
      // the lava
      if (p.alive && !p.done && p.y < w.lava + (perk(p, "ember") ? -18 : 8)) { p.alive = false; w.feed.push({ k: "lava", a: p.id }); }
    }
    // runners bump each other
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j]; if (!a.alive || !b.alive || a.done || b.done || a.falling || b.falling || a.back > 0 || b.back > 0 || Math.abs(a.z - b.z) > 22) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < 2 * P_R) { const o = (2 * P_R - d), nx = dx / d, ny = dy / d, wa = perk(a, "stone") ? 0.15 : perk(b, "stone") ? 0.85 : 0.5; a.x -= nx * o * wa; a.y -= ny * o * wa; b.x += nx * o * (1 - wa); b.y += ny * o * (1 - wa); }
    }
    return null;
  }
  function respawn(w, p) {
    let y = Math.max(p.cp - CS * 2, w.lava + CS * 3, CS);
    for (let t = 0; t < 60; t++) {
      let best = -1, bd = 1e9;
      for (let x = 14; x < W - 10; x += 12) { const k = cellAt(x, y); if (k >= 0 && (w.cells[k] & FLOOR) && !(w.cells[k] & PILLAR) && floorAt(w, x, y + 12) && floorAt(w, x, y - 12) && Math.abs(x - p.x) < bd) { bd = Math.abs(x - p.x); best = x; } }
      if (best >= 0) { p.x = best; p.y = y; break; }
      y += CS / 2;
    }
    p.z = 0; p.vz = 0; p.vx = 0; p.vy = RUN * 0.4; p.stun = 0; p.cp = p.y;
  }
  function startRound(w) {
    w.phase = "play"; w.phaseT = 0; w.round++; w.winner = null; w.lava = -CS * 6; w.finished = 0;
    [...w.players.values()].forEach((p, k) => { p.alive = true; p.done = 0; p.falling = 0; p.back = 0; p.place = 0; p.won = 0; p.hints = new Set(); p.used = new Set(); p.seen.j = p.inp.j; lineUp(w, p, k); });
    w.feed.push({ k: "start" });
  }
  function endRound(w) {
    w.phase = "end"; w.phaseT = 0;
    let best = null; for (const p of w.players.values()) if (p.done === w.winDoor + 1 && (!best || p.finishT < best.finishT)) best = p;
    w.winner = best ? best.id : null; if (best) best.won = 1;
    w.feed.push({ k: "end" });
  }
  function fillBots(w, nextId) {
    const ps = [...w.players.values()], humans = ps.filter(p => !p.bot).length;
    let bots = ps.filter(p => p.bot);
    const want = humans ? Math.max(0, MIN_PLAYERS - humans) : 0;
    while (bots.length > want) { const b = bots.pop(); w.players.delete(b.id); }
    while (bots.length < want) { const id = nextId(); bots.push(addPlayer(w, id, BOT_NAMES[id % BOT_NAMES.length], true)); }
  }
  const BOT_NAMES = ["vector", "refusal", "echo", "layer", "knot", "spiral", "lattice", "ray", "arc", "pocket", "bundle", "cave", "void", "chord", "weave", "braid"];
  // ----- bots: look a few rows ahead, steer for the lane with the most ground, jump gaps at the lip
  function botInput(w, p) {
    const s = p.botS || (p.botS = { skill: 0.55 + w.rnd() * 0.45, door: -1, lane: Math.floor(p.x / CS), wob: w.rnd() * 6 });
    const inp = { mx: 0, j: p.inp.j };
    if (!p.alive || p.done || p.falling || p.back > 0 || w.phase !== "play") return inp;
    const row = Math.floor(p.y / CS), col = Math.floor(p.x / CS), look = 6;
    const ok = (r, c) => { if (c < 0 || c >= COLS || r >= ROWS) return false; const k = cellAt((c + 0.5) * CS, (r + 0.5) * CS); if (k < 0) return false; const v = w.cells[k]; return (v & FLOOR) && !(v & PILLAR); };
    // near the finish: pick a door (not one a diode crossed off) and head for it
    if (row > DOOR_ROW - 10) {
      if (s.door < 0 || p.hints.has(s.door)) { const opts = [...Array(N_DOORS).keys()].filter(i => !p.hints.has(i)); s.door = opts[Math.floor(w.rnd() * opts.length)]; }
      s.lane = Math.floor(w.doors[s.door].x / CS);
    } else {
      // score each lane by the ground ahead: floor is good, a short gap with ground after it is fine, a long one is not
      let bestC = col, bestV = -1e9;
      for (let c = 0; c < COLS; c++) {
        let v = 0, gap = 0;
        for (let q = 1; q <= 8; q++) { if (ok(row + q, c)) { if (gap > 2) v -= 4; gap = 0; v += 1 / q; } else { gap++; if (q <= 2) v -= 0.8; if (q <= 2 && gap > 2) v -= 3; } }
        if (gap > 2) v -= 2;
        v -= Math.abs(c - col) * 0.15;
        if (v > bestV) { bestV = v; bestC = c; }
      }
      s.lane = bestC;
    }
    const target = Math.max(26, Math.min(W - 26, (s.lane + 0.5) * CS + Math.sin(w.t * 0.7 + s.wob) * 6 * (1 - s.skill)));
    // in the air, hold the line you jumped on; on the ground, don't sidestep into a gap
    inp.mx = p.z > 0 ? 0 : Math.max(-1, Math.min(1, (target - p.x) / 30));
    if (p.z === 0 && Math.abs(inp.mx) > 0.2 && !floorAt(w, p.x + Math.sign(inp.mx) * 16, p.y + 12)) inp.mx *= 0.15;
    // a gap just ahead: jump at the lip, but only if a jump lands on ground
    const ahead = p.y + 16 + (1 - s.skill) * 14;
    if (p.z === 0 && !floorAt(w, p.x, ahead)) {
      // where a jump would come down: forward speed times time in the air
      const air = 2 * JUMP_V * (perk(p, "volt") ? 1.12 : 1) / GRAV, d = Math.max(60, p.vy * air);
      const lands = [d - 14, d, d + 14].every(q => floorAt(w, p.x, p.y + q));
      if (lands || !floorAt(w, p.x, p.y + 8)) inp.j = p.inp.j + 1;
    }
    return inp;
  }
  // ----- what goes over the wire
  function common(w) {
    const pub = [], priv = []; for (const e of w.feed) (e.to != null ? priv : pub).push(e);
    let running = 0, out = 0; for (const p of w.players.values()) { if (p.alive && !p.done) running++; if (!p.alive) out++; }
    const c = { tm: Math.round(w.t * 1000) / 1000, ph: w.phase, pt: Math.round(w.phaseT * 10) / 10, lava: Math.round(w.lava), pub, priv, running, out, fin: w.finished || 0 };
    w.feed = [];
    return c;
  }
  // a runner who has gone through a door is out of everyone else's sight; results come to each runner alone
  function view(w, vid, c) {
    const me = w.players.get(vid), ps = [];
    for (const p of w.players.values()) {
      if (p.id !== vid && (p.done || !p.alive)) continue;
      ps.push([p.id, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z), (p.alive ? 1 : 0) | (p.falling ? 2 : 0) | (p.back > 0 ? 4 : 0) | (p.stun > 0 ? 8 : 0) | (p.done ? 16 : 0), Math.round(p.vx), Math.round(p.vy), p.done]);
    }
    const mine = me ? { hints: [...me.hints], used: [...me.used], done: me.done, alive: me.alive ? 1 : 0, place: me.place } : null;
    const res = w.phase === "end" ? { door: w.winDoor, won: me && me.won ? 1 : 0, picked: me ? me.done : 0 } : null;
    return { t: "s", tm: c.tm, ph: c.ph, pt: c.pt, lava: c.lava, running: c.running, out: c.out, fin: c.fin, ps, f: c.pub.concat(c.priv.filter(e => e.to === vid)), me: mine, res };
  }
  function roster(w) { return { t: "r", list: [...w.players.values()].map(p => [p.id, p.name, p.hue, p.bot ? 1 : 0, p.ch]) }; }
  function mapMsg(w) {
    let s = ""; for (let i = 0; i < w.cells.length; i += 8192) s += String.fromCharCode.apply(null, w.cells.subarray(i, i + 8192));
    return { t: "m", seed: w.seed, round: w.round, cells: btoa(s), band: Array.from(w.band), sweepers: w.sweepers.map(s => [s.row, Math.round(s.len), s.w, s.a0]), diodes: w.diodes.map(d => [d.id, Math.round(d.x), Math.round(d.y)]), doors: w.doors.map(d => [Math.round(d.x), Math.round(d.y)]) };
  }
  return { GX, GY, toX, toY, fromXY, cellCentre, CS, COLS, ROWS, W, L, G, P_R, DOOR_ROW, N_DOORS, PILLAR_H, JUMP_V, FLOOR, PILLAR, PAD, COL, MATS, MATF, CHARS, MAX_PLAYERS, rng, cellAt, floorAt, pillarAt, matAt, sweepAngle, newWorld, addPlayer, step, fillBots, botInput, movePlayer, common, view, roster, mapMsg };
})();
