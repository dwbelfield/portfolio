// node --test worker/edge.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { agentOf, automatedBrowser, pathKind, digest, pullEdge, edgeReport, edgeScheduled, edgeConfig } from "./edge.mjs";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const GPTBOT = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)";
const row = (count, userAgent, clientRequestPath, edgeResponseStatus = 200) => ({ count, dimensions: { userAgent, clientRequestPath, edgeResponseStatus } });

// D1's interface over a real SQLite database, as in booking.test.mjs.
function database() {
  const sqlite = new DatabaseSync(":memory:");
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    now: () => sqlite.prepare(sql).run(...args),
  });
  sqlite.exec("CREATE TABLE site_daily (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, key))");
  return {
    sqlite,
    prepare: (sql) => statement(sql),
    // All or nothing, like D1's batch.
    batch: async (list) => {
      sqlite.exec("BEGIN");
      try {
        for (const s of list) s.now();
        sqlite.exec("COMMIT");
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
const NOON = Date.parse("2027-01-20T12:00:00Z");
// Cloudflare, answering every day with the same rows; `asked` collects the questions.
const cloudflare = (rows, asked = []) => async (url, init) => {
  asked.push(JSON.parse(init.body).query);
  return new Response(JSON.stringify({ data: { viewer: { zones: [{ zoneTag: "z", rows }] } }, errors: null }), { status: 200 });
};
const stored = (env, where = "day != '-'") => env.ANALYTICS_DB.sqlite.prepare(`SELECT day, kind, key, count FROM site_edge WHERE ${where} ORDER BY day, kind, key`).all();

test("a browser is a browser, and everything else has a class and a name", () => {
  assert.deepEqual(agentOf(CHROME), { cls: "browser", name: "Browser" });
  assert.equal(agentOf(IPHONE).cls, "browser");
  // In-app browsers are people too.
  assert.equal(agentOf(IPHONE + " LinkedInApp/9.31.1").cls, "browser");
  assert.equal(agentOf("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36 YaBrowser/24.1").cls, "browser");
  const named = (ua) => { const a = agentOf(ua); return `${a.cls}: ${a.name}`; };
  assert.equal(named(GPTBOT), "ai: OpenAI GPTBot");
  assert.equal(named("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot"), "assistant: ChatGPT");
  assert.equal(named("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0"), "ai: OpenAI search");
  assert.equal(named("Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)"), "ai: Anthropic ClaudeBot");
  assert.equal(named("Mozilla/5.0 (compatible; Claude-User/1.0; +Claude-User@anthropic.com)"), "assistant: Claude");
  assert.equal(named("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), "search: Google");
  assert.equal(named("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)"), "search: Apple");
  assert.equal(named("Mozilla/5.0 (compatible; Applebot-Extended/0.1)"), "ai: Apple (AI)");
  assert.equal(named("LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)"), "preview: LinkedIn");
  assert.equal(named("Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)"), "preview: Slack");
  assert.equal(named("WhatsApp/2.23.20.0 A"), "preview: WhatsApp");
  // iMessage calls itself both Facebook and Twitter at once.
  assert.equal(named("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0"), "preview: iMessage");
  assert.equal(named("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"), "preview: Facebook");
  assert.equal(named("TelegramBot (like TwitterBot)"), "preview: Telegram");
  assert.equal(named("curl/8.5.0"), "tool: curl");
  assert.equal(named(""), "tool: No user agent");
  // Software nobody listed is named by what it calls itself, and is never a browser.
  assert.equal(named("Mozilla/5.0 (compatible; SomeNewBot/2.0; +https://example.com/bot)"), "tool: SomeNewBot");
  assert.equal(named("FancyFetcher/1.0"), "tool: FancyFetcher");
  assert.equal(named(CHROME.replace("Chrome/140", "HeadlessChrome/140")), "tool: Headless browser");
  // Whatever the beacon's old bot test dropped is still not a browser.
  const OLD = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|monitor|curl\/|wget\/|python-|go-http-client/i;
  for (const ua of [GPTBOT, "python-requests/2.31", "Go-http-client/2.0", "Wget/1.21", CHROME + " Chrome-Lighthouse", "Mozilla/5.0 (compatible; bingbot/2.0)", "Mozilla/5.0 (compatible; UptimeMonitor/1.0)"]) {
    assert.ok(OLD.test(ua), ua);
    assert.notEqual(agentOf(ua).cls, "browser", ua);
  }
});

test("a browser from a data centre is a program, unless people really browse through that network", () => {
  const from = (asOrganization, browser = "Chrome", os = "Windows", netClass = "hosting") => automatedBrowser({ netClass, asOrganization, browser, os });
  assert.equal(from("Microsoft Corporation"), true); // an agent's browser in Azure
  assert.equal(from("Amazon Technologies Inc.", "Chrome", "Linux"), true);
  assert.equal(from("Akamai Connected Cloud", "Chrome", "Linux"), true);
  // Apple's Private Relay: Safari on an Apple system, leaving through Cloudflare, Akamai or Fastly.
  assert.equal(from("Akamai International B.V.", "Safari", "iOS"), false);
  assert.equal(from("Fastly, Inc.", "Safari", "macOS"), false);
  assert.equal(from("Cloudflare London, LLC", "Safari", "macOS"), false);
  assert.equal(from("Fastly, Inc.", "Chrome", "Windows"), true); // not Safari: not the relay
  // A company's web gateway, and Cloudflare's own WARP, carry staff.
  assert.equal(from("ZSCALER, INC."), false);
  assert.equal(from("Cloudflare, Inc."), false);
  // Any other kind of network is a person's.
  for (const net of ["isp", "mobile", "business", "education", "vpn", "unknown", null]) assert.equal(from("Comcast Cable", "Chrome", "Windows", net), false);
});

test("pages, downloads and what crawlers read first; nothing else", () => {
  assert.equal(pathKind("/"), "page");
  assert.equal(pathKind("/work/mythener/"), "page");
  assert.equal(pathKind("/resume/derek-belfield.pdf"), "file");
  assert.equal(pathKind("/llms.txt"), "meta");
  assert.equal(pathKind("/robots.txt"), "meta");
  for (const path of ["/_next/static/chunks/a.js", "/admin/", "/admin/visitors/", "/api/v", "/media/hero.mp4", "/cdn-cgi/rum", "/work", "/og.png", "/work/index.txt", "", null]) assert.equal(pathKind(path), null, String(path));
});

test("one day's rows boiled down", () => {
  const kept = digest([
    row(20, CHROME, "/"), row(4, IPHONE, "/"), row(3, CHROME, "/work/", 304), row(2, CHROME, "/resume/cv.pdf"),
    row(5, CHROME, "/resume/cv.pdf", 206), // parts of a file the viewer asked for: not another open
    row(9, CHROME, "/work", 307), row(50, CHROME, "/_next/static/a.js"), row(7, CHROME, "/admin/"), row(1, CHROME, "/robots.txt"),
    row(6, GPTBOT, "/"), row(2, GPTBOT, "/work/"), row(1, GPTBOT, "/robots.txt"), row(1, GPTBOT, "/resume/cv.pdf"),
    row(1, "LinkedInBot/1.0", "/consulting/"), row(3, "LinkedInBot/1.0", "/consulting", 301),
  ]);
  const of = (kind) => Object.fromEntries(kept.filter((r) => r[0] === kind).map((r) => [r[1], r[2]]));
  assert.deepEqual(of("total"), { "browser pages": 27, "browser files": 2 });
  assert.deepEqual(of("file"), { "/resume/cv.pdf": 2 });
  assert.deepEqual(of("agent"), { "ai\tOpenAI GPTBot": 10, "preview\tLinkedIn": 1 });
  assert.deepEqual(of("hit"), { "ai\tOpenAI GPTBot\t/": 6, "ai\tOpenAI GPTBot\t/work/": 2, "ai\tOpenAI GPTBot\t/robots.txt": 1, "ai\tOpenAI GPTBot\t/resume/cv.pdf": 1, "preview\tLinkedIn\t/consulting/": 1 });
  // A browser is never listed by name, and software is never in the browser totals.
  assert.ok(!kept.some((r) => r[1].includes("Browser")));
  assert.deepEqual(digest([]), [["total", "browser pages", 0], ["total", "browser files", 0]]);
});

test("without the token nothing is asked and nothing stored", async () => {
  const env = { ANALYTICS_DB: database() };
  assert.equal(edgeConfig(env), "not_configured");
  const asked = [];
  assert.deepEqual(await pullEdge(env, { now: NOON, fetcher: cloudflare([], asked) }), { config: "not_configured", pulled: [], pending: 0, error: null });
  assert.equal(asked.length, 0);
  const report = await edgeReport(env, 30, NOON);
  assert.equal(report.config, "not_configured");
  assert.deepEqual([report.agents, report.pending, report.check], [[], 0, null]);
});

test("a pull replaces a day; pulling again adds nothing", async () => {
  const env = { ANALYTICS_DB: database(), CF_ANALYTICS_TOKEN: "t" };
  const asked = [];
  const first = await pullEdge(env, { now: NOON, fetcher: cloudflare([row(20, CHROME, "/"), row(6, GPTBOT, "/")], asked) });
  // Today first, then the oldest days of the window.
  assert.deepEqual(first.pulled, ["2027-01-20", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]);
  assert.deepEqual([first.pending, first.error], [24, null]);
  assert.match(asked[0], /datetime_geq: "2027-01-20T00:00:00Z", datetime_lt: "2027-01-21T00:00:00Z"/);
  assert.match(asked[0], /zones \{ zoneTag/); // no zone named: the token's one zone
  assert.ok(asked.every((q) => q.includes('requestSource: "eyeball"') && q.includes('clientRequestPath_like: "%/"')));
  const today = () => stored(env, "day = '2027-01-20' AND kind != 'state'").map((r) => [r.kind, r.key, r.count]);
  assert.deepEqual(today(), [["agent", "ai\tOpenAI GPTBot", 6], ["hit", "ai\tOpenAI GPTBot\t/", 6], ["total", "browser files", 0], ["total", "browser pages", 20]]);

  // Half an hour has not passed: today is left alone, and five more days of the backlog come in.
  const second = await pullEdge(env, { now: NOON + 60_000, fetcher: cloudflare([row(99, CHROME, "/")]) , most: 5 });
  assert.ok(!second.pulled.includes("2027-01-20"));
  assert.equal(second.pending, 19);
  assert.deepEqual(today()[3], ["total", "browser pages", 20]);

  // An hour later today is read again, with more traffic: the day is replaced, not added to.
  const third = await pullEdge(env, { now: NOON + 3600_000, fetcher: cloudflare([row(25, CHROME, "/"), row(8, GPTBOT, "/"), row(1, "LinkedInBot/1.0", "/")]), most: 1 });
  assert.deepEqual(third.pulled, ["2027-01-20"]);
  assert.deepEqual(today(), [["agent", "ai\tOpenAI GPTBot", 8], ["agent", "preview\tLinkedIn", 1], ["hit", "ai\tOpenAI GPTBot\t/", 8], ["hit", "preview\tLinkedIn\t/", 1], ["total", "browser files", 0], ["total", "browser pages", 25]]);

  // Catch the rest up; then nothing is due until today is half an hour old again.
  let left = third.pending;
  for (let i = 0; i < 10 && left; i++) left = (await pullEdge(env, { now: NOON + 3600_000, fetcher: cloudflare([row(1, CHROME, "/")]) })).pending;
  assert.equal(left, 0);
  const idle = [];
  assert.deepEqual((await pullEdge(env, { now: NOON + 3700_000, fetcher: cloudflare([], idle) })).pulled, []);
  assert.equal(idle.length, 0);
  // A day that was pulled after it had ended and settled is never asked for again; yesterday pulled at noon is settled.
  const nextDay = [];
  const tomorrow = await pullEdge(env, { now: NOON + 86400_000, fetcher: cloudflare([row(2, CHROME, "/")], nextDay) });
  assert.deepEqual(tomorrow.pulled, ["2027-01-21", "2027-01-20"]); // the new day, and the one that was still open when last read
  assert.equal(stored(env, "kind = 'state' AND key = 'pulled'").length, 31);
});

test("a refusal from Cloudflare is kept as the reason, and what was stored stays", async () => {
  const env = { ANALYTICS_DB: database(), CF_ANALYTICS_TOKEN: "t" };
  await pullEdge(env, { now: NOON, fetcher: cloudflare([row(6, GPTBOT, "/")]), most: 1 });
  const refuse = async () => new Response(JSON.stringify({ data: null, errors: [{ message: "Authentication error" }] }), { status: 403 });
  const failed = await pullEdge(env, { now: NOON + 3600_000, fetcher: refuse });
  assert.deepEqual([failed.pulled, failed.error], [[], "Authentication error"]);
  const report = await edgeReport(env, 30, NOON + 3600_000);
  assert.equal(report.error, "Authentication error");
  assert.equal(report.agents[0].count, 6);
  // Several zones behind one token: say so rather than add two sites together.
  const two = async () => new Response(JSON.stringify({ data: { viewer: { zones: [{ zoneTag: "a", rows: [] }, { zoneTag: "b", rows: [] }] } } }), { status: 200 });
  assert.match((await pullEdge(env, { now: NOON + 3600_000, fetcher: two })).error, /more than one zone/);
  // With the zone named, the question names it.
  const asked = [];
  await pullEdge({ ...env, CF_ZONE_ID: "0123456789abcdef0123456789abcdef" }, { now: NOON + 3600_000, fetcher: cloudflare([], asked), most: 1 });
  assert.match(asked[0], /zones\(filter: \{zoneTag: "0123456789abcdef0123456789abcdef"\}\)/);
  // The next good pull clears the reason.
  assert.equal((await edgeReport(env, 30, NOON + 3600_000)).error, null);
});

test("the report: software by name, previews, downloads against clicks, and browsers against the site's own count", async () => {
  const env = { ANALYTICS_DB: database(), CF_ANALYTICS_TOKEN: "t" };
  const rows = [row(30, CHROME, "/"), row(4, CHROME, "/resume/cv.pdf"), row(6, GPTBOT, "/"), row(1, GPTBOT, "/resume/cv.pdf"), row(2, "LinkedInBot/1.0", "/consulting/"), row(3, "Mozilla/5.0 (compatible; Googlebot/2.1)", "/")];
  await pullEdge(env, { now: NOON, fetcher: cloudflare(rows), most: 3 }); // today and the two oldest days
  const daily = env.ANALYTICS_DB.sqlite.prepare("INSERT INTO site_daily (day, kind, key, count) VALUES (?, ?, ?, ?)");
  daily.run("2027-01-20", "load", "counted", 21);
  daily.run("2027-01-20", "load", "own", 5);
  daily.run("2027-01-19", "load", "counted", 40); // a day Cloudflare has not been read for: left out of the comparison
  daily.run("2027-01-20", "click", "file cv.pdf", 1);
  daily.run("2027-01-20", "load", "auto", 1);
  daily.run("2027-01-20", "auto", "views", 3);

  const d = await edgeReport(env, 7, NOON);
  assert.deepEqual(d.classes.map((c) => [c.key, c.count]), [["assistant", 0], ["ai", 7], ["search", 3], ["preview", 2], ["tool", 0]]);
  assert.deepEqual(d.agents.map((a) => [a.cls, a.name, a.count]), [["ai", "OpenAI GPTBot", 7], ["search", "Google", 3], ["preview", "LinkedIn", 2]]);
  assert.deepEqual(d.previews, [{ day: "2027-01-20", name: "LinkedIn", path: "/consulting/", count: 2 }]);
  assert.deepEqual(d.files, [{ path: "/resume/cv.pdf", opened: 4, clicks: 1, software: 1 }]);
  // 30 served to browsers, 21 counted, 5 the owner's, 1 an automated browser: 3 nobody counted. Never 30 more visitors.
  assert.deepEqual(d.check, { from: "2027-01-19", edge: 30, counted: 21, own: 5, auto: 1, missed: 3 });
  assert.equal(d.automated, 3);
  assert.deepEqual(d.series.map((r) => ({ ...r })), [{ day: "2027-01-20", cls: "ai", count: 7 }, { day: "2027-01-20", cls: "preview", count: 2 }, { day: "2027-01-20", cls: "search", count: 3 }]);
  assert.equal(d.pending, 27);
  // The whole period: the two old days carry the same rows.
  assert.equal((await edgeReport(env, 30, NOON)).agents[0].count, 21);
});

test("the daily job pulls, and lets go of what is older than a session", async () => {
  const env = { ANALYTICS_DB: database(), EDGE_STUB: "1" };
  assert.equal(edgeConfig(env), "stub");
  await edgeScheduled(env, NOON);
  assert.equal(stored(env, "kind = 'state' AND key = 'pulled'").length, 6);
  env.ANALYTICS_DB.sqlite.prepare("INSERT INTO site_edge (day, kind, key, count) VALUES ('2026-01-01', 'agent', 'ai\tOld', 3)").run();
  await edgeScheduled(env, NOON + 3600_000);
  assert.equal(stored(env, "day = '2026-01-01'").length, 0);
  assert.equal(env.ANALYTICS_DB.sqlite.prepare("SELECT COUNT(*) AS n FROM site_edge WHERE day = '-' AND key = 'tried'").get().n, 1);
  await edgeScheduled({}, NOON); // no database: nothing to do
});
