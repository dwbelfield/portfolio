/**
 * What Cloudflare saw that the site's own counting cannot.
 *
 * The page beacon (analytics.mjs) only hears from a browser that runs the site's script. Cloudflare serves the site, so
 * it sees every request: the crawlers, the AI assistants fetching a page for someone, the preview an app draws when a
 * link is pasted into a message, and the browsers whose script never reported in. Once a day, and when the Health
 * page is opened, this reads Cloudflare's own totals for the zone (GraphQL Analytics API, httpRequestsAdaptiveGroups:
 * a count per user agent, path and status; no address, nothing per visitor) and keeps a small summary in site_edge.
 *
 * Nothing is counted twice, three ways:
 *   1. One classifier, agentOf(), sorts a user agent into a browser or a named piece of software. The beacon drops
 *      anything it does not call a browser, and only what it does not call a browser is listed here by name. So a
 *      request is either the beacon's to count or this file's, never both.
 *   2. Browser traffic from Cloudflare is never added to the visitor numbers. It is kept as two totals a day (pages
 *      and files served to browsers) and only set against what the site counted itself: page loads the beacon reported
 *      (site_daily 'load'/'counted'), the owner's own ('load'/'own'), automated browsers ('load'/'auto'), and what
 *      is left over.
 *   3. A day is stored by replacing it: every pull deletes the day's rows and writes them again in one transaction, so
 *      pulling a day twice, or pulling today again tomorrow, cannot add to it.
 *
 * One kind of software the classifier cannot see: a real browser driven by a program (an AI agent, a headless
 * checker), which calls itself Chrome and runs the site's script like a person's would. It is told apart by where it
 * comes from: automatedBrowser() says yes for a browser on a cloud or data-centre network, unless that network is one
 * people really browse through (Apple's Private Relay, a company's web gateway). The beacon counts those apart
 * (site_daily 'auto') and their sessions are listed under Leads → Visitors → Automated, out of every visitor figure.
 *
 * site_edge (day, kind, key, count), days in UTC like site_daily:
 *   agent   "<class>\t<name>"           requests for pages, files and robots.txt/llms.txt/sitemap.xml by that software
 *   hit     "<class>\t<name>\t<path>"   the same by path, the day's 300 largest
 *   file    "<path>"                    a download served to a browser
 *   total   "browser pages" | "browser files"
 *   state   "pulled" (count = when, in seconds) | "truncated" (Cloudflare had more rows than one answer holds)
 * and under day "-": state "tried" (when a pull last ran) and, if it failed, error "<message>".
 *
 * Needs the secret CF_ANALYTICS_TOKEN (docs/cloudflare-data-setup.md): an API token that can read the zone's analytics
 * and nothing else. Without it nothing is pulled and the page says so. CF_ZONE_ID is only needed if the token can read
 * more than one zone.
 */
import { day } from "./shared.mjs";

const SCHEMA = `CREATE TABLE IF NOT EXISTS site_edge (day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind, key))`;
const ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";
const WINDOW_DAYS = 30; // Cloudflare keeps 31 days on every plan and answers for up to 30 at a time
const KEEP_DAYS = 180; // the summary is kept as long as a session is
const SETTLE_MS = 2 * 3600_000; // a day is final once it was pulled two hours after it ended
const FRESH_MS = 30 * 60_000; // today is not pulled again within half an hour
const ROW_LIMIT = 5000;
const MOST_HITS = 300;
const TAB = "\t";

const schemas = new WeakSet();
export async function edgeSchema(db) {
  if (schemas.has(db)) return;
  await db.prepare(SCHEMA).run();
  schemas.add(db);
}

// ── Who is asking: a browser, or a named piece of software ──
// The words that mark a user agent as software rather than a person's browser. The beacon has always dropped these.
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|monitor|curl\/|wget\/|python-|go-http-client/i;

export const CLASSES = {
  assistant: "AI assistants",
  ai: "AI crawlers",
  search: "Search engines",
  preview: "Link previews",
  tool: "Tools and scripts",
};

// First match wins, so the narrower name comes before the broader one (Applebot-Extended before Applebot).
const KNOWN = [
  // Fetched live, because a person asked an assistant something.
  ["assistant", "ChatGPT", /ChatGPT-User/i],
  ["assistant", "Claude", /Claude-User/i],
  ["assistant", "Perplexity", /Perplexity-User/i],
  ["assistant", "Mistral Le Chat", /MistralAI-User/i],
  ["assistant", "Gemini", /Gemini-Deep-Research|Google-NotebookLM/i],
  ["assistant", "DuckDuckGo AI", /DuckAssistBot/i],
  ["assistant", "Meta AI", /meta-externalfetcher/i],
  // Collected for training or for an AI search index.
  ["ai", "OpenAI search", /OAI-SearchBot/i],
  ["ai", "OpenAI GPTBot", /GPTBot/i],
  ["ai", "Claude search", /Claude-SearchBot/i],
  ["ai", "Anthropic ClaudeBot", /ClaudeBot|Claude-Web|anthropic-ai/i],
  ["ai", "PerplexityBot", /PerplexityBot/i],
  ["ai", "Google Vertex AI", /Google-CloudVertexBot/i],
  ["ai", "Apple (AI)", /Applebot-Extended/i],
  ["ai", "Amazonbot", /Amazonbot/i],
  ["ai", "ByteDance Bytespider", /Bytespider/i],
  ["ai", "Common Crawl", /CCBot/i],
  ["ai", "Meta AI crawler", /meta-externalagent|FacebookBot/i],
  ["ai", "Cohere", /cohere-ai|cohere-training/i],
  ["ai", "Diffbot", /Diffbot/i],
  ["ai", "You.com", /YouBot/i],
  ["ai", "Allen AI", /AI2Bot/i],
  ["ai", "Timpi", /Timpibot/i],
  ["ai", "ImageSift", /ImagesiftBot/i],
  // The card an app draws when someone pastes a link. iMessage borrows two other names at once.
  ["preview", "iMessage", /facebookexternalhit.*Twitterbot/i],
  ["preview", "LinkedIn", /LinkedInBot/i],
  ["preview", "Slack", /Slackbot|Slack-ImgProxy/i],
  ["preview", "Telegram", /TelegramBot/i],
  ["preview", "X", /Twitterbot/i],
  ["preview", "Facebook", /facebookexternalhit|Facebot/i],
  ["preview", "WhatsApp", /^WhatsApp\//i],
  ["preview", "Discord", /Discordbot/i],
  ["preview", "Microsoft Teams", /SkypeUriPreview|MicrosoftPreview/i],
  ["preview", "Bluesky", /Bluesky Cardyb/i],
  ["preview", "Mastodon", /Mastodon\//i],
  ["preview", "Reddit", /redditbot/i],
  ["preview", "Pinterest", /Pinterestbot/i],
  ["preview", "Embed service", /Iframely|Embedly/i],
  // Search engines.
  ["search", "Google", /Googlebot|Google-InspectionTool|GoogleOther|AdsBot-Google|Storebot-Google|APIs-Google/i],
  ["search", "Bing", /bingbot|BingPreview|msnbot/i],
  ["search", "DuckDuckGo", /DuckDuckBot/i],
  ["search", "Apple", /Applebot/i],
  ["search", "Yandex", /Yandex\w*Bot|YandexImages/i],
  ["search", "Baidu", /Baiduspider/i],
  ["search", "Yahoo", /Slurp/i],
  ["search", "Brave", /Bravebot/i],
  ["search", "Kagi", /Kagibot/i],
  ["search", "Qwant", /Qwantbot/i],
  ["search", "Seznam", /SeznamBot/i],
  ["search", "Sogou", /Sogou.*spider/i],
  ["search", "Petal", /PetalBot/i],
  ["search", "Mojeek", /MojeekBot/i],
  ["search", "Internet Archive", /archive\.org_bot|ia_archiver/i],
  // SEO crawlers, monitors and scripts.
  ["tool", "Ahrefs", /AhrefsBot|AhrefsSiteAudit/i],
  ["tool", "Semrush", /SemrushBot|SiteAuditBot/i],
  ["tool", "Majestic", /MJ12bot/i],
  ["tool", "Moz", /DotBot|rogerbot/i],
  ["tool", "DataForSEO", /DataForSeoBot/i],
  ["tool", "Screaming Frog", /Screaming Frog/i],
  ["tool", "Google PageSpeed", /Lighthouse|PageSpeed/i],
  ["tool", "UptimeRobot", /UptimeRobot/i],
  ["tool", "Pingdom", /Pingdom/i],
  ["tool", "Censys", /Censys/i],
  ["tool", "Cloudflare", /Cloudflare-/i],
  ["tool", "Headless browser", /HeadlessChrome|PhantomJS|Playwright|Puppeteer/i],
  ["tool", "curl", /^curl\//i],
  ["tool", "Wget", /^Wget\//i],
  ["tool", "Python script", /python-|Python\/|aiohttp|httpx|Scrapy/i],
  ["tool", "Go script", /Go-http-client/i],
  ["tool", "Node script", /^node|node-fetch|undici|axios|^got\b/i],
  ["tool", "Java client", /^Java\/|okhttp|Apache-HttpClient/i],
  ["tool", "Postman", /PostmanRuntime/i],
];
const BROWSER = /^Mozilla\/5\.0 .*(AppleWebKit|Gecko|Trident)/;

// A name for software nobody listed: what it calls itself, without the version.
function selfName(ua) {
  const inside = /compatible;\s*([^;/()]+)/i.exec(ua)?.[1];
  const first = /^([^/\s()]+)/.exec(ua)?.[1];
  const name = (inside && !/^MSIE/i.test(inside) ? inside : first === "Mozilla" ? (/([\w.-]*(?:bot|crawl|spider|monitor|preview)[\w.-]*)/i.exec(ua)?.[1] ?? "") : first) ?? "";
  return name.trim().slice(0, 40) || "Unnamed";
}

/**
 * What a user agent is: { cls: "browser" } for a person's browser, otherwise the class it belongs to (CLASSES) and a
 * name. Total: every string, the empty one too, gets an answer, and anything the old bot test caught is never a browser.
 */
export function agentOf(userAgent) {
  const ua = String(userAgent ?? "").trim().slice(0, 400);
  if (!ua) return { cls: "tool", name: "No user agent" };
  for (const [cls, name, pattern] of KNOWN) if (pattern.test(ua)) return { cls, name };
  if (BOT.test(ua) || !BROWSER.test(ua)) return { cls: "tool", name: selfName(ua) };
  return { cls: "browser", name: "Browser" };
}

// ── A browser, but probably not a person ──
// Networks in data centres that people do browse through: Apple's Private Relay leaves through Cloudflare, Akamai and
// Fastly (always Safari on an Apple system), and a company's secure web gateway or Cloudflare's own WARP carry staff.
const RELAY = /cloudflare|akamai|fastly/i;
const GATEWAY = /cloudflare|zscaler|netskope|palo alto|cisco|opendns|iboss|forcepoint|menlo security|skyhigh|mcafee|symantec/i;
/**
 * Is this browser most likely driven by a program? True for a browser on a cloud or data-centre network (`netClass`
 * "hosting", from identify.mjs) that is not one of the networks people browse through.
 */
export function automatedBrowser({ netClass, asOrganization = "", browser = "", os = "" }) {
  if (netClass !== "hosting") return false;
  const network = String(asOrganization ?? "");
  if (GATEWAY.test(network)) return false;
  if (browser === "Safari" && (os === "iOS" || os === "macOS") && RELAY.test(network)) return false;
  return true;
}

// ── What was asked for ──
const FILE = /\.(pdf|docx?|xlsx?|pptx?|zip|csv)$/i; // the same downloads the beacon records a click on
const META = new Set(["/robots.txt", "/llms.txt", "/sitemap.xml"]);
/** "page", "file" (a download), "meta" (what crawlers read first), or null for everything else: scripts, images, the admin. */
export function pathKind(path) {
  if (typeof path !== "string" || !path.startsWith("/") || /^\/(admin|api|cdn-cgi|_next|media)(\/|$)/.test(path)) return null;
  if (META.has(path)) return "meta";
  if (FILE.test(path)) return "file";
  return path.endsWith("/") ? "page" : null; // the site serves every page at an address ending in "/"
}

/**
 * Cloudflare's rows for one day ({ count, dimensions: { userAgent, clientRequestPath, edgeResponseStatus } }) boiled
 * down to the rows kept for it: [kind, key, count].
 */
export function digest(rows) {
  const agents = new Map(), hits = new Map(), files = new Map();
  const add = (map, key, n) => map.set(key, (map.get(key) ?? 0) + n);
  let pages = 0, downloads = 0;
  for (const row of rows ?? []) {
    const n = Math.round(Number(row?.count) || 0), d = row?.dimensions ?? {};
    const status = Number(d.edgeResponseStatus);
    if (n <= 0 || (status !== 200 && status !== 304)) continue; // served, or "you already have it"; not a redirect or part of a file
    const path = String(d.clientRequestPath ?? "").slice(0, 300), kind = pathKind(path);
    if (!kind) continue;
    const who = agentOf(d.userAgent);
    if (who.cls === "browser") {
      if (kind === "page") pages += n;
      else if (kind === "file") { downloads += n; add(files, path, n); }
      continue;
    }
    add(agents, who.cls + TAB + who.name, n);
    add(hits, who.cls + TAB + who.name + TAB + path, n);
  }
  const top = (map, most) => [...map].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, most);
  return [
    ...top(agents, 200).map(([key, n]) => ["agent", key, n]),
    ...top(hits, MOST_HITS).map(([key, n]) => ["hit", key, n]),
    ...top(files, 50).map(([key, n]) => ["file", key, n]),
    ["total", "browser pages", pages],
    ["total", "browser files", downloads],
  ];
}

// ── Asking Cloudflare ──
const isLocalStub = (env) => env?.EDGE_STUB === "1"; // .dev.vars only, never deployed: made-up rows instead of Cloudflare
/** "ok", "stub" (local stand-in) or "not_configured". */
export const edgeConfig = (env) => (isLocalStub(env) ? "stub" : env?.CF_ANALYTICS_TOKEN ? "ok" : "not_configured");

function queryFor(date, zone) {
  const next = day(new Date(Date.parse(date + "T00:00:00Z") + 86400_000));
  const wanted = ['{clientRequestPath_like: "%/"}', '{clientRequestPath_like: "%.pdf"}', '{clientRequestPath_like: "%.docx"}', ...[...META].map((p) => `{clientRequestPath: "${p}"}`)].join(", ");
  return `{ viewer { zones${zone ? `(filter: {zoneTag: "${zone}"})` : ""} { zoneTag rows: httpRequestsAdaptiveGroups(limit: ${ROW_LIMIT}, orderBy: [count_DESC], filter: {datetime_geq: "${date}T00:00:00Z", datetime_lt: "${next}T00:00:00Z", requestSource: "eyeball", edgeResponseStatus_geq: 200, edgeResponseStatus_lt: 400, OR: [${wanted}]}) { count dimensions { userAgent clientRequestPath edgeResponseStatus } } } } }`;
}

const fail = (message) => Object.assign(new Error(String(message).slice(0, 200)), { edge: true });
async function askCloudflare(env, date, fetcher) {
  const zone = /^[0-9a-f]{32}$/i.test(env.CF_ZONE_ID || "") ? env.CF_ZONE_ID : "";
  let res, body;
  try {
    res = await fetcher(ENDPOINT, { method: "POST", headers: { authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ query: queryFor(date, zone) }) });
    body = await res.json().catch(() => null);
  } catch {
    throw fail("Cloudflare could not be reached.");
  }
  if (body?.errors?.length) throw fail(body.errors[0]?.message || "Cloudflare refused the question.");
  if (!res.ok) throw fail(`Cloudflare answered ${res.status}.`);
  const zones = body?.data?.viewer?.zones ?? [];
  if (!zones.length) throw fail("The token cannot read any zone.");
  if (zones.length > 1) throw fail("The token can read more than one zone. Limit it to this site, or set CF_ZONE_ID.");
  return zones[0].rows ?? [];
}

// The local stand-in: the same shape Cloudflare answers with, made up from the date so a day always looks the same.
function stubRows(date) {
  const n = Number(date.slice(-2)), ua = { chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" };
  const row = (count, userAgent, clientRequestPath, edgeResponseStatus = 200) => ({ count, dimensions: { userAgent, clientRequestPath, edgeResponseStatus } });
  return [
    row(20 + (n % 7), ua.chrome, "/"), row(6 + (n % 4), ua.chrome, "/work/"), row(1 + (n % 3), ua.chrome, "/resume/derek-belfield-ai-governance.pdf"),
    row(4 + (n % 5), "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)", "/"),
    row(2, "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot", "/work/"),
    row(n % 3, "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", "/llms.txt"),
    row(3, "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "/"),
    row(n % 2, "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)", "/consulting/"),
    row(1, "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)", "/robots.txt"),
    row(9, ua.chrome, "/_next/static/chunks/main.js"), row(2, ua.chrome, "/work", 307),
  ];
}

// ── The pull ──
const dayStart = (date) => Date.parse(date + "T00:00:00Z");
const isFinal = (date, pulledAt) => pulledAt * 1000 >= dayStart(date) + 86400_000 + SETTLE_MS;

/** Which days still want pulling, in the order to do it: today and any day not yet settled, newest first, then the days never pulled, oldest first. */
async function due(db, now, force) {
  const days = [];
  for (let i = 0; i < WINDOW_DAYS; i++) days.push(day(new Date(now - i * 86400_000)));
  const pulled = new Map(((await db.prepare("SELECT day, count FROM site_edge WHERE kind = 'state' AND key = 'pulled' AND day >= ?").bind(days.at(-1)).all()).results ?? []).map((r) => [r.day, r.count]));
  const open = days.filter((d) => pulled.has(d) && !isFinal(d, pulled.get(d)) && (force || now - pulled.get(d) * 1000 > FRESH_MS));
  const never = days.filter((d) => !pulled.has(d)).reverse();
  const today = never.indexOf(days[0]);
  if (today >= 0) open.unshift(never.splice(today, 1)[0]); // today first, even on the first pull
  return [...open, ...never];
}

/**
 * Pull up to `most` days from Cloudflare and store each by replacing it. Returns { config, pulled: [days], pending,
 * error }: `pending` is how many days are still to do, so the caller can ask again. Never throws.
 */
export async function pullEdge(env, { now = Date.now(), fetcher = fetch, most = 6, force = false } = {}) {
  const config = edgeConfig(env), db = env.ANALYTICS_DB;
  if (config === "not_configured") return { config, pulled: [], pending: 0, error: null };
  const pulled = [];
  let error = null, list = [];
  try {
    await edgeSchema(db);
    list = await due(db, now, force);
    for (const date of list.slice(0, most)) {
      const rows = config === "stub" ? stubRows(date) : await askCloudflare(env, date, fetcher);
      const kept = [...digest(rows), ["state", "pulled", Math.floor(now / 1000)], ...(rows.length >= ROW_LIMIT ? [["state", "truncated", 1]] : [])];
      await db.batch([
        db.prepare("DELETE FROM site_edge WHERE day = ?").bind(date),
        db.prepare("INSERT INTO site_edge (day, kind, key, count) SELECT ?1, json_extract(j.value, '$[0]'), json_extract(j.value, '$[1]'), json_extract(j.value, '$[2]') FROM json_each(?2) AS j").bind(date, JSON.stringify(kept)),
      ]);
      pulled.push(date);
    }
  } catch (e) {
    error = e?.edge ? e.message : "The pull failed.";
    if (!e?.edge) console.error("edge", e?.name || "error");
  }
  try {
    const note = [db.prepare("DELETE FROM site_edge WHERE day = '-'"), db.prepare("INSERT INTO site_edge (day, kind, key, count) VALUES ('-', 'state', 'tried', ?)").bind(Math.floor(now / 1000))];
    if (error) note.push(db.prepare("INSERT INTO site_edge (day, kind, key, count) VALUES ('-', 'error', ?, 1)").bind(error));
    await db.batch(note);
  } catch {}
  return { config, pulled, pending: Math.max(0, list.length - pulled.length), error };
}

/** Daily: pull what is due, and let the summary go when it is as old as a session may be. */
export async function edgeScheduled(env, now = Date.now()) {
  if (typeof env?.ANALYTICS_DB?.prepare !== "function") return;
  await edgeSchema(env.ANALYTICS_DB);
  await pullEdge(env, { now });
  await env.ANALYTICS_DB.prepare("DELETE FROM site_edge WHERE day != '-' AND day < ?").bind(day(new Date(now - KEEP_DAYS * 86400_000))).run();
}

// ── What the Health screen reads ──
const all = async (statement) => (await statement.all()).results ?? [];

export async function edgeReport(env, days, now = Date.now()) {
  const db = env.ANALYTICS_DB;
  await edgeSchema(db);
  const since = day(new Date(now - (days - 1) * 86400_000));
  const split = (key) => key.split(TAB);

  const agents = (await all(db.prepare("SELECT key, SUM(count) AS count, MAX(day) AS last FROM site_edge WHERE kind = 'agent' AND day >= ? GROUP BY key ORDER BY count DESC, key LIMIT 200").bind(since)))
    .map((r) => ({ cls: split(r.key)[0], name: split(r.key)[1], count: r.count, last: r.last }));
  const hits = (await all(db.prepare("SELECT key, SUM(count) AS count, MAX(day) AS last FROM site_edge WHERE kind = 'hit' AND day >= ? GROUP BY key ORDER BY count DESC, key LIMIT 400").bind(since)))
    .map((r) => ({ cls: split(r.key)[0], name: split(r.key)[1], path: split(r.key)[2], count: r.count, last: r.last }));
  // Per class and day, for the small lines beside each figure.
  const series = await all(db.prepare("SELECT day, substr(key, 1, instr(key, char(9)) - 1) AS cls, SUM(count) AS count FROM site_edge WHERE kind = 'agent' AND day >= ? GROUP BY day, cls ORDER BY day").bind(since));
  // Link previews one by one, newest first: each is someone pasting a link somewhere.
  const previews = (await all(db.prepare("SELECT day, key, count FROM site_edge WHERE kind = 'hit' AND key LIKE 'preview' || char(9) || '%' AND day >= ? ORDER BY day DESC, count DESC, key LIMIT 60").bind(since)))
    .map((r) => ({ day: r.day, name: split(r.key)[1], path: split(r.key)[2], count: r.count }));

  // Downloads: what Cloudflare served to browsers, against the clicks the site recorded on its own pages.
  const served = await all(db.prepare("SELECT key, SUM(count) AS count FROM site_edge WHERE kind = 'file' AND day >= ? GROUP BY key ORDER BY count DESC LIMIT 30").bind(since));
  const clicked = new Map((await all(db.prepare("SELECT key, SUM(count) AS count FROM site_daily WHERE kind = 'click' AND key LIKE 'file %' AND day >= ? GROUP BY key").bind(since)).catch(() => [])).map((r) => [r.key.slice(5), r.count]));
  const byOthers = new Map();
  for (const h of hits) if (FILE.test(h.path)) byOthers.set(h.path, (byOthers.get(h.path) ?? 0) + h.count);
  const names = new Set([...served.map((f) => f.key), ...byOthers.keys()]);
  const files = [...names].map((path) => ({ path, opened: served.find((f) => f.key === path)?.count ?? 0, clicks: clicked.get(path.split("/").pop().toLowerCase()) ?? 0, software: byOthers.get(path) ?? 0 }))
    .sort((a, b) => b.opened + b.software - (a.opened + a.software));

  // Browsers: Cloudflare's page loads set against the site's own, over the days both sides have. Never added together.
  const first = (await db.prepare("SELECT MIN(day) AS day FROM site_daily WHERE kind = 'load'").first().catch(() => null))?.day ?? null;
  let check = null;
  if (first) {
    const from = first > since ? first : since;
    const both = "day >= ?1 AND day IN (SELECT day FROM site_edge WHERE kind = 'state' AND key = 'pulled')";
    const edge = (await db.prepare(`SELECT COALESCE(SUM(count), 0) AS n FROM site_edge WHERE kind = 'total' AND key = 'browser pages' AND ${both}`).bind(from).first()).n;
    const own = Object.fromEntries((await all(db.prepare(`SELECT key, SUM(count) AS n FROM site_daily WHERE kind = 'load' AND ${both} GROUP BY key`).bind(from))).map((r) => [r.key, r.n]));
    const counted = own.counted ?? 0, mine = own.own ?? 0, auto = own.auto ?? 0;
    check = { from, edge, counted, own: mine, auto, missed: Math.max(0, edge - counted - mine - auto) };
  }

  // Browsers driven by a program, which the beacon counted apart (analytics.mjs): page views in the period.
  const automated = (await db.prepare("SELECT COALESCE(SUM(count), 0) AS n FROM site_daily WHERE kind = 'auto' AND key = 'views' AND day >= ?").bind(since).first().catch(() => null))?.n ?? 0;

  const state = Object.fromEntries((await all(db.prepare("SELECT kind, key, count FROM site_edge WHERE day = '-'"))).map((r) => (r.kind === "error" ? ["error", r.key] : [r.key, r.count])));
  const newest = (await db.prepare("SELECT MAX(count) AS at FROM site_edge WHERE kind = 'state' AND key = 'pulled'").first())?.at ?? null;
  const truncated = (await db.prepare("SELECT COUNT(*) AS n FROM site_edge WHERE kind = 'state' AND key = 'truncated' AND day >= ?").bind(since).first()).n;
  const config = edgeConfig(env);
  const pending = config === "not_configured" ? 0 : (await due(db, now, false)).length;
  return {
    config, days, since, pending, truncated, error: state.error ?? null,
    pulledAt: newest ? new Date(newest * 1000).toISOString() : null,
    classes: Object.entries(CLASSES).map(([key, label]) => ({ key, label, count: agents.filter((a) => a.cls === key).reduce((n, a) => n + a.count, 0) })),
    agents, hits: hits.slice(0, 200), series, previews, files, check, automated,
  };
}
