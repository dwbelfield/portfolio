/**
 * Sign-in with Mochlos for the admin, built by hand as https://mochlos.dev/connect.md lays it out: OpenID Connect,
 * authorization code flow with PKCE (S256), a public client, so there is no client secret anywhere.
 *
 * Off unless ADMIN_SIGN_IN is "mochlos" (wrangler.jsonc). Off, every route here is the site's 404, no cookie is ever
 * set and /admin stays behind Cloudflare Access as before. On, analytics.mjs asks signedIn() who is there.
 *
 * Routes (run_worker_first in wrangler.jsonc sends /auth/* here):
 *   GET  /auth/login?next=/admin/…   start: makes state, nonce and a PKCE verifier, keeps them in a ten-minute cookie,
 *                                    and sends the browser to <issuer>/oauth/authorize
 *   GET  /auth/callback              the return address registered in Mochlos. Checks state and iss, trades the code
 *                                    for an id_token, checks that (signature, iss, aud, exp, nonce), and starts a session
 *   POST /auth/logout                ends the session (same-origin only)
 *   GET  /auth/signed-out            says so, with the way back in
 *
 * Two cookies, both HttpOnly, Secure, SameSite=Lax, Path=/, host-only (the __Host- prefix; on localhost, where the
 * prefix has no meaning, the same names without it):
 *   __Host-signin    ten minutes, from /auth/login until the callback clears it. state, nonce, verifier, and the page
 *                    to come back to. Set for anyone who starts a sign-in, so also for a stranger who opens /admin.
 *   __Host-session   thirty days, only after a sign-in the owner check accepted. A random id; the database holds its
 *                    SHA-256 (site_signin), so a copy of the database opens nothing.
 *
 * Who the owner is: a person at Mochlos, by their permanent id (`sub`), not an address. The first sign-in whose
 * verified email is OWNER_EMAIL claims the admin (site_owner); after that only that `sub` opens it, whatever address it
 * carries by then. There is one user, so there are no screens for inviting or removing people, and nothing here calls
 * Mochlos's user management (which would need a key). docs/sign-in-setup.md says how to hand the admin to another account.
 *
 * Mochlos keeps no session of its own: signing out is ending this one.
 */
const FLOW_SECONDS = 600; // connect.md: the cookie that carries state, nonce and verifier lasts ten minutes
const SESSION_DAYS = 30; // connect.md: thirty days at most
const KEYS_FRESH_MS = 3600_000, KEYS_RETRY_MS = 60_000, CALL_TIMEOUT_MS = 10_000, MAX_JWT = 16_384;
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes, base64url
const SCHEMA = [
  // The owner, keyed by Mochlos's `sub`. One row: the insert below only ever fills an empty table.
  `CREATE TABLE IF NOT EXISTS site_owner (sub TEXT PRIMARY KEY, email TEXT NOT NULL, bound_at TEXT NOT NULL)`,
  // Sessions. `id` is the SHA-256 of the cookie's value.
  `CREATE TABLE IF NOT EXISTS site_signin (id TEXT PRIMARY KEY, sub TEXT NOT NULL, email TEXT NOT NULL, name TEXT, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`,
];

const encoder = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unB64url = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const random = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async (text) => crypto.subtle.digest("SHA-256", encoder.encode(text));
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sameText = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const jsonPart = (part) => {
  try {
    const value = JSON.parse(new TextDecoder().decode(unB64url(part)));
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

// ── Configuration ──
const config = (env) => ({ issuer: String(env?.MOCHLOS_ISSUER || ""), clientId: String(env?.MOCHLOS_CLIENT_ID || "") });
/** Is /admin guarded by Mochlos sign-in? Needs the switch, both values, and the database the sessions live in. */
export const signInOn = (env) =>
  env?.ADMIN_SIGN_IN === "mochlos" && /^https:\/\/[^/\s]+$/.test(config(env).issuer) && /^[\w-]{1,100}$/.test(config(env).clientId) && typeof env?.ANALYTICS_DB?.prepare === "function";
export const isSignInPath = (pathname) => pathname === "/auth" || pathname.startsWith("/auth/");
const local = (url) => url.hostname === "localhost" || url.hostname === "127.0.0.1";
/** The return address: this site's own origin, then /auth/callback. It must be entered in Mochlos character for character. */
export const returnAddress = (url) => `${url.origin}/auth/callback`;

// ── Cookies ──
const names = (url) => {
  const prefix = url.protocol === "https:" ? "__Host-" : "";
  return { flow: `${prefix}signin`, session: `${prefix}session` };
};
const cookie = (name, value, seconds) => `${name}=${value}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=Lax`;
function cookieOf(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return "";
}

/**
 * The page to come back to after signing in. Only a path on this site: it starts with one "/", never "//" or "/\",
 * and still does once the browser's own reading of it (dot segments, stripped tabs and newlines) is applied.
 * Anything else, and the sign-in routes themselves, become /admin.
 */
export function safeNext(value, origin) {
  const own = /^\/(?![/\\])/;
  if (typeof value !== "string" || value.length > 300 || !own.test(value) || /[\x00-\x1f\x7f\\]/.test(value)) return "/admin";
  try {
    const to = new URL(value, origin);
    const path = to.pathname + to.search;
    if (to.origin !== origin || !own.test(path) || isSignInPath(to.pathname)) return "/admin";
    return path;
  } catch {
    return "/admin";
  }
}

// ── Pages: plain words and one way on, in the admin's look. No script; styles inline. ──
const HEADERS = {
  "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
const STYLE = `*{box-sizing:border-box;margin:0;padding:0}html{background:#0a0c0e;color-scheme:dark}
body{min-height:100vh;display:grid;place-items:center;padding:24px;color:#f5f6f7;font:400 15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;background:linear-gradient(#131619,#0a0c0e)}
main{width:min(420px,100%);padding:32px 30px;border-radius:28px;border:1px solid rgba(255,255,255,.07);background:linear-gradient(180deg,#20272d,#15191d);box-shadow:0 26px 50px -26px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.07)}
h1{font-size:1.75rem;font-weight:500;line-height:1.15;letter-spacing:-.03em}p{margin-top:12px;color:#c9d1d8;overflow-wrap:anywhere}
nav{display:flex;align-items:center;flex-wrap:wrap;gap:14px 20px;margin-top:28px}
a{color:#c9d1d8;text-decoration:underline;text-decoration-color:rgba(255,255,255,.3);text-underline-offset:3px}a:hover{text-decoration-color:#e3a008}
a.go{display:inline-flex;align-items:center;height:44px;padding:0 20px;border-radius:999px;background:#f5f6f7;color:#111315;font-weight:500;text-decoration:none}a.go:hover{background:#fff}
a:focus-visible{outline:2px solid #e3a008;outline-offset:3px;border-radius:10px}`;
function page(status, { title, words = "", action, next = "/admin" }, cookies = []) {
  const headers = new Headers(HEADERS);
  for (const c of cookies) headers.append("set-cookie", c);
  const login = next === "/admin" ? "/auth/login" : `/auth/login?next=${encodeURIComponent(next)}`;
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#131619"><title>${esc(title)} · derekbelfield.com</title><style>${STYLE}</style></head>` +
      `<body><main><h1>${esc(title)}</h1>${words ? `<p>${esc(words)}</p>` : ""}<nav><a class="go" href="${esc(login)}">${esc(action)}</a><a href="/">Back to the site</a></nav></main></body></html>`,
    { status, headers },
  );
}
const redirect = (location, cookies = [], status = 302) => {
  const headers = new Headers({ location, "cache-control": "no-store", "referrer-policy": "no-referrer" });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status, headers });
};
const notFound = (request, env) =>
  typeof env?.ASSETS?.fetch === "function" ? env.ASSETS.fetch(new Request(new URL("/__not_found__", request.url))) : new Response("Not found", { status: 404 });

// ── Mochlos's signing keys, read from <issuer>/oauth/jwks ──
// Kept an hour per Worker instance. Read again when old, or when a token names a key not seen yet (a rotation), but
// then at most once a minute, so made-up key names cannot become a stream of requests to Mochlos.
const keyrings = new Map();
async function keyOf(issuer, kid, now) {
  let ring = keyrings.get(issuer);
  if (!ring) keyrings.set(issuer, (ring = { keys: new Map(), readAt: null, triedAt: null }));
  const fresh = () => ring.readAt !== null && now - ring.readAt < KEYS_FRESH_MS;
  if ((!fresh() || !ring.keys.has(kid)) && (ring.triedAt === null || now - ring.triedAt >= KEYS_RETRY_MS)) {
    ring.triedAt = now;
    try {
      const res = await fetch(`${issuer}/oauth/jwks`, { headers: { accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
      const body = res.ok ? await res.json() : null;
      const keys = new Map();
      for (const jwk of Array.isArray(body?.keys) ? body.keys.slice(0, 20) : []) {
        if (jwk?.kty !== "RSA" || typeof jwk.kid !== "string" || !jwk.kid) continue;
        try {
          keys.set(jwk.kid, await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
        } catch {} // not a usable key
      }
      if (keys.size) Object.assign(ring, { keys, readAt: now });
    } catch {} // keys already held, if still fresh, are used below
  }
  return fresh() ? (ring.keys.get(kid) ?? null) : null;
}

/**
 * The claims of an id_token, or null unless every check passes: an RS256 signature by one of the issuer's published
 * keys, `iss` the issuer, `aud` this client, `exp` still ahead, `nonce` the one this browser was given, and a `sub`.
 */
export async function readIdToken(token, { issuer, clientId, nonce, now = Date.now() }) {
  if (typeof token !== "string" || token.length > MAX_JWT) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const header = jsonPart(parts[0]), claims = jsonPart(parts[1]);
  if (!header || !claims || header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) return null;
  try {
    const key = await keyOf(issuer, header.kid, now);
    if (!key || !(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unB64url(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`)))) return null;
  } catch {
    return null;
  }
  if (claims.iss !== issuer || claims.aud !== clientId) return null;
  if (!Number.isFinite(claims.exp) || claims.exp * 1000 <= now) return null;
  if (!nonce || !sameText(claims.nonce, nonce)) return null;
  if (typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 200) return null;
  return claims;
}

// ── The database ──
let made = null; // the tables, made once per Worker instance, and only by a sign-in that got as far as needing them
async function schema(db) {
  if (made !== db) {
    await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
    made = db;
  }
}
const iso = (ms) => new Date(ms).toISOString();

/**
 * Who is signed in: { sub, email } for a session that is in date and belongs to the owner, otherwise null.
 * Read from the database every time, so signing out, or the daily sweep, ends a session at once.
 */
export async function signedIn(request, env, now = Date.now()) {
  if (!signInOn(env)) return null;
  const token = cookieOf(request, names(new URL(request.url)).session);
  if (!TOKEN.test(token)) return null;
  try {
    const row = await env.ANALYTICS_DB.prepare("SELECT s.sub, s.email FROM site_signin s JOIN site_owner o ON o.sub = s.sub WHERE s.id = ? AND s.expires_at > ?")
      .bind(hex(await sha256(token)), iso(now)).first();
    return row ? { sub: row.sub, email: row.email } : null;
  } catch {
    return null; // no table yet: nobody has signed in
  }
}

/** A signed-out visit to a page of the admin: on to sign in, and back to that page afterwards. */
export function toSignIn(request) {
  const url = new URL(request.url);
  const next = safeNext(url.pathname + url.search, url.origin);
  return redirect(next === "/admin" ? "/auth/login" : `/auth/login?next=${encodeURIComponent(next)}`);
}

// ── The start route ──
async function start(url, env) {
  const { issuer, clientId } = config(env);
  const state = random(), nonce = random(), verifier = random(); // the verifier: 43 characters of A-Z a-z 0-9 - _
  const next = safeNext(url.searchParams.get("next") ?? "/admin", url.origin);
  const to = new URL(`${issuer}/oauth/authorize`);
  to.search = new URLSearchParams({
    client_id: clientId, redirect_uri: returnAddress(url), response_type: "code", scope: "openid email profile",
    state, nonce, code_challenge: b64url(await sha256(verifier)), code_challenge_method: "S256",
  }).toString();
  return redirect(to.href, [cookie(names(url).flow, [state, nonce, verifier, b64url(encoder.encode(next))].join("."), FLOW_SECONDS)]);
}
function readFlow(value, origin) {
  const [state, nonce, verifier, next, extra] = String(value || "").split(".");
  if (extra !== undefined || ![state, nonce, verifier].every((v) => TOKEN.test(v ?? "")) || !/^[A-Za-z0-9_-]{1,400}$/.test(next ?? "")) return null;
  try {
    return { state, nonce, verifier, next: safeNext(new TextDecoder().decode(unB64url(next)), origin) };
  } catch {
    return null;
  }
}

// ── The return route ──
async function finish(request, url, env, now) {
  const { issuer, clientId } = config(env), name = names(url), ask = url.searchParams;
  const clear = [cookie(name.flow, "", 0)]; // the cookie is spent whatever happens next
  const held = readFlow(cookieOf(request, name.flow), url.origin);
  if (!held) return page(400, { title: "Sign-in ran out", words: "It took longer than ten minutes, or it was started in another browser.", action: "Sign in again" }, clear);
  const failed = (words) => page(400, { title: "Sign-in did not finish", words, action: "Try again", next: held.next }, clear);
  // Nothing in the address is believed until the state is this browser's own and the answer names Mochlos as its sender.
  if (!sameText(ask.get("state") ?? "", held.state) || ask.get("iss") !== issuer) return failed("The answer did not match the sign-in this browser started.");
  if (ask.has("error")) return failed((ask.get("error_description") || "Mochlos did not sign you in.").slice(0, 200));
  const code = ask.get("code") ?? "";
  if (!code || code.length > 500) return failed("The answer from Mochlos carried no code.");

  // The code for a signed statement of who signed in. From here, server to server: a code works once, for a minute.
  let answer = null;
  try {
    const res = await fetch(`${issuer}/oauth/token`, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: returnAddress(url), client_id: clientId, code_verifier: held.verifier }).toString(),
    });
    answer = res.ok ? await res.json() : null;
  } catch {}
  if (!answer) return failed("Mochlos did not accept the code. It may have been used already, or run out.");
  const claims = await readIdToken(answer.id_token, { issuer, clientId, nonce: held.nonce, now });
  const email = typeof claims?.email === "string" ? claims.email.toLowerCase().slice(0, 320) : "";
  if (!claims || !email || claims.email_verified === false) return failed("The statement from Mochlos of who signed in could not be confirmed.");

  // The owner check. An empty table is claimed by the first sign-in from OWNER_EMAIL, in one statement so two cannot both win.
  const db = env.ANALYTICS_DB, wanted = String(env.OWNER_EMAIL || "").toLowerCase();
  await schema(db);
  if (wanted && email === wanted) {
    await db.prepare("INSERT INTO site_owner (sub, email, bound_at) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM site_owner)").bind(claims.sub, email, iso(now)).run();
  }
  const owner = await db.prepare("SELECT sub FROM site_owner LIMIT 1").first();
  if (owner?.sub !== claims.sub) {
    const words = owner && email === wanted
      ? `You signed in as ${email}, but with a different Mochlos account from the one the admin was set up with.`
      : `You signed in as ${email}. The admin opens only for the site's owner.`;
    return page(403, { title: "Not the owner's account", words, action: "Use another account", next: held.next }, clear);
  }

  // The site's own session.
  const id = random(), fullName = typeof claims.name === "string" ? claims.name.slice(0, 200) : null;
  await db.batch([
    db.prepare("INSERT INTO site_signin (id, sub, email, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(hex(await sha256(id)), claims.sub, email, fullName, iso(now), iso(now + SESSION_DAYS * 86400_000)),
    db.prepare("DELETE FROM site_signin WHERE expires_at < ?").bind(iso(now)),
  ]);
  return redirect(held.next, [...clear, cookie(name.session, id, SESSION_DAYS * 86400)]);
}

// ── Signing out ──
async function signOut(request, url, env) {
  // Only from this site's own pages: another site must not be able to sign the owner out.
  if (request.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403 });
  const name = names(url), token = cookieOf(request, name.session);
  if (TOKEN.test(token)) {
    try {
      await env.ANALYTICS_DB.prepare("DELETE FROM site_signin WHERE id = ?").bind(hex(await sha256(token))).run();
    } catch {} // no table: no session to end
  }
  return redirect("/auth/signed-out", [cookie(name.session, "", 0)], 303);
}

// ── Entry points ──
export async function handleSignIn(request, env, ctx, now = Date.now()) {
  if (!signInOn(env)) return notFound(request, env);
  const url = new URL(request.url);
  // The cookies are Secure, so a plain-http request could never finish; send it to https (this machine is let through).
  if (url.protocol !== "https:" && !local(url)) return redirect(`https://${url.host}${url.pathname}${url.search}`, [], 308);
  const route = `${request.method} ${url.pathname.replace(/(.)\/+$/, "$1")}`;
  try {
    switch (route) {
      case "GET /auth/login":
        return await start(url, env);
      case "GET /auth/callback":
        return await finish(request, url, env, now);
      case "POST /auth/logout":
        return await signOut(request, url, env);
      case "GET /auth/signed-out":
        return page(200, { title: "Signed out", action: "Sign in" });
      default:
        return notFound(request, env);
    }
  } catch (error) {
    console.error("sign-in", error?.name || "error");
    return page(500, { title: "Sign-in did not finish", words: "Something went wrong on this site's side.", action: "Try again" }, [cookie(names(url).flow, "", 0)]);
  }
}

/** Daily: sessions that have run out. */
export async function signInScheduled(env, now = Date.now()) {
  if (!signInOn(env)) return;
  try {
    await env.ANALYTICS_DB.prepare("DELETE FROM site_signin WHERE expires_at < ?").bind(iso(now)).run();
  } catch {} // no table: nothing to sweep
}
