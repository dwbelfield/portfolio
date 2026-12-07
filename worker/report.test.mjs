// node --test worker/report.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { leads, content, outreach, upkeep } from "./report.mjs";
import { bookingSchema } from "./booking.mjs";
import { WORKSPACE, day } from "./shared.mjs";

// A real SQLite database behind D1's interface, counting every trip to it: a batch is one, whatever it holds.
function d1() {
  const sqlite = new DatabaseSync(":memory:");
  const trips = { n: 0 };
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    run: async () => (trips.n++, { meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
    first: async () => (trips.n++, sqlite.prepare(sql).get(...args) ?? null),
    all: async () => (trips.n++, { results: sqlite.prepare(sql).all(...args) }),
    go: () => (/^\s*(SELECT|WITH)\b/i.test(sql) ? { results: sqlite.prepare(sql).all(...args) } : { meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
  });
  return { prepare: (sql) => statement(sql), batch: async (list) => (trips.n++, list.map((s) => s.go())), sqlite, trips };
}

const NOW = Date.parse("2026-12-06T18:00:00Z");
const ago = (days, hours = 0) => new Date(NOW - days * 86_400_000 - hours * 3_600_000).toISOString();

// The tables the screens read, as analytics.mjs, edge.mjs and the visitors module make them, with a little of everything.
async function site() {
  const db = d1(), sql = db.sqlite;
  await bookingSchema(db);
  for (const table of [
    "CREATE TABLE site_daily (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, key))",
    `CREATE TABLE site_sessions (session_id TEXT PRIMARY KEY, started_at TEXT, k TEXT, v TEXT, city TEXT, region TEXT, device TEXT, browser TEXT, os TEXT, referrer TEXT, channel TEXT,
       utm_source TEXT, utm_campaign TEXT, entry TEXT, net_name TEXT, net_org TEXT, net_type TEXT, net_place TEXT, line TEXT, company TEXT, company_domain TEXT, company_source TEXT,
       company_kind TEXT, link_id TEXT, engaged_seconds INTEGER NOT NULL DEFAULT 0, events TEXT NOT NULL DEFAULT '[]', auto INTEGER)`,
    "CREATE TABLE site_links (id TEXT PRIMARY KEY, name TEXT NOT NULL, company TEXT, note TEXT, path TEXT NOT NULL DEFAULT '/', created_at TEXT NOT NULL)",
    "CREATE TABLE site_watch (term TEXT PRIMARY KEY, created_at TEXT NOT NULL)",
    "CREATE TABLE site_own (kind TEXT NOT NULL, k TEXT NOT NULL, seen_at TEXT NOT NULL, PRIMARY KEY (kind, k))",
    "CREATE TABLE site_edge (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, key))",
    "CREATE TABLE gtm_visitors_sessions (id TEXT PRIMARY KEY, workspace_id TEXT, started_at TEXT, last_at TEXT, page_views INTEGER, pages TEXT, country TEXT, network_class TEXT, organisation TEXT)",
    "CREATE TABLE gtm_visitors_drops (workspace_id TEXT, day TEXT, reason TEXT, count INTEGER)",
  ]) sql.exec(table);

  const daily = (when, kind, key, count) => sql.prepare("INSERT INTO site_daily (day, kind, key, count) VALUES (?, ?, ?, ?)").run(day(new Date(Date.parse(when))), kind, key, count);
  // This period (30 days) and the one before it.
  daily(ago(2), "click", "file derek-belfield-technical-program-manager.pdf", 3);
  daily(ago(2), "click", "email", 2);
  daily(ago(40), "click", "email", 5);
  daily(ago(90), "click", "email", 9); // older than both: never counted
  for (const [kind, key, count] of [["page", "/work/mythener/", 10], ["timed", "/work/mythener/", 8], ["secs", "/work/mythener/", 480], ["read", "/work/mythener/", 4], ["page", "/blog/first/", 6], ["page", "/", 20],
    ["channel", "LinkedIn", 7], ["channel", "Direct", 9], ["visitor_referrer", "(direct)", 9], ["visitor_referrer", "linkedin.com", 7], ["utm", "newsletter", 2], ["entry", "/", 12], ["notfound", "/old-page/", 2],
    ["total", "visitors", 16], ["total", "views", 36]]) daily(ago(1), kind, key, count);
  daily(ago(35), "total", "visitors", 8);

  const visit = (id, at, m = {}) => {
    sql.prepare("INSERT INTO gtm_visitors_sessions (id, workspace_id, started_at, last_at, page_views, pages, country, network_class) VALUES (?, ?, ?, ?, 2, '[\"/\"]', 'US', 'business')").run(id, WORKSPACE, at, at);
    sql.prepare("INSERT INTO site_sessions (session_id, started_at, v, channel, company, company_source, link_id, events, auto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, at, m.v ?? id, m.channel ?? "Direct", m.company ?? null, m.company ? "registry" : null, m.link ?? null, JSON.stringify(m.events ?? []), m.auto ?? 0);
  };
  const click = (label, path) => ({ at: ago(1), kind: "click", label, path });
  visit("s-acme", ago(1), { company: "Acme Roofing", channel: "LinkedIn", events: [click("file resume.pdf", "/work/mythener/"), click("linkedin.com", "/")] });
  visit("s-acme-2", ago(3), { company: "Acme Roofing", channel: "LinkedIn", v: "s-acme" });
  visit("s-plain", ago(2), { channel: "LinkedIn" });
  visit("s-booker", ago(2), { v: "v-booker" });
  visit("s-linked", ago(4), { link: "abc2345", events: [click("email", "/")] });
  visit("s-mine", ago(1), { v: "v-mine", events: [click("email", "/")] });
  visit("s-robot", ago(1), { auto: 1, events: [click("email", "/")] });
  visit("s-old", ago(50), { company: "Long Ago Ltd" });
  sql.prepare("INSERT INTO site_own (kind, k, seen_at) VALUES ('v', 'v-mine', ?)").run(ago(1));
  sql.prepare("INSERT INTO site_links (id, name, company, path, created_at) VALUES ('abc2345', 'Ada Lovelace', 'Analytical', '/', ?), ('zzz9999', 'Unopened Person', NULL, '/work/', ?)").run(ago(6), ago(5));
  sql.prepare("INSERT INTO site_watch (term, created_at) VALUES ('acme', ?)").run(ago(9));
  sql.prepare("INSERT INTO gtm_visitors_drops (workspace_id, day, reason, count) VALUES (?, ?, 'consent', 4)").run(WORKSPACE, day(new Date(Date.parse(ago(1)))));

  const booking = (id, created, start, status, v) => sql.prepare("INSERT INTO site_bookings (id, created_at, type, start_at, end_at, day, name, email, status, v) VALUES (?, ?, 'intro', ?, ?, ?, 'Grace Hopper', 'grace@example.com', ?, ?)").run(id, created, start, start, start.slice(0, 10), status, v);
  booking("b-next", ago(2), ago(-2), "confirmed", "v-booker");
  booking("b-held", ago(0), ago(-3), "pending", null);
  sql.prepare("INSERT INTO site_briefs (booking, asked_at, tries, done_at, sure, headline, body, links) VALUES ('b-next', ?, 1, ?, 'high', 'Rear admiral, US Navy', 'Who\nA programmer.', '[]')").run(ago(2), ago(2));

  const TAB = String.fromCharCode(9), edge = (when, key, count) => sql.prepare("INSERT INTO site_edge (day, kind, key, count) VALUES (?, 'hit', ?, ?)").run(day(new Date(Date.parse(when))), key, count);
  edge(ago(1), ["preview", "Slack", "/work/mythener/"].join(TAB), 1);
  edge(ago(1), ["assistant", "ChatGPT", "/about/"].join(TAB), 3);
  edge(ago(2), ["assistant", "ChatGPT", "/about/"].join(TAB), 2);
  edge(ago(1), ["search", "Googlebot", "/"].join(TAB), 50);
  db.trips.n = 0;
  return db;
}

test("leads: one trip to the database, and only what a person did", async () => {
  const db = await site();
  const d = await leads(db, 30, NOW);
  assert.equal(db.trips.n, 1);

  // Clicks, this period beside the one before. A click older than both is in neither.
  const clicks = Object.fromEntries(d.clicks.map((c) => [c.key, [c.count, c.before]]));
  assert.deepEqual(clicks, { "file derek-belfield-technical-program-manager.pdf": [3, 0], email: [2, 5] });

  // Bookings with their briefs; a slot still being held is not a booking.
  assert.deepEqual(d.bookings.map((b) => [b.id, b.label, b.visits, b.brief.state, b.brief.headline]), [["b-next", "Intro call", 1, "done", "Rear admiral, US Navy"]]);

  // Companies in the period, flagged from the watch list; the owner's visits and the automated are kept apart.
  assert.deepEqual(d.companies.map((c) => [c.name, c.sessions, c.visitors, c.watched]), [["Acme Roofing", 2, 1, true]]);
  const ids = (list) => list.flatMap((g) => g.sessions.map((s) => s.id)).sort();
  assert.deepEqual(ids(d.visitors), ["s-acme", "s-acme-2", "s-booker", "s-linked", "s-plain"]);
  assert.deepEqual([ids(d.mine), ids(d.automated)], [["s-mine"], ["s-robot"]]);
  assert.equal(d.visitors.find((g) => g.sessions[0].id === "s-booker").sessions[0].booker, "Grace Hopper");
  assert.equal(d.visitors.find((g) => g.sessions.some((s) => s.id === "s-acme")).visits, 2);
  assert.deepEqual(d.people.map((p) => [p.name, p.opens]), [["Ada Lovelace", 1], ["Unopened Person", 0]]);
  assert.deepEqual([d.watch, d.consent, d.days, d.retentionDays], [["acme"], 4, 30, 180]);
  assert.ok(!JSON.stringify(d).includes("vkey\":\""), "the returning-visitor key stays on the server");
});

test("content: one trip, pages with what was done from them, and sources with how many went on to act", async () => {
  const db = await site();
  const d = await content(db, 30, NOW);
  assert.equal(db.trips.n, 1);

  assert.deepEqual(d.pages.map((p) => [p.key, p.count, p.timed, p.secs, p.read, p.acted]), [["/", 20, 0, 0, 0, 1], ["/work/mythener/", 10, 8, 480, 4, 1], ["/blog/first/", 6, 0, 0, 0, 0]]);
  // LinkedIn sent three followed visitors (one company twice is one visitor); one downloaded a resume. Direct sent two; one booked, one emailed.
  assert.deepEqual(d.channels.map((c) => [c.key, c.count, c.followed, c.acted]), [["Direct", 9, 2, 2], ["LinkedIn", 7, 2, 1]]);
  assert.deepEqual(JSON.parse(JSON.stringify([d.referrers, d.sources, d.entries])), [[{ key: "linkedin.com", count: 7 }], [{ key: "newsletter", count: 2 }], [{ key: "/", count: 12 }]]);
  assert.deepEqual([d.previous.visitors, d.series.length], [8, 2]);
  // From Cloudflare's totals: a link pasted into an app, and a page an assistant fetched. Search crawlers are Health's business.
  assert.deepEqual(d.pasted.map((p) => [p.name, p.path, p.count]), [["Slack", "/work/mythener/", 1]]);
  assert.deepEqual(d.asked.map((p) => [p.name, p.path, p.count]), [["ChatGPT", "/about/", 5]]);
});

test("outreach and upkeep: one trip each", async () => {
  const db = await site();
  const o = await outreach(db, NOW);
  assert.equal(db.trips.n, 1);
  assert.deepEqual([o.people.length, o.watch, o.paths], [2, ["acme"], ["/", "/work/mythener/", "/blog/first/"]]);
  assert.deepEqual((await upkeep(db, 30, NOW)).notFound.map((m) => [m.key, m.count]), [["/old-page/", 2]]);
  assert.equal(db.trips.n, 2);
});
