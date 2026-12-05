// visitors: configuration defaults and validation. Every threshold, window, list and limit lives here; nothing is a
// buried constant. The word lists and ASN numbers are STARTING HEURISTICS an operator is expected to edit, not a
// maintained database: ISP, hosting and VPN naming changes, and a keyword can hit a real business.
import {badInput, v} from '../index.mjs';

const EU_EEA_UK_CH = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'IS', 'LI', 'NO', 'GB', 'CH'];

export const RULE_TYPES = ['owned_account', 'high_intent_page', 'target_account', 'icp_tier', 'open_opportunity', 'first_visit', 'visit_surge'];

export const DEFAULTS = {
  enabled: true,
  // Consent gate, applied before anything is hashed, looked up or stored. mode: 'none' (no consent required anywhere:
  // the operator relies on another legal basis), 'regions' (explicit consent required in requiredCountries), 'all'
  // (everywhere). unknownCountry: what to do with a visit whose country is unknown while mode is 'regions': 'require'
  // consent (fail closed, default) or 'allow'.
  consent: {mode: 'regions', requiredCountries: EU_EEA_UK_CH, unknownCountry: 'require', legalBasisConsented: 'consent', legalBasisOther: 'legitimate_interest'},
  bots: {
    userAgentPatterns: ['bot', 'crawl', 'spider', 'slurp', 'headless', 'phantomjs', 'curl/', 'wget/', 'python-requests', 'python-urllib', 'go-http-client', 'java/', 'okhttp',
      'httpclient', 'libwww', 'scrapy', 'monitor', 'uptime', 'pingdom', 'lighthouse', 'facebookexternalhit', 'preview', 'scanner', 'validator'],
    allowUserAgentPatterns: [],
    dropMissingUserAgent: false,
  },
  rateLimit: {enabled: true, perMinute: 60},
  url: {keepQueryParams: ['utm_source', 'utm_medium', 'utm_campaign'], referrer: 'host', maxPathLength: 300},
  network: {
    order: ['vpn', 'hosting', 'mobile', 'isp', 'education'],
    allowAsns: [],
    allowKeywords: [],
    denyAsns: {
      hosting: [16509, 14618, 15169, 396982, 8075, 13335, 14061, 63949, 24940, 16276, 20473, 54113, 20940, 36351],
      isp: [7922, 7018, 701, 20115, 22773, 3320, 2856, 5089, 3215, 12322],
      mobile: [21928, 22394, 6167, 20057],
      vpn: [9009, 60068, 212238],
      education: [],
    },
    denyKeywords: {
      vpn: ['vpn', 'proxy', 'tunnel*', 'anonymi*', 'm247', 'datacamp', 'nordvpn', 'expressvpn', 'mullvad', 'surfshark', 'cyberghost'],
      hosting: ['hosting', 'datacenter', 'data center', 'data centre', 'colocation', 'colo', 'vps', 'servers', 'web services', 'amazon', 'azure', 'google', 'digitalocean', 'linode',
        'akamai', 'cloudflare', 'fastly', 'ovh', 'hetzner', 'rackspace', 'vultr', 'leaseweb', 'contabo', 'scaleway', 'choopa', 'godaddy', 'hostinger', 'namecheap', 'cdn*'],
      mobile: ['mobile', 'wireless', 'cellular', 'lte', 'gsm'],
      isp: ['isp', 'internet', 'broadband', 'cable', 'telecom*', 'telekom*', 'telco', 'fibre', 'fiber', 'dsl', 'comcast', 'verizon', 'at&t', 'charter', 'spectrum', 'cox',
        'centurylink', 'lumen', 'frontier', 'vodafone', 'virgin media', 'rogers', 'telus'],
      education: ['university', 'college', 'school*', 'academy', 'institute of technology', 'education', 'edu', 'campus'],
    },
  },
  prefix: {v4Bits: 24, v6Bits: 48},
  session: {gapMinutes: 30, maxPagesStored: 50},
  // Page weights. `match` is a substring of the lowercase path; the heaviest match wins. `excluded` pages (careers,
  // legal) are dropped before storage: a job seeker is not a buyer, and the page says nothing worth keeping.
  intent: {
    pages: [{match: '/pricing', weight: 5, kind: 'pricing'}, {match: '/demo', weight: 5, kind: 'demo'}, {match: '/contact', weight: 4, kind: 'contact'},
      {match: '/trial', weight: 4, kind: 'trial'}, {match: '/signup', weight: 4, kind: 'signup'}, {match: '/security', weight: 3, kind: 'security'},
      {match: '/integrations', weight: 2, kind: 'integrations'}, {match: '/customers', weight: 2, kind: 'customers'}, {match: '/case-studies', weight: 2, kind: 'customers'},
      {match: '/docs', weight: 2, kind: 'docs'}, {match: '/blog', weight: 0.5, kind: 'blog'}],
    excluded: ['/careers', '/jobs', '/legal', '/privacy', '/terms', '/cookie'],
    defaultWeight: 0,
    highIntentMinWeight: 3,
  },
  // The resolution waterfall (see module.mjs). Confidences are heuristic scores in 0..1, not calibrated probabilities.
  resolution: {minConfidence: 0.6, tokenConfidence: 0.99, orgMatchFactor: 0.9, nameOnlyConfidence: 0.7, cacheDiscount: 0.9, createAccounts: false},
  cache: {ttlDays: 30, negativeTtlDays: 7},
  // The paid lookup (optional `enrichment` module, capability ip_company) runs only when the session shows intent: at
  // least minPages page views OR a summed page weight of at least minIntentScore (null turns an arm off). requireIntent
  // false drops the gate (every unresolved visit costs money: not recommended). Caps bound the day's spend.
  paid: {enabled: true, capability: 'ip_company', requireIntent: true, minPages: 3, minIntentScore: 3, budgetMicros: 50000, maxPerDay: 200, dailyBudgetMicros: 5000000},
  // Person-level identification, off unless enabled: only a token this module issued (HMAC, expiring) in a link we sent.
  clickTokens: {enabled: false, ttlDays: 30, param: 'vt'},
  ipSalt: {rotationDays: 30},
  retention: {visitDays: 30, sessionDays: 180, alertDays: 90, pruneBatch: 500},
  beacon: {allowUnsigned: true, trustedIpHeaders: ['cf-connecting-ip'], signatureToleranceSeconds: 300, maxBodyBytes: 8192},
  scoring: {session: 1, day: 2, pageView: 0.25, highIntentHit: 3, intentScore: 0.5, recentDays: 3, recentBonus: 5},
  alerts: {
    enabled: true,
    mode: 'realtime',            // 'realtime' | 'digest'
    targetTemplate: '{ownerId}', // the notifier target for an account owner
    unownedTarget: null,         // a channel for accounts without an owner; null = no alert for them
    cooldownMinutes: 240,        // per account and rule
    maxPerAccountPerDay: 3,
    maxPerOwnerPerDay: 25,       // beyond it alerts go to the digest instead of being sent at once
    quietHours: {enabled: false, start: '19:00', end: '07:00', utcOffsetMinutes: 0, weekends: false},
    digest: {everyMinutes: 1440, maxItems: 25},
    targetAccounts: {accountIds: [], domains: []},
    rules: [
      {id: 'high_intent_page', type: 'high_intent_page', enabled: true, severity: 'warning', minHits: 1},
      {id: 'open_opportunity', type: 'open_opportunity', enabled: true, severity: 'warning', minPages: 1},
      {id: 'target_account', type: 'target_account', enabled: true, severity: 'warning', minPages: 1},
      {id: 'icp_tier', type: 'icp_tier', enabled: true, severity: 'info', tiers: ['A', 'B'], minPages: 2},
      {id: 'visit_surge', type: 'visit_surge', enabled: true, severity: 'info', windowHours: 24, minSessions: 3, baselineDays: 14, factor: 2},
      {id: 'first_visit', type: 'first_visit', enabled: false, severity: 'info', days: 30, minPages: 1},
      {id: 'owned_account', type: 'owned_account', enabled: false, severity: 'info'},
    ],
  },
};

const isPlain = x => x && typeof x === 'object' && !Array.isArray(x);
// Defaults filled in underneath overrides, key by key (arrays and scalars replace); null removes a key.
export function deepMerge(base, over) {
  if (!isPlain(base) || !isPlain(over)) return over === undefined ? base : over;
  const out = {...base};
  for (const [key, value] of Object.entries(over)) {
    if (value === null) delete out[key];
    else out[key] = isPlain(out[key]) && isPlain(value) ? deepMerge(out[key], value) : value;
  }
  return out;
}

const list = (value, name, each, max = 500) => v.array(value, name, {max, each: (item, n) => each(item, n)});
const strings = (value, name, opts = {max: 100}) => list(value, name, (s, n) => v.string(s, n, opts));
const hhmm = (value, name) => v.string(value, name, {pattern: /^([01]\d|2[0-3]):[0-5]\d$/});

export function validateAlerts(a) {
  v.object(a, 'alerts');
  v.boolean(a.enabled, 'alerts.enabled');
  v.oneOf(a.mode, 'alerts.mode', ['realtime', 'digest']);
  v.string(a.targetTemplate, 'alerts.targetTemplate', {max: 100});
  v.string(a.unownedTarget, 'alerts.unownedTarget', {nullable: true, max: 200});
  v.integer(a.cooldownMinutes, 'alerts.cooldownMinutes', {min: 0, max: 60 * 24 * 90});
  v.integer(a.maxPerAccountPerDay, 'alerts.maxPerAccountPerDay', {min: 0, max: 1000});
  v.integer(a.maxPerOwnerPerDay, 'alerts.maxPerOwnerPerDay', {min: 0, max: 10000});
  v.object(a.quietHours, 'alerts.quietHours');
  v.boolean(a.quietHours.enabled, 'alerts.quietHours.enabled');
  hhmm(a.quietHours.start, 'alerts.quietHours.start');
  hhmm(a.quietHours.end, 'alerts.quietHours.end');
  v.integer(a.quietHours.utcOffsetMinutes, 'alerts.quietHours.utcOffsetMinutes', {min: -840, max: 840});
  v.boolean(a.quietHours.weekends, 'alerts.quietHours.weekends');
  v.object(a.digest, 'alerts.digest');
  v.integer(a.digest.everyMinutes, 'alerts.digest.everyMinutes', {min: 1, max: 60 * 24 * 14});
  v.integer(a.digest.maxItems, 'alerts.digest.maxItems', {min: 1, max: 200});
  v.object(a.targetAccounts, 'alerts.targetAccounts');
  strings(a.targetAccounts.accountIds, 'alerts.targetAccounts.accountIds', {max: 100});
  strings(a.targetAccounts.domains, 'alerts.targetAccounts.domains', {max: 200});
  const ids = new Set();
  list(a.rules, 'alerts.rules', (rule, n) => {
    v.object(rule, n);
    v.slug(rule.id, n + '.id');
    if (ids.has(rule.id)) throw badInput(n + '.id is used twice: ' + rule.id);
    ids.add(rule.id);
    v.oneOf(rule.type, n + '.type', RULE_TYPES);
    v.boolean(rule.enabled, n + '.enabled');
    v.oneOf(rule.severity ?? 'info', n + '.severity', ['info', 'warning', 'critical']);
    v.integer(rule.cooldownMinutes, n + '.cooldownMinutes', {optional: true, min: 0, max: 60 * 24 * 90});
    for (const key of ['minHits', 'minPages', 'days', 'windowHours', 'minSessions', 'baselineDays']) v.integer(rule[key], n + '.' + key, {optional: true, min: 0, max: 100000});
    v.number(rule.factor, n + '.factor', {optional: true, min: 0, max: 1000});
    if (rule.tiers !== undefined) strings(rule.tiers, n + '.tiers', {max: 20});
    return rule;
  }, 50);
  return a;
}

export function validateConfig(input) {
  const c = deepMerge(DEFAULTS, input);
  // A null override means 'off' for these (deepMerge deletes a null key, so put it back explicitly).
  c.paid.minPages ??= null;
  c.paid.minIntentScore ??= null;
  c.alerts.unownedTarget ??= null;
  v.boolean(c.enabled, 'enabled');
  v.oneOf(c.consent.mode, 'consent.mode', ['none', 'regions', 'all']);
  list(c.consent.requiredCountries, 'consent.requiredCountries', (x, n) => v.string(x, n, {pattern: /^[A-Z]{2}$/}), 300);
  v.oneOf(c.consent.unknownCountry, 'consent.unknownCountry', ['require', 'allow']);
  v.string(c.consent.legalBasisConsented, 'consent.legalBasisConsented', {max: 60});
  v.string(c.consent.legalBasisOther, 'consent.legalBasisOther', {max: 60});
  strings(c.bots.userAgentPatterns, 'bots.userAgentPatterns', {min: 1, max: 100});
  strings(c.bots.allowUserAgentPatterns, 'bots.allowUserAgentPatterns', {min: 1, max: 100});
  c.bots.userAgentPatterns = c.bots.userAgentPatterns.map(p => p.toLowerCase());
  c.bots.allowUserAgentPatterns = c.bots.allowUserAgentPatterns.map(p => p.toLowerCase());
  v.boolean(c.bots.dropMissingUserAgent, 'bots.dropMissingUserAgent');
  v.boolean(c.rateLimit.enabled, 'rateLimit.enabled');
  v.integer(c.rateLimit.perMinute, 'rateLimit.perMinute', {min: 1, max: 100000});
  strings(c.url.keepQueryParams, 'url.keepQueryParams', {min: 1, max: 60});
  c.url.keepQueryParams = c.url.keepQueryParams.map(p => p.toLowerCase());
  v.oneOf(c.url.referrer, 'url.referrer', ['host', 'path', 'none']);
  v.integer(c.url.maxPathLength, 'url.maxPathLength', {min: 20, max: 2000});
  v.array(c.network.order, 'network.order', {max: 10, each: (x, n) => v.oneOf(x, n, ['isp', 'hosting', 'mobile', 'vpn', 'education'])});
  list(c.network.allowAsns, 'network.allowAsns', (x, n) => v.integer(x, n, {min: 1, max: 4294967295}), 5000);
  strings(c.network.allowKeywords, 'network.allowKeywords', {min: 1, max: 100});
  v.object(c.network.denyAsns, 'network.denyAsns');
  v.object(c.network.denyKeywords, 'network.denyKeywords');
  for (const cls of ['isp', 'hosting', 'mobile', 'vpn', 'education']) {
    list(c.network.denyAsns[cls] ?? [], 'network.denyAsns.' + cls, (x, n) => v.integer(x, n, {min: 1, max: 4294967295}), 5000);
    strings(c.network.denyKeywords[cls] ?? [], 'network.denyKeywords.' + cls, {min: 1, max: 100});
  }
  v.integer(c.prefix.v4Bits, 'prefix.v4Bits', {min: 8, max: 24});
  v.integer(c.prefix.v6Bits, 'prefix.v6Bits', {min: 16, max: 56});
  v.integer(c.session.gapMinutes, 'session.gapMinutes', {min: 1, max: 24 * 60});
  v.integer(c.session.maxPagesStored, 'session.maxPagesStored', {min: 1, max: 200});
  list(c.intent.pages, 'intent.pages', (p, n) => {
    v.object(p, n);
    v.string(p.match, n + '.match', {min: 1, max: 200});
    v.number(p.weight, n + '.weight', {min: 0, max: 100});
    v.string(p.kind, n + '.kind', {optional: true, max: 40});
    return p;
  }, 200);
  strings(c.intent.excluded, 'intent.excluded', {min: 1, max: 200});
  v.number(c.intent.defaultWeight, 'intent.defaultWeight', {min: 0, max: 100});
  v.number(c.intent.highIntentMinWeight, 'intent.highIntentMinWeight', {min: 0, max: 100});
  for (const key of ['minConfidence', 'tokenConfidence', 'orgMatchFactor', 'nameOnlyConfidence', 'cacheDiscount']) v.number(c.resolution[key], 'resolution.' + key, {min: 0, max: 1});
  v.boolean(c.resolution.createAccounts, 'resolution.createAccounts');
  v.integer(c.cache.ttlDays, 'cache.ttlDays', {min: 0, max: 3650});
  v.integer(c.cache.negativeTtlDays, 'cache.negativeTtlDays', {min: 0, max: 365});
  v.boolean(c.paid.enabled, 'paid.enabled');
  v.string(c.paid.capability, 'paid.capability', {max: 60});
  v.boolean(c.paid.requireIntent, 'paid.requireIntent');
  v.integer(c.paid.minPages, 'paid.minPages', {nullable: true, min: 1, max: 1000});
  v.number(c.paid.minIntentScore, 'paid.minIntentScore', {nullable: true, min: 0, max: 10000});
  v.integer(c.paid.budgetMicros, 'paid.budgetMicros', {min: 0, max: 100000000});
  v.integer(c.paid.maxPerDay, 'paid.maxPerDay', {min: 0, max: 1000000});
  v.integer(c.paid.dailyBudgetMicros, 'paid.dailyBudgetMicros', {min: 0, max: 1000000000});
  v.boolean(c.clickTokens.enabled, 'clickTokens.enabled');
  v.integer(c.clickTokens.ttlDays, 'clickTokens.ttlDays', {min: 1, max: 365});
  v.string(c.clickTokens.param, 'clickTokens.param', {pattern: /^[a-z][a-z0-9_]{0,19}$/});
  v.integer(c.ipSalt.rotationDays, 'ipSalt.rotationDays', {min: 1, max: 365});
  for (const key of ['visitDays', 'sessionDays', 'alertDays']) v.integer(c.retention[key], 'retention.' + key, {min: 1, max: 3650});
  v.integer(c.retention.pruneBatch, 'retention.pruneBatch', {min: 10, max: 5000});
  if (c.retention.visitDays > c.retention.sessionDays) throw badInput('retention.visitDays must not exceed retention.sessionDays');
  v.boolean(c.beacon.allowUnsigned, 'beacon.allowUnsigned');
  strings(c.beacon.trustedIpHeaders, 'beacon.trustedIpHeaders', {min: 1, max: 60});
  c.beacon.trustedIpHeaders = c.beacon.trustedIpHeaders.map(h => h.toLowerCase());
  v.integer(c.beacon.signatureToleranceSeconds, 'beacon.signatureToleranceSeconds', {min: 1, max: 3600});
  v.integer(c.beacon.maxBodyBytes, 'beacon.maxBodyBytes', {min: 256, max: 65536});
  for (const key of ['session', 'day', 'pageView', 'highIntentHit', 'intentScore', 'recentBonus']) v.number(c.scoring[key], 'scoring.' + key, {min: 0, max: 1000});
  v.integer(c.scoring.recentDays, 'scoring.recentDays', {min: 0, max: 365});
  validateAlerts(c.alerts);
  return c;
}
