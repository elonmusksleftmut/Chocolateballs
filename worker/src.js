// Hexfield on hexfield.org.
// Serves the page and passes shared-field calls through to Supabase, so the key stays server-side.
// Vars: SUPABASE_URL (plain) and SUPABASE_KEY (secret, the project's publishable or anon key).
// build.mjs replaces __PAGE__ with the page HTML.

const PAGE = __PAGE__;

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
    "connect-src 'self'",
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
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(req.method === "HEAD" ? null : PAGE, { headers: PAGE_HEADERS });
    }
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  },
};

async function proxy(req, env, url) {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return json({ error: "Shared fields are not connected yet." }, 503);
  const rest = url.pathname.slice("/api/".length);
  const isRpc = /^rpc\/nl_[a-z_]+$/.test(rest) && req.method === "POST";
  const isRead = /^nl_(fields|checkpoints|layers|moments)$/.test(rest) && req.method === "GET";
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
