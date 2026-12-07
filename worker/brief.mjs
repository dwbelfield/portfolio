/**
 * The brief on someone who booked a call: who they are, where they work, what is worth knowing before talking to them.
 *
 * The Worker does no research itself. When a booking is confirmed it starts a Claude session in Derek's own account
 * (a cloud scheduled task with an API trigger; docs/brief-setup.md) and hands it one address, good for that booking
 * alone and for one day:
 *   GET  /api/book/brief?token=…   what the person typed, and the companies their visits came from
 *   POST /api/book/brief?token=…   the finished brief
 * The session reads the first, looks the person up on the public web, and sends the brief to the second. The brief is
 * shown on the booking in the admin (worker/admin/pages/bookings.html) and deleted with the booking.
 *
 * The session holds no standing secret: the address is all it is given, and all it can do with it is read and answer
 * that one booking. Needs BRIEF_FIRE_URL (a var in wrangler.jsonc: the task's fire address) and the Worker secret
 * BRIEF_FIRE_TOKEN. Without both nothing is asked, and the admin says so. `BRIEF_STUB=1` in .dev.vars (never deployed)
 * stands in for the session on this machine.
 *
 * booking.mjs owns the routes, the signing secret and the wiring; everything here takes them as arguments.
 */
import { RULES } from "./booking-rules.mjs";
import { clip } from "./shared.mjs";
import { signToken, readToken } from "./tokens.mjs";

const HOUR = 3_600_000, DAY = 86_400_000;
const TOKEN_MS = DAY; // how long the address handed to a lookup works
const MAX_TRIES = 3; // lookups started for one booking without the owner asking
const RETRY_MS = 6 * HOUR; // a lookup that has not answered by then may be started again
const LATE_MS = 2 * HOUR; // after this an unanswered lookup is shown as not having come back
const MAX_REPLY = 16_384;
const SITE = "https://derekbelfield.com";
// The only place the trigger token is ever sent.
const FIRE = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[\w-]+\/fire$/;
export const LIMITS = { headline: 160, body: 6000, links: 12, label: 80, url: 400 };
const SURE = ["high", "medium", "low", "none"];

// One row per booking that a lookup was started for. `asked_at` and `tries` count the starts, `session` is the Claude
// session's address, `error` why the last start failed; the rest is the brief as it came back.
export const BRIEF_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS site_briefs (
     booking TEXT PRIMARY KEY, asked_at TEXT, tries INTEGER NOT NULL DEFAULT 0, session TEXT, error TEXT,
     done_at TEXT, sure TEXT, headline TEXT, body TEXT, links TEXT)`,
];

const iso = (ms) => new Date(ms).toISOString();
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex" } });

/** "ok" with the fire address and its token, "stub" on a local machine that asked for it, otherwise "not_configured". */
export function briefConfig(env, local = false) {
  if (env?.BRIEF_STUB === "1" && local) return "stub";
  return FIRE.test(env?.BRIEF_FIRE_URL || "") && typeof env?.BRIEF_FIRE_TOKEN === "string" && env.BRIEF_FIRE_TOKEN ? "ok" : "not_configured";
}

// ── What comes back ──
const oneLine = (value, max) => clip(value, max * 4).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
/** A brief as sent, cleaned; or the name of the first field that won't do. */
export function readBrief(body) {
  if (!body || typeof body !== "object") return { field: "body" };
  if (!SURE.includes(body.sure)) return { field: "sure" };
  const headline = oneLine(body.headline, LIMITS.headline);
  if (!headline || headline.length > LIMITS.headline) return { field: "headline" };
  const text = typeof body.body === "string"
    ? body.body.slice(0, LIMITS.body * 2).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/\n{3,}/g, "\n\n").trim()
    : "";
  if (!text || text.length > LIMITS.body) return { field: "body" };
  const links = [];
  if (body.links != null) {
    if (!Array.isArray(body.links) || body.links.length > LIMITS.links) return { field: "links" };
    for (const item of body.links) {
      let url;
      try {
        url = new URL(clip(item?.url, LIMITS.url + 1));
      } catch {
        return { field: "links" };
      }
      // Only a web address may become a link in the admin.
      if (!/^https?:$/.test(url.protocol) || url.href.length > LIMITS.url) return { field: "links" };
      links.push({ label: oneLine(item.label, LIMITS.label).slice(0, LIMITS.label) || url.hostname.replace(/^www\./, ""), url: url.href });
    }
  }
  return { value: { sure: body.sure, headline, body: text, links } };
}

async function store(db, id, brief, now) {
  await db
    .prepare(
      `INSERT INTO site_briefs (booking, tries, done_at, sure, headline, body, links) VALUES (?1, 0, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT (booking) DO UPDATE SET done_at = ?2, sure = ?3, headline = ?4, body = ?5, links = ?6, error = NULL`,
    )
    .bind(id, iso(now), brief.sure, brief.headline, brief.body, JSON.stringify(brief.links))
    .run();
}

// ── Starting a lookup ──
const STAND_IN = {
  sure: "none",
  headline: "Local stand-in: nobody was looked up",
  body: "Who\nThis is the stand-in brief the site writes on this machine when BRIEF_STUB=1. No Claude session was started.\n\nWorth asking\n- Whether the real one reads as well as this one.",
  links: [{ label: "The booking page", url: "https://derekbelfield.com/book/" }],
};

/**
 * Starts the lookup for one booking, if it is confirmed, still ahead, and has not been looked up or tried too often.
 * `force` (the owner's button) starts it regardless. Never throws: a booking must not fail because a brief could not
 * be asked for. Answers { config, asked, error? }.
 */
export async function askBrief({ env, db, secret, origin = SITE, id, now = Date.now(), fetcher = fetch, force = false, local = false }) {
  const config = briefConfig(env, local);
  if (config === "not_configured") return { config, asked: false };
  try {
    const booking = await db.prepare("SELECT id FROM site_bookings WHERE id = ? AND status = 'confirmed' AND end_at > ?").bind(String(id || ""), iso(now)).first();
    if (!booking) return { config, asked: false };
    // One statement claims the attempt, so the booking's own request and the daily run can't both start one.
    const claim = await db
      .prepare(
        `INSERT INTO site_briefs (booking, asked_at, tries) VALUES (?1, ?2, 1)
         ON CONFLICT (booking) DO UPDATE SET asked_at = ?2, tries = tries + 1, error = NULL, session = NULL
         WHERE ?3 = 1 OR (done_at IS NULL AND tries < ?4 AND (asked_at IS NULL OR asked_at < ?5))`,
      )
      .bind(booking.id, iso(now), force ? 1 : 0, MAX_TRIES, iso(now - RETRY_MS))
      .run();
    if (!(claim.meta?.changes > 0)) return { config, asked: false };

    const address = `${origin}/api/book/brief?token=${await signToken(secret, "brief", booking.id, now + TOKEN_MS)}`;
    if (config === "stub") {
      console.log("brief stub:", address);
      await store(db, booking.id, STAND_IN, now);
      return { config, asked: true };
    }
    let session = null, error = null;
    try {
      const res = await fetcher(env.BRIEF_FIRE_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${env.BRIEF_FIRE_TOKEN}`, "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01", "content-type": "application/json" },
        body: JSON.stringify({ text: `booking: ${booking.id}\naddress: ${address}` }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) session = clip(data?.claude_code_session_url, 300) || null;
      else error = oneLine(data?.error?.message || data?.error?.type || "", 160).slice(0, 160) || `HTTP ${res.status}`;
    } catch {
      error = "Claude could not be reached";
    }
    await db.prepare("UPDATE site_briefs SET session = ?, error = ? WHERE booking = ?").bind(session, error, booking.id).run();
    return error ? { config, asked: false, error } : { config, asked: true };
  } catch {
    return { config, asked: false, error: "failed" };
  }
}

// ── The address a lookup reads and answers ──
async function about(db, id) {
  const b = await db.prepare("SELECT id, type, start_at, end_at, name, email, note, timezone, channel, referrer, v FROM site_bookings WHERE id = ? AND status = 'confirmed'").bind(id).first();
  if (!b) return null;
  // The companies this person's visits came from, when the analytics follow them (visitor-key.mjs). No table, no list.
  const visitedFrom = b.v
    ? await db.prepare("SELECT DISTINCT company AS name, company_domain AS domain FROM site_sessions WHERE v = ? AND company IS NOT NULL LIMIT 5").bind(b.v).all().then((r) => r.results ?? [], () => [])
    : [];
  return {
    ok: true,
    booking: {
      id: b.id,
      call: RULES.types[b.type]?.label ?? b.type,
      minutes: Math.round((Date.parse(b.end_at) - Date.parse(b.start_at)) / 60_000),
      start: b.start_at,
      name: b.name,
      email: b.email,
      note: b.note || "",
      timezone: b.timezone || null,
      cameFrom: [b.channel, b.referrer].filter(Boolean).join(" · ") || "Direct",
    },
    visitedFrom,
    host: RULES.host,
    reply: {
      how: "POST JSON to this same address",
      sure: SURE.join(" | "),
      headline: `one line, at most ${LIMITS.headline} characters`,
      body: `plain text, at most ${LIMITS.body} characters`,
      links: `at most ${LIMITS.links} of { label, url }, http or https`,
    },
  };
}

/** GET and POST /api/book/brief. The token is the whole of the permission: one booking, one day. */
export async function handleBrief({ request, url, db, secret, now = Date.now() }) {
  const token = await readToken(secret, "brief", url.searchParams.get("token"), now);
  if (!token) return json({ error: "invalid" }, 404);
  if (token.expired) return json({ error: "expired" }, 410);
  const found = await about(db, token.value);
  if (!found) return json({ error: "invalid" }, 404);
  if (request.method === "GET") return json(found);
  if (Number(request.headers.get("content-length") || 0) > MAX_REPLY) return json({ error: "too_large" }, 413);
  const raw = await request.text();
  if (raw.length > MAX_REPLY) return json({ error: "too_large" }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "invalid", field: "json" }, 400);
  }
  const parsed = readBrief(body);
  if (!parsed.value) return json({ error: "invalid", field: parsed.field }, 400);
  await store(db, token.value, parsed.value, now);
  return json({ ok: true });
}

// ── For the admin ──
/** Every brief on record: the statement, for a batch, and its rows by booking id, shaped for the admin. */
export const BRIEF_LIST = "SELECT booking, asked_at, tries, session, error, done_at, sure, headline, body, links FROM site_briefs";
export function briefRows(results, now = Date.now()) {
  const out = new Map();
  for (const r of results ?? []) {
    const answered = Boolean(r.done_at) && (!r.asked_at || r.done_at >= r.asked_at);
    let links = [];
    try {
      links = JSON.parse(r.links || "[]");
    } catch {}
    out.set(r.booking, {
      // done: the brief is in. failed: the last start was refused. asked: a session is working. late: it never answered.
      state: answered ? "done" : r.error ? "failed" : r.asked_at && now - Date.parse(r.asked_at) < LATE_MS ? "asked" : "late",
      asked: r.asked_at, done: r.done_at, session: r.session, error: r.error,
      ...(r.done_at ? { sure: r.sure, headline: r.headline, body: r.body, links } : {}),
    });
  }
  return out;
}
export const briefs = async (db, now = Date.now()) => briefRows((await db.prepare(BRIEF_LIST).all()).results, now);

/** Daily: briefs go when their booking does, and upcoming bookings still without one are asked for again. */
export async function briefScheduled({ env, db, secret, now = Date.now(), fetcher = fetch }) {
  await db.prepare("DELETE FROM site_briefs WHERE booking NOT IN (SELECT id FROM site_bookings)").run();
  if (briefConfig(env) !== "ok" || !secret) return [];
  const { results } = await db
    .prepare(
      `SELECT b.id FROM site_bookings b LEFT JOIN site_briefs r ON r.booking = b.id
       WHERE b.status = 'confirmed' AND b.start_at > ?1
         AND (r.booking IS NULL OR (r.done_at IS NULL AND r.tries < ?2 AND (r.asked_at IS NULL OR r.asked_at < ?3)))
       ORDER BY b.start_at LIMIT 3`,
    )
    .bind(iso(now), MAX_TRIES, iso(now - RETRY_MS))
    .all();
  const asked = [];
  for (const row of results ?? []) if ((await askBrief({ env, db, secret, id: row.id, now, fetcher })).asked) asked.push(row.id);
  return asked;
}
