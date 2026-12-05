/**
 * Who a visit most likely came from, read from free and public sources only. Used by analytics.mjs.
 *
 * - The browser: device type, browser and system from the user agent (coarse, for counts).
 * - The source: which channel a referrer or campaign tag belongs to (search, social, AI assistant, hiring tool…).
 * - The network: the regional internet registry's record for the address block (RDAP), which names the organisation a
 *   block is assigned to, including a business customer of an ISP; and the address's reverse DNS name, which often
 *   carries a company's domain. Neither names a person: registrants marked private or individual are dropped, and a
 *   reverse DNS name is reduced to its registrable domain (the full name can contain the address itself).
 *
 * Nothing here stores anything. The raw address exists only inside these calls and in the two lookups they make.
 */
import { classifyNetwork, organisationName, parseIp } from "./gtm/visitors/net.mjs";
import { DEFAULTS } from "./gtm/visitors/config.mjs";

const NETWORK = DEFAULTS.network;
const words = (text) => String(text ?? "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
const clip = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

// ── The browser ──
export function browserOf(ua) {
  const s = String(ua || "");
  const app = /LinkedInApp/i.test(s) ? "LinkedIn app" : /FBAN|FBAV|FB_IAB/.test(s) ? "Facebook app" : /Instagram/.test(s) ? "Instagram app" : /Slack/.test(s) ? "Slack" : /Teams\//.test(s) ? "Teams" : null;
  const browser =
    app ?? (/Edg(e|A|iOS)?\//.test(s) ? "Edge" : /OPR\/|Opera/.test(s) ? "Opera" : /SamsungBrowser/.test(s) ? "Samsung Internet" : /Firefox\/|FxiOS/.test(s) ? "Firefox"
      : /Chrome\/|CriOS/.test(s) ? "Chrome" : /Safari\//.test(s) ? "Safari" : "Other");
  const os = /Windows NT/.test(s) ? "Windows" : /iPhone|iPad|iPod/.test(s) ? "iOS" : /Android/.test(s) ? "Android" : /CrOS/.test(s) ? "ChromeOS" : /Mac OS X|Macintosh/.test(s) ? "macOS" : /Linux/.test(s) ? "Linux" : "Other";
  const device = /iPad|Tablet|PlayBook|Silk/.test(s) || (/Android/.test(s) && !/Mobile/.test(s)) ? "Tablet" : /Mobi|iPhone|iPod|Android/.test(s) ? "Phone" : "Desktop";
  return { device, browser, os, app };
}

// ── The source ──
const hostIn = (host, list) => list.some((d) => host === d || host.endsWith("." + d));
const AI = ["chatgpt.com", "openai.com", "perplexity.ai", "claude.ai", "anthropic.com", "gemini.google.com", "copilot.microsoft.com", "you.com", "phind.com", "poe.com", "meta.ai", "grok.com", "x.ai",
  "deepseek.com", "mistral.ai", "notebooklm.google.com"];
const SEARCH = ["google.com", "bing.com", "duckduckgo.com", "yahoo.com", "ecosia.org", "search.brave.com", "startpage.com", "yandex.com", "yandex.ru", "baidu.com", "qwant.com", "kagi.com"];
const SOCIAL = ["linkedin.com", "lnkd.in", "x.com", "t.co", "twitter.com", "facebook.com", "fb.com", "instagram.com", "threads.net", "threads.com", "reddit.com", "youtube.com", "youtu.be", "bsky.app",
  "news.ycombinator.com", "tiktok.com", "pinterest.com", "discord.com", "slack.com"];
const MAIL = ["mail.google.com", "outlook.live.com", "outlook.office.com", "outlook.office365.com", "mail.yahoo.com", "mail.proton.me", "superhuman.com"];
// Applicant tracking and recruiting tools: a visit from one of these is almost always someone reviewing an application.
const HIRING = ["greenhouse.io", "lever.co", "ashbyhq.com", "myworkday.com", "myworkdayjobs.com", "workday.com", "icims.com", "smartrecruiters.com", "jobvite.com", "bamboohr.com", "workable.com",
  "recruitee.com", "teamtailor.com", "gem.com", "applytojob.com", "breezy.hr", "rippling.com", "jazz.co", "taleo.net", "successfactors.com", "paylocity.com", "ukg.com", "indeed.com", "glassdoor.com",
  "ziprecruiter.com", "wellfound.com", "dice.com", "builtin.com", "hiring.cafe"];

/** → "Direct" | "Search" | "Social" | "AI assistant" | "Email" | "Hiring tool" | "Campaign" | "Referral" */
export function channelOf({ referrer, source, medium, app }) {
  const m = String(medium || "").toLowerCase(), s = String(source || "").toLowerCase().replace(/^www\./, "");
  if (m === "email" || m === "newsletter") return "Email";
  for (const host of [s.includes(".") ? s : s ? s + ".com" : "", String(referrer || "").toLowerCase()]) {
    if (!host) continue;
    if (hostIn(host, AI)) return "AI assistant";
    if (hostIn(host, HIRING)) return "Hiring tool";
    if (hostIn(host, MAIL)) return "Email";
    if (hostIn(host, SOCIAL)) return "Social";
    if (hostIn(host, SEARCH) || /^(www\.)?google\.[a-z.]{2,6}$/.test(host)) return "Search";
  }
  if (app === "LinkedIn app" || app === "Facebook app" || app === "Instagram app") return "Social";
  if (s) return "Campaign";
  return referrer ? "Referral" : "Direct";
}

// ── The network ──
export const ipHex = (ip) => ip.bytes.map((b) => b.toString(16).padStart(2, "0")).join("");

/** The range a lookup is remembered for: the registry's own block when it is a /24 or smaller (IPv6: /48), else the address's /24 (/48). */
export function cacheRange(ip, found) {
  const keep = ip.version === 4 ? 3 : 6, total = ip.bytes.length;
  const edge = (fill) => ipHex({ bytes: ip.bytes.map((b, i) => (i < keep ? b : fill)) });
  const lo = edge(0), hi = edge(255);
  if (found?.lo && found?.hi && found.lo.length === total * 2 && found.lo >= lo && found.hi <= hi) return [found.lo, found.hi];
  return [lo, hi];
}

const PRIVATE_NAME = /^(private|redacted|customer|residential|individual|unknown|n\/a|none)\b|privacy|private (customer|residence|address)|data protected/i;

/** A registry (RDAP) answer reduced to what is used: the block, its kind, and the organisation it is registered to. */
export function parseRdap(doc) {
  if (!doc || typeof doc !== "object") return null;
  const start = doc.startAddress ? parseIp(String(doc.startAddress).split("/")[0]) : null, end = doc.endAddress ? parseIp(String(doc.endAddress).split("/")[0]) : null;
  const cidr = doc.cidr0_cidrs?.[0];
  const out = {
    name: clip(doc.name, 80) || null,
    type: clip(doc.type, 40).toUpperCase() || null,
    range: cidr ? `${cidr.v4prefix ?? cidr.v6prefix}/${cidr.length}` : null,
    lo: start ? ipHex(start) : null,
    hi: end ? ipHex(end) : null,
    org: null,
    place: null,
  };
  // Only an organisation that is the block's registrant. Contacts (abuse, technical, administrative) are people and are never read.
  const registrant = (doc.entities ?? []).find((e) => (e.roles ?? []).includes("registrant") && Array.isArray(e.vcardArray?.[1]));
  if (registrant) {
    const card = registrant.vcardArray[1];
    const prop = (name) => card.find((p) => p[0] === name);
    const kind = String(prop("kind")?.[3] ?? "").toLowerCase(), fn = clip(prop("fn")?.[3], 120);
    if (fn && kind !== "individual" && !PRIVATE_NAME.test(fn)) {
      out.org = fn;
      // Town and state of the registered organisation, never the street.
      const lines = String(prop("adr")?.[1]?.label ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
      const country = lines[lines.length - 1] ?? "";
      if (lines.length >= 4 && /^(united states|canada)$/i.test(country)) out.place = clip(`${lines[lines.length - 4]}, ${lines[lines.length - 3]}`, 80);
      else if (country) out.place = clip(country, 80);
    }
  }
  return out;
}

export async function registryLookup(address, fetcher = fetch) {
  // ARIN answers for North America and redirects to the right registry for everywhere else.
  const res = await fetcher(`https://rdap.arin.net/registry/ip/${address}`, { headers: { accept: "application/rdap+json" }, redirect: "follow", signal: AbortSignal.timeout(3000) });
  if (!res.ok) return null;
  return parseRdap(await res.json());
}

// Access providers and clouds whose reverse DNS names say nothing about who is browsing.
const PROVIDER_DOMAINS = new Set(["comcast.net", "comcastbusiness.net", "rr.com", "spectrum.com", "charter.com", "charter.net", "att.net", "sbcglobal.net", "bellsouth.net", "verizon.net", "myvzw.com",
  "vzwentp.net", "cox.net", "coxfiber.net", "frontiernet.net", "frontier.com", "centurylink.net", "centurylink.com", "qwest.net", "lumen.com", "level3.net", "windstream.net", "suddenlink.net",
  "optonline.net", "optimum.net", "mediacomcc.com", "cableone.net", "sparklight.net", "wowway.com", "rcn.com", "grandecom.net", "astound.net", "tds.net", "earthlink.net", "googlefiber.net",
  "1e100.net", "googleusercontent.com", "google.com", "amazonaws.com", "cloudfront.net", "azure.com", "cloudapp.net", "digitalocean.com", "linode.com", "linodeusercontent.com",
  "akamaitechnologies.com", "akamai.net", "vultr.com", "vultrusercontent.com", "ovh.net", "hetzner.com", "your-server.de", "secureserver.net", "t-mobile.com", "tmodns.net", "spcsdns.net",
  "mycingular.net", "starlinkisp.net", "starlink.com", "hughes.net", "viasat.com", "shawcable.net", "rogers.com", "telus.net", "bell.ca", "videotron.ca", "zayo.com", "cogentco.com", "he.net",
  "gtt.net", "as13335.net", "cloudflare.com", "fastly.net", "ntt.net", "telia.net", "twtelecom.net", "crowncastle.com", "fiberlightllc.com", "logix.com", "unitedprivatenetworks.com"]);
const SECOND_LEVEL = new Set(["co", "com", "net", "org", "ac", "gov", "edu", "ne", "or", "go"]);

/** A reverse DNS name → {domain, line: "business" | "residential" | null, generic}. `generic`: the provider's own numbered name. */
export function hostHint(hostname, asOrganization = "") {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  const labels = host.split(".").filter(Boolean);
  if (labels.length < 2 || !/^[a-z0-9.-]+$/.test(host)) return null;
  const tld = labels[labels.length - 1], take = tld.length === 2 && SECOND_LEVEL.has(labels[labels.length - 2]) && labels.length >= 3 ? 3 : 2;
  const domain = labels.slice(-take).join("."), sld = labels[labels.length - take];
  const left = labels.slice(0, -take).join(".");
  const numbered = /\d{1,3}[-.x]\d{1,3}[-.x]\d{1,3}/.test(left) || /[0-9a-f]{8,}/.test(left.replace(/[-.]/g, ""));
  const provider = PROVIDER_DOMAINS.has(domain) || words(asOrganization).includes(sld) || classifyNetwork({ asOrganization: sld }, NETWORK).class !== "business";
  const line = /\b(business|biz|static|corp|commercial|enterprise|leased|fixed|sdwan)\b|comcastbusiness/.test(host.replace(/[-.]/g, " ")) ? "business"
    : /\b(dyn|dynamic|dhcp|pool|res|residential|hsd\d*|dsl|cable|ppp|mobile|wireless|home|fios|broadband|lightspeed|cpe)\b/.test(host.replace(/[-.]/g, " ")) ? "residential" : null;
  return { domain: provider || numbered ? null : domain.slice(0, 80), line, generic: provider || numbered };
}

export async function reverseDns(ip, asOrganization, fetcher = fetch) {
  const name = ip.version === 4 ? [...ip.bytes].reverse().join(".") + ".in-addr.arpa" : ipHex(ip).split("").reverse().join(".") + ".ip6.arpa";
  const res = await fetcher(`https://cloudflare-dns.com/dns-query?name=${name}&type=PTR`, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(2000) });
  if (!res.ok) return null;
  const answer = ((await res.json()).Answer ?? []).find((a) => a.type === 12 && typeof a.data === "string");
  return answer ? hostHint(answer.data, asOrganization) : null;
}

const key = (name) => words(organisationName(name)).filter((w) => !["inc", "llc", "ltd", "corp", "corporation", "co", "company", "the", "lp", "plc", "gmbh"].includes(w)).join(" ");
const classOf = (asn, asOrganization) => classifyNetwork({ asn, asOrganization }, NETWORK).class;
// Does a reverse DNS domain plausibly belong to this organisation? (acme.com ↔ "Acme Corp", ti.com ↔ "Texas Instruments")
function related(domain, organisation) {
  const sld = String(domain || "").split(".")[0], names = key(organisation).split(" ").filter(Boolean);
  if (!sld || !names.length) return false;
  return names.some((w) => w.length >= 3 && (sld.startsWith(w) || w.startsWith(sld))) || sld === names.map((w) => w[0]).join("") || sld === names.join("");
}

/**
 * The best company name the free sources support, or none. Never a person, and never a guess for traffic that cannot
 * be an office: cloud hosts, VPNs and phone carriers stay unnamed whatever their records say.
 *   registry: the address block is registered to this organisation, not to the provider carrying it (strongest: it names an ISP's business customer)
 *   network:  the network itself belongs to a company or school
 *   rdns:     the address's reverse DNS name is under this company's domain (probable)
 */
export function nameCompany({ asn, asOrganization, registry, rdns }) {
  const netClass = classOf(asn, asOrganization);
  const none = { company: null, domain: null, source: null, kind: null, netClass };
  if (netClass === "hosting" || netClass === "vpn" || netClass === "mobile") return none;
  const domain = rdns?.domain ?? null;
  // A block reallocated to another provider names that provider, not who is browsing; any other record under a different name is the holder.
  const endUser = registry?.org && !/REALLOCAT/.test(registry.type ?? "") && key(registry.org) && key(registry.org) !== key(asOrganization);
  if (endUser) {
    const cls = classOf(null, registry.org);
    if (cls === "business" || cls === "education") return { company: registry.org, domain, source: "registry", kind: cls, netClass };
  }
  if ((netClass === "business" || netClass === "education") && organisationName(asOrganization)) {
    return { company: organisationName(asOrganization), domain: related(domain, asOrganization) ? domain : null, source: "network", kind: netClass, netClass };
  }
  if (domain && (netClass === "isp" || netClass === "unknown")) return { company: domain, domain, source: "rdns", kind: "business", netClass };
  return none;
}
