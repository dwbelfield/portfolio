/**
 * Visitor analytics for derekbelfield.com.
 *
 * Two layers, both in the ANALYTICS_DB D1 database:
 *
 * 1. Anonymous counts (site_daily). Every page view adds one to its day's total, its path, its referrer host, its
 *    UTM source and its country. A daily unique visitor is counted with a hash of IP + user agent + a salt that is
 *    thrown away after two days, so no visitor can be followed from one day to the next. No cookie, no IP stored.
 *    These count everyone, including EU visitors and people who send Global Privacy Control.
 *
 * 2. Company-level sessions, from the GTM engine's `visitors` module (worker/gtm, vendored from Mythener). It reads
 *    the network a visit comes from (Cloudflare's ASN and organisation for the IP) and names the company when the
 *    network belongs to one, never the person. Home ISPs, mobile carriers, VPNs and cloud hosts are classed and left
 *    unnamed. The module drops EU/EEA/UK/CH and unknown-country visits (no consent banner here), and visits that send
 *    GPC or DNT are never passed to it. Visits are kept 30 days, sessions 180 (the module's retention, run daily).
 *
 * Routes (run_worker_first in wrangler.jsonc sends them here):
 *   POST /api/v                 the page beacon (same-origin only)
 *   GET  /admin/visitors        the dashboard          ─┐ only for OWNER_EMAIL, verified from the Cloudflare
 *   GET  /admin/api/summary     the dashboard's data   ─┘ Access JWT (ACCESS_TEAM_DOMAIN, ACCESS_AUD)
 * Without ANALYTICS_DB every one of these answers 404 or 204 and nothing is recorded.
 */
import { createEngine, migrate, safeLogger } from "./gtm/index.mjs";
import visitors from "./gtm/visitors/module.mjs";
import dashboardHtml from "./dashboard.html";

const WORKSPACE = "derekbelfield";
const MAX_BODY = 4096;
const SITE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS site_daily (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, key))`,
  `CREATE TABLE IF NOT EXISTS site_seen (day TEXT NOT NULL, h TEXT NOT NULL, PRIMARY KEY (day, h))`,
  `CREATE TABLE IF NOT EXISTS site_salt (day TEXT PRIMARY KEY, salt TEXT NOT NULL)`,
];

const notFound = () => new Response("Not found", { status: 404 });
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const enabled = (env) => typeof env?.ANALYTICS_DB?.prepare === "function";

export const isAnalyticsPath = (pathname) =>
  pathname === "/api/v" || pathname === "/admin" || pathname.startsWith("/admin/");

// ── The engine: one per isolate, schema applied once per isolate (idempotent CREATE IF NOT EXISTS). ──
let ready = null;
function engineFor(env) {
  if (!ready) {
    ready = (async () => {
      await env.ANALYTICS_DB.batch(SITE_SCHEMA.map((sql) => env.ANALYTICS_DB.prepare(sql)));
      await migrate(env.ANALYTICS_DB, [visitors]);
      const engine = createEngine({ db: env.ANALYTICS_DB, ports: { logger: safeLogger(console) }, modules: [visitors], settings: {} });
      await engine.kernel.workspaces.ensure(WORKSPACE, { name: "derekbelfield.com" });
      return engine;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

// ── Helpers ──
const day = (d = new Date()) => d.toISOString().slice(0, 10);
async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const clip = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");
function cleanPath(value) {
  try {
    const url = new URL(clip(value, 2000), "https://x");
    return url.pathname.slice(0, 300) || "/";
  } catch {
    return null;
  }
}
function utm(value) {
  try {
    const source = new URL(clip(value, 2000), "https://x").searchParams.get("utm_source");
    return source ? source.toLowerCase().slice(0, 60) : null;
  } catch {
    return null;
  }
}
function referrerHost(value, ownHost) {
  try {
    const host = new URL(clip(value, 2000)).hostname.replace(/^www\./, "").toLowerCase();
    if (!host || host === ownHost.replace(/^www\./, "")) return null;
    return host.slice(0, 120);
  } catch {
    return null;
  }
}
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|monitor|curl\/|wget\/|python-|go-http-client/i;

async function saltFor(env, today) {
  const db = env.ANALYTICS_DB;
  await db.prepare("INSERT OR IGNORE INTO site_salt (day, salt) VALUES (?, ?)").bind(today, crypto.randomUUID()).run();
  const row = await db.prepare("SELECT salt FROM site_salt WHERE day = ?").bind(today).first();
  return row.salt;
}

// ── The beacon ──
async function beacon(request, env, ctx) {
  if (request.method !== "POST") return notFound();
  const url = new URL(request.url);
  // Same-origin only: a page on this site, not a script elsewhere.
  const origin = request.headers.get("origin");
  if (origin !== url.origin || request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY) return new Response(null, { status: 413 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response(null, { status: 413 });

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const ua = request.headers.get("user-agent") || "";
  const path = cleanPath(body?.u);
  if (!path || path.startsWith("/admin") || BOT.test(ua) || !ua) return new Response(null, { status: 204 });

  ctx.waitUntil(record(request, env, { body, ua, path, host: url.hostname }).catch((e) => console.error("analytics", e?.name || "error")));
  return new Response(null, { status: 204 });
}

async function record(request, env, { body, ua, path, host }) {
  const db = env.ANALYTICS_DB;
  const engine = await engineFor(env);
  const cf = request.cf ?? {};
  const today = day();
  const ip = request.headers.get("cf-connecting-ip") || "";
  const country = typeof cf.country === "string" && /^[A-Z]{2}$/.test(cf.country) ? cf.country : "XX";
  const ref = referrerHost(body?.r, host);
  const source = utm(body?.u);

  // Daily unique visitor, from a salted hash that can't be reversed or linked across days.
  const h = await sha256(`${await saltFor(env, today)}|${ip}|${ua}`);
  const seen = await db.prepare("INSERT OR IGNORE INTO site_seen (day, h) VALUES (?, ?)").bind(today, h).run();
  const firstToday = (seen.meta?.changes ?? 0) > 0;

  const bump = (kind, key) =>
    db.prepare("INSERT INTO site_daily (day, kind, key, count) VALUES (?, ?, ?, 1) ON CONFLICT (day, kind, key) DO UPDATE SET count = count + 1").bind(today, kind, key);
  const statements = [bump("total", "views"), bump("page", path), bump("country", country), bump("referrer", ref ?? "(direct)")];
  if (source) statements.push(bump("utm", source));
  if (firstToday) statements.push(bump("total", "visitors"), bump("entry", path), bump("visitor_country", country), bump("visitor_referrer", ref ?? "(direct)"));
  await db.batch(statements);

  // Company-level session through the GTM engine, unless the browser asked not to be tracked.
  const optedOut = request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1";
  if (optedOut) return;
  await engine.service("visitors").recordVisit(WORKSPACE, {
    ip: ip || undefined,
    asn: cf.asn,
    asOrganization: typeof cf.asOrganization === "string" ? cf.asOrganization : undefined,
    country: country === "XX" ? undefined : country,
    region: typeof cf.region === "string" ? cf.region : undefined,
    userAgent: ua,
    url: `https://${host}${path}${source ? `?utm_source=${encodeURIComponent(source)}` : ""}`,
    referrer: clip(body?.r, 2000) || undefined,
  });
}

// ── Owner check: the Cloudflare Access JWT, verified here (a header alone could be forged if Access were ever off). ──
let certs = { at: 0, keys: null };
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function ownerEmail(request, env) {
  const team = env.ACCESS_TEAM_DOMAIN, aud = env.ACCESS_AUD, owner = String(env.OWNER_EMAIL || "").toLowerCase();
  if (!team || !aud || !owner) return null;
  const token = request.headers.get("cf-access-jwt-assertion") || /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(request.headers.get("cookie") || "")?.[1];
  if (!token) return null;
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64url(h)));
    const payload = JSON.parse(new TextDecoder().decode(b64url(p)));
    if (header.alg !== "RS256") return null;
    if (Date.now() - certs.at > 3600_000 || !certs.keys) {
      const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
      certs = { at: Date.now(), keys: (await res.json()).keys };
    }
    const jwk = certs.keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
    const audOk = Array.isArray(payload.aud) ? payload.aud.includes(aud) : payload.aud === aud;
    const now = Date.now() / 1000;
    if (!ok || !audOk || payload.iss !== `https://${team}` || !(payload.exp > now)) return null;
    return String(payload.email || "").toLowerCase() === owner ? owner : null;
  } catch {
    return null;
  }
}

// ── The dashboard's data ──
async function summary(env, days) {
  const db = env.ANALYTICS_DB;
  const engine = await engineFor(env);
  const since = day(new Date(Date.now() - (days - 1) * 86400_000));
  const sinceIso = `${since}T00:00:00.000Z`;

  const series = (await db.prepare("SELECT day, key, count FROM site_daily WHERE kind = 'total' AND day >= ? ORDER BY day").bind(since).all()).results;
  const top = async (kind, limit = 15) =>
    (await db.prepare("SELECT key, SUM(count) AS count FROM site_daily WHERE kind = ? AND day >= ? GROUP BY key ORDER BY count DESC LIMIT ?").bind(kind, since, limit).all()).results;

  const companies = (
    await db
      .prepare(
        `SELECT COALESCE(company_name, organisation) AS name, network_class AS kind, COUNT(*) AS sessions, SUM(page_views) AS views,
                MAX(last_at) AS last, GROUP_CONCAT(DISTINCT country) AS countries
         FROM gtm_visitors_sessions WHERE workspace_id = ? AND started_at >= ? AND network_class IN ('business', 'education')
           AND COALESCE(company_name, organisation) IS NOT NULL
         GROUP BY name ORDER BY last DESC LIMIT 50`,
      )
      .bind(WORKSPACE, sinceIso)
      .all()
  ).results;

  const networks = (
    await db
      .prepare(
        `SELECT COALESCE(network_class, 'unknown') AS kind, COUNT(*) AS sessions FROM gtm_visitors_sessions
         WHERE workspace_id = ? AND started_at >= ? GROUP BY kind ORDER BY sessions DESC`,
      )
      .bind(WORKSPACE, sinceIso)
      .all()
  ).results;

  const recent = (
    await db
      .prepare(
        `SELECT started_at AS at, COALESCE(company_name, organisation) AS org, network_class AS kind, country, page_views AS views, pages
         FROM gtm_visitors_sessions WHERE workspace_id = ? AND started_at >= ? ORDER BY started_at DESC LIMIT 40`,
      )
      .bind(WORKSPACE, sinceIso)
      .all()
  ).results.map((r) => {
    let pages = [];
    try {
      pages = JSON.parse(r.pages).map((p) => (typeof p === "string" ? p : p.path ?? p.url ?? "")).filter(Boolean);
    } catch {}
    return { ...r, pages: pages.slice(0, 12).map((p) => cleanPath(p) ?? p) };
  });

  const stats = await engine.service("visitors").stats(WORKSPACE, { days: Math.min(days, 180) });
  return {
    days,
    since,
    series,
    pages: await top("page"),
    entries: await top("entry"),
    referrers: await top("referrer"),
    utm: await top("utm"),
    countries: await top("visitor_country", 20),
    companies,
    networks,
    recent,
    engine: { sessions: stats.sessions, dropped: stats.dropped },
  };
}

// ── Entry points ──
export async function handleAnalytics(request, env, ctx) {
  const { pathname, searchParams } = new URL(request.url);
  if (!enabled(env)) return pathname === "/api/v" ? new Response(null, { status: 204 }) : notFound();
  if (pathname === "/api/v") return beacon(request, env, ctx);

  // Everything under /admin is the owner's alone; anyone else sees the site's 404.
  if (!(await ownerEmail(request, env))) return env.ASSETS.fetch(new Request(new URL("/__not_found__", request.url)));
  if (request.method !== "GET") return notFound();
  if (pathname === "/admin" || pathname === "/admin/" || pathname === "/admin/visitors" || pathname === "/admin/visitors/") {
    return new Response(dashboardHtml, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" },
    });
  }
  if (pathname === "/admin/api/summary") {
    const days = Math.max(1, Math.min(180, Number(searchParams.get("days")) || 30));
    return json(await summary(env, days));
  }
  return notFound();
}

// Daily: the visitors module's retention (visits 30 days, sessions 180) and the anonymous layer's old salts and hashes.
export async function analyticsScheduled(env) {
  if (!enabled(env)) return;
  const engine = await engineFor(env);
  await engine.tick();
  const cutoff = day(new Date(Date.now() - 2 * 86400_000));
  await env.ANALYTICS_DB.batch([
    env.ANALYTICS_DB.prepare("DELETE FROM site_seen WHERE day < ?").bind(cutoff),
    env.ANALYTICS_DB.prepare("DELETE FROM site_salt WHERE day < ?").bind(cutoff),
  ]);
}
