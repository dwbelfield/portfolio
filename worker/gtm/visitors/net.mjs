// visitors: pure helpers with no I/O. IP parsing and prefix truncation, business-vs-ISP classification of a host-supplied
// ASN / organisation, bot detection, URL cleaning and page-intent scoring. Everything here is a heuristic over strings the
// outside world controls (a header, a user agent, a URL): inputs are length-capped and control characters are stripped,
// and they are only ever compared or matched, never executed, interpolated into queries or sent to a model.

const CONTROL = /[\u0000-\u001f\u007f]/g;
export const clean = (value, max = 200) => String(value ?? '').replace(CONTROL, ' ').trim().slice(0, max);

// ---- IP addresses (the raw address lives only in memory while a visit is processed) -------------------------------------

// → {version: 4|6, bytes: number[]} or null. IPv4-mapped IPv6 addresses are returned as IPv4.
export function parseIp(raw) {
  let s = String(raw ?? '').trim().toLowerCase();
  if (!s || s.length > 64) return null;
  if (s.startsWith('[') && s.includes(']')) s = s.slice(1, s.indexOf(']'));
  s = s.split('%')[0];
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) {
    const bytes = s.split('.').map(Number);
    return bytes.some(n => n > 255) ? null : {version: 4, bytes};
  }
  if (!s.includes(':') || !/^[0-9a-f:.]+$/.test(s)) return null;
  if (s.includes('.')) {
    const i = s.lastIndexOf(':'), v4 = parseIp(s.slice(i + 1));
    if (!v4 || v4.version !== 4) return null;
    const [a, b, c, d] = v4.bytes;
    s = s.slice(0, i + 1) + ((a << 8) | b).toString(16) + ':' + ((c << 8) | d).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const part = text => (text === '' ? [] : text.split(':'));
  const head = part(halves[0]), rest = halves.length === 2 ? part(halves[1]) : [];
  if (halves.length === 1 && head.length !== 8) return null;
  if (halves.length === 2 && head.length + rest.length > 7) return null;
  const groups = [...head, ...Array(halves.length === 2 ? 8 - head.length - rest.length : 0).fill('0'), ...rest];
  if (groups.length !== 8 || groups.some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const bytes = groups.flatMap(g => { const n = parseInt(g, 16); return [n >> 8, n & 255]; });
  if (bytes.slice(0, 10).every(x => x === 0) && bytes[10] === 255 && bytes[11] === 255) return {version: 4, bytes: bytes.slice(12)};
  return {version: 6, bytes};
}

// Private, loopback, link-local, CGNAT, multicast and reserved addresses name no company: never looked up. (The
// documentation ranges 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 and 2001:db8::/32 are treated as public so
// examples and tests can use them.)
export function isPublicIp(ip) {
  const b = ip.bytes;
  if (ip.version === 4) {
    const [a, c] = b;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && c >= 64 && c <= 127) return false;
    if (a === 169 && c === 254) return false;
    if (a === 172 && c >= 16 && c <= 31) return false;
    if (a === 192 && c === 168) return false;
    return true;
  }
  if (b.every(x => x === 0) || (b.slice(0, 15).every(x => x === 0) && b[15] === 1)) return false;
  if ((b[0] & 0xfe) === 0xfc || b[0] === 0xff || (b[0] === 0xfe && (b[1] & 0xc0) === 0x80)) return false;
  return true;
}

// A canonical text form, so the same address always hashes the same.
export const canonicalIp = ip => (ip.version === 4 ? ip.bytes.join('.')
  : Array.from({length: 8}, (_, i) => ((ip.bytes[i * 2] << 8) | ip.bytes[i * 2 + 1]).toString(16)).join(':'));

// The network prefix kept for the resolution cache: the address with its host bits zeroed (a /24 for IPv4, a /48 for IPv6 by default).
export function prefixOf(ip, {v4Bits = 24, v6Bits = 48} = {}) {
  const bits = ip.version === 4 ? v4Bits : v6Bits, bytes = ip.bytes.map((byte, i) => {
    const keep = Math.max(0, Math.min(8, bits - i * 8));
    return keep === 8 ? byte : byte & ((0xff << (8 - keep)) & 0xff);
  });
  return (ip.version === 4 ? 'v4:' + bytes.join('.') : 'v6:' + canonicalIp({version: 6, bytes})) + '/' + bits;
}

// ---- network classification -----------------------------------------------------------------------------------------------

export const NETWORK_CLASSES = ['isp', 'hosting', 'mobile', 'vpn', 'education'];
const tokens = text => String(text ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? [];

// A keyword is one or more words that must appear as consecutive words of the organisation name; a trailing `*` makes the
// last word a prefix ('telecom*' matches 'telecommunications'). Words are letters and digits ('at&t' is the words at, t).
export function keywordMatches(orgTokens, keyword) {
  const prefix = String(keyword).trim().endsWith('*'), words = tokens(keyword);
  if (!words.length) return false;
  for (let i = 0; i + words.length <= orgTokens.length; i++) {
    let ok = true;
    for (let j = 0; j < words.length && ok; j++) ok = j === words.length - 1 && prefix ? orgTokens[i + j].startsWith(words[j]) : orgTokens[i + j] === words[j];
    if (ok) return true;
  }
  return false;
}

export function normaliseAsn(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(String(value).replace(/^as/i, ''));
  return Number.isInteger(n) && n > 0 && n < 4294967296 ? n : null;
}

// → {class: 'business' | 'isp' | 'hosting' | 'mobile' | 'vpn' | 'education' | 'unknown', via: 'allow_asn' | 'allow_keyword' |
// 'deny_asn' | 'deny_keyword' | 'default' | 'none', matched}. Allow lists win over deny lists; classes are checked in the
// order of config network.order. 'unknown' = the host gave neither an ASN nor an organisation. Never a guess about a person.
export function classifyNetwork({asn, asOrganization}, network) {
  const number = normaliseAsn(asn), org = clean(asOrganization, 200), words = tokens(org);
  if (number === null && !words.length) return {class: 'unknown', via: 'none', matched: null};
  if (number !== null && network.allowAsns.includes(number)) return {class: 'business', via: 'allow_asn', matched: number};
  const allowed = network.allowKeywords.find(k => keywordMatches(words, k));
  if (allowed) return {class: 'business', via: 'allow_keyword', matched: allowed};
  for (const cls of network.order) {
    if (number !== null && (network.denyAsns[cls] ?? []).includes(number)) return {class: cls, via: 'deny_asn', matched: number};
    const hit = (network.denyKeywords[cls] ?? []).find(k => keywordMatches(words, k));
    if (hit) return {class: cls, via: 'deny_keyword', matched: hit};
  }
  return {class: 'business', via: 'default', matched: null};
}

// An ASN registry name made presentable for name matching ('ACME-CORP-AS' → 'ACME CORP AS' → 'ACME CORP').
export const organisationName = text => clean(text, 200).replace(/[-_]+/g, ' ').replace(/\b(?:as|asn|net|autonomous system)\s*$/i, '').replace(/\s+/g, ' ').trim();

// ---- bots ---------------------------------------------------------------------------------------------------------------

// → the pattern that matched, or null. Patterns are lowercase substrings of the user agent.
export function botMatch(userAgent, bots) {
  const ua = clean(userAgent, 400).toLowerCase();
  if (!ua) return bots.dropMissingUserAgent ? '(no user agent)' : null;
  if (bots.allowUserAgentPatterns.some(p => ua.includes(p))) return null;
  return bots.userAgentPatterns.find(p => ua.includes(p)) ?? null;
}

// ---- URLs and intent ------------------------------------------------------------------------------------------------------

// → {path, host, query: {name: value}, href} or null. Accepts an absolute http(s) URL or a path. `href` is the path plus
// the kept query parameters only (config url.keepQueryParams); the fragment and every other parameter are dropped.
export function cleanUrl(raw, urlConfig, {keepAll = false} = {}) {
  const text = clean(raw, 2000);
  if (!text) return null;
  let url;
  try { url = new URL(text, 'https://path.invalid'); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  let path = url.pathname.toLowerCase().replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  path = path.slice(0, urlConfig.maxPathLength);
  const query = {};
  for (const [name, value] of url.searchParams) if (keepAll || urlConfig.keepQueryParams.includes(name.toLowerCase())) query[name] = clean(value, 600);
  const kept = Object.entries(query).filter(([name]) => urlConfig.keepQueryParams.includes(name.toLowerCase()));
  const href = path + (kept.length ? '?' + kept.map(([k, val]) => encodeURIComponent(k) + '=' + encodeURIComponent(val.slice(0, 100))).join('&') : '');
  return {path, host: url.host === 'path.invalid' ? null : url.host, query, href};
}

// The referrer as configured: 'host' (default), 'path' (host and path) or 'none'. Self-referrals are not filtered.
export function cleanReferrer(raw, mode) {
  if (mode === 'none') return null;
  const text = clean(raw, 2000);
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return mode === 'path' ? (url.host + url.pathname).slice(0, 300) : url.host.slice(0, 200);
  } catch { return null; }
}

// → {excluded, weight, kind, high}. Excluded pages (careers, legal) are not recorded at all; otherwise the weight of the
// heaviest matching rule (substring of the path, lowercase), or intent.defaultWeight. `high`: weight ≥ highIntentMinWeight.
export function scorePath(path, intent) {
  const p = String(path).toLowerCase();
  if (intent.excluded.some(x => p.includes(String(x).toLowerCase()))) return {excluded: true, weight: 0, kind: null, high: false};
  let weight = intent.defaultWeight, kind = null;
  for (const rule of intent.pages) if (p.includes(String(rule.match).toLowerCase()) && rule.weight > weight) { weight = rule.weight; kind = rule.kind ?? rule.match; }
  return {excluded: false, weight, kind, high: weight >= intent.highIntentMinWeight && weight > 0};
}

// ---- time of day ----------------------------------------------------------------------------------------------------------

const minutesOf = hhmm => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
// Is `nowIso` inside quiet hours (local = UTC + utcOffsetMinutes; start may be later than end to span midnight)?
export function isQuiet(quiet, nowIso) {
  if (!quiet.enabled) return false;
  const local = new Date(Date.parse(nowIso) + quiet.utcOffsetMinutes * 60000);
  const day = local.getUTCDay(), minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  if (quiet.weekends && (day === 0 || day === 6)) return true;
  const start = minutesOf(quiet.start), end = minutesOf(quiet.end);
  if (start === end) return false;
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}
