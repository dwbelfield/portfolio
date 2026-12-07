// node --test worker/brief.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { handleBooking, bookingState, bookingQueries, bookingRows, ownerBrief, ownerCancel, bookingScheduled, signToken } from "./booking.mjs";
import { briefConfig, readBrief, askBrief, briefs, briefScheduled, LIMITS } from "./brief.mjs";

// A real SQLite database behind D1's interface, with Google stubbed as in local development (as booking.test.mjs does).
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
const FIRE_URL = "https://api.anthropic.com/v1/claude_code/routines/trig_01abc/fire";
const liveEnv = (over = {}) => ({ ANALYTICS_DB: d1(), BOOKING_STUB: "1", BRIEF_FIRE_URL: FIRE_URL, BRIEF_FIRE_TOKEN: "fire-token", ...over });
const rows = (env, sql = "SELECT * FROM site_briefs") => env.ANALYTICS_DB.sqlite.prepare(sql).all();
const HOUR = 3_600_000;

/** Books the first open intro call as a person would, and waits for whatever the booking left running. */
async function book(env, over = {}) {
  const waiting = [];
  const ctx = { waitUntil: (p) => waiting.push(p) };
  const open = await (await handleBooking(new Request(`${ORIGIN}/api/book/slots?type=intro`), env, ctx)).json();
  const res = await handleBooking(new Request(`${ORIGIN}/api/book`, {
    method: "POST", headers: { origin: ORIGIN },
    body: JSON.stringify({ type: "intro", start: open.slots.at(over.slot ?? 0), name: "Ada Lovelace", email: "ada@analytical.example", note: "Quoting takes two days.", timezone: "Europe/London", fax: "",
      token: await signToken(SECRET, "form", String(Date.now() - 10_000), Date.now() + HOUR), ...over.fields }),
  }), env, ctx);
  assert.equal(res.status, 200);
  await Promise.all(waiting);
  return res.json();
}
/** Stands in for Claude's fire address: records what it was sent and answers as told. */
function claude(answer = () => new Response(JSON.stringify({ type: "routine_fire", claude_code_session_id: "session_1", claude_code_session_url: "https://claude.ai/code/session_1" }))) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return answer();
  };
  return { calls, fetcher };
}
async function withFetch(fetcher, run) {
  const real = globalThis.fetch;
  globalThis.fetch = fetcher;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
}
const brief = (over = {}) => ({ sure: "high", headline: "Founder of Analytical Engines, London", body: "Who\nAda runs a small engineering firm.\n\nWorth asking\n- How quotes are built today.", links: [{ label: "LinkedIn", url: "https://www.linkedin.com/in/ada" }], ...over });

test("lookups are off without both the fire address and its token, and the token only ever goes to Claude", () => {
  assert.equal(briefConfig({}), "not_configured");
  assert.equal(briefConfig({ BRIEF_FIRE_URL: FIRE_URL }), "not_configured");
  assert.equal(briefConfig({ BRIEF_FIRE_TOKEN: "t" }), "not_configured");
  assert.equal(briefConfig({ BRIEF_FIRE_URL: FIRE_URL, BRIEF_FIRE_TOKEN: "t" }), "ok");
  for (const url of ["https://evil.example/v1/claude_code/routines/trig_1/fire", "http://api.anthropic.com/v1/claude_code/routines/trig_1/fire", FIRE_URL + "?x=1", "https://api.anthropic.com/v1/claude_code/routines/other/fire"]) {
    assert.equal(briefConfig({ BRIEF_FIRE_URL: url, BRIEF_FIRE_TOKEN: "t" }), "not_configured");
  }
  // The stand-in is for this machine only.
  assert.equal(briefConfig({ BRIEF_STUB: "1" }, true), "stub");
  assert.equal(briefConfig({ BRIEF_STUB: "1" }, false), "not_configured");
});

test("what a lookup may send back", () => {
  assert.deepEqual(readBrief(brief()).value, brief({ links: [{ label: "LinkedIn", url: "https://www.linkedin.com/in/ada" }] }));
  assert.equal(readBrief(null).field, "body");
  assert.equal(readBrief(brief({ sure: "certain" })).field, "sure");
  assert.equal(readBrief(brief({ headline: "" })).field, "headline");
  assert.equal(readBrief(brief({ headline: "x".repeat(LIMITS.headline + 1) })).field, "headline");
  assert.equal(readBrief(brief({ body: 5 })).field, "body");
  assert.equal(readBrief(brief({ body: "x".repeat(LIMITS.body + 1) })).field, "body");
  // Only a web address can become a link.
  for (const url of ["javascript:alert(1)", "data:text/html,x", "not a url", "ftp://example.com/x"]) assert.equal(readBrief(brief({ links: [{ label: "x", url }] })).field, "links");
  assert.equal(readBrief(brief({ links: "https://example.com" })).field, "links");
  assert.equal(readBrief(brief({ links: Array.from({ length: LIMITS.links + 1 }, () => ({ url: "https://example.com" })) })).field, "links");
  // Tidied: one line for the headline, no control characters, a link without a label is named by its host.
  const tidy = readBrief(brief({ headline: "  Founder\n of  X ", body: "a\r\n\r\n\r\n\r\nb\u0007", links: [{ url: "https://www.example.com/about" }] })).value;
  assert.deepEqual([tidy.headline, tidy.body, tidy.links], ["Founder of X", "a\n\nb", [{ label: "example.com", url: "https://www.example.com/about" }]]);
  assert.deepEqual(readBrief(brief({ links: undefined })).value.links, []);
});

test("a confirmed booking starts one lookup, which reads the booking and files the brief", async () => {
  const env = liveEnv();
  const { calls, fetcher } = claude();
  const made = await withFetch(fetcher, () => book(env));

  // One call, to Claude's fire address, carrying the trigger token and one address for this booking.
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, FIRE_URL);
  assert.equal(calls[0].headers.authorization, "Bearer fire-token");
  const [, id, address] = /^booking: (\S+)\naddress: (\S+)$/.exec(calls[0].body.text);
  assert.equal(id, made.id);
  assert.ok(address.startsWith(`${ORIGIN}/api/book/brief?token=`));
  assert.ok(!calls[0].body.text.includes("ada@"), "the payload names the booking, not the person");
  assert.deepEqual(rows(env).map((r) => [r.booking, r.tries, r.session, r.error, r.done_at]), [[made.id, 1, "https://claude.ai/code/session_1", null, null]]);
  assert.equal((await listed(env))[0].brief.state, "asked");

  // The session reads the booking: what was typed, nothing about the connection.
  const read = await handleBooking(new Request(address), env, {});
  const about = await read.json();
  assert.equal(read.status, 200);
  assert.deepEqual([about.booking.name, about.booking.email, about.booking.note, about.booking.call, about.booking.minutes], ["Ada Lovelace", "ada@analytical.example", "Quoting takes two days.", "Intro call", 20]);
  assert.deepEqual(about.visitedFrom, []);

  // It answers from outside the site: no Origin header, and the token is the permission.
  const post = (body, to = address) => handleBooking(new Request(to, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }), env, {});
  assert.deepEqual([(await post("{")).status, (await post(brief({ sure: "yes" }))).status, (await post("x".repeat(20_000))).status], [400, 400, 413]);
  assert.deepEqual(await (await post(brief({ links: [{ url: "javascript:alert(1)" }] }))).json(), { error: "invalid", field: "links" });
  assert.equal(rows(env)[0].done_at, null);
  const stored = await post(brief());
  assert.deepEqual([stored.status, await stored.json()], [200, { ok: true }]);

  const shown = (await listed(env))[0].brief;
  assert.deepEqual([shown.state, shown.sure, shown.headline, shown.links], ["done", "high", "Founder of Analytical Engines, London", [{ label: "LinkedIn", url: "https://www.linkedin.com/in/ada" }]]);

  // Another token, another purpose, a token for a booking that isn't there: all the same 404.
  assert.equal((await handleBooking(new Request(address + "x"), env, {})).status, 404);
  const cancelToken = new URL(made.cancelUrl).searchParams.get("token");
  assert.equal((await handleBooking(new Request(`${ORIGIN}/api/book/brief?token=${cancelToken}`), env, {})).status, 404);
  assert.equal((await handleBooking(new Request(`${ORIGIN}/api/book/brief?token=${await signToken(SECRET, "brief", crypto.randomUUID(), Date.now() + HOUR)}`), env, {})).status, 404);
  // A token past its day, and a booking since cancelled.
  assert.equal((await handleBooking(new Request(`${ORIGIN}/api/book/brief?token=${await signToken(SECRET, "brief", made.id, Date.now() - 1)}`), env, {})).status, 410);
  await ownerCancel(env, new URL(ORIGIN), made.id);
  assert.equal((await handleBooking(new Request(address), env, {})).status, 404);
  assert.equal((await post(brief())).status, 404);
  // Writes to the booking routes themselves still need to come from the site.
  assert.equal((await handleBooking(new Request(`${ORIGIN}/api/book`, { method: "POST", body: "{}" }), env, {})).status, 403);
});

test("a lookup is started once, again only after six hours without an answer, three times at most, or when the owner asks", async () => {
  const env = liveEnv();
  const { calls, fetcher } = claude();
  const made = await withFetch(fetcher, () => book(env, { slot: -1 })); // the furthest call on offer, so a day of retries fits before it
  const db = env.ANALYTICS_DB, now = Date.now();
  const ask = (at, extra = {}) => askBrief({ env, db, secret: SECRET, origin: ORIGIN, id: made.id, now: at, fetcher, ...extra });
  assert.equal((await ask(now)).asked, false);
  assert.equal((await ask(now + 5 * HOUR)).asked, false);
  assert.equal((await ask(now + 7 * HOUR)).asked, true);
  assert.equal((await ask(now + 14 * HOUR)).asked, true);
  assert.equal((await ask(now + 21 * HOUR)).asked, false); // three starts
  assert.equal(calls.length, 3);
  assert.equal((await ask(now + 21 * HOUR, { force: true })).asked, true);
  assert.deepEqual([calls.length, rows(env)[0].tries], [4, 4]);
  // A booking that isn't there, or is over, is never asked about.
  assert.equal((await askBrief({ env, db, secret: SECRET, id: "nope", fetcher, force: true })).asked, false);
  assert.equal((await ask(now + 40 * 24 * HOUR, { force: true })).asked, false);
  assert.equal(calls.length, 4);

  // The owner's button: starts one, and says why when it can't.
  await withFetch(fetcher, async () => assert.deepEqual(await ownerBrief(env, new URL(ORIGIN), made.id), { ok: true }));
  await assert.rejects(ownerBrief(env, new URL(ORIGIN), "nope"), { status: 400 });
  await assert.rejects(ownerBrief({ ...env, BRIEF_FIRE_TOKEN: "" }, new URL(ORIGIN), made.id), { status: 400, message: "Lookups are not set up" });
});

test("when Claude refuses or can't be reached the booking still stands, and the admin says why", async () => {
  const env = liveEnv();
  const refused = claude(() => new Response(JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "Too many runs this hour" } }), { status: 429 }));
  const made = await withFetch(refused.fetcher, () => book(env));
  assert.equal(made.ok, true);
  assert.deepEqual(rows(env).map((r) => [r.tries, r.session, r.error]), [[1, null, "Too many runs this hour"]]);
  const shown = (await listed(env))[0].brief;
  assert.deepEqual([shown.state, shown.error], ["failed", "Too many runs this hour"]);

  const other = liveEnv();
  const second = await withFetch(async () => { throw new Error("network"); }, () => book(other));
  assert.equal(second.ok, true);
  assert.equal(rows(other)[0].error, "Claude could not be reached");

  // Not set up: nothing is asked, nothing is stored, and the report says lookups are off.
  const off = liveEnv({ BRIEF_FIRE_TOKEN: undefined });
  const none = claude();
  await withFetch(none.fetcher, () => book(off));
  assert.deepEqual([none.calls.length, rows(off).length], [0, 0]);
  assert.deepEqual([(await bookingState(off, new URL(ORIGIN))).lookup, (await listed(off))[0].brief], ["not_configured", null]);
});

test("daily: upcoming bookings still without a brief are asked for, and a brief goes when its booking does", async () => {
  const env = liveEnv({ BRIEF_FIRE_TOKEN: undefined });
  const first = await book(env), second = await book(env, { slot: 4, fields: { email: "grace@example.com", name: "Grace Hopper" } });
  assert.equal(rows(env).length, 0);
  const db = env.ANALYTICS_DB, now = Date.now();
  await ownerCancel(env, new URL(ORIGIN), second.id);
  db.sqlite.prepare("INSERT INTO site_briefs (booking, tries) VALUES ('gone', 1)").run();

  // Booked before the trigger was set: the daily run picks it up. The cancelled one is left alone.
  const on = { ...env, BRIEF_FIRE_TOKEN: "fire-token" };
  const { calls, fetcher } = claude();
  assert.deepEqual(await briefScheduled({ env: on, db, secret: SECRET, now, fetcher }), [first.id]);
  assert.deepEqual([calls.length, rows(env).map((r) => r.booking)], [1, [first.id]]);
  assert.match(calls[0].body.text, /address: https:\/\/derekbelfield\.com\/api\/book\/brief\?token=/);
  assert.deepEqual(await briefScheduled({ env: on, db, secret: SECRET, now: now + HOUR, fetcher }), []);
  assert.deepEqual(await briefScheduled({ env, db, secret: SECRET, now: now + 8 * HOUR, fetcher }), []); // off again
  assert.equal(calls.length, 1);

  // The whole daily job runs without the trigger too, and takes the brief away with the booking.
  await bookingScheduled(env);
  assert.equal(rows(env).length, 1);
  db.sqlite.prepare("UPDATE site_bookings SET start_at = '2020-01-01T15:00:00.000Z', end_at = '2020-01-01T15:20:00.000Z'").run();
  await bookingScheduled(env);
  assert.deepEqual([rows(env).length, rows(env, "SELECT * FROM site_bookings").length], [0, 0]);
});

test("a brief being looked up again keeps showing the last one", async () => {
  const env = liveEnv({ BRIEF_FIRE_URL: undefined, BRIEF_FIRE_TOKEN: undefined, BRIEF_STUB: "1" });
  const made = await book(env);
  // The local stand-in files a brief at once.
  let shown = (await briefs(env.ANALYTICS_DB)).get(made.id);
  assert.deepEqual([shown.state, shown.sure], ["done", "none"]);
  env.ANALYTICS_DB.sqlite.prepare("UPDATE site_briefs SET asked_at = ?, error = NULL WHERE booking = ?").run(new Date(Date.now() + 1000).toISOString(), made.id);
  shown = (await briefs(env.ANALYTICS_DB, Date.now() + 2000)).get(made.id);
  assert.deepEqual([shown.state, typeof shown.headline], ["asked", "string"]);
  shown = (await briefs(env.ANALYTICS_DB, Date.now() + 3 * HOUR)).get(made.id);
  assert.equal(shown.state, "late");
});
