/**
 * What the dashboard reads and the few things it can change. Everything here is behind the owner check in analytics.mjs.
 *
 *   leads(db, days)                the Leads screen: clicks that start a conversation, bookings, companies, people, visitors
 *   content(db, days)              the Content screen: pages, where readers came from, and what was shared or asked about
 *   outreach(db)                   the Outreach screen: personal links and the watch list
 *   upkeep(db, days)               the Health screen's own part: missing pages
 *   sessions(db, {company | link | booking})  the visitors of one company, the one who opened a personal link, or the one
 *                                  who made a booking, with their sessions
 *   rollUp(sessions)               sessions grouped into visitors: the same returning-visitor key, personal link or booker
 *   sessionDetail(db, id)          one session: its pages in order with times, and what was clicked
 *   createLink / deleteLink        a link made for one person (?ref=<code>); deleting it forgets who opened it
 *   addWatch / removeWatch         names to flag when they show up among companies
 *   markOwn(db, {session, mine})   "This is me" / "Not me": the visitor behind a session is the owner himself, or is not
 *
 * The owner's own sessions (site_own) are left out of every figure and list here; leads().mine lists them. So are
 * the sessions of browsers most likely driven by a program (site_sessions.auto, set by analytics.mjs);
 * leads().automated lists those.
 */
import { WORKSPACE, day, clip, cleanPath } from "./shared.mjs";
import { RULES } from "./booking-rules.mjs";
import { bookingQueries, bookingRows } from "./booking.mjs";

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

// ── The screens ──
// Each screen reads what it draws in one batch: one round trip to the database, whatever the number of statements.
const span = (days, now) => {
  const since = day(new Date(now - (days - 1) * 86400_000));
  return { since, before: day(new Date(now - (2 * days - 1) * 86400_000)), sinceIso: `${since}T00:00:00.000Z` };
};
const batch = async (db, statements) => (await db.batch(statements)).map((r) => r.results ?? []);

const PEOPLE = `SELECT l.id, l.name, l.company, l.note, l.path, l.created_at AS created, COUNT(s.id) AS opens, MAX(s.last_at) AS last, COALESCE(SUM(s.page_views), 0) AS views
  FROM site_links l LEFT JOIN site_sessions m ON m.link_id = l.id LEFT JOIN gtm_visitors_sessions s ON s.id = m.session_id AND s.workspace_id = ?
  GROUP BY l.id ORDER BY COALESCE(MAX(s.last_at), l.created_at) DESC LIMIT 200`;
const WATCH = "SELECT term FROM site_watch ORDER BY term";
// What counts as someone acting on the site: a download, or a click on the email address or the phone number.
const ACTED = (label) => `(${label} IN ('email', 'phone') OR ${label} LIKE 'file %')`;

/**
 * Leads: who is interested, and what they did about it. The clicks that start a conversation (this period and the one
 * before), the bookings with their briefs, companies and people by name, and the latest visitors; apart from those,
 * the owner's own visits and the automated.
 */
export async function leads(db, days, now = Date.now()) {
  const { since, before, sinceIso } = span(days, now);
  const latest = (which, most) => db.prepare(`SELECT ${SESSION_COLUMNS} ${SESSION_FROM} WHERE s.workspace_id = ? AND s.started_at >= ? AND ${which} ORDER BY s.started_at DESC LIMIT ${most}`).bind(WORKSPACE, sinceIso);
  const [clicks, booked, found, named, people, watched, seen, own, auto, consent] = await batch(db, [
    db.prepare("SELECT key, SUM(CASE WHEN day >= ?2 THEN count ELSE 0 END) AS count, SUM(CASE WHEN day < ?2 THEN count ELSE 0 END) AS before FROM site_daily WHERE kind = 'click' AND day >= ?1 GROUP BY key ORDER BY count DESC, key").bind(before, since),
    ...bookingQueries(db),
    db.prepare(
      `SELECT m.company AS name, MAX(m.company_domain) AS domain, MAX(m.company_source) AS via, MAX(m.company_kind) AS kind, COUNT(*) AS sessions, COUNT(DISTINCT ${VISITOR}) AS visitors, SUM(s.page_views) AS views,
              COUNT(DISTINCT substr(s.started_at, 1, 10)) AS days, MIN(s.started_at) AS first, MAX(s.last_at) AS last, GROUP_CONCAT(DISTINCT m.city) AS cities,
              SUM(m.engaged_seconds) AS secs, SUM(CASE WHEN m.link_id IS NOT NULL THEN 1 ELSE 0 END) AS linked
       FROM gtm_visitors_sessions s JOIN site_sessions m ON m.session_id = s.id
       WHERE s.workspace_id = ? AND s.started_at >= ? AND m.company IS NOT NULL AND NOT ${APART} GROUP BY m.company ORDER BY last DESC LIMIT 100`,
    ).bind(WORKSPACE, sinceIso),
    db.prepare(PEOPLE).bind(WORKSPACE),
    db.prepare(WATCH),
    latest(`NOT ${APART}`, 400),
    latest(OWN, 100),
    latest(`${AUTO} AND NOT ${OWN}`, 100),
    db.prepare("SELECT COALESCE(SUM(count), 0) AS count FROM gtm_visitors_drops WHERE workspace_id = ? AND day >= ? AND reason = 'consent'").bind(WORKSPACE, since),
  ]);
  const watch = watched.map((r) => r.term);
  const rolled = (rows, most) => trim(rollUp(rows.map(shape)).slice(0, most));
  return {
    days, since, clicks, people, watch,
    bookings: bookingRows([booked, found], now), timezone: RULES.timezone, retentionDays: RULES.retentionDays,
    companies: named.map((c) => ({ ...c, watched: watch.some((term) => `${c.name} ${c.domain ?? ""}`.toLowerCase().includes(term)) })),
    visitors: rolled(seen, 60), mine: rolled(own, 20), automated: rolled(auto, 40),
    consent: consent[0]?.count ?? 0,
  };
}

/**
 * Content: what is being read, and what brought the readers. Every page with its views, time in view and reads to the
 * end; the clicks that started a conversation, by the page they were made on; where visitors came from, and how many
 * from each channel went on to act; and, from Cloudflare's totals (edge.mjs), the links pasted into an app and the
 * pages an AI assistant fetched because someone asked it.
 */
export async function content(db, days, now = Date.now()) {
  const { since, before, sinceIso } = span(days, now);
  const label = "json_extract(e.value, '$.label')";
  const [counts, series, previous, acts, yields, pasted, asked] = await batch(db, [
    db.prepare("SELECT kind, key, SUM(count) AS count FROM site_daily WHERE day >= ? AND kind IN ('page', 'secs', 'timed', 'read', 'entry', 'visitor_referrer', 'channel', 'utm') GROUP BY kind, key").bind(since),
    db.prepare("SELECT day, key, count FROM site_daily WHERE kind = 'total' AND day >= ? ORDER BY day").bind(since),
    db.prepare("SELECT key, SUM(count) AS count FROM site_daily WHERE kind = 'total' AND day >= ? AND day < ? GROUP BY key").bind(before, since),
    db.prepare(
      // json_each has a column of its own called "key", so the page is named apart and grouped by its place.
      `SELECT json_extract(e.value, '$.path') AS page, COUNT(*) AS count FROM gtm_visitors_sessions s JOIN site_sessions m ON m.session_id = s.id, json_each(m.events) AS e
       WHERE s.workspace_id = ? AND s.started_at >= ? AND NOT ${APART} AND ${ACTED(label)} GROUP BY 1`,
    ).bind(WORKSPACE, sinceIso),
    db.prepare(
      `SELECT COALESCE(m.channel, 'Unknown') AS key, COUNT(DISTINCT ${VISITOR}) AS visitors,
              COUNT(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM json_each(m.events) AS e WHERE ${ACTED(label)}) OR EXISTS (SELECT 1 FROM site_bookings x WHERE x.v = m.v AND x.status != 'pending') THEN ${VISITOR} END) AS acted
       FROM gtm_visitors_sessions s JOIN site_sessions m ON m.session_id = s.id WHERE s.workspace_id = ? AND s.started_at >= ? AND NOT ${APART} GROUP BY key`,
    ).bind(WORKSPACE, sinceIso),
    db.prepare("SELECT day, key, count FROM site_edge WHERE kind = 'hit' AND key LIKE 'preview' || char(9) || '%' AND day >= ? ORDER BY day DESC, count DESC, key LIMIT 40").bind(since),
    db.prepare("SELECT key, SUM(count) AS count, MAX(day) AS last FROM site_edge WHERE kind = 'hit' AND key LIKE 'assistant' || char(9) || '%' AND day >= ? GROUP BY key ORDER BY count DESC, key LIMIT 40").bind(since),
  ]);
  const by = (kind) => counts.filter((r) => r.kind === kind).map(({ key, count }) => ({ key, count })).sort((a, b) => b.count - a.count || String(a.key).localeCompare(String(b.key)));
  const of = (kind) => new Map(by(kind).map((r) => [r.key, r.count]));
  const [secs, timed, read, acted, yielded] = [of("secs"), of("timed"), of("read"), new Map(acts.map((r) => [r.page, r.count])), new Map(yields.map((r) => [r.key, r]))];
  // A request Cloudflare counted is kept as class, name and path, tab-separated (edge.mjs).
  const hit = (r) => { const [, name, path] = String(r.key).split(String.fromCharCode(9)); return { name, path, count: r.count, day: r.day, last: r.last }; };
  return {
    days, since, series,
    previous: Object.fromEntries(previous.map((r) => [r.key, r.count])),
    pages: by("page").slice(0, 80).map((p) => ({ ...p, secs: secs.get(p.key) ?? 0, timed: timed.get(p.key) ?? 0, read: read.get(p.key) ?? 0, acted: acted.get(p.key) ?? 0 })),
    channels: by("channel").slice(0, 15).map((c) => ({ ...c, followed: yielded.get(c.key)?.visitors ?? 0, acted: yielded.get(c.key)?.acted ?? 0 })),
    referrers: by("visitor_referrer").filter((r) => r.key !== "(direct)").slice(0, 15),
    sources: by("utm").slice(0, 15),
    entries: by("entry").slice(0, 15),
    pasted: pasted.map(hit), asked: asked.map(hit),
  };
}

/** Outreach: the links made for one person each, with who opened theirs; the watch list; and the pages a link can point at. */
export async function outreach(db, now = Date.now()) {
  const [people, watched, paths] = await batch(db, [
    db.prepare(PEOPLE).bind(WORKSPACE),
    db.prepare(WATCH),
    db.prepare("SELECT key FROM site_daily WHERE kind = 'page' AND day >= ? GROUP BY key ORDER BY SUM(count) DESC, key LIMIT 60").bind(day(new Date(now - 90 * 86400_000))),
  ]);
  return { people, watch: watched.map((r) => r.term), paths: paths.map((r) => r.key) };
}

/** Health, the part that is the site's own count: addresses people tried that do not exist. */
export async function upkeep(db, days, now = Date.now()) {
  const [notFound] = await batch(db, [
    db.prepare("SELECT key, SUM(count) AS count FROM site_daily WHERE kind = 'notfound' AND day >= ? GROUP BY key ORDER BY count DESC, key LIMIT 30").bind(span(days, now).since),
  ]);
  return { notFound };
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
