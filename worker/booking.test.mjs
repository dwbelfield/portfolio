// node --test worker/booking.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { RULES, computeSlots, zonedToUtc, localDate, signToken, readToken, readRequest, googleCalendar, handleBooking, bookingState, bookingQueries, bookingRows, ownerCancel, bookingScheduled } from "./booking.mjs";
import { sessions, markOwn, OWN, AUTO, APART } from "./report.mjs";
import { returningKey } from "./visitor-key.mjs";
import { browserOf } from "./identify.mjs";
import { parseIp } from "./gtm/visitors/net.mjs";
import { WORKSPACE } from "./shared.mjs";

const at = (text) => Date.parse(text);
const chicago = (isoStart) => new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).format(new Date(isoStart));
const onDay = (slots, date) => slots.filter((s) => localDate(at(s), "America/Chicago") === date);

// Sunday 10 January 2027, noon UTC (6:00 in Chicago, standard time, UTC-6).
const SUNDAY = at("2027-01-10T12:00:00Z");

test("a clock time in Chicago, either side of both daylight-saving changes", () => {
  assert.equal(zonedToUtc(2027, 3, 12, 9, 0, "America/Chicago"), at("2027-03-12T15:00:00Z")); // Friday, standard time
  assert.equal(zonedToUtc(2027, 3, 15, 9, 0, "America/Chicago"), at("2027-03-15T14:00:00Z")); // Monday, after clocks go forward on the 14th
  assert.equal(zonedToUtc(2027, 11, 5, 16, 30, "America/Chicago"), at("2027-11-05T21:30:00Z")); // Friday, daylight time
  assert.equal(zonedToUtc(2027, 11, 8, 16, 30, "America/Chicago"), at("2027-11-08T22:30:00Z")); // Monday, after clocks go back on the 7th
  assert.equal(localDate(at("2027-03-15T04:30:00Z"), "America/Chicago"), "2027-03-14");
});

test("weekdays 9 to 5, every half hour, ending by 5", () => {
  const intro = computeSlots({ type: "intro", now: SUNDAY, days: 8 });
  const monday = onDay(intro, "2027-01-11");
  assert.equal(monday.length, 16);
  assert.equal(monday[0], "2027-01-11T15:00:00.000Z");
  assert.deepEqual([chicago(monday[0]), chicago(monday.at(-1))], ["09:00", "16:30"]);
  // A 45-minute consult can't start at 4:30.
  const consult = onDay(computeSlots({ type: "consult", now: SUNDAY, days: 8 }), "2027-01-11");
  assert.deepEqual([consult.length, chicago(consult.at(-1))], [15, "16:00"]);
  // No weekends: the 10th is a Sunday, the 16th and 17th the next weekend.
  for (const date of ["2027-01-10", "2027-01-16", "2027-01-17"]) assert.equal(onDay(intro, date).length, 0);
  assert.equal(onDay(intro, "2027-01-15").length, 16);
  assert.deepEqual(computeSlots({ type: "nope", now: SUNDAY }), []);
});

test("fifteen minutes clear before and after anything busy", () => {
  // Busy 10:00 to 11:00 in Chicago.
  const busy = [{ start: "2027-01-11T16:00:00Z", end: "2027-01-11T17:00:00Z" }];
  const intro = onDay(computeSlots({ type: "intro", now: SUNDAY, days: 3, busy }), "2027-01-11").map(chicago);
  assert.deepEqual(intro.slice(0, 4), ["09:00", "11:30", "12:00", "12:30"]); // 9:30 would end at 9:50, inside the buffer; 11:00 starts inside it
  // A consult from 9:00 ends at 9:45, exactly where the buffer begins: allowed. Afterwards the first is 11:30.
  const consult = onDay(computeSlots({ type: "consult", now: SUNDAY, days: 3, busy }), "2027-01-11").map(chicago);
  assert.deepEqual(consult.slice(0, 2), ["09:00", "11:30"]);
  // Busy until 11:15: 11:30 is exactly fifteen minutes later, so it stands; until 11:16 it goes.
  const until = (end) => onDay(computeSlots({ type: "intro", now: SUNDAY, days: 3, busy: [{ start: "2027-01-11T16:00:00Z", end }] }), "2027-01-11").map(chicago);
  assert.ok(until("2027-01-11T17:15:00Z").includes("11:30"));
  assert.ok(!until("2027-01-11T17:16:00Z").includes("11:30"));
  // Busy times may arrive as numbers or with an offset.
  const offset = onDay(computeSlots({ type: "intro", now: SUNDAY, days: 3, busy: [{ start: "2027-01-11T10:00:00-06:00", end: at("2027-01-11T17:00:00Z") }] }), "2027-01-11").map(chicago);
  assert.deepEqual(offset.slice(0, 2), ["09:00", "11:30"]);
});

test("twelve hours' notice, and no further than twenty-one days ahead", () => {
  // Monday midnight in Chicago: the first bookable start that day is noon.
  const midnight = at("2027-01-11T06:00:00Z");
  const monday = onDay(computeSlots({ type: "intro", now: midnight, days: 2 }), "2027-01-11").map(chicago);
  assert.equal(monday[0], "12:00");
  // Monday 6:00: nothing left that day (the earliest allowed start is 18:00), Tuesday is whole.
  const six = computeSlots({ type: "intro", now: at("2027-01-11T12:00:00Z"), days: 2 });
  assert.equal(onDay(six, "2027-01-11").length, 0);
  assert.equal(onDay(six, "2027-01-12").length, 16);
  // From Sunday 6:00 the horizon ends on Sunday the 31st at 6:00, so Friday the 29th is the last day offered.
  const all = computeSlots({ type: "intro", now: SUNDAY });
  assert.equal(localDate(at(all.at(-1)), "America/Chicago"), "2027-01-29");
  assert.ok(all.every((s) => at(s) - SUNDAY <= 21 * 86_400_000 && at(s) - SUNDAY >= 12 * 3_600_000));
  // From Monday 10:00 it ends three Mondays later at 10:00: 9:00, 9:30 and 10:00 that day are in, 10:30 is out.
  const last = onDay(computeSlots({ type: "intro", now: at("2027-01-11T16:00:00Z") }), "2027-02-01").map(chicago);
  assert.deepEqual(last, ["09:00", "09:30", "10:00"]);
  // `from` narrows the window, and can't reach back before today.
  assert.equal(localDate(at(computeSlots({ type: "intro", now: SUNDAY, from: "2027-01-20", days: 1 })[0]), "America/Chicago"), "2027-01-20");
  assert.equal(computeSlots({ type: "intro", now: SUNDAY, from: "2026-12-01", days: 2 }).length, 16);
});

test("at most four bookings a day", () => {
  const some = computeSlots({ type: "intro", now: SUNDAY, days: 3, booked: { "2027-01-11": 3 } });
  assert.equal(onDay(some, "2027-01-11").length, 16);
  const full = computeSlots({ type: "intro", now: SUNDAY, days: 3, booked: { "2027-01-11": 4 } });
  assert.equal(onDay(full, "2027-01-11").length, 0);
  assert.equal(onDay(full, "2027-01-12").length, 16);
});

test("the working day keeps its clock times across a daylight-saving change", () => {
  // Thursday 11 March 2027. Clocks in Chicago go forward on Sunday the 14th.
  const spring = computeSlots({ type: "intro", now: at("2027-03-11T12:00:00Z"), days: 6 });
  assert.equal(onDay(spring, "2027-03-12")[0], "2027-03-12T15:00:00.000Z"); // 9:00 CST
  assert.equal(onDay(spring, "2027-03-15")[0], "2027-03-15T14:00:00.000Z"); // 9:00 CDT, an hour earlier in UTC
  for (const date of ["2027-03-12", "2027-03-15"]) {
    const day = onDay(spring, date);
    assert.deepEqual([day.length, chicago(day[0]), chicago(day.at(-1))], [16, "09:00", "16:30"]);
  }
  // Thursday 4 November 2027. Clocks go back on Sunday the 7th.
  const autumn = computeSlots({ type: "consult", now: at("2027-11-04T12:00:00Z"), days: 6 });
  assert.equal(onDay(autumn, "2027-11-05").at(-1), "2027-11-05T21:00:00.000Z"); // 16:00 CDT
  assert.equal(onDay(autumn, "2027-11-08").at(-1), "2027-11-08T22:00:00.000Z"); // 16:00 CST
  // A busy time given in UTC still blocks the right clock time after the change: 15:00Z is 10:00 CDT on the 15th.
  const blocked = onDay(computeSlots({ type: "intro", now: at("2027-03-11T12:00:00Z"), days: 6, busy: [{ start: "2027-03-15T15:00:00Z", end: "2027-03-15T15:30:00Z" }] }), "2027-03-15").map(chicago);
  assert.deepEqual(blocked.slice(0, 3), ["09:00", "11:00", "11:30"]);
});

test("signed tokens", async () => {
  const now = 1_800_000_000_000;
  const token = await signToken("secret", "cancel", "5b1f6d0e-0000-4000-8000-000000000001", now + 1000);
  assert.deepEqual(await readToken("secret", "cancel", token, now), { value: "5b1f6d0e-0000-4000-8000-000000000001", expires: now + 1000, expired: false });
  assert.equal((await readToken("secret", "cancel", token, now + 1000)).expired, true);
  // Another secret, another purpose, a changed value or a later expiry: not ours.
  assert.equal(await readToken("other", "cancel", token, now), null);
  assert.equal(await readToken("secret", "form", token, now), null);
  const [value, expires, signature] = token.split(".");
  assert.equal(await readToken("secret", "cancel", `${value.replace("1", "2")}.${expires}.${signature}`, now), null);
  assert.equal(await readToken("secret", "cancel", `${value}.${Number(expires) + 86_400_000}.${signature}`, now), null);
  assert.equal(await readToken("secret", "cancel", `${value}.${expires}.${signature.slice(0, -1)}A`, now), null);
  for (const junk of [undefined, null, "", "a.b", "a.b.c.d", `${value}.soon.${signature}`, "x".repeat(400), 42]) assert.equal(await readToken("secret", "cancel", junk, now), null);
});

test("what a visitor typed", () => {
  const good = { type: "intro", start: "2027-01-11T15:00:00.000Z", name: "  Ada   Lovelace ", email: "ada@example.com", note: "Quoting takes us\r\ntwo days.", timezone: "Europe/London" };
  const { value } = readRequest(good);
  assert.deepEqual([value.name, value.note, value.timezone, value.end - value.start], ["Ada Lovelace", "Quoting takes us \ntwo days.", "Europe/London", 20 * 60_000]);
  assert.equal(readRequest({ ...good, timezone: "Mars/Olympus" }).value.timezone, null);
  assert.equal(readRequest({ ...good, name: "<b>Ada</b>" }).value.name, "b Ada /b");
  const field = (over) => readRequest({ ...good, ...over }).field;
  assert.equal(field({ type: "constructor" }), "type");
  assert.equal(field({ start: "tomorrow" }), "start");
  assert.equal(field({ name: "" }), "name");
  assert.equal(field({ name: "x".repeat(81) }), "name");
  assert.equal(field({ name: "Visit https://spam.example" }), "name");
  assert.equal(field({ email: "ada@" }), "email");
  assert.equal(field({ email: "ada@example.com, eve@example.com" }), "email");
  assert.equal(field({ email: `${"a".repeat(250)}@example.com` }), "email");
  assert.equal(field({ note: "x".repeat(601) }), "note");
  assert.equal(readRequest(null).field, "type");
});

// ── Google, with the network replaced ──
function fakeGoogle(answers) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, ...init });
    const next = answers.shift();
    return new Response(next.body === undefined ? null : JSON.stringify(next.body), { status: next.status ?? 200 });
  };
  return { calls, client: googleCalendar({ clientId: "id", clientSecret: "shh", refreshToken: "refresh", calendar: "derek@example.com", fetcher }) };
}
const TOKEN = { body: { access_token: "at-1", expires_in: 3599 } };

test("google: the refresh token is exchanged once and reused", async () => {
  const { calls, client } = fakeGoogle([TOKEN, { body: { calendars: { "derek@example.com": { busy: [{ start: "2027-01-11T16:00:00Z", end: "2027-01-11T17:00:00Z" }] } } } }, { body: { calendars: { "derek@example.com": { busy: [] } } } }]);
  const busy = await client.freeBusy(SUNDAY, SUNDAY + 86_400_000);
  assert.deepEqual(busy, [{ start: "2027-01-11T16:00:00Z", end: "2027-01-11T17:00:00Z" }]);
  await client.freeBusy(SUNDAY, SUNDAY + 86_400_000);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, "https://oauth2.googleapis.com/token");
  assert.equal(calls[0].headers["content-type"], "application/x-www-form-urlencoded");
  assert.deepEqual(Object.fromEntries(new URLSearchParams(calls[0].body)), { client_id: "id", client_secret: "shh", refresh_token: "refresh", grant_type: "refresh_token" });
  assert.equal(calls[1].url, "https://www.googleapis.com/calendar/v3/freeBusy");
  assert.equal(calls[1].headers.authorization, "Bearer at-1");
  assert.deepEqual(JSON.parse(calls[1].body), { timeMin: "2027-01-10T12:00:00.000Z", timeMax: "2027-01-11T12:00:00.000Z", items: [{ id: "derek@example.com" }] });
});

test("google: a calendar that can't be read is an error, not an empty calendar", async () => {
  const unreadable = fakeGoogle([TOKEN, { body: { calendars: { "derek@example.com": { errors: [{ domain: "global", reason: "notFound" }], busy: [] } } } }]);
  await assert.rejects(unreadable.client.freeBusy(0, 1), { code: "google_freebusy_calendar" });
  const missing = fakeGoogle([TOKEN, { body: { calendars: {} } }]);
  await assert.rejects(missing.client.freeBusy(0, 1), { code: "google_freebusy_calendar" });
  const refused = fakeGoogle([TOKEN, { status: 403, body: { error: { code: 403 } } }]);
  await assert.rejects(refused.client.freeBusy(0, 1), { code: "google_freebusy", status: 403 });
});

test("google: an expired refresh token is named as such", async () => {
  const { client } = fakeGoogle([{ status: 400, body: { error: "invalid_grant", error_description: "Token has been expired or revoked." } }]);
  await assert.rejects(client.check(), { code: "invalid_grant" });
  const other = fakeGoogle([{ status: 401, body: { error: "invalid_client" } }]);
  await assert.rejects(other.client.check(), { code: "google_token" });
});

test("google: insert asks for a Meet link and Google's own invitation; delete for Google's cancellation", async () => {
  const { calls, client } = fakeGoogle([
    TOKEN,
    { status: 401, body: {} }, // the access token was refused: a new one is fetched and the call repeated
    { body: { access_token: "at-2", expires_in: 3599 } },
    { body: { id: "evt1", hangoutLink: "https://meet.google.com/abc-defg-hij" } },
    { status: 204 },
    { status: 410, body: { error: { errors: [{ reason: "deleted" }] } } },
    { status: 500, body: {} },
  ]);
  const made = await client.insert({ summary: "x" });
  assert.deepEqual(made, { id: "evt1", meetUrl: "https://meet.google.com/abc-defg-hij" });
  assert.equal(calls[3].url, "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all");
  assert.deepEqual([calls[3].method, calls[3].headers.authorization], ["POST", "Bearer at-2"]);
  await client.remove("evt1");
  assert.deepEqual([calls[4].method, calls[4].url], ["DELETE", "https://www.googleapis.com/calendar/v3/calendars/primary/events/evt1?sendUpdates=all"]);
  await client.remove("evt1"); // already gone: fine
  await assert.rejects(client.remove("evt1"), { code: "google_delete" });
});

// ── The routes, against a real SQLite database behind D1's interface, with Google stubbed as in local development ──
function d1() {
  const sqlite = new DatabaseSync(":memory:");
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    go() { return /^\s*(SELECT|WITH)\b/i.test(sql) ? this.all() : this.run(); }, // in a batch: a read answers with its rows
  });
  return { prepare: (sql) => statement(sql), batch: async (list) => Promise.all(list.map((s) => s.go())), sqlite };
}
// The bookings as the admin's Leads screen lists them: report.mjs sends these two statements in its one batch. The
// first counts each booker's visits in site_sessions, which the admin makes sure is there before it reads.
async function listed(env) {
  env.ANALYTICS_DB.sqlite.exec("CREATE TABLE IF NOT EXISTS site_sessions (session_id TEXT PRIMARY KEY, v TEXT)");
  return bookingRows((await env.ANALYTICS_DB.batch(bookingQueries(env.ANALYTICS_DB))).map((r) => r.results));
}
const ORIGIN = "http://localhost:8787";
const SECRET = "booking|local-stub";
const stubEnv = (over = {}) => ({ ANALYTICS_DB: d1(), BOOKING_STUB: "1", ...over });
const get = (env, path) => handleBooking(new Request(ORIGIN + path), env, {});
const post = (env, path, body, headers = { origin: ORIGIN }) => handleBooking(new Request(ORIGIN + path, { method: "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, {});
const formToken = (agoMs = 10_000) => signToken(SECRET, "form", String(Date.now() - agoMs), Date.now() + 3_600_000);
const rows = (env, sql = "SELECT * FROM site_bookings ORDER BY created_at") => env.ANALYTICS_DB.sqlite.prepare(sql).all();
async function firstSlots(env, type = "intro") {
  const res = await get(env, `/api/book/slots?type=${type}`);
  assert.equal(res.status, 200);
  return res.json();
}
const person = (over = {}) => ({ type: "intro", name: "Ada Lovelace", email: "ada@example.com", note: "Quoting takes two days.", timezone: "Europe/London", fax: "", ...over });

test("routes: off until Google is set up, and never open to another site", async () => {
  for (const env of [{}, { ANALYTICS_DB: d1() }, { ANALYTICS_DB: d1(), GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b" }]) {
    const res = await get(env, "/api/book/slots?type=intro");
    assert.deepEqual([res.status, await res.json()], [503, { error: "unavailable" }]);
    assert.equal((await post(env, "/api/book", person())).status, 503);
  }
  // The stub is for this machine only: the same variables on a public host leave booking off.
  const elsewhere = await handleBooking(new Request("https://derekbelfield.com/api/book/slots?type=intro"), stubEnv(), {});
  assert.equal(elsewhere.status, 503);
  const env = stubEnv();
  assert.equal((await post(env, "/api/book", person(), { origin: "https://evil.example" })).status, 403);
  assert.equal((await post(env, "/api/book", person(), {})).status, 403);
  assert.equal((await post(env, "/api/book", person(), { origin: ORIGIN, "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await post(env, "/api/book/cancel?token=x", undefined, { origin: "https://evil.example" })).status, 403);
  assert.equal((await get(env, "/api/book/nope")).status, 404);
  assert.equal((await handleBooking(new Request(ORIGIN + "/api/book", { method: "PUT", headers: { origin: ORIGIN } }), env, {})).status, 404);
  assert.equal((await get(env, "/api/book/slots?type=nope")).status, 400);
});

test("routes: book, refuse the same time twice, cancel", async () => {
  const env = stubEnv();
  const open = await firstSlots(env);
  assert.deepEqual([open.minutes, open.timezone], [20, "America/Chicago"]);
  assert.ok(open.slots.length > 0);
  const start = open.slots[0];

  // Too large, not JSON, a field that won't do, a time that isn't offered.
  assert.equal((await post(env, "/api/book", person({ start, token: open.token, note: "x".repeat(5000) }))).status, 413);
  assert.equal((await handleBooking(new Request(ORIGIN + "/api/book", { method: "POST", headers: { origin: ORIGIN }, body: "{" }), env, {})).status, 400);
  const bad = await post(env, "/api/book", person({ start, token: await formToken(), email: "nope" }));
  assert.deepEqual([bad.status, await bad.json()], [400, { error: "invalid", field: "email" }]);
  const odd = await post(env, "/api/book", person({ start: new Date(Date.parse(start) + 60_000).toISOString(), token: await formToken() }));
  assert.deepEqual([odd.status, await odd.json()], [409, { error: "taken" }]);
  // A token that has run out is a real answer: the page fetches a new one.
  const old = await post(env, "/api/book", person({ start, token: await signToken(SECRET, "form", String(Date.now() - 7 * 3_600_000), Date.now() - 1000) }));
  assert.deepEqual([old.status, await old.json()], [409, { error: "stale" }]);
  assert.equal(rows(env).length, 0);

  const res = await post(env, "/api/book", person({ start, token: await formToken(), source: { referrer: "https://www.linkedin.com/feed/", utm_source: "" } }));
  const made = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual([made.ok, made.start, made.label, made.minutes], [true, start, "Intro call", 20]);
  assert.match(made.meetUrl, /^https:\/\/meet\.google\.com\//);
  assert.match(made.cancelUrl, /^http:\/\/localhost:8787\/book\/cancel\/\?token=/);
  const [stored] = rows(env);
  assert.deepEqual([stored.status, stored.name, stored.email, stored.note, stored.type, stored.start_at, stored.channel, stored.referrer], ["confirmed", "Ada Lovelace", "ada@example.com", "Quoting takes two days.", "intro", start, "Social", "linkedin.com"]);
  assert.match(stored.event_id, /^stub/);

  // The slot is gone, with its buffer: the next start offered is at least 35 minutes later.
  const after = await firstSlots(env);
  assert.ok(!after.slots.includes(start));
  assert.ok(Date.parse(after.slots.find((s) => s > start)) - Date.parse(start) >= 35 * 60_000);
  const again = await post(env, "/api/book", person({ start, token: await formToken(), email: "eve@example.com" }));
  assert.deepEqual([again.status, await again.json()], [409, { error: "taken" }]);
  // A consult that would overlap it is refused too.
  const overlap = (await firstSlots(env, "consult")).slots;
  assert.ok(!overlap.includes(start));
  assert.equal(rows(env).length, 1);

  // The cancel link: a look first, then the cancel, which can be repeated.
  const token = new URL(made.cancelUrl).searchParams.get("token");
  const look = await get(env, `/api/book/cancel?token=${token}`);
  assert.deepEqual(await look.json(), { ok: true, status: "confirmed", type: "intro", label: "Intro call", start, end: made.end });
  assert.equal(rows(env)[0].status, "confirmed");
  assert.equal((await get(env, `/api/book/cancel?token=${token}x`)).status, 404);
  assert.equal((await get(env, `/api/book/cancel?token=${await signToken(SECRET, "cancel", crypto.randomUUID(), Date.now() + 1000)}`)).status, 404);
  const gone = await post(env, `/api/book/cancel?token=${token}`);
  assert.deepEqual([gone.status, (await gone.json()).status], [200, "cancelled"]);
  assert.equal((await (await post(env, `/api/book/cancel?token=${token}`)).json()).status, "cancelled");
  assert.deepEqual([rows(env)[0].status, typeof rows(env)[0].cancelled_at], ["cancelled", "string"]);
  assert.ok((await firstSlots(env)).slots.includes(start));

  // The owner's view, and the owner cancelling.
  const second = await (await post(env, "/api/book", person({ start, token: await formToken(), email: "eve@example.com" }))).json();
  const state = await bookingState(env, new URL(ORIGIN)), list = await listed(env);
  assert.deepEqual([state.google, list.length, list.filter((b) => b.status === "confirmed").length], ["stub", 2, 1]);
  assert.deepEqual(await ownerCancel(env, new URL(ORIGIN), second.id), { ok: true, status: "cancelled" });
  await assert.rejects(ownerCancel(env, new URL(ORIGIN), "nope"), { status: 400 });
});

test("routes: a cancel link stops working when the meeting starts", async () => {
  const env = stubEnv();
  await firstSlots(env);
  const id = crypto.randomUUID(), past = Date.now() - 3_600_000;
  env.ANALYTICS_DB.sqlite.prepare("INSERT INTO site_bookings (id, created_at, type, start_at, end_at, day, name, email, status, event_id) VALUES (?, ?, 'intro', ?, ?, '2020-01-01', 'A', 'a@example.com', 'confirmed', 'stubx')")
    .run(id, new Date(past - 86_400_000).toISOString(), new Date(past).toISOString(), new Date(past + 1_200_000).toISOString());
  const token = await signToken(SECRET, "cancel", id, past);
  assert.equal((await get(env, `/api/book/cancel?token=${token}`)).status, 410);
  assert.equal((await post(env, `/api/book/cancel?token=${token}`)).status, 410);
  assert.equal(rows(env)[0].status, "confirmed");
});

test("routes: a bot is told it worked, and nothing is stored", async () => {
  const env = stubEnv();
  const open = await firstSlots(env);
  const start = open.slots[0];
  const attempts = {
    "the decoy field filled in": person({ start, token: await formToken(), fax: "555 0100" }),
    "no token": person({ start }),
    "a made-up token": person({ start, token: `${Date.now() - 60_000}.${Date.now() + 60_000}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA` }),
    "a token for something else": person({ start, token: await signToken(SECRET, "cancel", String(Date.now() - 60_000), Date.now() + 60_000) }),
    "posted the moment the form loaded": person({ start, token: open.token }),
  };
  for (const [what, body] of Object.entries(attempts)) {
    const res = await post(env, "/api/book", body);
    const answer = await res.json();
    assert.deepEqual([res.status, answer.ok, answer.start], [200, true, start], what);
    // The cancel link it was given is not a real one.
    assert.equal((await get(env, `/api/book/cancel?token=${new URL(answer.cancelUrl).searchParams.get("token")}`)).status, 404, what);
  }
  assert.equal(rows(env).length, 0);
  assert.ok((await firstSlots(env)).slots.includes(start));
});

test("routes: three bookings a day per connection and per email address, four a day in all", async () => {
  const env = stubEnv();
  const { slots } = await firstSlots(env);
  // Starts an hour apart on one whole day, so buffers and the edge of the horizon don't come into it.
  const dayOf = (s) => localDate(Date.parse(s), "America/Chicago");
  const onTheHour = slots.filter((s) => new Date(s).getUTCMinutes() === 0);
  const whole = [...new Set(onTheHour.map(dayOf))].filter((d) => onTheHour.filter((s) => dayOf(s) === d).length === 8);
  assert.ok(whole.length >= 3);
  const sameDay = onTheHour.filter((s) => dayOf(s) === whole[0]);
  const go = async (ip, email, start) => (await post(env, "/api/book", person({ start, email, token: await formToken() }), { origin: ORIGIN, "cf-connecting-ip": ip })).status;
  assert.deepEqual([await go("203.0.113.1", "a@example.com", sameDay[0]), await go("203.0.113.1", "b@example.com", sameDay[1]), await go("203.0.113.1", "c@example.com", sameDay[2])], [200, 200, 200]);
  assert.equal(await go("203.0.113.1", "d@example.com", sameDay[3]), 429); // the connection's fourth
  assert.equal(await go("203.0.113.2", "a@example.com", sameDay[3]), 200); // another connection: the day's fourth, the address's second
  assert.equal(await go("203.0.113.3", "e@example.com", sameDay[4]), 409); // the day is full
  assert.equal((await firstSlots(env)).slots.filter((s) => dayOf(s) === dayOf(sameDay[0])).length, 0);
  // The same email address from fresh connections on other days: its third goes through, its fourth doesn't.
  const other = onTheHour.filter((s) => dayOf(s) === whole[1]);
  assert.equal(await go("203.0.113.4", "A@example.com", other[0]), 200);
  assert.equal(await go("203.0.113.5", "a@example.com", other[1]), 429);
  assert.equal(rows(env, "SELECT * FROM site_bookings WHERE status = 'confirmed'").length, 5);
  // And no connection may keep trying all day.
  let last = 0;
  for (let i = 0; i < 13; i++) last = await go("203.0.113.9", `x${i}@example.com`, new Date(Date.parse(other[2]) + 60_000).toISOString());
  assert.equal(last, 429);
});

test("live: a refresh token Google refuses turns booking off, and the dashboard says why", async () => {
  const env = { ANALYTICS_DB: d1(), GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", GOOGLE_REFRESH_TOKEN: "c", OWNER_EMAIL: "derek@example.com" };
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
  try {
    const res = await get(env, "/api/book/slots?type=intro");
    assert.deepEqual([res.status, await res.json()], [503, { error: "unavailable" }]);
    assert.equal((await bookingState(env, new URL("https://derekbelfield.com"))).google, "invalid_grant");
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(await bookingState({ ANALYTICS_DB: d1(), GOOGLE_CLIENT_ID: "a" }, new URL("https://derekbelfield.com")), { google: "not_configured", missing: ["GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"], lookup: "not_configured" });
});

test("daily clean-up: bookings go 180 days after the meeting, counters after two", async () => {
  const env = stubEnv();
  await firstSlots(env);
  const db = env.ANALYTICS_DB.sqlite, now = Date.now(), ago = (days) => new Date(now - days * 86_400_000).toISOString();
  const add = (id, start, status, created = start) => db.prepare("INSERT INTO site_bookings (id, created_at, type, start_at, end_at, day, name, email, status) VALUES (?, ?, 'intro', ?, ?, ?, 'A', 'a@example.com', ?)").run(id, created, start, start, start.slice(0, 10), status);
  add("old", ago(181), "confirmed");
  add("kept", ago(179), "cancelled");
  add("abandoned", ago(-3), "pending", ago(1));
  add("holding", ago(-3), "pending", new Date(now - 30_000).toISOString());
  for (const [day, k] of [[ago(3).slice(0, 10), "ip:x"], [ago(0).slice(0, 10), "ip:y"]]) db.prepare("INSERT INTO site_booking_limits (day, k, count) VALUES (?, ?, 1)").run(day, k);
  await bookingScheduled(env);
  assert.deepEqual(rows(env, "SELECT id FROM site_bookings ORDER BY id").map((r) => r.id), ["holding", "kept"]);
  assert.deepEqual(rows(env, "SELECT k FROM site_booking_limits").map((r) => r.k), ["ip:y"]);
  assert.equal(RULES.retentionDays, 180);
});

// ── A booker's name on their visits ──
// The analytics tables the match reads, as analytics.mjs and the visitors module make them (only the columns used here).
function analyticsTables(env) {
  for (const sql of [
    "CREATE TABLE site_keys (name TEXT PRIMARY KEY, value TEXT NOT NULL)",
    `CREATE TABLE site_sessions (session_id TEXT PRIMARY KEY, started_at TEXT, k TEXT, v TEXT, city TEXT, region TEXT, device TEXT, browser TEXT, os TEXT, referrer TEXT, channel TEXT,
       utm_source TEXT, utm_campaign TEXT, entry TEXT, net_name TEXT, net_org TEXT, net_type TEXT, net_place TEXT, line TEXT, company TEXT, company_domain TEXT, company_source TEXT,
       company_kind TEXT, link_id TEXT, engaged_seconds INTEGER NOT NULL DEFAULT 0, events TEXT NOT NULL DEFAULT '[]', auto INTEGER)`,
    "CREATE TABLE site_links (id TEXT PRIMARY KEY, name TEXT NOT NULL, company TEXT)",
    "CREATE TABLE site_own (kind TEXT NOT NULL, k TEXT NOT NULL, seen_at TEXT NOT NULL, PRIMARY KEY (kind, k))",
    `CREATE TABLE gtm_visitors_sessions (id TEXT PRIMARY KEY, workspace_id TEXT, started_at TEXT, last_at TEXT, page_views INTEGER, pages TEXT, country TEXT, network_class TEXT, organisation TEXT)`,
  ]) env.ANALYTICS_DB.sqlite.exec(sql);
}
function visit(env, id, v, startedAt) {
  env.ANALYTICS_DB.sqlite.prepare("INSERT INTO gtm_visitors_sessions (id, workspace_id, started_at, last_at, page_views, pages, country) VALUES (?, ?, ?, ?, 2, '[\"/consulting/\",\"/book/\"]', 'US')").run(id, WORKSPACE, startedAt, startedAt);
  env.ANALYTICS_DB.sqlite.prepare("INSERT INTO site_sessions (session_id, started_at, v) VALUES (?, ?, ?)").run(id, startedAt, v);
}

test("a booking puts the name on that visitor's sessions, unless the visit is opted out or unknown", async () => {
  const env = stubEnv();
  const { slots } = await firstSlots(env);
  analyticsTables(env);
  const dayOf = (s) => localDate(Date.parse(s), "America/Chicago");
  const onTheHour = slots.filter((s) => new Date(s).getUTCMinutes() === 0);
  const whole = [...new Set(onTheHour.map(dayOf))].find((d) => onTheHour.filter((s) => dayOf(s) === d).length === 8);
  const [first, second, third] = onTheHour.filter((s) => dayOf(s) === whole);

  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const from = (ip, more = {}) => ({ origin: ORIGIN, "cf-connecting-ip": ip, "user-agent": UA, "accept-language": "en-US,en;q=0.9", ...more });
  // The visitor the analytics follow: two sessions under one key, one of them weeks ago. And a stranger.
  const key = await returningKey(new Request(ORIGIN, { headers: from("93.184.216.34") }), env, parseIp("93.184.216.34"), browserOf(UA));
  assert.match(key, /^[0-9a-f]{32}$/);
  visit(env, "s-today", key, "2026-12-06T19:30:00.000Z");
  visit(env, "s-earlier", key, "2026-11-20T15:00:00.000Z");
  visit(env, "s-stranger", "someone-else", "2026-12-06T19:31:00.000Z");

  const book = async (headers, over) => (await post(env, "/api/book", person({ token: await formToken(), ...over }), headers)).json();
  const known = await book(from("93.184.216.34"), { start: first });
  const optedOut = await book(from("93.184.216.34", { "sec-gpc": "1" }), { start: second, email: "gpc@example.com", name: "Grace Hopper" });
  const unseen = await book(from("93.184.216.99"), { start: third, email: "new@example.com", name: "Alan Turing" });
  assert.deepEqual([known.ok, optedOut.ok, unseen.ok], [true, true, true]);
  const kept = Object.fromEntries(rows(env, "SELECT id, v FROM site_bookings").map((r) => [r.id, r.v]));
  assert.deepEqual([kept[known.id], kept[optedOut.id], kept[unseen.id]], [key, null, null]);

  // The admin: both of the visitor's sessions carry the name; the stranger's does not.
  const theirs = await sessions(env.ANALYTICS_DB, { booking: known.id });
  assert.equal(theirs.visitors.length, 1);
  assert.deepEqual(theirs.visitors[0].sessions.map((s) => [s.id, s.booker, s.bookerEmail, s.bookedLabel, s.bookedFor, s.bookedStatus]),
    [["s-today", "Ada Lovelace", "ada@example.com", "Intro call", first, "confirmed"], ["s-earlier", "Ada Lovelace", "ada@example.com", "Intro call", first, "confirmed"]]);
  assert.equal(theirs.visitors[0].sessions[0].vkey, undefined); // the key itself never leaves the server
  assert.deepEqual((await sessions(env.ANALYTICS_DB, { booking: optedOut.id })).visitors, []);
  assert.deepEqual((await sessions(env.ANALYTICS_DB, { booking: "no-such-booking" })).visitors, []);

  // The Leads screen: how many visits each booking is matched to.
  const visits = Object.fromEntries((await listed(env)).map((b) => [b.name, b.visits]));
  assert.deepEqual(visits, { "Ada Lovelace": 2, "Grace Hopper": 0, "Alan Turing": 0 });

  // Cancelling keeps the name (they still told Derek who they are); deleting the booking takes it off.
  await ownerCancel(env, new URL(ORIGIN), known.id);
  assert.equal((await sessions(env.ANALYTICS_DB, { booking: known.id })).visitors[0].sessions[0].bookedStatus, "cancelled");
  env.ANALYTICS_DB.sqlite.prepare("DELETE FROM site_bookings WHERE id = ?").run(known.id);
  const after = env.ANALYTICS_DB.sqlite.prepare("SELECT COUNT(*) AS n FROM site_sessions m JOIN site_bookings b ON b.v = m.v").get();
  assert.equal(after.n, 0);
});

test("a table made before the visitor key existed gains the column", async () => {
  const env = stubEnv();
  env.ANALYTICS_DB.sqlite.exec(`CREATE TABLE site_bookings (
     id TEXT PRIMARY KEY, created_at TEXT NOT NULL, type TEXT NOT NULL, start_at TEXT NOT NULL, end_at TEXT NOT NULL, day TEXT NOT NULL,
     name TEXT NOT NULL, email TEXT NOT NULL, note TEXT, timezone TEXT, event_id TEXT, meet_url TEXT, status TEXT NOT NULL,
     channel TEXT, referrer TEXT, cancelled_at TEXT)`);
  const { slots } = await firstSlots(env);
  const made = await (await post(env, "/api/book", person({ start: slots[0], token: await formToken() }))).json();
  assert.equal(made.ok, true);
  assert.deepEqual(rows(env, "SELECT status, v FROM site_bookings").map((r) => ({ ...r })), [{ status: "confirmed", v: null }]);
});

test("“This is me” hides a visitor's sessions, with or without a key, and “Not me” brings them back", async () => {
  const env = stubEnv(), db = env.ANALYTICS_DB;
  await firstSlots(env);
  analyticsTables(env);
  visit(env, "mine-today", "my-key", "2026-12-06T17:05:00.000Z");
  visit(env, "mine-earlier", "my-key", "2026-12-05T20:27:00.000Z");
  visit(env, "mine-no-key", null, "2026-12-05T18:43:00.000Z");
  visit(env, "theirs", "their-key", "2026-12-06T19:33:00.000Z");
  db.sqlite.exec("UPDATE site_sessions SET company = 'Acme'");
  const shown = async () => (await sessions(db, { company: "Acme" })).visitors.flatMap((g) => g.sessions.map((s) => s.id)).sort();
  assert.deepEqual(await shown(), ["mine-earlier", "mine-no-key", "mine-today", "theirs"]);

  // One click on any of a visitor's sessions takes all of them out; a session with no key goes on its own.
  assert.deepEqual(await markOwn(db, { session: "mine-today" }), { ok: true });
  assert.deepEqual(await shown(), ["mine-no-key", "theirs"]);
  await markOwn(db, { session: "mine-no-key" });
  assert.deepEqual(await shown(), ["theirs"]);
  assert.deepEqual(db.sqlite.prepare("SELECT kind, k FROM site_own ORDER BY kind").all().map((r) => [r.kind, r.k]), [["s", "mine-no-key"], ["v", "my-key"]]);

  await markOwn(db, { session: "mine-earlier", mine: false });
  await markOwn(db, { session: "mine-no-key", mine: false });
  assert.deepEqual(await shown(), ["mine-earlier", "mine-no-key", "mine-today", "theirs"]);
  await assert.rejects(markOwn(db, { session: "nope" }), /No such visit/);
});

test("an automated browser's sessions are left out, unless it opened a link or booked a call", async () => {
  const env = stubEnv(), db = env.ANALYTICS_DB;
  await firstSlots(env);
  analyticsTables(env);
  visit(env, "person", "key-a", "2026-12-06T19:33:00.000Z");
  visit(env, "agent", "key-b", "2026-12-06T17:10:00.000Z");
  visit(env, "cloud-pc-booker", "key-c", "2026-12-06T16:00:00.000Z");
  visit(env, "cloud-pc-link", "key-d", "2026-12-06T15:00:00.000Z");
  db.sqlite.exec("UPDATE site_sessions SET company = 'Acme'");
  db.sqlite.exec("UPDATE site_sessions SET auto = 1 WHERE session_id != 'person'");
  db.sqlite.exec("INSERT INTO site_links (id, name) VALUES ('abc', 'Pat')");
  db.sqlite.exec("UPDATE site_sessions SET link_id = 'abc' WHERE session_id = 'cloud-pc-link'");
  db.sqlite.prepare("INSERT INTO site_bookings (id, created_at, type, start_at, end_at, day, name, email, status, v) VALUES ('b1', '2026-12-06T16:05:00.000Z', 'intro', '2026-12-08T19:00:00.000Z', '2026-12-08T19:20:00.000Z', '2026-12-08', 'Sam', 'sam@example.com', 'confirmed', 'key-c')").run();
  // The same condition the summary uses for its figures and its Automated list.
  const ids = (where) => db.sqlite.prepare(`SELECT s.id FROM gtm_visitors_sessions s LEFT JOIN site_sessions m ON m.session_id = s.id WHERE ${where} ORDER BY s.id`).all().map((r) => r.id);
  assert.deepEqual(ids(`NOT ${APART}`), ["cloud-pc-booker", "cloud-pc-link", "person"]);
  assert.deepEqual(ids(AUTO), ["agent"]);
  // "This is me" on it (your own agent) moves it to yours.
  await markOwn(db, { session: "agent" });
  assert.deepEqual(ids(`${AUTO} AND NOT ${OWN}`), []);
});
