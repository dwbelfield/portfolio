/**
 * Visitor analytics for derekbelfield.com.
 *
 * Three layers, all in the ANALYTICS_DB D1 database:
 *
 * 1. Anonymous counts (site_daily). Every page view adds one to its day's total, its path, its referrer host, its
 *    campaign tags and its country; each day's first view from a visitor also counts their channel, device, browser
 *    and system. Time on page, pages read to the end, clicks on outside links and missing pages are counted the same
 *    way. A daily unique visitor is counted with a hash of IP + user agent + a salt that is thrown away after two
 *    days, so no visitor can be followed from one day to the next. No cookie, no IP stored. These count everyone,
 *    including EU visitors and people who send Global Privacy Control.
 *
 * 2. Company-level sessions, from the GTM engine's `visitors` module (worker/gtm, vendored from Mythener). It reads
 *    the network a visit comes from (Cloudflare's ASN and organisation for the IP) and groups a visitor's page views
 *    into a session. The module drops EU/EEA/UK/CH and unknown-country visits (no consent banner here), and visits
 *    that send GPC or DNT are never passed to it. Visits are kept 30 days, sessions 180 (the module's retention).
 *
 * 3. Session detail (site_sessions), written only for a session the module kept, so the same consent rules hold.
 *    Town and state, device, source, and the best company name the free public sources support (identify.mjs): the
 *    internet registry's record of who the address block is assigned to, and the address's reverse DNS domain. And
 *    the person, only when the visit arrived through a link Derek made for them (site_links, `?ref=<code>`).
 *    Each of these sessions also carries a returning-visitor key (`v`): a one-way code of the address and the kind of
 *    device, browser, system and language, so the admin can show a visitor who comes back as one visitor. Unlike the
 *    daily hash of layer 1 it does not change from day to day; it lives and dies with the session row (180 days).
 *    A booking made on /book carries the same key (booking.mjs), so the name someone typed there shows on their sessions.
 *
 * The owner's own visits are left out (site_own). Opening an admin page records a one-way code of his address and his
 * returning-visitor key; a page view, time or click from either is dropped before anything is counted. "This is me" on
 * a visit in the admin adds that visitor's key by hand (report.mjs), which also hides what they already did.
 *
 * What the beacon cannot see (crawlers, link previews, browsers that block the script) comes from Cloudflare's own
 * totals, in edge.mjs. The two never overlap: the beacon counts only what edge.mjs's agentOf() calls a browser, and
 * edge.mjs lists by name only what it does not. Each first page load of a document is also counted on its own here
 * (site_daily 'load': 'counted', or 'own' for the owner's), so Cloudflare's browser total can be set against it.
 *
 * A browser on a cloud or data-centre network is most likely driven by a program (edge.mjs, automatedBrowser). It is
 * counted apart (site_daily 'auto'), never in the visitor figures; its session is kept, marked `auto`, and the admin
 * lists it under Leads → Visitors → Automated. A session that opened a personal link or booked a call is a person whatever
 * its network (report.mjs).
 *
 * Routes (run_worker_first in wrangler.jsonc sends them here):
 *   POST /api/v                 the page beacon (same-origin only): a view, time on a page, or a click
 *   GET  /admin, /admin/<page>      the admin pages     ─┐ only for OWNER_EMAIL, verified from the Cloudflare
 *   *    /admin/api/…              its data (report.mjs) ─┘ Access JWT (ACCESS_TEAM_DOMAIN, ACCESS_AUD); or, with
 *                                  ADMIN_SIGN_IN "mochlos", only for the owner's Mochlos sign-in (signin.mjs)
 * The bookings on the Leads screen are here too, for the owner check; their data is booking.mjs's. Likewise what
 * Cloudflare saw, on Health (edge.mjs).
 * Without ANALYTICS_DB every one of these answers 404 or 204 and nothing is recorded.
 */
import { createEngine, migrate, safeLogger } from "./gtm/index.mjs";
import visitors from "./gtm/visitors/module.mjs";
import { parseIp, isPublicIp, canonicalIp } from "./gtm/visitors/net.mjs";
import { browserOf, channelOf, ipHex, cacheRange, registryLookup, reverseDns, nameCompany } from "./identify.mjs";
import { leads, content, outreach, upkeep, sessions, sessionDetail, createLink, deleteLink, addWatch, removeWatch, markOwn } from "./report.mjs";
import { WORKSPACE, day, clip, cleanPath } from "./shared.mjs";
import { bookingState, lookupState, ownerCancel, ownerBrief, bookingSchema } from "./booking.mjs";
import { returningKey, addressCode, optedOut } from "./visitor-key.mjs";
import { adminPage, MOVED } from "./admin/index.mjs";
import { agentOf, automatedBrowser, edgeConfig, edgeReport, edgeSchema, pullEdge } from "./edge.mjs";
import { signInOn, signedIn, toSignIn } from "./signin.mjs";

const MAX_BODY = 4096;
const SESSION_DAYS = 180;
const SITE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS site_daily (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, key))`,
  `CREATE TABLE IF NOT EXISTS site_seen (day TEXT NOT NULL, h TEXT NOT NULL, PRIMARY KEY (day, h))`,
  `CREATE TABLE IF NOT EXISTS site_salt (day TEXT PRIMARY KEY, salt TEXT NOT NULL)`,
  // One row per engine session. `k` is the day's visitor hash, kept two days so a later time or click beacon finds its session.
  // `v` is the returning-visitor key (visitor-key.mjs), kept as long as the row.
  `CREATE TABLE IF NOT EXISTS site_sessions (
     session_id TEXT PRIMARY KEY, started_at TEXT NOT NULL, k TEXT, v TEXT, city TEXT, region TEXT, timezone TEXT, device TEXT, browser TEXT, os TEXT,
     referrer TEXT, channel TEXT, utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, entry TEXT, asn INTEGER, as_org TEXT, net_class TEXT,
     net_name TEXT, net_org TEXT, net_type TEXT, net_place TEXT, rdns_domain TEXT, line TEXT,
     company TEXT, company_domain TEXT, company_source TEXT, company_kind TEXT, link_id TEXT,
     engaged_seconds INTEGER NOT NULL DEFAULT 0, events TEXT NOT NULL DEFAULT '[]', auto INTEGER)`,
  `CREATE INDEX IF NOT EXISTS site_sessions_k ON site_sessions (k)`,
  `CREATE INDEX IF NOT EXISTS site_sessions_company ON site_sessions (company, started_at)`,
  `CREATE INDEX IF NOT EXISTS site_sessions_link ON site_sessions (link_id)`,
  // Registry answers, remembered by address range (public data about networks, no visitor in it).
  `CREATE TABLE IF NOT EXISTS site_netcache (v INTEGER NOT NULL, lo TEXT NOT NULL, hi TEXT NOT NULL, data TEXT NOT NULL, expires_at TEXT NOT NULL, PRIMARY KEY (v, lo, hi))`,
  // Links Derek made for one person each: /some/page?ref=<id>.
  `CREATE TABLE IF NOT EXISTS site_links (id TEXT PRIMARY KEY, name TEXT NOT NULL, company TEXT, note TEXT, path TEXT NOT NULL DEFAULT '/', created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS site_watch (term TEXT PRIMARY KEY, created_at TEXT NOT NULL)`,
  // Secrets the Worker makes for itself and keeps: the key the returning-visitor code is hashed under.
  `CREATE TABLE IF NOT EXISTS site_keys (name TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  // The owner himself: 'a' a code of an address he opened the admin from, 'v' a returning-visitor key that is his (learned
  // the same way, or marked "This is me"), 's' one session marked by hand that has no key.
  `CREATE TABLE IF NOT EXISTS site_own (kind TEXT NOT NULL, k TEXT NOT NULL, seen_at TEXT NOT NULL, PRIMARY KEY (kind, k))`,
];
// Columns added after a table first shipped. CREATE IF NOT EXISTS leaves an existing table as it is, so each is added
// here, once per isolate; on a database that already has it the statement fails and is ignored.
const SITE_COLUMNS = [["site_sessions", "v TEXT"], ["site_sessions", "auto INTEGER"]];
const SITE_INDEXES = [`CREATE INDEX IF NOT EXISTS site_sessions_v ON site_sessions (v)`];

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
      for (const [table, column] of SITE_COLUMNS) await env.ANALYTICS_DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column}`).run().catch(() => {});
      await env.ANALYTICS_DB.batch(SITE_INDEXES.map((sql) => env.ANALYTICS_DB.prepare(sql)));
      await markAutomated(env.ANALYTICS_DB);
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

// Sessions from before `auto` existed: decide each one once, by the same rule the beacon uses.
async function markAutomated(db) {
  const { results } = await db.prepare("SELECT session_id AS id, net_class AS netClass, as_org AS asOrganization, browser, os FROM site_sessions WHERE auto IS NULL LIMIT 500").all();
  if (!results?.length) return;
  const marks = JSON.stringify(results.map((r) => [r.id, automatedBrowser(r) ? 1 : 0]));
  await db.prepare(`UPDATE site_sessions SET auto = (SELECT json_extract(j.value, '$[1]') FROM json_each(?1) AS j WHERE json_extract(j.value, '$[0]') = session_id)
                    WHERE session_id IN (SELECT json_extract(j.value, '$[0]') FROM json_each(?1) AS j)`).bind(marks).run();
}

// ── Helpers ──
/** Is this request a browser most likely driven by a program: one on a cloud or data-centre network? */
function automated(request, ua) {
  const cf = request.cf ?? {}, asOrganization = typeof cf.asOrganization === "string" ? cf.asOrganization : "";
  return automatedBrowser({ netClass: nameCompany({ asn: cf.asn, asOrganization }).netClass, asOrganization, ...browserOf(ua) });
}
async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function queryOf(value) {
  try {
    return new URL(clip(value, 2000), "https://x").searchParams;
  } catch {
    return new URLSearchParams();
  }
}
// A campaign tag or link code: short, lowercase, nothing that could carry a sentence.
const tag = (value) => {
  const t = String(value ?? "").trim().toLowerCase().slice(0, 60);
  return /^[a-z0-9][a-z0-9._-]*$/.test(t) ? t : null;
};
function referrerHost(value, ownHost) {
  try {
    const host = new URL(clip(value, 2000)).hostname.replace(/^www\./, "").toLowerCase();
    if (!host || host === ownHost.replace(/^www\./, "")) return null;
    return host.slice(0, 120);
  } catch {
    return null;
  }
}

async function saltFor(env, today) {
  const db = env.ANALYTICS_DB;
  await db.prepare("INSERT OR IGNORE INTO site_salt (day, salt) VALUES (?, ?)").bind(today, crypto.randomUUID()).run();
  const row = await db.prepare("SELECT salt FROM site_salt WHERE day = ?").bind(today).first();
  return row.salt;
}
// Today's visitor hash: can't be reversed, and can't be linked to another day's.
async function visitorHash(request, env, ua, today) {
  return sha256(`${await saltFor(env, today)}|${request.headers.get("cf-connecting-ip") || ""}|${ua}`);
}
// The returning-visitor key (`v`) is made in visitor-key.mjs. Here it is written only on a session the visitors module
// kept, so the consent rules hold for it: never for the EU, EEA, UK or Switzerland, GPC or DNT.
// ── The owner's own visits ──
const OWN_ADDRESS_DAYS = 90;
let own = { at: 0, set: null }; // site_own, re-read at most once a minute per isolate
const remembered = new Map(); // what this isolate last wrote, so an afternoon in the admin is one write an hour
function whoIs(request) {
  const parsed = parseIp(request.headers.get("cf-connecting-ip") || "");
  return { address: parsed && isPublicIp(parsed) ? parsed : null, seenWith: browserOf(request.headers.get("user-agent") || "") };
}
/** Is this request the owner's: from an address he opened the admin on, or a browser whose key is marked his? */
async function isOwn(request, env) {
  try {
    const { address, seenWith } = whoIs(request);
    if (!address) return false;
    if (!own.set || Date.now() - own.at > 60_000) {
      const { results } = await env.ANALYTICS_DB.prepare("SELECT kind, k FROM site_own WHERE kind IN ('a', 'v')").all();
      own = { at: Date.now(), set: new Set((results ?? []).map((r) => `${r.kind}:${r.k}`)) };
    }
    if (!own.set.size) return false;
    return own.set.has("a:" + (await addressCode(env, address))) || own.set.has("v:" + (await returningKey(request, env, address, seenWith)));
  } catch {
    return false;
  }
}
/** The owner has opened an admin page: remember this browser, and this address unless many people share it. */
async function rememberOwner(request, env) {
  const { address, seenWith } = whoIs(request);
  if (!address) return;
  await engineFor(env);
  const cf = request.cf ?? {};
  const shared = ["mobile", "vpn", "hosting"].includes(nameCompany({ asn: cf.asn, asOrganization: typeof cf.asOrganization === "string" ? cf.asOrganization : "" }).netClass);
  const keys = [["v", await returningKey(request, env, address, seenWith)]];
  if (!shared) keys.push(["a", await addressCode(env, address)]); // a phone carrier's or a VPN's address is other people's too
  const now = Date.now(), due = keys.filter(([kind, k]) => k && now - (remembered.get(kind + k) ?? 0) > 3600_000);
  if (!due.length) return;
  const db = env.ANALYTICS_DB;
  await db.batch(due.map(([kind, k]) => db.prepare("INSERT INTO site_own (kind, k, seen_at) VALUES (?, ?, ?) ON CONFLICT (kind, k) DO UPDATE SET seen_at = excluded.seen_at").bind(kind, k, new Date(now).toISOString())));
  for (const [kind, k] of due) remembered.set(kind + k, now);
  own.set = null;
}

const bumper = (db, today) => (kind, key, by = 1) =>
  db.prepare("INSERT INTO site_daily (day, kind, key, count) VALUES (?, ?, ?, ?) ON CONFLICT (day, kind, key) DO UPDATE SET count = count + excluded.count").bind(today, kind, key, by);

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
  // Only a person's browser is counted here. Everything else is edge.mjs's to list, from Cloudflare's totals.
  if (!path || path.startsWith("/admin") || agentOf(ua).cls !== "browser") return new Response(null, { status: 204 });

  const work = body?.e === "t" ? recordTime : body?.e === "c" ? recordClick : body?.e === "o" ? recordOwnLoad : recordView;
  ctx.waitUntil(work(request, env, { body, ua, path, host: url.hostname }).catch((e) => console.error("analytics", e?.name || "error")));
  return new Response(null, { status: 204 });
}

async function recordView(request, env, { body, ua, path, host }) {
  const db = env.ANALYTICS_DB;
  const engine = await engineFor(env);
  // The owner's own: nothing is counted, except that a page load happened, so Cloudflare's total can be explained.
  if (await isOwn(request, env)) return void (body?.d && !body?.nf && (await bumper(db, day())("load", "own").run()));
  const cf = request.cf ?? {};
  const today = day();
  const ip = request.headers.get("cf-connecting-ip") || "";
  const country = typeof cf.country === "string" && /^[A-Z]{2}$/.test(cf.country) ? cf.country : "XX";
  const bump = bumper(db, today);
  const h = await visitorHash(request, env, ua, today);

  // A page that doesn't exist: counted on its own so broken links show up, and nothing else.
  if (body?.nf) return void (await bump("notfound", path).run());

  const query = queryOf(body?.u);
  const ref = referrerHost(body?.r, host);
  const seenWith = browserOf(ua);
  let source = tag(query.get("utm_source"));
  const medium = tag(query.get("utm_medium")), campaign = tag(query.get("utm_campaign"));
  // ?ref=<code>: a link made for one person (site_links), else an ordinary source tag.
  const code = tag(query.get("ref"));
  const link = code ? await db.prepare("SELECT id, company FROM site_links WHERE id = ?").bind(code).first() : null;
  if (code && !link && !source) source = code;
  const auto = !link && automated(request, ua); // someone opening their own link is a person, whatever the network
  const channel = channelOf({ referrer: ref, source, medium, app: seenWith.app });
  const refKey = ref ?? (seenWith.app ? `(${seenWith.app})` : "(direct)");

  const seen = await db.prepare("INSERT OR IGNORE INTO site_seen (day, h) VALUES (?, ?)").bind(today, h).run();
  const firstToday = (seen.meta?.changes ?? 0) > 0;
  // A browser driven by a program is counted apart, and in none of the visitor figures.
  const statements = auto ? [bump("auto", "views")] : [bump("total", "views"), bump("page", path), bump("country", country), bump("referrer", refKey)];
  if (source && !auto) statements.push(bump("utm", source));
  if (campaign && !auto) statements.push(bump("campaign", campaign));
  if (body?.d) statements.push(bump("load", auto ? "auto" : "counted")); // the document was loaded, not reached by a link inside the site
  if (firstToday && auto) statements.push(bump("auto", "visitors"));
  else if (firstToday) {
    statements.push(bump("total", "visitors"), bump("entry", path), bump("visitor_country", country), bump("visitor_referrer", refKey), bump("channel", channel),
      bump("device", seenWith.device), bump("browser", seenWith.browser), bump("os", seenWith.os));
  }
  await db.batch(statements);

  // Company-level session through the GTM engine, unless the browser asked not to be tracked.
  if (optedOut(request)) return;
  const kept = [["utm_source", source], ["utm_medium", medium], ["utm_campaign", campaign]].filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const result = await engine.service("visitors").recordVisit(WORKSPACE, {
    ip: ip || undefined,
    asn: cf.asn,
    asOrganization: typeof cf.asOrganization === "string" ? cf.asOrganization : undefined,
    country: country === "XX" ? undefined : country,
    region: typeof cf.region === "string" ? cf.region : undefined,
    userAgent: ua,
    url: `https://${host}${path}${kept ? `?${kept}` : ""}`,
    referrer: clip(body?.r, 2000) || undefined,
  });
  // Not recorded: an EU/EEA/UK/CH or unknown-country visit (no consent), a bot, or a page the module leaves out. Counted above, and that is all.
  if (!result?.recorded || !result.sessionId) return;

  const text = (value, max = 80) => (typeof value === "string" && value ? value.slice(0, max) : null);
  const exists = await db.prepare("SELECT 1 AS x FROM site_sessions WHERE session_id = ?").bind(result.sessionId).first();
  if (!exists) {
    const parsed = ip ? parseIp(ip) : null;
    const address = parsed && isPublicIp(parsed) ? parsed : null;
    const asOrg = text(cf.asOrganization, 200) ?? "";
    const [registry, rdns] = address ? await Promise.all([networkOwner(env, address), reverseDns(address, asOrg).catch(() => null)]) : [null, null];
    const named = nameCompany({ asn: cf.asn, asOrganization: asOrg, registry, rdns });
    await db
      .prepare(
        `INSERT OR IGNORE INTO site_sessions (session_id, started_at, k, v, city, region, timezone, device, browser, os, referrer, channel, utm_source, utm_medium, utm_campaign, entry,
           asn, as_org, net_class, net_name, net_org, net_type, net_place, rdns_domain, line, company, company_domain, company_source, company_kind, auto)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(result.sessionId, new Date().toISOString(), h, await returningKey(request, env, address, seenWith), text(cf.city), text(cf.regionCode ?? cf.region), text(cf.timezone), seenWith.device, seenWith.browser, seenWith.os,
        ref ?? (seenWith.app ? `(${seenWith.app})` : null), channel, source, medium, campaign, path, Number.isInteger(cf.asn) ? cf.asn : null, asOrg || null, named.netClass,
        registry?.name ?? null, registry?.org ?? null, registry?.type ?? null, registry?.place ?? null, rdns?.domain ?? null, rdns?.line ?? null,
        named.company, named.domain, named.source, named.kind, auto ? 1 : 0)
      .run();
  }
  if (link) {
    await db
      .prepare(`UPDATE site_sessions SET link_id = ?1, company_source = CASE WHEN company IS NULL AND ?2 IS NOT NULL THEN 'link' ELSE company_source END,
                  company_kind = CASE WHEN company IS NULL AND ?2 IS NOT NULL THEN 'business' ELSE company_kind END, company = COALESCE(company, ?2) WHERE session_id = ?3`)
      .bind(link.id, link.company || null, result.sessionId)
      .run();
  }
}

// Who the address block is registered to, asked of the registry once per network and then remembered.
async function networkOwner(env, address) {
  const db = env.ANALYTICS_DB, hex = ipHex(address), now = new Date().toISOString();
  try {
    const hit = await db.prepare("SELECT data FROM site_netcache WHERE v = ? AND lo <= ? AND hi >= ? AND expires_at > ? ORDER BY lo DESC LIMIT 1").bind(address.version, hex, hex, now).first();
    if (hit) return JSON.parse(hit.data);
    const found = await registryLookup(canonicalIp(address));
    if (!found) return null;
    const [lo, hi] = cacheRange(address, found);
    const specific = lo === found.lo && hi === found.hi;
    await db.prepare("INSERT OR REPLACE INTO site_netcache (v, lo, hi, data, expires_at) VALUES (?, ?, ?, ?, ?)")
      .bind(address.version, lo, hi, JSON.stringify(found), new Date(Date.now() + (specific ? 30 : 7) * 86400_000).toISOString()).run();
    return found;
  } catch {
    return null;
  }
}

// A page load in a browser that has opened the admin (the Beacon's "nostat"): the owner's, and all that is kept of it.
async function recordOwnLoad(request, env) {
  await engineFor(env);
  await bumper(env.ANALYTICS_DB, day())("load", "own").run();
}

// The session a later beacon belongs to: the visitor's newest one today. None for a visit that was only counted.
const sessionOf = "(SELECT session_id FROM site_sessions WHERE k = ? ORDER BY started_at DESC LIMIT 1)";

// Time on a page (seconds the tab was in view) and whether it was read to the end.
async function recordTime(request, env, { body, ua, path }) {
  const db = env.ANALYTICS_DB;
  await engineFor(env);
  if (await isOwn(request, env)) return;
  const today = day(), bump = bumper(db, today);
  const seconds = Math.max(0, Math.min(1800, Math.round(Number(body?.s) || 0)));
  const statements = [];
  if (seconds) statements.push(bump("secs", path, seconds));
  if (body?.f) statements.push(bump("timed", path));
  if (body?.c) statements.push(bump("read", path));
  if (!statements.length) return;
  if (!automated(request, ua)) await db.batch(statements); // a program's time on a page is kept on its session only
  if (!seconds || optedOut(request)) return;
  await db.prepare(`UPDATE site_sessions SET engaged_seconds = MIN(engaged_seconds + ?, 14400) WHERE session_id = ${sessionOf}`).bind(seconds, await visitorHash(request, env, ua, today)).run();
}

// A click on an email link, a download, or a link to another site. The target is a short label, never an address.
async function recordClick(request, env, { body, ua, path }) {
  const db = env.ANALYTICS_DB;
  await engineFor(env);
  if (await isOwn(request, env)) return;
  const target = clip(body?.t, 80).toLowerCase();
  if (!/^[a-z0-9][a-z0-9._:\- ]*$/.test(target)) return;
  const today = day();
  if (!automated(request, ua)) await bumper(db, today)("click", target).run();
  if (optedOut(request)) return;
  const event = JSON.stringify({ at: new Date().toISOString(), kind: "click", label: target, path });
  await db.prepare(`UPDATE site_sessions SET events = json_insert(events, '$[#]', json(?)) WHERE json_array_length(events) < 40 AND session_id = ${sessionOf}`)
    .bind(event, await visitorHash(request, env, ua, today)).run();
}

// ── Owner check: the Cloudflare Access JWT, verified here (a header alone could be forged if Access were ever off). ──
// With ADMIN_SIGN_IN "mochlos" the check is the site's own session instead (signin.mjs), and Access is not consulted.
let certs = { at: 0, keys: null };
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function ownerEmail(request, env) {
  const team = env.ACCESS_TEAM_DOMAIN, aud = env.ACCESS_AUD, owner = String(env.OWNER_EMAIL || "").toLowerCase();
  // Local development only: `DEV_ADMIN=1` in .dev.vars (never deployed) opens /admin on this machine's own address.
  const { hostname } = new URL(request.url);
  if (env.DEV_ADMIN === "1" && (hostname === "localhost" || hostname === "127.0.0.1")) return owner || "dev";
  if (signInOn(env)) return (await signedIn(request, env))?.email ?? null;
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

// ── The admin pages ──
// They wear the site's own fonts. The built home page names the stylesheet that defines them and carries the font
// classes on <html>; both are read from it once per Worker instance. If that fails the pages fall back to system fonts.
let siteLook = null;
async function look(request, env) {
  if (siteLook) return siteLook;
  try {
    const home = await (await env.ASSETS.fetch(new Request(new URL("/", request.url)))).text();
    const classes = (home.match(/<html[^>]*\sclass="([^"]*)"/)?.[1] ?? "").replace(/[^\w\s-]/g, "");
    const sheets = [...home.matchAll(/<link rel="stylesheet" href="(\/_next\/static\/[\w./-]+\.css)"/g)].map((m) => m[1]);
    if (sheets.length) siteLook = { classes, links: sheets.map((href) => `<link rel="stylesheet" href="${href}">`).join("") };
  } catch {}
  return siteLook;
}

// ── Entry points ──
export async function handleAnalytics(request, env, ctx) {
  const url = new URL(request.url);
  const { pathname, searchParams } = url;
  if (!enabled(env)) return pathname === "/api/v" ? new Response(null, { status: 204 }) : notFound();
  if (pathname === "/api/v") return beacon(request, env, ctx);

  // Everything under /admin is the owner's alone; anyone else sees the site's 404. With Mochlos sign-in, a signed-out
  // visit to a page goes to sign in and comes back to that page; its data still answers 404.
  const method = request.method;
  if (!(await ownerEmail(request, env))) {
    if (signInOn(env) && method === "GET" && !pathname.startsWith("/admin/api/")) return toSignIn(request);
    return env.ASSETS.fetch(new Request(new URL("/__not_found__", request.url)));
  }
  if (method === "GET" && !pathname.startsWith("/admin/api/")) {
    // A page from before the admin was three screens: sent on to where its contents went.
    const moved = MOVED[pathname.replace(/\/+$/, "")];
    if (moved) return new Response(null, { status: 302, headers: { location: moved, "cache-control": "no-store" } });
    const page = adminPage(pathname, await look(request, env), { signOut: signInOn(env) });
    if (!page) return notFound();
    ctx?.waitUntil?.(rememberOwner(request, env).catch(() => {}));
    return new Response(page, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" },
    });
  }
  if (!pathname.startsWith("/admin/api/")) return notFound();
  // A change must come from the dashboard itself, not from a form on another site riding the owner's sign-in.
  if (method !== "GET" && request.headers.get("origin") !== url.origin) return json({ error: "forbidden" }, 403);

  const db = env.ANALYTICS_DB;
  const tables = async () => {
    await engineFor(env);
    await bookingSchema(db); // the visitor reports read a booker's name from site_bookings
    await edgeSchema(db);
  };
  // A read goes straight to the database. The tables are there on all but a brand-new one, and making sure of it
  // costs a cold Worker ten round trips before the first number; so a read that fails has them made and one more try.
  const read = async (run) => {
    try {
      return await run();
    } catch (error) {
      if (error?.status === 400) throw error;
      await tables();
      return run();
    }
  };
  const days = Math.max(1, Math.min(SESSION_DAYS, Number(searchParams.get("days")) || 30));
  const route = `${method} ${pathname.slice("/admin/api/".length)}`;
  try {
    if (method !== "GET") await tables();
    const body = method === "POST" ? await request.json().catch(() => ({})) : {};
    switch (route) {
      // One answer per screen (report.mjs), each a single batch.
      case "GET leads":
        return json({ ...(await read(() => leads(db, days))), lookup: lookupState(env, url) });
      case "GET content":
        return json({ ...(await read(() => content(db, days))), edge: edgeConfig(env) });
      case "GET outreach":
        return json(await read(() => outreach(db)));
      // Health: what Cloudflare saw (edge.mjs), the site's own missing pages, and whether booking can reach Google.
      case "GET health": {
        const [edge, kept, state] = await read(() => Promise.all([edgeReport(env, days), upkeep(db, days), bookingState(env, url)]));
        return json({ ...edge, ...kept, ...state });
      }
      // Whether booking works. Google is asked, so the Leads screen reads this after it has drawn.
      case "GET status":
        return json(await bookingState(env, url));
      case "GET sessions":
        return json(await read(() => sessions(db, { company: searchParams.get("company"), link: searchParams.get("link"), booking: searchParams.get("booking") })));
      case "GET session": {
        const found = await read(() => sessionDetail(db, searchParams.get("id") || ""));
        return found ? json(found) : json({ error: "not_found" }, 404);
      }
      case "POST links":
        return json(await createLink(db, body, url.origin));
      case "DELETE links":
        return json(await deleteLink(db, searchParams.get("id") || ""));
      case "POST watch":
        return json(await addWatch(db, body));
      case "DELETE watch":
        return json(await removeWatch(db, searchParams.get("term") || ""));
      // "This is me" / "Not me" on a visit: hides that visitor, and drops what they do from now on.
      case "POST own": {
        const done = await markOwn(db, body);
        own.set = null;
        return json(done);
      }
      // Bookings made on /book (booking.mjs): the owner cancelling one.
      case "POST bookings/cancel":
        return json(await ownerCancel(env, url, body?.id));
      // Look up who booked, again or for the first time (brief.mjs).
      case "POST bookings/brief":
        return json(await ownerBrief(env, url, body?.id));
      // Pulling the days of Cloudflare's numbers that are due (edge.mjs).
      case "POST edge/pull":
        return json(await pullEdge(env, { force: Boolean(body?.force) }));
      default:
        return notFound();
    }
  } catch (error) {
    if (error?.status === 400) return json({ error: error.message }, 400);
    console.error("admin", error?.name || "error");
    return json({ error: "failed" }, 500);
  }
}

// Daily: the visitors module's retention (visits 30 days, sessions 180), the session detail that goes with it, and the
// anonymous layer's old salts and hashes.
export async function analyticsScheduled(env) {
  if (!enabled(env)) return;
  const engine = await engineFor(env);
  await engine.tick();
  const db = env.ANALYTICS_DB, now = Date.now();
  const cutoff = day(new Date(now - 2 * 86400_000));
  await db.batch([
    db.prepare("DELETE FROM site_seen WHERE day < ?").bind(cutoff),
    db.prepare("DELETE FROM site_salt WHERE day < ?").bind(cutoff),
    db.prepare("UPDATE site_sessions SET k = NULL WHERE k IS NOT NULL AND started_at < ?").bind(new Date(now - 2 * 86400_000).toISOString()),
    db.prepare("DELETE FROM site_sessions WHERE started_at < ?").bind(new Date(now - SESSION_DAYS * 86400_000).toISOString()),
    db.prepare("DELETE FROM site_netcache WHERE expires_at < ?").bind(new Date(now).toISOString()),
    // An address the admin has not been opened from in three months is probably no longer the owner's; a key or a
    // session marked his lasts as long as a session does.
    db.prepare("DELETE FROM site_own WHERE (kind = 'a' AND seen_at < ?) OR (kind != 'a' AND seen_at < ?)").bind(new Date(now - OWN_ADDRESS_DAYS * 86400_000).toISOString(), new Date(now - SESSION_DAYS * 86400_000).toISOString()),
  ]);
}
