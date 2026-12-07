/**
 * What the dashboard reads and the few things it can change. Everything here is behind the owner check in analytics.mjs.
 *
 *   summary(db, days)              counts, sources, pages, companies, people and recent visitors for the last `days` days
 *   sessions(db, {company | link | booking})  the visitors of one company, the one who opened a personal link, or the one
 *                                  who made a booking, with their sessions
 *   rollUp(sessions)               sessions grouped into visitors: the same returning-visitor key, personal link or booker
 *   sessionDetail(db, id)          one session: its pages in order with times, and what was clicked
 *   createLink / deleteLink        a link made for one person (?ref=<code>); deleting it forgets who opened it
 *   addWatch / removeWatch         names to flag when they show up among companies
 *   markOwn(db, {session, mine})   "This is me" / "Not me": the visitor behind a session is the owner himself, or is not
 *
 * The owner's own sessions (site_own) are left out of every figure and list here; summary().mine lists them. So are
 * the sessions of browsers most likely driven by a program (site_sessions.auto, set by analytics.mjs);
 * summary().automated lists those.
 */
import { WORKSPACE, day, clip, cleanPath } from "./shared.mjs";
import { RULES } from "./booking-rules.mjs";

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const all = async (statement) => (await statement.all()).results;

// Who a session belongs to: its returning-visitor key; for a session from before that key existed, the day's hash while
// it lasts; failing both, itself.
const VISITOR = "COALESCE(m.v, m.k, s.id)";
const SESSION_COLUMNS = `s.id, s.started_at AS at, s.last_at AS last, s.page_views AS views, s.pages, s.country, s.network_class AS net, s.organisation AS org,
  m.city, m.region, m.device, m.browser, m.os, m.referrer, m.channel, m.utm_source AS source, m.utm_campaign AS campaign, m.entry, m.company, m.company_domain AS domain,
  m.company_source AS via, m.company_kind AS kind, m.net_org AS netOrg, m.net_name AS netName, m.net_type AS netType, m.net_place AS netPlace, m.line, m.link_id AS link,
  m.engaged_seconds AS secs, m.events, l.name AS person, l.company AS personCompany, ${VISITOR} AS vkey,
  b.id AS booking, b.name AS booker, b.email AS bookerEmail, b.type AS bookedType, b.start_at AS bookedFor, b.status AS bookedStatus`;
// The booker: whoever last booked a call (booking.mjs) as this session's visitor, by the returning-visitor key the
// booking kept. A session without a key, or a booking without one, matches nothing.
const SESSION_FROM = `FROM gtm_visitors_sessions s LEFT JOIN site_sessions m ON m.session_id = s.id LEFT JOIN site_links l ON l.id = m.link_id
  LEFT JOIN site_bookings b ON b.id = (SELECT x.id FROM site_bookings x WHERE x.v = m.v AND x.status != 'pending' ORDER BY x.created_at DESC LIMIT 1)`;

// A session that is the owner's own: its returning-visitor key is marked his, or the session itself is.
export const OWN = "EXISTS (SELECT 1 FROM site_own o WHERE (o.kind = 'v' AND o.k = m.v) OR (o.kind = 's' AND o.k = s.id))";

// A browser on a cloud or data-centre network, most likely driven by a program. Not one that opened a personal link
// or booked a call: whoever did that is a person, whatever network they came over.
export const AUTO = "(COALESCE(m.auto, 0) = 1 AND m.link_id IS NULL AND NOT EXISTS (SELECT 1 FROM site_bookings x WHERE x.v = m.v AND x.status != 'pending'))";
// Kept apart from every figure: the owner's own, and the automated.
export const APART = `(${OWN} OR ${AUTO})`;

function shape(row) {
  const parse = (text) => {
    try {
      return JSON.parse(text) ?? [];
    } catch {
      return [];
    }
  };
  const pages = parse(row.pages).map((p) => (typeof p === "string" ? { path: p, hits: 1 } : { path: p.path ?? p.url ?? "", hits: p.hits ?? 1 })).filter((p) => p.path);
  return { ...row, bookedLabel: row.booker ? (RULES.types[row.bookedType]?.label ?? row.bookedType) : undefined, pages: pages.slice(0, 20), events: parse(row.events ?? "[]").slice(0, 40) };
}

/**
 * Sessions rolled up into visitors. Two sessions are the same visitor when they share a returning-visitor key, were
 * opened through the same personal link (so one person on a laptop and a phone is one visitor once they use their link
 * on both), or belong to people who booked under the same email address. Newest visitor first; each visitor's sessions
 * newest first.
 */
export function rollUp(sessions) {
  const parent = new Map();
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const join = (a, b) => { for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x); parent.set(find(a), find(b)); };
  for (const s of sessions) {
    join("s:" + s.id, "v:" + (s.vkey ?? s.id));
    if (s.link) join("s:" + s.id, "l:" + s.link);
    if (s.bookerEmail) join("s:" + s.id, "b:" + String(s.bookerEmail).toLowerCase());
  }
  const groups = new Map();
  for (const s of sessions) {
    const root = find("s:" + s.id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(s);
  }
  const end = (s) => s.last || s.at;
  return [...groups.values()]
    .map((list) => {
      list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      return {
        key: list[list.length - 1].id, // the first session's id: steady as later visits arrive
        visits: list.length,
        days: new Set(list.map((s) => String(s.at).slice(0, 10))).size,
        views: list.reduce((n, s) => n + (s.views || 0), 0),
        secs: list.reduce((n, s) => n + (s.secs || 0), 0),
        first: list[list.length - 1].at,
        last: list.map(end).sort().pop(),
        sessions: list,
      };
    })
    .sort((a, b) => String(b.last).localeCompare(String(a.last)));
}
const KEPT = 12; // sessions sent with each visitor; `visits` still counts them all
const trim = (visitors) => visitors.map((v) => ({ ...v, sessions: v.sessions.slice(0, KEPT).map((s) => ({ ...s, vkey: undefined })) })); // the key itself stays on the server

export async function summary(db, days) {
  const now = Date.now();
  const since = day(new Date(now - (days - 1) * 86400_000));
  const before = day(new Date(now - (2 * days - 1) * 86400_000));
  const sinceIso = `${since}T00:00:00.000Z`;

  const series = await all(db.prepare("SELECT day, key, count FROM site_daily WHERE kind = 'total' AND day >= ? ORDER BY day").bind(since));
  const previous = Object.fromEntries((await all(db.prepare("SELECT key, SUM(count) AS count FROM site_daily WHERE kind = 'total' AND day >= ? AND day < ? GROUP BY key").bind(before, since))).map((r) => [r.key, r.count]));
  const totals = Object.fromEntries((await all(db.prepare("SELECT kind, SUM(count) AS count FROM site_daily WHERE kind IN ('secs', 'timed', 'read', 'click', 'notfound') AND day >= ? GROUP BY kind").bind(since))).map((r) => [r.kind, r.count]));
  const top = (kind, limit = 15) => all(db.prepare("SELECT key, SUM(count) AS count FROM site_daily WHERE kind = ? AND day >= ? GROUP BY key ORDER BY count DESC, key LIMIT ?").bind(kind, since, limit));

  // Pages, with the time spent on each and how often it was read to the end.
  const perPage = async (kind) => new Map((await top(kind, 400)).map((r) => [r.key, r.count]));
  const [secs, timed, read] = [await perPage("secs"), await perPage("timed"), await perPage("read")];
  const pages = (await top("page", 30)).map((p) => ({ ...p, secs: secs.get(p.key) ?? 0, timed: timed.get(p.key) ?? 0, read: read.get(p.key) ?? 0 }));

  const watch = (await all(db.prepare("SELECT term FROM site_watch ORDER BY term"))).map((r) => r.term);
  const companies = (
    await all(
      db.prepare(
        `SELECT m.company AS name, MAX(m.company_domain) AS domain, MAX(m.company_source) AS via, MAX(m.company_kind) AS kind, COUNT(*) AS sessions, COUNT(DISTINCT ${VISITOR}) AS visitors, SUM(s.page_views) AS views,
                COUNT(DISTINCT substr(s.started_at, 1, 10)) AS days, MIN(s.started_at) AS first, MAX(s.last_at) AS last, GROUP_CONCAT(DISTINCT m.city) AS cities,
                SUM(m.engaged_seconds) AS secs, SUM(CASE WHEN m.link_id IS NOT NULL THEN 1 ELSE 0 END) AS linked
         FROM gtm_visitors_sessions s JOIN site_sessions m ON m.session_id = s.id
         WHERE s.workspace_id = ? AND s.started_at >= ? AND m.company IS NOT NULL AND NOT ${APART} GROUP BY m.company ORDER BY last DESC LIMIT 100`,
      ).bind(WORKSPACE, sinceIso),
    )
  ).map((c) => ({ ...c, watched: watch.some((term) => `${c.name} ${c.domain ?? ""}`.toLowerCase().includes(term)) }));

  const people = await all(
    db.prepare(
      `SELECT l.id, l.name, l.company, l.note, l.path, l.created_at AS created, COUNT(s.id) AS opens, MAX(s.last_at) AS last, COALESCE(SUM(s.page_views), 0) AS views
       FROM site_links l LEFT JOIN site_sessions m ON m.link_id = l.id LEFT JOIN gtm_visitors_sessions s ON s.id = m.session_id AND s.workspace_id = ?
       GROUP BY l.id ORDER BY COALESCE(MAX(s.last_at), l.created_at) DESC LIMIT 200`,
    ).bind(WORKSPACE),
  );

  // The latest sessions of the period, rolled up into the visitors they belong to; and, apart, the owner's own and the automated.
  const latestWhere = (which, most) => all(db.prepare(`SELECT ${SESSION_COLUMNS} ${SESSION_FROM} WHERE s.workspace_id = ? AND s.started_at >= ? AND ${which} ORDER BY s.started_at DESC LIMIT ${most}`).bind(WORKSPACE, sinceIso));
  const visitors = trim(rollUp((await latestWhere(`NOT ${APART}`, 400)).map(shape)).slice(0, 60));
  const mine = trim(rollUp((await latestWhere(OWN, 100)).map(shape)).slice(0, 20));
  const automated = trim(rollUp((await latestWhere(`${AUTO} AND NOT ${OWN}`, 100)).map(shape)).slice(0, 40));

  const sessionTotals = await db
    .prepare(
      `SELECT COUNT(*) AS sessions, SUM(CASE WHEN s.page_views = 1 THEN 1 ELSE 0 END) AS single, COALESCE(SUM(s.page_views), 0) AS views,
              COALESCE(AVG((julianday(s.last_at) - julianday(s.started_at)) * 86400), 0) AS seconds
       FROM gtm_visitors_sessions s LEFT JOIN site_sessions m ON m.session_id = s.id WHERE s.workspace_id = ? AND s.started_at >= ? AND NOT ${APART}`,
    )
    .bind(WORKSPACE, sinceIso)
    .first();
  const cities = await all(
    db.prepare(
      `SELECT m.city, m.region, s.country, COUNT(DISTINCT ${VISITOR}) AS count FROM gtm_visitors_sessions s JOIN site_sessions m ON m.session_id = s.id
       WHERE s.workspace_id = ? AND s.started_at >= ? AND m.city IS NOT NULL AND NOT ${APART} GROUP BY m.city, m.region, s.country ORDER BY count DESC LIMIT 15`,
    ).bind(WORKSPACE, sinceIso),
  );
  const networks = await all(
    db.prepare(`SELECT COALESCE(s.network_class, 'unknown') AS key, COUNT(DISTINCT ${VISITOR}) AS count FROM gtm_visitors_sessions s LEFT JOIN site_sessions m ON m.session_id = s.id
                WHERE s.workspace_id = ? AND s.started_at >= ? AND NOT ${APART} GROUP BY key ORDER BY count DESC`).bind(WORKSPACE, sinceIso),
  );
  const dropped = Object.fromEntries((await all(db.prepare("SELECT reason, SUM(count) AS count FROM gtm_visitors_drops WHERE workspace_id = ? AND day >= ? GROUP BY reason").bind(WORKSPACE, since))).map((r) => [r.reason, r.count]));

  return {
    days, since, series, previous, totals, pages,
    entries: await top("entry"),
    referrers: await top("visitor_referrer"),
    channels: await top("channel"),
    sources: await top("utm"),
    campaigns: await top("campaign"),
    countries: await top("visitor_country", 20),
    devices: await top("device"),
    browsers: await top("browser"),
    systems: await top("os"),
    clicks: await top("click"),
    missing: await top("notfound"),
    cities, networks, companies, people, visitors, mine, automated, watch, dropped,
    sessionTotals,
  };
}

export async function sessions(db, { company, link, booking }) {
  // A booking's visitor: every session under the key that booking kept (none when it kept no key).
  const where = company ? "m.company = ?" : link ? "m.link_id = ?" : booking ? "m.v = (SELECT v FROM site_bookings WHERE id = ? AND status != 'pending')" : null;
  if (!where) throw bad("company, link or booking is required");
  const rows = await all(db.prepare(`SELECT ${SESSION_COLUMNS} ${SESSION_FROM} WHERE s.workspace_id = ? AND ${where} AND NOT ${OWN} ORDER BY s.started_at DESC LIMIT 100`).bind(WORKSPACE, clip(company || link || booking, 200)));
  return { visitors: trim(rollUp(rows.map(shape))) };
}

export async function sessionDetail(db, id) {
  const row = await db.prepare(`SELECT ${SESSION_COLUMNS} ${SESSION_FROM} WHERE s.workspace_id = ? AND s.id = ?`).bind(WORKSPACE, clip(id, 100)).first();
  if (!row) return null;
  // The page views in order (kept 30 days; older sessions keep only their list of pages).
  const visits = await all(db.prepare("SELECT occurred_at AS at, url FROM gtm_visitors_visits WHERE workspace_id = ? AND session_id = ? ORDER BY occurred_at, id LIMIT 200").bind(WORKSPACE, row.id));
  return { session: shape(row), visits: visits.map((v) => ({ at: v.at, path: cleanPath(v.url) ?? v.url })) };
}

// ── The owner's own visits ──
/**
 * "This is me" on a visit: the visitor behind that session is the owner. Their returning-visitor key is marked his, so
 * everything under it leaves the figures and (analytics.mjs) nothing more is recorded for it; a session with no key is
 * marked on its own. `mine: false` takes both marks back.
 */
export async function markOwn(db, body) {
  const id = clip(body?.session, 100);
  const row = id ? await db.prepare("SELECT s.id, m.v FROM gtm_visitors_sessions s LEFT JOIN site_sessions m ON m.session_id = s.id WHERE s.workspace_id = ? AND s.id = ?").bind(WORKSPACE, id).first() : null;
  if (!row) throw bad("No such visit");
  const marks = [["s", row.id], ...(row.v ? [["v", row.v]] : [])];
  if (body?.mine === false) await db.batch(marks.map(([kind, k]) => db.prepare("DELETE FROM site_own WHERE kind = ? AND k = ?").bind(kind, k)));
  else {
    const [kind, k] = marks[marks.length - 1]; // the key when there is one, else the session
    await db.prepare("INSERT INTO site_own (kind, k, seen_at) VALUES (?, ?, ?) ON CONFLICT (kind, k) DO UPDATE SET seen_at = excluded.seen_at").bind(kind, k, new Date().toISOString()).run();
  }
  return { ok: true };
}

// ── Personal links ──
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const code = () => [...crypto.getRandomValues(new Uint8Array(7))].map((b) => ALPHABET[b % ALPHABET.length]).join("");
const line = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

export async function createLink(db, body, origin) {
  const name = line(body?.name, 80);
  if (!name) throw bad("A name is required");
  const path = cleanPath(line(body?.path, 300) || "/");
  if (!path || !path.startsWith("/") || path.startsWith("/admin") || path.startsWith("/api")) throw bad("The page must be a path on this site");
  const id = code();
  await db.prepare("INSERT INTO site_links (id, name, company, note, path, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, name, line(body?.company, 80) || null, line(body?.note, 200) || null, path, new Date().toISOString()).run();
  return { id, url: `${origin}${path}?ref=${id}` };
}

export async function deleteLink(db, id) {
  const key = clip(id, 40);
  await db.batch([
    db.prepare("UPDATE site_sessions SET company = NULL, company_source = NULL, company_kind = NULL WHERE link_id = ? AND company_source = 'link'").bind(key),
    db.prepare("UPDATE site_sessions SET link_id = NULL WHERE link_id = ?").bind(key),
    db.prepare("DELETE FROM site_links WHERE id = ?").bind(key),
  ]);
  return { ok: true };
}

// ── Watch list ──
export async function addWatch(db, body) {
  const term = line(body?.term, 60).toLowerCase();
  if (term.length < 2) throw bad("At least two characters");
  await db.prepare("INSERT OR IGNORE INTO site_watch (term, created_at) VALUES (?, ?)").bind(term, new Date().toISOString()).run();
  return { ok: true };
}
export async function removeWatch(db, term) {
  await db.prepare("DELETE FROM site_watch WHERE term = ?").bind(line(term, 60).toLowerCase()).run();
  return { ok: true };
}
