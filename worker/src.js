// Hexfield on hexfield.org.
// Serves the page and passes shared-field calls through to Supabase, so the key stays server-side.
// Vars: SUPABASE_URL (plain) and SUPABASE_KEY (secret, the project's publishable or anon key).
// build.mjs replaces __PAGE__ with the page HTML, __GAME__ with Hexfield 1's page, and inlines the game's shared core.

const PAGE = __PAGE__;
const GAME = __GAME__;
// __CORE__

const PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "public, max-age=60",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' wss://hexfield.org",
    "worker-src 'self' blob:",
    "media-src 'self' blob:",
    "frame-ancestors 'none'",
  ].join("; "),
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) return proxy(req, env, url);
    // the sim and the Comp are the main page (also at /sim); the game lives at /1
    if (url.pathname === "/" || url.pathname === "/index.html" || url.pathname === "/sim" || url.pathname === "/sim/") return new Response(req.method === "HEAD" ? null : PAGE, { headers: PAGE_HEADERS });
    if (url.pathname === "/1" || url.pathname === "/1/") return new Response(req.method === "HEAD" ? null : GAME, { headers: PAGE_HEADERS });
    // Players fill arena-1 first, then the next arena with room.
    if (url.pathname === "/1/ws") {
      if (!env.ARENA) return new Response("The arena isn't running.", { status: 503 });
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket.", { status: 426 });
      for (let i = 1; i <= 8; i++) {
        const r = await env.ARENA.get(env.ARENA.idFromName("arena-" + i)).fetch(req);
        if (r.status !== 409) return r;
      }
      return new Response("Every arena is full.", { status: 503 });
    }
    // the jam: one room per shared field, so everyone listening hears each other's notes
    if (url.pathname === "/jam/ws") {
      if (!env.JAM) return new Response("The jam isn't running.", { status: 503 });
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket.", { status: 426 });
      const f = url.searchParams.get("f") || "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(f)) return new Response("Bad field.", { status: 400 });
      return env.JAM.get(env.JAM.idFromName("jam-" + f)).fetch(req);
    }
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  },
};

// ----- the jam room: passes each note on to everyone else in the room, stamped with its player's colour; the
// notes carry their slot on the field's shared clock, so every browser plays them in time
const MAX_JAM = 64;
export class Jam {
  constructor(ctx, env) { this.ctx = ctx; this.clients = new Map(); this.nextId = 1; this.timer = null; }
  async fetch(req) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket.", { status: 426 });
    if (this.clients.size >= MAX_JAM) return new Response("The jam is full.", { status: 503 });
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    server.accept();
    const id = this.nextId++, c = { id, ws: server, hue: Math.floor(Math.random() * 360), msgs: 0, win: Date.now(), seen: Date.now() };
    this.clients.set(id, c);
    server.addEventListener("message", e => this.onMessage(c, e.data));
    const bye = () => this.leave(c);
    server.addEventListener("close", bye); server.addEventListener("error", bye);
    this.send(c, { t: "hi", id, hue: c.hue }); this.who();
    if (!this.timer) this.timer = setInterval(() => { const now = Date.now(); for (const o of [...this.clients.values()]) if (now - o.seen > 90000) this.leave(o); }, 30000);
    return new Response(null, { status: 101, webSocket: client });
  }
  onMessage(c, data) {
    c.seen = Date.now();
    // at most 16 messages a second per player
    if (c.seen - c.win > 1000) { c.win = c.seen; c.msgs = 0; } if (++c.msgs > 16) return;
    if (typeof data !== "string" || data.length > 200) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (m.t === "ping") return this.send(c, { t: "pong" });
    if (m.t !== "n") return;
    const out = JSON.stringify({ t: "n", id: c.id, hue: c.hue, n: Math.floor(num(m.n, 0, 1e13)), d: num(m.d, 0, 11) | 0, u: num(m.u, 0, 2) | 0, x: num(m.x, 0, 1), y: num(m.y, 0, 1), k: m.k === "turn" ? "turn" : "play" });
    for (const o of this.clients.values()) if (o !== c) try { o.ws.send(out); } catch (e) {}
  }
  leave(c) {
    if (!this.clients.delete(c.id)) return;
    try { c.ws.close(1000, "bye"); } catch (e) {}
    this.who();
    if (!this.clients.size && this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  who() { const m = { t: "who", n: this.clients.size }; for (const o of this.clients.values()) this.send(o, m); }
  send(c, m) { try { c.ws.send(JSON.stringify(m)); } catch (e) {} }
}

async function proxy(req, env, url) {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return json({ error: "Shared fields are not connected yet." }, 503);
  const rest = url.pathname.slice("/api/".length);
  const isRpc = /^rpc\/nl_[a-z_]+$/.test(rest) && req.method === "POST";
  const isRead = /^nl_(fields|checkpoints|layers|moments|bakes)$/.test(rest) && req.method === "GET";
  if (!isRpc && !isRead) return json({ error: "Not allowed." }, 403);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 20_000_000) return json({ error: "Request is too large." }, 413);

  const headers = { apikey: env.SUPABASE_KEY, accept: "application/json", "content-type": "application/json" };
  if (env.SUPABASE_KEY.startsWith("eyJ")) headers.authorization = `Bearer ${env.SUPABASE_KEY}`; // legacy anon JWT
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${rest}${url.search}`, {
    method: req.method,
    headers,
    body: isRpc ? await req.text() : undefined,
  });
  return new Response(res.body, {
    status: res.status,
    headers: { "content-type": res.headers.get("content-type") || "application/json", "cache-control": "no-store" },
  });
}

// ----- Hexfield 1 arena: one Durable Object runs one field at 20 ticks a second and is the authority on everything
const MAX_HUMANS = 16;
const cleanName = s => (String(s || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 20)) || "guest-" + Math.random().toString(16).slice(2, 6);
const num = (v, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
export class Arena {
  constructor(ctx, env) { this.ctx = ctx; this.clients = new Map(); this.nextId = 1; this.w = HX.newWorld((Math.random() * 4294967296) >>> 0); this.timer = null; }
  async fetch(req) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket.", { status: 426 });
    if (this.clients.size >= MAX_HUMANS) return new Response("full", { status: 409 });
    const qs = new URL(req.url).searchParams, name = cleanName(qs.get("name")), ch = Math.max(0, Math.min(HX.CHARS.length - 1, parseInt(qs.get("c") || "0", 10) || 0));
    const pair = new WebSocketPair(), [client, server] = Object.values(pair);
    server.accept();
    const id = this.nextId++, c = { id, ws: server, seen: Date.now(), msgs: 0, win: Date.now() };
    this.clients.set(id, c);
    HX.addPlayer(this.w, id, name, false, ch);
    HX.fillBots(this.w, () => this.nextId++);
    server.addEventListener("message", e => this.onMessage(c, e.data));
    const bye = () => this.leave(c);
    server.addEventListener("close", bye); server.addEventListener("error", bye);
    this.send(c, { t: "w", id }); this.send(c, HX.mapMsg(this.w)); this.broadcast(HX.roster(this.w));
    this.start();
    return new Response(null, { status: 101, webSocket: client });
  }
  onMessage(c, data) {
    c.seen = Date.now();
    // at most 40 messages a second per player
    if (c.seen - c.win > 1000) { c.win = c.seen; c.msgs = 0; } if (++c.msgs > 40) return;
    if (typeof data !== "string" || data.length > 256) return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (m.t === "ping") return this.send(c, { t: "pong", c: num(m.c, 0, 1e12) });
    if (m.t !== "i") return;
    const p = this.w.players.get(c.id); if (!p) return;
    p.inp = { mx: num(m.mx, -1, 1), my: num(m.my, -1, 1), aim: num(m.aim, -7, 7), j: num(m.j, 0, 1e9) | 0, s: num(m.s, 0, 1e9) | 0, b: num(m.b, 0, 1e9) | 0 };
  }
  leave(c) {
    if (!this.clients.has(c.id)) return;
    this.clients.delete(c.id); this.w.players.delete(c.id);
    try { c.ws.close(1000, "bye"); } catch (e) {}
    HX.fillBots(this.w, () => this.nextId++);
    this.broadcast(HX.roster(this.w));
    if (!this.clients.size) this.stop();
  }
  start() { if (!this.timer) this.timer = setInterval(() => this.tick(), 50); }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  tick() {
    const now = Date.now();
    for (const c of [...this.clients.values()]) if (now - c.seen > 30000) this.leave(c);
    if (!this.clients.size) return;
    if (HX.step(this.w, 0.05) === "next") {
      // a fresh field for the next round; everyone carries over
      const old = this.w; this.w = HX.newWorld((Math.random() * 4294967296) >>> 0);
      for (const p of old.players.values()) { const q = HX.addPlayer(this.w, p.id, p.name, p.bot, p.ch); q.hue = p.hue; }
      HX.fillBots(this.w, () => this.nextId++);
      this.broadcast(HX.mapMsg(this.w)); this.broadcast(HX.roster(this.w));
    }
    // everyone gets their own view: what they can see, and their own signals
    const com = HX.common(this.w);
    for (const c of [...this.clients.values()]) { try { c.ws.send(JSON.stringify(HX.view(this.w, c.id, com))); } catch (e) { this.leave(c); } }
  }
  send(c, m) { try { c.ws.send(JSON.stringify(m)); } catch (e) { this.leave(c); } }
  broadcast(m) { const s = JSON.stringify(m); for (const c of [...this.clients.values()]) { try { c.ws.send(s); } catch (e) { this.leave(c); } } }
}
