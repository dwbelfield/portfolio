/**
 * Booking for derekbelfield.com: the /book page's own scheduler, writing straight onto Derek's Google calendar.
 *
 * Routes (run_worker_first in wrangler.jsonc sends them here):
 *   GET  /api/book/slots?type=<id>&from=<YYYY-MM-DD>&days=<n>   open start times, and the token the form must send back
 *   POST /api/book                                              make a booking (same-origin only)
 *   GET  /api/book/cancel?token=…                               what a cancel link refers to
 *   POST /api/book/cancel?token=…                               cancel it (same-origin only)
 *   GET, POST /api/book/brief?token=…                           the lookup on who booked: its reading and its answer (brief.mjs)
 * and, through analytics.mjs, the owner's own: the list on the admin's Leads screen, cancelling, and the lookup.
 *
 * Google does the calendar work and sends every email: the free/busy query says when Derek is busy, events.insert puts
 * the meeting on his calendar with the visitor as a guest and a Meet link, and `sendUpdates=all` has Google send the
 * invitation and, on cancel, the cancellation. The site sends no mail itself.
 *
 * Needs three Worker secrets (docs/booking-setup.md): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN.
 * Without them, or without ANALYTICS_DB, every route answers 503 `unavailable` and the page offers the mailto link.
 *
 * A booking is stored on its own (site_bookings). When the person booking is a visitor the analytics already follow
 * (visitor-key.mjs: not opted out, not from the EU, EEA, UK or Switzerland), the booking also keeps that visitor's
 * returning-visitor key, and the admin shows the name they typed on their sessions (report.mjs). Otherwise it keeps no
 * key and stays apart. The key goes when the booking does, 180 days after the meeting.
 */
import { channelOf } from "./identify.mjs";
import { clip } from "./shared.mjs";
// The rules live in booking-rules.mjs, which the /book page reads too.
import { RULES } from "./booking-rules.mjs";
import { knownVisitorKey } from "./visitor-key.mjs";
import { signToken, readToken } from "./tokens.mjs";
// The brief on who booked (brief.mjs): asked for when a booking is confirmed, read and answered at /api/book/brief.
import { BRIEF_SCHEMA, BRIEF_LIST, askBrief, briefConfig, briefRows, briefScheduled, handleBrief } from "./brief.mjs";

export { RULES, signToken, readToken };

const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const MAX_BODY = 4096;
const BUSY_CACHE_SECONDS = 60;
const PENDING_MS = 2 * MIN; // how long an unfinished booking holds its slot

// ── Time: wall-clock arithmetic in a named zone, so 9:00 stays 9:00 across a daylight-saving change. ──
const formatters = new Map();
function formatter(timeZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  }
  return formatters.get(timeZone);
}
/** The clock and calendar reading in `timeZone` at the instant `ms`. */
export function wallTime(ms, timeZone) {
  const out = {};
  for (const part of formatter(timeZone).formatToParts(new Date(ms))) if (part.type !== "literal") out[part.type] = Number(part.value);
  return out;
}
const offsetAt = (ms, timeZone) => {
  const w = wallTime(ms, timeZone);
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(ms / 1000) * 1000;
};
/** The instant at which the clock in `timeZone` reads the given date and time. */
export function zonedToUtc(year, month, dayOfMonth, hour, minute, timeZone) {
  const wall = Date.UTC(year, month - 1, dayOfMonth, hour, minute);
  const first = wall - offsetAt(wall, timeZone);
  return wall - offsetAt(first, timeZone);
}
const pad2 = (n) => String(n).padStart(2, "0");
/** The calendar date (YYYY-MM-DD) in `timeZone` at the instant `ms`. */
export function localDate(ms, timeZone) {
  const w = wallTime(ms, timeZone);
  return `${w.year}-${pad2(w.month)}-${pad2(w.day)}`;
}
const addDays = (date, n) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const weekdayOf = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
const minutesOf = (clock) => {
  const [h, m] = clock.split(":").map(Number);
  return h * 60 + m;
};
const toMs = (value) => (typeof value === "number" ? value : Date.parse(value));
const validZone = (value) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/**
 * Open start times, as ISO strings in UTC, oldest first.
 *   type    a key of rules.types
 *   now     the present instant, in ms
 *   from    first date to look at (YYYY-MM-DD in rules.timezone); today if earlier or missing
 *   days    how many dates to look at
 *   busy    [{ start, end }] intervals that are taken (ms or ISO), before the buffer is applied
 *   booked  { "YYYY-MM-DD": n } bookings already made through the site, by date in rules.timezone
 */
export function computeSlots({ rules = RULES, type, now, from, days, busy = [], booked = {} }) {
  const kind = rules.types[type];
  if (!kind) return [];
  const zone = rules.timezone;
  const today = localDate(now, zone);
  const first = from && from > today ? from : today;
  const span = Math.max(1, Math.min(rules.horizonDays + 2, Math.floor(Number(days)) || rules.horizonDays + 2));
  const earliest = now + rules.noticeHours * HOUR, latest = now + rules.horizonDays * DAY;
  const opens = minutesOf(rules.open), closes = minutesOf(rules.close), buffer = rules.bufferMinutes * MIN;
  const taken = busy.map((b) => [toMs(b.start) - buffer, toMs(b.end) + buffer]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a);

  const out = [];
  for (let i = 0; i < span; i++) {
    const date = addDays(first, i);
    if (!rules.weekdays.includes(weekdayOf(date))) continue;
    if ((booked[date] ?? 0) >= rules.maxPerDay) continue;
    const [y, m, d] = date.split("-").map(Number);
    for (let minute = opens; minute + kind.minutes <= closes; minute += rules.slotStepMinutes) {
      const start = zonedToUtc(y, m, d, Math.floor(minute / 60), minute % 60, zone);
      const end = start + kind.minutes * MIN;
      if (start < earliest || start > latest) continue;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      out.push(new Date(start).toISOString());
    }
  }
  return out;
}

const encoder = new TextEncoder();
async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ── Google Calendar. One refresh token, exchanged for an hour-long access token that is kept per isolate. ──
const failure = (code, status) => Object.assign(new Error(code), { code, status });
const API = "https://www.googleapis.com/calendar/v3";

/**
 * The three calls the booking needs. `calendar` is the id of Derek's main calendar (his address); events go on
 * "primary", which is the same calendar. `fetcher` is swapped in tests.
 */
export function googleCalendar({ clientId, clientSecret, refreshToken, calendar, fetcher = fetch }) {
  let access = { token: null, until: 0 };
  async function token(fresh = false) {
    if (!fresh && access.token && access.until > Date.now() + MIN) return access.token;
    const res = await fetcher("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }).toString(),
    });
    const data = await res.json().catch(() => ({}));
    // invalid_grant: the refresh token has expired or been revoked. Only a new approval fixes it (docs/booking-setup.md).
    if (!res.ok || !data.access_token) throw failure(data.error === "invalid_grant" ? "invalid_grant" : "google_token", res.status);
    access = { token: data.access_token, until: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
    return access.token;
  }
  async function call(method, path, body) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetcher(`${API}${path}`, {
        method,
        headers: { authorization: `Bearer ${await token(attempt > 0)}`, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      // An access token Google no longer accepts: fetch a new one and try once more.
      if (res.status === 401 && attempt === 0) continue;
      return res;
    }
  }
  return {
    check: () => token(),
    /** Busy intervals between two instants, across the main calendar and any others listed. */
    async freeBusy(timeMin, timeMax, others = []) {
      const ids = [calendar, ...others];
      const res = await call("POST", "/freeBusy", { timeMin: new Date(timeMin).toISOString(), timeMax: new Date(timeMax).toISOString(), items: ids.map((id) => ({ id })) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw failure("google_freebusy", res.status);
      const busy = [];
      for (const id of ids) {
        const entry = data.calendars?.[id];
        // A calendar that can't be read must not look like an empty one.
        if (!entry || entry.errors?.length) throw failure("google_freebusy_calendar", 502);
        for (const b of entry.busy ?? []) busy.push({ start: b.start, end: b.end });
      }
      return busy;
    },
    /** Creates the event with a Meet link; Google emails the invitation to the guests. */
    async insert(event) {
      const res = await call("POST", "/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all", event);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.id) throw failure("google_insert", res.status);
      const meet = data.hangoutLink || data.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri || null;
      return { id: data.id, meetUrl: meet };
    },
    /** Deletes the event; Google emails the cancellation. An event that is already gone counts as deleted. */
    async remove(eventId) {
      const res = await call("DELETE", `/calendars/primary/events/${encodeURIComponent(eventId)}?sendUpdates=all`);
      if (!res.ok && res.status !== 410 && res.status !== 404) throw failure("google_delete", res.status);
    },
  };
}

/**
 * Local development only: `BOOKING_STUB=1` in .dev.vars (never deployed) stands in for Google on this machine's own
 * address, so the whole flow can be run without an account. `BOOKING_STUB_BUSY` may hold a JSON list of
 * { start, end } to pretend the calendar has things on it.
 */
function stubCalendar(env) {
  return {
    check: async () => "stub",
    async freeBusy() {
      try {
        return JSON.parse(env.BOOKING_STUB_BUSY || "[]");
      } catch {
        return [];
      }
    },
    async insert(event) {
      const id = `stub${crypto.randomUUID().replace(/-/g, "")}`;
      console.log("booking stub: insert", event.start.dateTime, `guests=${event.attendees.length}`);
      return { id, meetUrl: `https://meet.google.com/stub-${id.slice(4, 8)}-${id.slice(8, 11)}` };
    },
    async remove(eventId) {
      console.log("booking stub: delete", eventId);
    },
  };
}

const SECRETS = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"];
const hasDb = (env) => typeof env?.ANALYTICS_DB?.prepare === "function";
const isLocal = (url) => url.hostname === "localhost" || url.hostname === "127.0.0.1";
/** "live" with the three secrets, "stub" on a local machine that asked for it, otherwise null: booking is off. */
function modeOf(env, url) {
  if (!hasDb(env)) return null;
  if (env.BOOKING_STUB === "1" && isLocal(url)) return "stub";
  return SECRETS.every((name) => typeof env[name] === "string" && env[name]) ? "live" : null;
}
let live = null;
function calendarFor(env, mode) {
  if (mode === "stub") return stubCalendar(env);
  // One client per isolate, so the access token is reused; rebuilt if a secret changes.
  const key = `${env.GOOGLE_CLIENT_ID}|${env.GOOGLE_REFRESH_TOKEN}`;
  if (live?.key !== key) {
    live = { key, client: googleCalendar({ clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, refreshToken: env.GOOGLE_REFRESH_TOKEN, calendar: env.BOOKING_CALENDAR || env.OWNER_EMAIL || "primary" }) };
  }
  return live.client;
}
// The key that signs cancel links and form tokens. BOOKING_SECRET if set, so that replacing the Google client leaves old links working.
const secretOf = (env, mode) => `booking|${env.BOOKING_SECRET || env.GOOGLE_CLIENT_SECRET || (mode === "stub" ? "local-stub" : "")}`;

// ── Storage ──
const SCHEMA = [
  // `day` is the meeting's date in RULES.timezone, for the daily cap. Status: pending (slot held while Google is asked), confirmed, cancelled.
  `CREATE TABLE IF NOT EXISTS site_bookings (
     id TEXT PRIMARY KEY, created_at TEXT NOT NULL, type TEXT NOT NULL, start_at TEXT NOT NULL, end_at TEXT NOT NULL, day TEXT NOT NULL,
     name TEXT NOT NULL, email TEXT NOT NULL, note TEXT, timezone TEXT, event_id TEXT, meet_url TEXT, status TEXT NOT NULL,
     channel TEXT, referrer TEXT, cancelled_at TEXT)`,
  `CREATE INDEX IF NOT EXISTS site_bookings_start ON site_bookings (start_at)`,
  // Per-day counters behind the abuse limits, keyed by a one-way code of the connection or the email address. Kept two days.
  `CREATE TABLE IF NOT EXISTS site_booking_limits (day TEXT NOT NULL, k TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, k))`,
  ...BRIEF_SCHEMA,
];
// Columns added after the table first shipped: CREATE IF NOT EXISTS leaves an existing table as it is, so each is added
// here; on a database that already has it the statement fails and is ignored. `v` is the booker's returning-visitor
// key (visitor-key.mjs), null for a visitor the analytics do not follow.
const COLUMNS = [["site_bookings", "v TEXT"]];
const INDEXES = [`CREATE INDEX IF NOT EXISTS site_bookings_v ON site_bookings (v)`];
// Applied once per isolate and database (idempotent), as analytics.mjs does for its own tables.
const ready = new WeakMap();
function schema(db) {
  if (!ready.has(db)) {
    ready.set(db, (async () => {
      await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
      for (const [table, column] of COLUMNS) await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column}`).run().catch(() => {});
      await db.batch(INDEXES.map((sql) => db.prepare(sql)));
    })().catch((error) => {
      ready.delete(db);
      throw error;
    }));
  }
  return ready.get(db);
}
/** For analytics.mjs: its visitor reports read site_bookings, so the table must exist before they run. */
export const bookingSchema = schema;
const iso = (ms) => new Date(ms).toISOString();
const HOLDING = "(status = 'confirmed' OR (status = 'pending' AND created_at > ?))";

/** What the site itself has booked from now on: the intervals, and how many per day. */
async function held(db, now) {
  const { results } = await db.prepare(`SELECT start_at, end_at, day FROM site_bookings WHERE end_at > ? AND ${HOLDING}`).bind(iso(now), iso(now - PENDING_MS)).all();
  const perDay = {};
  for (const row of results ?? []) perDay[row.day] = (perDay[row.day] ?? 0) + 1;
  return { intervals: (results ?? []).map((r) => ({ start: r.start_at, end: r.end_at })), perDay };
}

// ── Busy times, asked of Google at most once a minute per data centre. A booking always asks afresh. ──
let memo = { at: 0, busy: null };
const busyKey = (url) => new Request(new URL("/api/book/_busy", url.origin).toString());
async function busyTimes(calendar, url, now, ctx) {
  if (memo.busy && now - memo.at < BUSY_CACHE_SECONDS * 1000) return memo.busy;
  const cache = globalThis.caches?.default;
  try {
    const hit = await cache?.match(busyKey(url));
    if (hit) return (memo = { at: now, busy: await hit.json() }).busy;
  } catch {}
  const busy = await calendar.freeBusy(now, now + (RULES.horizonDays + 2) * DAY, RULES.busyCalendars);
  memo = { at: now, busy };
  const stored = cache?.put(busyKey(url), new Response(JSON.stringify(busy), { headers: { "content-type": "application/json", "cache-control": `max-age=${BUSY_CACHE_SECONDS}` } }));
  if (stored) ctx?.waitUntil?.(stored.catch(() => {}));
  return busy;
}
async function forgetBusy(url) {
  memo = { at: 0, busy: null };
  try {
    await globalThis.caches?.default?.delete(busyKey(url));
  } catch {}
}

// ── Responses ──
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex" } });
const unavailable = () => json({ error: "unavailable" }, 503);

export const isBookingPath = (pathname) => pathname === "/api/book" || pathname.startsWith("/api/book/");

// ── Cleaning what a visitor typed ──
const tidy = (value, max) => clip(value, max * 4).replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, " ");
const EMAIL = /^[^\s@<>()",;:\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const tagOf = (value) => {
  const t = String(value ?? "").trim().toLowerCase().slice(0, 60);
  return /^[a-z0-9][a-z0-9._-]*$/.test(t) ? t : null;
};
function hostOf(value, ownHost) {
  try {
    const host = new URL(clip(value, 2000)).hostname.replace(/^www\./, "").toLowerCase();
    return host && host !== ownHost.replace(/^www\./, "") ? host.slice(0, 120) : null;
  } catch {
    return null;
  }
}
/** The fields of a booking request, cleaned; or the name of the first field that won't do. */
export function readRequest(body, rules = RULES) {
  const type = typeof body?.type === "string" && Object.hasOwn(rules.types, body.type) ? body.type : null;
  if (!type) return { field: "type" };
  const start = typeof body.start === "string" && body.start.length <= 30 ? Date.parse(body.start) : NaN;
  if (!Number.isFinite(start)) return { field: "start" };
  const name = tidy(body.name, rules.limits.name).replace(/\s+/g, " ").trim();
  // A name is not a place for a link: the event title is emailed to whatever address was given.
  if (!name || name.length > rules.limits.name || /:\/\/|www\./i.test(name)) return { field: "name" };
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!email || email.length > rules.limits.email || !EMAIL.test(email)) return { field: "email" };
  const note = tidy(body.note ?? "", rules.limits.note).replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (note.length > rules.limits.note) return { field: "note" };
  const timezone = typeof body.timezone === "string" && body.timezone.length <= 64 && validZone(body.timezone) ? body.timezone : null;
  return { value: { type, start, end: start + rules.types[type].minutes * MIN, name, email, note, timezone } };
}

function eventFor(booking, cancelUrl, rules = RULES) {
  const kind = rules.types[booking.type];
  const lines = [`${kind.label} with ${rules.host}, booked at derekbelfield.com/book.`];
  if (rules.noteInInvite && booking.note) lines.push("", `From ${booking.name}:`, booking.note);
  lines.push("", `Need to cancel? ${cancelUrl}`);
  return {
    summary: `${kind.label}: ${booking.name} and ${rules.host}`,
    description: lines.join("\n"),
    start: { dateTime: iso(booking.start), timeZone: rules.timezone },
    end: { dateTime: iso(booking.end), timeZone: rules.timezone },
    attendees: [{ email: booking.email, displayName: booking.name }],
    conferenceData: { createRequest: { requestId: booking.id, conferenceSolutionKey: { type: "hangoutsMeet" } } },
    guestsCanInviteOthers: false,
    guestsCanModify: false,
    reminders: { useDefault: true },
    extendedProperties: { private: { bookingId: booking.id } },
  };
}

// ── GET /api/book/slots ──
async function slots({ url, db, calendar, secret, ctx }) {
  const type = url.searchParams.get("type") || "";
  if (!Object.hasOwn(RULES.types, type)) return json({ error: "invalid", field: "type" }, 400);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("from") || "") ? url.searchParams.get("from") : undefined;
  const now = Date.now();
  const [busy, ours] = await Promise.all([busyTimes(calendar, url, now, ctx), held(db, now)]);
  const open = computeSlots({ type, now, from, days: url.searchParams.get("days"), busy: [...busy, ...ours.intervals], booked: ours.perDay });
  return json({
    ok: true,
    type,
    minutes: RULES.types[type].minutes,
    timezone: RULES.timezone,
    slots: open,
    // Sent back with the booking: proof the form was loaded by a script, and when.
    token: await signToken(secret, "form", String(now), now + RULES.formTokenHours * HOUR),
  });
}

// ── POST /api/book ──
async function bump(db, today, key) {
  const row = await db.prepare("INSERT INTO site_booking_limits (day, k, count) VALUES (?, ?, 1) ON CONFLICT (day, k) DO UPDATE SET count = count + 1 RETURNING count").bind(today, key).first();
  return row?.count ?? 1;
}
const countOf = async (db, today, key) => (await db.prepare("SELECT count FROM site_booking_limits WHERE day = ? AND k = ?").bind(today, key).first())?.count ?? 0;

async function book({ request, url, db, env, ctx, calendar, secret }) {
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return json({ error: "too_large" }, 413);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: "too_large" }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "invalid" }, 400);
  }
  const parsed = readRequest(body);
  if (!parsed.value) return json({ error: "invalid", field: parsed.field }, 400);
  const wanted = parsed.value;
  const now = Date.now();
  const id = crypto.randomUUID();
  const confirmation = async (purpose, extra = {}) => ({
    ok: true, id, type: wanted.type, label: RULES.types[wanted.type].label, minutes: RULES.types[wanted.type].minutes, start: iso(wanted.start), end: iso(wanted.end),
    cancelUrl: `${url.origin}/book/cancel/?token=${await signToken(secret, purpose, id, wanted.start)}`, ...extra,
  });
  // What a bot gets: an answer shaped like success, with a cancel link that leads nowhere, and nothing stored.
  const dropped = async () => json(await confirmation("void", { meetUrl: null }));

  // The decoy field a person never sees, the token only the page's script can fetch, and the time a person needs to fill a form.
  if (typeof body.fax === "string" ? body.fax.trim() : body.fax) return dropped();
  const form = await readToken(secret, "form", body.token, now);
  if (!form) return dropped();
  if (form.expired) return json({ error: "stale" }, 409);
  if (now - Number(form.value) < RULES.minFormSeconds * 1000) return dropped();

  // Per-day limits, by a one-way code of the connection and of the email address.
  const today = iso(now).slice(0, 10);
  const address = await sha256(`${secret}|${today}|ip|${request.headers.get("cf-connecting-ip") || "local"}`);
  const mailbox = await sha256(`${secret}|${today}|email|${wanted.email.toLowerCase()}`);
  if ((await bump(db, today, `try:${address}`)) > RULES.attemptsPerAddressPerDay) return json({ error: "limit" }, 429);
  if ((await countOf(db, today, `ip:${address}`)) >= RULES.perAddressPerDay || (await countOf(db, today, `mail:${mailbox}`)) >= RULES.perAddressPerDay) return json({ error: "limit" }, 429);

  // Is the slot still open? Asked of Google now, not of the cache.
  const day = localDate(wanted.start, RULES.timezone);
  const pad = RULES.bufferMinutes * MIN;
  const [busy, ours] = await Promise.all([calendar.freeBusy(wanted.start - pad - MIN, wanted.end + pad + MIN, RULES.busyCalendars), held(db, now)]);
  const open = computeSlots({ type: wanted.type, now, from: day, days: 1, busy: [...busy, ...ours.intervals], booked: ours.perDay });
  if (!open.includes(iso(wanted.start))) return json({ error: "taken" }, 409);

  // Hold it. One statement, so two people asking for the same time can't both get it.
  const source = body.source && typeof body.source === "object" ? body.source : {};
  const referrer = hostOf(source.referrer, url.hostname);
  const utm = tagOf(source.utm_source);
  const channel = channelOf({ referrer, source: utm, medium: tagOf(source.utm_medium) });
  const stale = iso(now - PENDING_MS);
  const hold = await db
    .prepare(
      `INSERT INTO site_bookings (id, created_at, type, start_at, end_at, day, name, email, note, timezone, status, channel, referrer)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'pending', ?11, ?12
       WHERE NOT EXISTS (SELECT 1 FROM site_bookings WHERE (status = 'confirmed' OR (status = 'pending' AND created_at > ?13)) AND start_at < ?14 AND end_at > ?15)
         AND (SELECT COUNT(*) FROM site_bookings WHERE day = ?6 AND (status = 'confirmed' OR (status = 'pending' AND created_at > ?13))) < ?16`,
    )
    .bind(id, iso(now), wanted.type, iso(wanted.start), iso(wanted.end), day, wanted.name, wanted.email, wanted.note || null, wanted.timezone, channel, utm ? `tag: ${utm}` : referrer, stale,
      iso(wanted.end + pad), iso(wanted.start - pad), RULES.maxPerDay)
    .run();
  if (!(hold.meta?.changes > 0)) return json({ error: "taken" }, 409);

  const answer = await confirmation("cancel");
  let event;
  try {
    event = await calendar.insert(eventFor({ ...wanted, id }, answer.cancelUrl));
  } catch (error) {
    await db.prepare("DELETE FROM site_bookings WHERE id = ? AND status = 'pending'").bind(id).run();
    throw error;
  }
  // Whose visits this is, when the analytics already follow them; null otherwise, and the booking stays apart.
  const visitor = await knownVisitorKey(request, env);
  try {
    await db.batch([
      db.prepare("UPDATE site_bookings SET status = 'confirmed', event_id = ?, meet_url = ?, v = ? WHERE id = ?").bind(event.id, event.meetUrl, visitor, id),
      db.prepare("INSERT INTO site_booking_limits (day, k, count) VALUES (?, ?, 1) ON CONFLICT (day, k) DO UPDATE SET count = count + 1").bind(today, `ip:${address}`),
      db.prepare("INSERT INTO site_booking_limits (day, k, count) VALUES (?, ?, 1) ON CONFLICT (day, k) DO UPDATE SET count = count + 1").bind(today, `mail:${mailbox}`),
    ]);
  } catch (error) {
    // The calendar has it but the record doesn't: take it back off the calendar rather than leave a meeting nobody can cancel.
    await calendar.remove(event.id).catch(() => {});
    await db.prepare("DELETE FROM site_bookings WHERE id = ?").bind(id).run().catch(() => {});
    throw error;
  }
  await forgetBusy(url);
  // Who is this? A Claude session is started to find out (brief.mjs); the answer to the visitor does not wait for it.
  ctx?.waitUntil?.(askBrief({ env, db, secret, origin: url.origin, id, local: isLocal(url) }));
  return json({ ...answer, meetUrl: event.meetUrl });
}

// ── /api/book/cancel ──
async function cancelRow(db, calendar, url, row) {
  if (row.status !== "cancelled") {
    if (row.event_id) await calendar.remove(row.event_id);
    await db.prepare("UPDATE site_bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ?").bind(iso(Date.now()), row.id).run();
    await forgetBusy(url);
  }
  return { ok: true, status: "cancelled" };
}
async function cancel({ request, url, db, calendar, secret }) {
  const token = await readToken(secret, "cancel", url.searchParams.get("token"));
  if (!token) return json({ error: "invalid" }, 404);
  const row = await db.prepare("SELECT id, type, start_at, end_at, status, event_id FROM site_bookings WHERE id = ? AND status != 'pending'").bind(token.value).first();
  if (!row) return json({ error: "invalid" }, 404);
  const about = { type: row.type, label: RULES.types[row.type]?.label ?? row.type, start: row.start_at, end: row.end_at };
  // A link stops working when the meeting starts; one already used keeps saying so.
  if (token.expired && row.status !== "cancelled") return json({ error: "expired", ...about }, 410);
  if (request.method === "GET") return json({ ok: true, status: row.status, ...about });
  return json({ ...(await cancelRow(db, calendar, url, row)), ...about });
}

// ── Entry points ──
export async function handleBooking(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "");
  const method = request.method;
  const route = `${method} ${path}`;
  if (!["GET /api/book/slots", "POST /api/book", "GET /api/book/cancel", "POST /api/book/cancel", "GET /api/book/brief", "POST /api/book/brief"].includes(route)) return json({ error: "not_found" }, 404);
  // A write must come from a page on this site (the same check as the analytics beacon). The brief's answer is the
  // exception: it comes from a Claude session, not a page, and its token is the permission.
  const fromSession = path === "/api/book/brief";
  if (method !== "GET" && !fromSession && (request.headers.get("origin") !== url.origin || request.headers.get("sec-fetch-site") === "cross-site")) return json({ error: "forbidden" }, 403);
  const mode = modeOf(env, url);
  if (!mode) return unavailable();
  try {
    const db = env.ANALYTICS_DB;
    await schema(db);
    const context = { request, url, db, env, ctx, calendar: calendarFor(env, mode), secret: secretOf(env, mode) };
    if (route === "GET /api/book/slots") return await slots(context);
    if (route === "POST /api/book") return await book(context);
    if (fromSession) return await handleBrief(context);
    return await cancel(context);
  } catch (error) {
    // Google refused, or the database did. Logged by kind only; the page falls back to email.
    console.error("booking", error?.code || error?.name || "error", error?.status || "");
    return unavailable();
  }
}

/**
 * Whether booking works, for the admin: Google is asked, so no screen waits on this for its own numbers.
 * `lookup` is whether a booking can start a lookup on who booked (brief.mjs).
 */
export async function bookingState(env, url) {
  const mode = modeOf(env, url);
  let google = mode === "stub" ? "stub" : "not_configured";
  if (mode === "live") {
    google = await calendarFor(env, mode).check().then(() => "ok", (error) => (error?.code === "invalid_grant" ? "invalid_grant" : "error"));
  }
  return { google, missing: mode ? [] : SECRETS.filter((name) => !env[name]), lookup: lookupState(env, url) };
}
export const lookupState = (env, url) => briefConfig(env, isLocal(url));

/**
 * The bookings on record, for the admin's Leads screen (report.mjs): two statements to send in its one batch, and
 * what to make of their answers. `visits` is how many of the visitor's sessions are on record under the key the
 * booking kept.
 */
export const bookingQueries = (db) => [
  db.prepare(`SELECT id, created_at AS created, type, start_at AS start, end_at AS end, name, email, note, timezone, meet_url AS meet, status, channel, referrer, cancelled_at AS cancelled,
                     (SELECT COUNT(*) FROM site_sessions m WHERE m.v = site_bookings.v) AS visits
              FROM site_bookings WHERE status != 'pending' ORDER BY start_at DESC LIMIT 200`),
  db.prepare(BRIEF_LIST),
];
export function bookingRows([list, found], now = Date.now()) {
  const brief = briefRows(found, now);
  return (list ?? []).map((b) => ({ ...b, label: RULES.types[b.type]?.label ?? b.type, brief: brief.get(b.id) ?? null }));
}

/** The owner asking for the lookup from that page, whether or not one has run. */
export async function ownerBrief(env, url, id) {
  const mode = modeOf(env, url);
  if (!mode) throw Object.assign(new Error("Booking is not set up"), { status: 400 });
  await schema(env.ANALYTICS_DB);
  const done = await askBrief({ env, db: env.ANALYTICS_DB, secret: secretOf(env, mode), origin: url.origin, id, force: true, local: isLocal(url) });
  if (done.config === "not_configured") throw Object.assign(new Error("Lookups are not set up"), { status: 400 });
  if (!done.asked) throw Object.assign(new Error(done.error || "No upcoming booking with that id"), { status: 400 });
  return { ok: true };
}

/** The owner cancelling from that page: the same as the visitor's link, without the token. */
export async function ownerCancel(env, url, id) {
  const mode = modeOf(env, url);
  if (!mode) throw Object.assign(new Error("Booking is not set up"), { status: 400 });
  await schema(env.ANALYTICS_DB);
  const row = await env.ANALYTICS_DB.prepare("SELECT id, status, event_id FROM site_bookings WHERE id = ? AND status != 'pending'").bind(String(id || "")).first();
  if (!row) throw Object.assign(new Error("No such booking"), { status: 400 });
  return cancelRow(env.ANALYTICS_DB, calendarFor(env, mode), url, row);
}

/** Daily: bookings are deleted 180 days after the meeting, the abuse counters after two days, abandoned holds at once. */
export async function bookingScheduled(env) {
  if (!hasDb(env)) return;
  const db = env.ANALYTICS_DB, now = Date.now();
  await schema(db);
  await db.batch([
    db.prepare("DELETE FROM site_bookings WHERE start_at < ?").bind(iso(now - RULES.retentionDays * DAY)),
    db.prepare("DELETE FROM site_bookings WHERE status = 'pending' AND created_at < ?").bind(iso(now - HOUR)),
    db.prepare("DELETE FROM site_booking_limits WHERE day < ?").bind(iso(now - 2 * DAY).slice(0, 10)),
  ]);
  // Briefs go with their bookings; an upcoming booking still without one is asked for again (brief.mjs).
  const liveSecret = SECRETS.every((name) => typeof env[name] === "string" && env[name]) ? secretOf(env, "live") : null;
  await briefScheduled({ env, db, secret: liveSecret, now });
}
