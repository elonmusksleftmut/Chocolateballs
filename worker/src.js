// Hexfield on hexfield.org.
// Serves the page and passes shared-field calls through to Supabase, so the key stays server-side.
// Vars: SUPABASE_URL (plain) and SUPABASE_KEY (secret, the project's publishable or anon key).
// build.mjs replaces __PAGE__ with the page HTML, __GAME__ with Hexfield 1's page, and inlines the game's shared core.

const PAGE = __PAGE__;
const GAME = __GAME__;
const TV = __TV__;
const ARCADE = __ARCADE__;
const BAND = __BAND__;
const VISPAGE = __VIS__;
// __CORE__

const PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "public, max-age=60",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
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
    if (url.pathname === "/data/fred") return fredData(url);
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
    if (url.pathname === "/valve/guns" || url.pathname === "/valve/gun") return valve(url);
    if (url.pathname === "/tv" || url.pathname === "/tv/") return new Response(req.method === "HEAD" ? null : TV, { headers: PAGE_HEADERS });
    if (url.pathname === "/tv/list") return tvList();
    if (url.pathname === "/band-worklet.js") return new Response(req.method === "HEAD" ? null : BAND, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=300", "x-content-type-options": "nosniff" } });
    if (url.pathname === "/vis" || url.pathname === "/vis/") return new Response(req.method === "HEAD" ? null : VISPAGE, { headers: PAGE_HEADERS });
    if (url.pathname === "/arcade" || url.pathname === "/arcade/") return new Response(req.method === "HEAD" ? null : ARCADE, { headers: PAGE_HEADERS });
    if (url.pathname === "/tv/img") return tvImg(url);
    if (url.pathname === "/tv/study") { try { return json(await studyList()); } catch (err) { return json({ error: "archive.org didn't answer" }, 502); } }
    if (url.pathname === "/tv/vid") return studyVid(req, url);
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  },
};

// Valve's CS2 weapon models, which Valve publishes for skin makers (counter-strike.net, Workshop resources). Valve's
// server doesn't let other sites read the file, so this reads it for a visitor at the moment they ask: the zip's
// directory, or the compressed bytes of the one gun they picked, using range requests. Nothing is stored here; the
// visitor's browser unpacks the gun.
const VALVE_GUNS = "https://media.steampowered.com/apps/csgo/images/workshop/workshop/cs2_weapon_model_geometry.zip";
let valveDirCache = null;
async function valveDir() {
  if (valveDirCache && Date.now() - valveDirCache.at < 3600000) return valveDirCache.list;
  const r = await fetch(VALVE_GUNS, { headers: { Range: "bytes=-65536" } });
  if (r.status !== 206) throw new Error("Valve's server didn't answer");
  const total = Number((r.headers.get("content-range") || "").split("/")[1]), tail = new Uint8Array(await r.arrayBuffer()), base = total - tail.length;
  const dv = new DataView(tail.buffer); let e = tail.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("no zip directory");
  const n = dv.getUint16(e + 10, true), cdOff = dv.getUint32(e + 16, true); if (cdOff < base) throw new Error("zip directory too large");
  let o = cdOff - base; const list = [];
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(o + 10, true), csize = dv.getUint32(o + 20, true), size = dv.getUint32(o + 24, true), nl = dv.getUint16(o + 28, true), xl = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true), lo = dv.getUint32(o + 42, true);
    const name = new TextDecoder().decode(tail.subarray(o + 46, o + 46 + nl)); if (/\.obj$/i.test(name)) list.push({ name, method, csize, size, lo });
    o += 46 + nl + xl + cl;
  }
  valveDirCache = { at: Date.now(), list };
  return list;
}
async function valve(url) {
  try {
    const list = await valveDir();
    if (url.pathname === "/valve/guns") return json(list.map(g => ({ name: g.name, size: g.csize })));
    const g = list.find(x => x.name === url.searchParams.get("name"));
    if (!g || g.csize > 8000000) return json({ error: "No such gun." }, 404);
    const r = await fetch(VALVE_GUNS, { headers: { Range: `bytes=${g.lo}-${g.lo + 30 + 1024 + g.csize}` } });
    if (r.status !== 206) return json({ error: "Valve's server didn't answer." }, 502);
    const u = new Uint8Array(await r.arrayBuffer()), dv = new DataView(u.buffer), start = 30 + dv.getUint16(26, true) + dv.getUint16(28, true);
    return new Response(u.subarray(start, start + g.csize), { headers: { "content-type": "application/octet-stream", "x-method": String(g.method), "cache-control": "no-store" } });
  } catch (err) { return json({ error: String(err && err.message || err) }, 502); }
}

async function proxy(req, env, url) {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return json({ error: "Shared fields are not connected yet." }, 503);
  const rest = url.pathname.slice("/api/".length);
  const isRpc = /^rpc\/nl_[a-z_]+$/.test(rest) && req.method === "POST";
  const isRead = /^nl_(fields|checkpoints|layers|moments|bakes|songs)$/.test(rest) && req.method === "GET";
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

// Channels: public-domain films from the Prelinger Archives on archive.org (television, commercials, quizzes, contests
// and game shows), each with evenly spaced frames from archive.org's own thumbnails. Archive.org's images can't be read
// by other sites' pages, so the frames come through here.
let tvCache = null;
async function tvChannels() {
  if (tvCache && Date.now() - tvCache.at < 6 * 3600000) return tvCache.list;
  const q = 'collection:prelinger AND mediatype:movies AND (subject:television OR subject:"game shows" OR subject:quiz OR subject:quizzes OR subject:contests OR subject:commercials OR subject:robots OR subject:automation OR subject:computers OR subject:"outer space" OR subject:"space flight" OR subject:future OR subject:"science fiction" OR title:quiz OR title:contest OR title:television OR title:"game" OR title:robot OR title:space OR title:future OR title:tomorrow)';
  const r = await fetch("https://archive.org/advancedsearch.php?q=" + encodeURIComponent(q) + "&fl[]=identifier&fl[]=title&fl[]=year&fl[]=licenseurl&rows=80&sort[]=downloads+desc&output=json");
  const docs = ((await r.json()).response || {}).docs || [];
  const list = [];
  // public domain only, and no tobacco ads
  for (const d of docs.filter(d => /publicdomain|zero/i.test(String(d.licenseurl || "")) && !/cigar|tobacco|lucky strike|chesterfield|camel|marlboro|pall mall|old gold/i.test(String(d.title || "")))) {
    if (list.length >= 14) break;
    try {
      const m = await (await fetch("https://archive.org/metadata/" + encodeURIComponent(d.identifier) + "/files")).json();
      const thumbs = (m.result || []).map(f => f.name).filter(n => /\.thumbs\/[^/]+\.jpg$/i.test(n)).sort();
      if (thumbs.length < 12) continue;
      const n = Math.min(40, thumbs.length);
      list.push({ id: d.identifier, title: String(d.title || d.identifier).slice(0, 120), year: String(d.year || ""), frames: Array.from({ length: n }, (_, i) => thumbs[Math.floor(i * thumbs.length / n)]) });
    } catch (e) {}
  }
  if (list.length) tvCache = { at: Date.now(), list };
  return list;
}
async function tvList() {
  try { return json(await tvChannels()); } catch (err) { return json({ error: "archive.org didn't answer" }, 502); }
}
// ----- shows to study: public-domain game and quiz shows (and television programmes) on archive.org, each with a small
// MP4. The cable watches a few minutes of each, silently, to learn the formula: how long shots last, what kind they
// are, how they're lit and moved, when the crowd reacts, how the board is laid out, and what sits on screen.
let studyCache = null;
async function studyList() {
  if (studyCache && Date.now() - studyCache.at < 6 * 3600000) return studyCache.list;
  const q = '(subject:"game show" OR subject:"game shows" OR subject:"quiz show" OR subject:"quiz shows" OR subject:"television game shows" OR title:quiz OR title:"game show" OR subject:"television programs" OR subject:"variety shows") AND mediatype:movies AND licenseurl:*publicdomain*';
  const r = await fetch("https://archive.org/advancedsearch.php?q=" + encodeURIComponent(q) + "&fl[]=identifier&fl[]=title&fl[]=year&fl[]=licenseurl&rows=60&sort[]=downloads+desc&output=json");
  const docs = ((await r.json()).response || {}).docs || [], list = [];
  // old shows only: modern uploads sometimes carry a public-domain tag they shouldn't
  const old = d => (!d.year || Number(String(d.year).slice(0, 4)) < 1978) && !/syfy|\bS\d\dE\d\d\b|x264|1080p|720p|HDTV|WEB-?DL/i.test(String(d.title || "") + " " + d.identifier);
  for (const d of docs.filter(d => /publicdomain|zero/i.test(String(d.licenseurl || "")) && old(d) && !/cigar|tobacco|lucky strike|chesterfield|camel|marlboro|pall mall|old gold/i.test(String(d.title || "")))) {
    if (list.length >= 8) break;
    try {
      const m = await (await fetch("https://archive.org/metadata/" + encodeURIComponent(d.identifier) + "/files")).json();
      const mp4 = (m.result || []).filter(f => /\.mp4$/i.test(f.name) && Number(f.size || 0) > 0 && Number(f.size) < 400e6).sort((a, b) => Number(a.size) - Number(b.size))[0];
      if (!mp4 || /S\d\dE\d\d|x264|WEB|HDTV/i.test(mp4.name)) continue;
      list.push({ id: d.identifier, title: String(d.title || d.identifier).slice(0, 120), year: String(d.year || ""), file: mp4.name, size: Number(mp4.size), length: Number(mp4.length || 0) });
    } catch (e) {}
  }
  if (list.length) studyCache = { at: Date.now(), list };
  return list;
}
// a studied film's video, streamed through with its ranges (only films on the study list)
async function studyVid(req, url) {
  try {
    const id = url.searchParams.get("id") || "", f = url.searchParams.get("f") || "";
    const it = (await studyList()).find(c => c.id === id && c.file === f); if (!it) return json({ error: "No such film." }, 404);
    const h = {}; const range = req.headers.get("range"); if (range && /^bytes=\d*-\d*$/.test(range)) h.range = range;
    const r = await fetch("https://archive.org/download/" + encodeURIComponent(id) + "/" + f.split("/").map(encodeURIComponent).join("/"), { headers: h });
    if (!r.ok && r.status !== 206) return json({ error: "archive.org didn't answer" }, 502);
    const out = new Headers({ "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=86400" });
    for (const k of ["content-length", "content-range"]) { const v = r.headers.get(k); if (v) out.set(k, v); }
    return new Response(r.body, { status: r.status, headers: out });
  } catch (err) { return json({ error: "archive.org didn't answer" }, 502); }
}
async function tvImg(url) {
  try {
    const id = url.searchParams.get("id") || "", f = url.searchParams.get("f") || "";
    const ch = (await tvChannels()).find(c => c.id === id);
    if (!ch || !ch.frames.includes(f)) return json({ error: "No such frame." }, 404);
    const r = await fetch("https://archive.org/download/" + encodeURIComponent(id) + "/" + f.split("/").map(encodeURIComponent).join("/"), { cf: { cacheTtl: 86400, cacheEverything: true } });
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !/^image\/(jpeg|png)/.test(type)) return json({ error: "archive.org didn't answer" }, 502);
    const body = await r.arrayBuffer(); if (body.byteLength > 600000) return json({ error: "Frame too large." }, 413);
    return new Response(body, { headers: { "content-type": type, "cache-control": "public, max-age=86400" } });
  } catch (err) { return json({ error: "archive.org didn't answer" }, 502); }
}

// ----- live economic data for the Supply board: a few FRED series, fetched server-side (FRED has no CORS)
// chips made, cars made, car dealer sales (not seasonally adjusted, for the year's shape and the trend),
// car dealer inventory/sales, and GDP for the store's areas.
const FRED_IDS = new Set(["IPG3344S", "IPG3361T3S", "MRTSSM441USN", "AISRSA", "RSXFSN", "CANGSP", "TXNGSP", "NYNGSP", "FLNGSP", "ILNGSP"]);
async function fredData(url) {
  const ids = (url.searchParams.get("id") || "").split(",").filter(id => FRED_IDS.has(id)).slice(0, 10);
  if (!ids.length) return json({ error: "ask for one of: " + [...FRED_IDS].join(", ") }, 400);
  const out = {};
  await Promise.all(ids.map(async id => {
    try {
      const r = await fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + id, { cf: { cacheTtl: 43200, cacheEverything: true } });
      out[id] = r.ok ? parseFred(await r.text()) : null;
    } catch (e) { out[id] = null; }
  }));
  return new Response(JSON.stringify(out), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
function parseFred(text) {
  return text.trim().split("\n").slice(1).map(l => l.split(",")).filter(p => p.length > 1 && p[1] !== "" && p[1] !== ".").map(p => [p[0], +p[1]]).slice(-360);
}

