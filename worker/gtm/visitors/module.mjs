// Website Visitor De-anonymizer (module `visitors`): which COMPANY a website visit most likely came from, and a real-time
// alert to the account owner when it matters. Tests: scripts/gtm-visitors*.test.mjs.
//
// DESIGN STANCE (from the research directives, docs/gtm-research/E-innovation-synthesis.md B/C/E)
//   Company-level only. First-party only. This module never tries to identify an individual from network data, loads no
//   third-party pixel, and does no fingerprinting. A person is known only when the visit carries a click token WE issued
//   in a link WE sent (issueClickToken), and that is off unless config clickTokens.enabled. The consent gate applies to
//   token visits too. Match rates are measured (stats), never assumed: vendor-claimed rates are unverified.
//
// WHAT IS STORED (and what is not)
//   Never stored: the raw IP, the user agent, query parameters other than config url.keepQueryParams (default utm_*),
//     URL fragments, the click token, the sessionKey the host sent. They exist in memory while a visit is processed.
//   gtm_visitors_visits (retention.visitDays, default 30): id, session id, time, path (+ kept utm params), referrer host
//     (url.referrer: host | path | none), country and region as given, a SALTED KEYED HASH of the IP (HMAC-SHA256 under the
//     workspace's salt, 128 bits; the salt rotates every ipSalt.rotationDays, so hashes of different periods cannot be
//     linked, and salts are deleted once no visit row can reference them), the legal basis, the page weight, the contact id
//     when a click token identified one (erasable), a dedupe key.
//   gtm_visitors_sessions (retention.sessionDays, default 180): per session: resolved account (and contact via token), method,
//     confidence, reason, network class, the ASN organisation name or company name seen, counters, the distinct paths with
//     hit counts and weights, paid cost, timestamps. A pseudonymous grouping key (a hash) is kept only while the session
//     can still continue, then cleared by tick.
//   gtm_visitors_cache: the TRUNCATED network prefix (/24 IPv4, /48 IPv6 by default, config prefix) with the company it
//     resolved to; expires (cache.ttlDays, negativeTtlDays).
//   gtm_visitors_rate: IP hash + minute window + count, for ~10 minutes. gtm_visitors_drops: per-day COUNTS of dropped
//     visits by reason (consent, bot, excluded_page, rate_limited, …), no identifiers. gtm_visitors_alerts: the alerts sent
//     (account, rules, text; no person). gtm_visitors_opps: open opportunity ids per account (from opportunity.* events).
//     gtm_visitors_secrets: per-workspace salts, click-token keys and the beacon secret (sealed when the host has a secrets port),
//     generated with Web Crypto getRandomValues (256 bits), never from the ids port.
//     gtm_visitors_paid_daily: per-day COUNT and cost of paid IP lookups (sessions AND the standalone resolve service /
//     POST /resolve), the ledger paid.maxPerDay / paid.dailyBudgetMicros are checked against; a lookup is counted
//     before it is made (so concurrent callers see it) and its cost added after. Pruned with retention.sessionDays.
//   A visit without the consent its region requires is dropped BEFORE any hash, lookup or row (only a day counter moves).
//   Careers/legal pages (intent.excluded) are dropped before storage too: a job seeker is not a buyer.
//
// SERVICES — engine.service('visitors'); every function is async, workspace first.
//   recordVisit(ws, {ip?, asn?, asOrganization?, country?, region?, userAgent?, url, referrer?, clickToken?, sessionKey?,
//       occurredAt?, consent?}, {allowPaid = true}?)
//       → {recorded: true, visitId, sessionId, newSession, legalBasis, resolution: {status, method, confidence, accountId,
//          contactId, reason}, emitted: ['web.visited'…], alert: {status: 'sent'|'queued'|'none'|'no_owner'|'account_cap'|…, alertId?, rules?}}
//       | {recorded: false, dropped: 'disabled'|'consent'|'bot'|'excluded_page'|'rate_limited'|'too_old'}
//       | {recorded: false, duplicate: true, visitId, sessionId}   (the same visit posted twice)
//       `ip`, `asn` (number or 'AS123'), `asOrganization`, `country` (ISO-3166 alpha-2) come from the host's platform
//       (e.g. an edge runtime's request.cf); none is assumed. `consent`: true | {granted: true}. `url`: an http(s) URL or
//       a path. Throws 400 for a missing/invalid url. The click token is also read from the url's `vt` parameter.
//   issueClickToken(ws, {contactId, messageId?, ttlDays?}) → {token, param, expiresAt} | null (null while clickTokens.enabled is
//       false: leave the link untagged). tagUrl(ws, url, {contactId, messageId?}) → url with `?vt=<token>` (unchanged when disabled).
//       Token = base64url(JSON{v,k,c,m?,e}) + '.' + first 16 bytes of HMAC-SHA256 (per-workspace key, key ids allow rotation).
//   resolve(ws, {ip?, asn?, asOrganization?, country?, clickToken?}, {intent?: {pages, intentScore}, allowPaid = false}?)
//       → {status: 'resolved'|'unresolved'|'unresolvable', method: 'click_token'|'asn_org'|'cache'|'ip_lookup'|null, confidence 0..1,
//          accountId, contactId, companyName, domain, organisation, networkClass, reason, prefix, costMicros, paid, candidate, trail}
//       Reads only (no cache write, no paid call unless allowPaid). Used by recordVisit; handy for tests and operators.
//       A paid lookup made here (POST /resolve with paid: true, scope spend) counts toward paid.maxPerDay and
//       paid.dailyBudgetMicros exactly like a session's (gtm_visitors_paid_daily), so looping over IPs stops at the cap.
//   accountActivity(ws, accountId, {days = 30}) → {sessions, distinctDays, pageViews, highIntentHits, intentScore, firstVisitAt,
//       lastVisitAt, byMethod, topPages, recentSessions, alerts, explanation}      (explanation: kernel shape, heuristic ranking score)
//   topAccounts(ws, {days = 30, limit = 20, minSessions = 1}) → {window, items: [{accountId, name, domain, ownerId, sessions, distinctDays,
//       pageViews, highIntentHits, intentScore, firstVisitAt, lastVisitAt, score, explanation}]}
//   stats(ws, {days = 30}) → {sessions, byStatus, resolutionRate, resolutionRateOfResolvable, byMethod: {method: {sessions, accounts, costMicros}},
//       unresolvedByReason, unresolvableByReason, resolvedAccounts, cost: {totalMicros, paidLookups, perResolvedSessionMicros,
//       perResolvedAccountMicros, perPaidResolvedSessionMicros, paidHitRate}, topUnmatchedOrganisations, dropped}
//   alertRules(ws) → the alerts config; saveAlertRules(ws, changes, {actor?, baseRevision?}) → the new alerts config (validated).
//   sessions(ws, {accountId?, status?, since?, limit?, cursor?}) → {items, next}; session(ws, id) → session + visits + alerts;
//   alerts(ws, {status?, accountId?, limit?, cursor?}) → {items, next}.
//   rotateBeaconSecret(ws) → {keyId, secret} (shown once; the previous secret stops verifying at once);
//   rotateClickTokenKey(ws) → {keyId} (tokens signed by older keys keep verifying until they expire).
//
// RESOLUTION WATERFALL (cheapest first; every result carries method and confidence; below resolution.minConfidence it is `unresolved`)
//   1. click_token: a valid, unexpired token we issued → contact → their account. confidence resolution.tokenConfidence.
//   2. asn_org: the host's ASN / organisation is classified (config network): business, or isp | hosting | mobile | vpn | education,
//      by ASN lists and word-boundary keyword lists (allow lists win). Non-business traffic is `unresolvable`, never guessed.
//      Business traffic's organisation name goes to optional hygiene.matchAccount(ws, {companyName}) (else an exact name-key
//      match), confidence = match confidence × resolution.orgMatchFactor.
//   3. cache: the truncated prefix → an earlier resolution (× resolution.cacheDiscount). A "company known, no account yet"
//      entry is re-matched against the CRM before it is given up on.
//   4. ip_lookup: optional enrichment.lookup(ws, 'ip_company', {ip}, {budgetMicros}), ONLY when the session shows intent
//      (config paid: minPages page views OR minIntentScore summed page weight; null disables an arm), within paid.maxPerDay and
//      paid.dailyBudgetMicros, at most once per session, and not behind a negative cache entry. Spend is recorded by enrichment
//      in kernel usage; the session keeps its cost for stats. A company with no account is `unresolved: company_not_in_crm`
//      unless resolution.createAccounts.
//   unresolved reasons: no_account_match | ambiguous_match | low_confidence | company_not_in_crm | no_company | not_enough_intent |
//   no_provider | paid_disabled | paid_daily_cap | lookup_failed | contact_without_account | account_removed.
//   unresolvable reasons: isp | hosting | mobile | vpn | education | private_ip | no_network_info.
//
// EVENTS EMITTED
//   web.visited (shared fact) once per RESOLVED session: accountId (and contactId for token visits) on the event; payload
//     {url, referrer?, sessionId, domain?, method, confidence, pageViews, highIntentHits, intentScore} (never an ip).
//     dedupeKey `visitors:session:<sessionId>`; once more `visitors:session:<sessionId>:intent` when an already-announced session
//     first hits a high-intent page. `signals` turns it into an engagement signal.
// EVENTS CONSUMED
//   opportunity.created / .updated → the account has an open opportunity; opportunity.closed → closed (newest occurredAt wins).
//   hygiene.merged / hygiene.merge.undone → re-point (and restore) sessions, visits, alerts, cache and opportunity rows.
//   account.removed → its sessions become unresolved, alert/opp/cache rows are deleted. contact.removed → contact ids cleared.
//
// TICK (per workspace, bounded by retention.pruneBatch per table): prune visits, sessions, alerts, rate rows, cache, drop
//   counters, closed opportunities; clear the grouping key of closed sessions; delete expired salts; send queued alerts as one
//   digest per target once quiet hours are over (digest mode: once per alerts.digest.everyMinutes).
//
// ERASE: deletes the visits, sessions (and their alerts) identified with the contact by a click token, deletes visits whose
//   url/referrer mention the person, scrubs sessions' paths and alert text. Aggregates (counts per account) hold no person.
//
// ALERTS: rule types owned_account | high_intent_page | target_account | icp_tier (optional icp.tierOf(ws, accountId) → 'A' | {tier}) |
//   open_opportunity | first_visit | visit_surge, each with its own parameters and optional cooldownMinutes. Per rule and account a cool-down
//   (alerts.cooldownMinutes), per account and owner daily caps, quiet hours (local time = UTC + utcOffsetMinutes), `digest` mode. The
//   alert goes to kernel alerts (module 'visitors', target = alerts.targetTemplate with {ownerId}, or alerts.unownedTarget; with
//   neither, no alert). Text: company, pages, why, how it was matched, and that the match is company-level.
//
// CONFIG (kernel config 'visitors'; see config.mjs for every default; nested objects are filled from the defaults)
//   enabled · consent {mode: none|regions|all, requiredCountries, unknownCountry: require|allow, legalBasisConsented, legalBasisOther} ·
//   bots {userAgentPatterns, allowUserAgentPatterns, dropMissingUserAgent} · rateLimit {enabled, perMinute} ·
//   url {keepQueryParams, referrer, maxPathLength} · network {order, allowAsns, allowKeywords, denyAsns{class}, denyKeywords{class}} ·
//   prefix {v4Bits, v6Bits} · session {gapMinutes, maxPagesStored} · intent {pages [{match, weight, kind}], excluded, defaultWeight,
//   highIntentMinWeight} · resolution {minConfidence, tokenConfidence, orgMatchFactor, nameOnlyConfidence, cacheDiscount, createAccounts} ·
//   cache {ttlDays, negativeTtlDays} · paid {enabled, capability, requireIntent, minPages, minIntentScore, budgetMicros, maxPerDay,
//   dailyBudgetMicros} · clickTokens {enabled, ttlDays, param} · ipSalt {rotationDays} · retention {visitDays, sessionDays, alertDays,
//   pruneBatch} · beacon {allowUnsigned, trustedIpHeaders, signatureToleranceSeconds, maxBodyBytes} · scoring {…} · alerts {…}.
//   The ASN numbers and keyword lists are starting heuristics, not a maintained database: edit them.
//
// ROUTES (mounted at /visitors)
//   POST /beacon (PUBLIC; the host maps the per-workspace public URL to it). Body {url, referrer?, sessionKey?, clickToken?, consent?,
//       userAgent?} (JSON). Two trust levels: SIGNED (header `x-visitors-signature: t=<unix seconds>,v1=<hex HMAC-SHA256(beaconSecret,
//       t + '.' + rawBody)>`; a server or edge worker may then also send ip, asn, asOrganization, country, region, userAgent, occurredAt in the
//       body) and UNSIGNED (a browser script; allowed while beacon.allowUnsigned; network metadata is read from the platform
//       only: req.network {ip, asn, asOrganization, country, region} when the host passes engine.handle(…, {network}); otherwise the first
//       beacon.trustedIpHeaders header present for the IP and req.request.cf for the rest; body network fields are ignored). A bad signature is 401. Always answers {ok: true} otherwise:
//       it never tells an anonymous caller who was recognised. CORS/OPTIONS is the host's concern.
//   POST /visits (scope spend)            the same body as the signed beacon, for an authenticated host; returns the recordVisit result
//   POST /resolve (scope spend)           {ip?, asn?, asOrganization?, country?, clickToken?, intent?, paid?: bool} → resolve result
//   POST /click-tokens (scope draft)      {contactId, messageId?, ttlDays?} → {token, param, expiresAt} | {token: null}
//   POST /click-tokens/rotate (admin, scope config)    POST /beacon-secret (admin, scope config) → {keyId, secret} shown once
//   GET  /stats?days · GET /accounts/top?days&limit&minSessions · GET /accounts/:accountId/activity?days
//   GET  /sessions?accountId&status&since&limit&cursor · GET /sessions/:id · GET /alerts?status&accountId&limit&cursor
//   GET  /alert-rules · PUT /alert-rules (admin, scope config) {…alerts keys, baseRevision?}
import {defineModule, GtmError, badInput, eraseMentions} from '../index.mjs';
import {DEFAULTS, validateConfig} from './config.mjs';
import {createService} from './service.mjs';
import {clean} from './net.mjs';

const schema = `
CREATE TABLE IF NOT EXISTS gtm_visitors_secrets (
  workspace_id TEXT NOT NULL, kind TEXT NOT NULL, key_id TEXT NOT NULL, secret TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, kind, key_id)
);
CREATE TABLE IF NOT EXISTS gtm_visitors_sessions (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, group_key TEXT, account_id TEXT, orig_account_id TEXT, contact_id TEXT, orig_contact_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending', method TEXT, confidence REAL NOT NULL DEFAULT 0, reason TEXT, network_class TEXT, organisation TEXT, company_name TEXT, company_domain TEXT,
  country TEXT, started_at TEXT NOT NULL, last_at TEXT NOT NULL, page_views INTEGER NOT NULL DEFAULT 0, high_intent_hits INTEGER NOT NULL DEFAULT 0, intent_score REAL NOT NULL DEFAULT 0,
  pages TEXT NOT NULL DEFAULT '[]', cost_micros INTEGER NOT NULL DEFAULT 0, paid_at TEXT, web_emitted_at TEXT, legal_basis TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS gtm_visitors_sessions_group ON gtm_visitors_sessions (workspace_id, group_key, last_at);
CREATE INDEX IF NOT EXISTS gtm_visitors_sessions_account ON gtm_visitors_sessions (workspace_id, account_id, started_at);
CREATE INDEX IF NOT EXISTS gtm_visitors_sessions_started ON gtm_visitors_sessions (workspace_id, started_at, id);
CREATE INDEX IF NOT EXISTS gtm_visitors_sessions_last ON gtm_visitors_sessions (workspace_id, last_at);
CREATE INDEX IF NOT EXISTS gtm_visitors_sessions_contact ON gtm_visitors_sessions (workspace_id, contact_id);
CREATE TABLE IF NOT EXISTS gtm_visitors_visits (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, session_id TEXT NOT NULL, occurred_at TEXT NOT NULL, url TEXT NOT NULL, referrer TEXT, country TEXT, region TEXT,
  ip_hash TEXT, legal_basis TEXT NOT NULL DEFAULT '', weight REAL NOT NULL DEFAULT 0, high_intent INTEGER NOT NULL DEFAULT 0, contact_id TEXT, dedupe_key TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_visitors_visits_dedupe ON gtm_visitors_visits (workspace_id, dedupe_key);
CREATE INDEX IF NOT EXISTS gtm_visitors_visits_session ON gtm_visitors_visits (workspace_id, session_id, occurred_at);
CREATE INDEX IF NOT EXISTS gtm_visitors_visits_time ON gtm_visitors_visits (workspace_id, occurred_at);
CREATE INDEX IF NOT EXISTS gtm_visitors_visits_contact ON gtm_visitors_visits (workspace_id, contact_id);
CREATE TABLE IF NOT EXISTS gtm_visitors_cache (
  workspace_id TEXT NOT NULL, prefix TEXT NOT NULL, status TEXT NOT NULL, account_id TEXT, company_name TEXT, company_domain TEXT, via_method TEXT, confidence REAL NOT NULL DEFAULT 0,
  reason TEXT, created_at TEXT NOT NULL, expires_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, prefix)
);
CREATE INDEX IF NOT EXISTS gtm_visitors_cache_expiry ON gtm_visitors_cache (workspace_id, expires_at);
CREATE INDEX IF NOT EXISTS gtm_visitors_cache_account ON gtm_visitors_cache (workspace_id, account_id);
CREATE TABLE IF NOT EXISTS gtm_visitors_rate (
  workspace_id TEXT NOT NULL, ip_hash TEXT NOT NULL, window_start TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, ip_hash, window_start)
);
CREATE INDEX IF NOT EXISTS gtm_visitors_rate_window ON gtm_visitors_rate (workspace_id, window_start);
CREATE TABLE IF NOT EXISTS gtm_visitors_paid_daily (
  workspace_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, cost_micros INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, day)
);
CREATE TABLE IF NOT EXISTS gtm_visitors_drops (
  workspace_id TEXT NOT NULL, day TEXT NOT NULL, reason TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, day, reason)
);
CREATE TABLE IF NOT EXISTS gtm_visitors_alerts (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, account_id TEXT NOT NULL, session_id TEXT NOT NULL, owner_id TEXT, target TEXT NOT NULL, rule_ids TEXT NOT NULL,
  severity TEXT NOT NULL, title TEXT NOT NULL, why TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, kernel_alert_id TEXT, created_at TEXT NOT NULL, delivered_at TEXT
);
CREATE INDEX IF NOT EXISTS gtm_visitors_alerts_account ON gtm_visitors_alerts (workspace_id, account_id, created_at);
CREATE INDEX IF NOT EXISTS gtm_visitors_alerts_target ON gtm_visitors_alerts (workspace_id, target, created_at);
CREATE INDEX IF NOT EXISTS gtm_visitors_alerts_session ON gtm_visitors_alerts (workspace_id, session_id);
CREATE INDEX IF NOT EXISTS gtm_visitors_alerts_status ON gtm_visitors_alerts (workspace_id, status, created_at);
CREATE TABLE IF NOT EXISTS gtm_visitors_opps (
  workspace_id TEXT NOT NULL, opportunity_id TEXT NOT NULL, account_id TEXT NOT NULL, open INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, opportunity_id)
);
CREATE INDEX IF NOT EXISTS gtm_visitors_opps_account ON gtm_visitors_opps (workspace_id, account_id, open);
`;

const internals = new WeakMap(); // one entry per engine
const internal = ctx => internals.get(ctx.engine);

// The visit body shared by the signed beacon and POST /visits.
function visitFromBody(body, {trusted}) {
  const text = (value, max) => (typeof value === 'string' ? clean(value, max) : undefined);
  return {
    url: text(body.url, 4000), referrer: text(body.referrer, 2000), clickToken: text(body.clickToken, 600), sessionKey: text(body.sessionKey, 200),
    consent: body.consent === true || body.consent?.granted === true ? true : false, userAgent: text(body.userAgent, 400),
    ...(trusted ? {ip: text(body.ip, 64), asn: body.asn ?? undefined, asOrganization: text(body.asOrganization, 200), country: text(body.country, 2), region: text(body.region, 60),
      occurredAt: text(body.occurredAt, 40)} : {}),
  };
}

export default defineModule({
  name: 'visitors',
  description: 'Website visitor de-anonymizer: company-level (never person-level) reverse-IP matching, first-party click tokens, real-time rep alerts',
  schema,
  defaults: DEFAULTS,
  validateConfig,
  emits: {'web.visited': true},
  consumes: ['opportunity.created', 'opportunity.updated', 'opportunity.closed', 'hygiene.merged', 'hygiene.merge.undone', 'account.removed', 'contact.removed'],

  services: ctx => { const s = createService(ctx); internals.set(ctx.engine, s.internal); return s.api; },

  routes: [
    {method: 'POST', path: '/beacon', access: 'public', handler: async (req, ctx) => {
      const cfg = await ctx.config(req.workspace);
      if (req.rawBody.length > cfg.beacon.maxBodyBytes) throw new GtmError(413, 'body_too_large', 'Beacon body too large');
      if (!req.body || typeof req.body !== 'object') throw badInput('A JSON object body is required');
      const header = req.request.headers.get('x-visitors-signature');
      const signed = header ? await internal(ctx).verifyBeacon(req.workspace, header, req.rawBody, cfg.beacon.signatureToleranceSeconds) : false;
      if (header && !signed) throw new GtmError(401, 'signature_invalid', 'Beacon signature is not valid');
      if (!signed && !cfg.beacon.allowUnsigned) throw new GtmError(401, 'signature_required', 'Unsigned beacons are not accepted');
      const input = visitFromBody(req.body, {trusted: signed});
      if (!signed) {
        // The host's req.network first (engine.handle(…, {network})); the edge's request.cf and the trusted IP headers otherwise.
        const headers = req.request.headers, cf = req.network ?? req.request.cf ?? {};
        if (typeof req.network?.ip === 'string') input.ip = req.network.ip;
        else for (const name of cfg.beacon.trustedIpHeaders) {
          const value = headers.get(name);
          if (value) { input.ip = value.split(',')[0].trim(); break; }
        }
        Object.assign(input, {asn: cf.asn, asOrganization: typeof cf.asOrganization === 'string' ? clean(cf.asOrganization, 200) : undefined,
          country: typeof cf.country === 'string' ? cf.country : undefined, region: typeof cf.region === 'string' ? clean(cf.region, 60) : undefined,
          userAgent: headers.get('user-agent') ?? input.userAgent});
      }
      await ctx.services().recordVisit(req.workspace, input);
      return {ok: true};
    }},
    {method: 'POST', path: '/visits', scope: 'spend', handler: async (req, ctx) => ({visit: await ctx.services().recordVisit(req.workspace, visitFromBody(req.body, {trusted: true}))})},
    {method: 'POST', path: '/resolve', scope: 'spend', handler: async (req, ctx) => ({resolution: await ctx.services().resolve(req.workspace, {ip: req.body.ip, asn: req.body.asn,
      asOrganization: req.body.asOrganization, country: req.body.country, clickToken: req.body.clickToken}, {intent: req.body.intent, allowPaid: req.body.paid === true})})},
    {method: 'POST', path: '/click-tokens', scope: 'draft', handler: async (req, ctx) => {
      const issued = await ctx.services().issueClickToken(req.workspace, {contactId: req.body.contactId, messageId: req.body.messageId, ttlDays: req.body.ttlDays});
      return issued ?? {token: null, reason: 'click tokens are disabled for this workspace'};
    }},
    {method: 'POST', path: '/click-tokens/rotate', access: 'admin', scope: 'config', handler: (req, ctx) => ctx.services().rotateClickTokenKey(req.workspace)},
    {method: 'POST', path: '/beacon-secret', access: 'admin', scope: 'config', handler: (req, ctx) => ctx.services().rotateBeaconSecret(req.workspace)},
    {method: 'GET', path: '/stats', handler: (req, ctx) => ctx.services().stats(req.workspace, {days: req.query.days === undefined ? undefined : Number(req.query.days)})},
    {method: 'GET', path: '/accounts/top', handler: (req, ctx) => ctx.services().topAccounts(req.workspace, {days: req.query.days === undefined ? undefined : Number(req.query.days),
      limit: req.query.limit === undefined ? undefined : Number(req.query.limit), minSessions: req.query.minSessions === undefined ? undefined : Number(req.query.minSessions)})},
    {method: 'GET', path: '/accounts/:accountId/activity', handler: (req, ctx) => ctx.services().accountActivity(req.workspace, req.params.accountId, {days: req.query.days === undefined ? undefined : Number(req.query.days)})},
    {method: 'GET', path: '/sessions', handler: (req, ctx) => ctx.services().sessions(req.workspace, req.query)},
    {method: 'GET', path: '/sessions/:id', handler: async (req, ctx) => ({session: await ctx.services().session(req.workspace, req.params.id)})},
    {method: 'GET', path: '/alerts', handler: (req, ctx) => ctx.services().alerts(req.workspace, req.query)},
    {method: 'GET', path: '/alert-rules', handler: async (req, ctx) => ({alerts: await ctx.services().alertRules(req.workspace)})},
    {method: 'PUT', path: '/alert-rules', access: 'admin', scope: 'config', handler: async (req, ctx) => {
      const {baseRevision, ...changes} = req.body;
      return {alerts: await ctx.services().saveAlertRules(req.workspace, changes, {actor: req.actor, baseRevision})};
    }},
  ],

  on: {
    'opportunity.created': (event, ctx) => internal(ctx).noteOpportunity(event.workspaceId, event, true),
    'opportunity.updated': (event, ctx) => internal(ctx).noteOpportunity(event.workspaceId, event, true),
    'opportunity.closed': (event, ctx) => internal(ctx).noteOpportunity(event.workspaceId, event, false),
    'hygiene.merged': (event, ctx) => internal(ctx).repoint(event.workspaceId, event.payload.entityType, event.payload.mergedId, event.payload.survivorId),
    'hygiene.merge.undone': (event, ctx) => internal(ctx).restore(event.workspaceId, event.payload.entityType, event.payload.survivorId, event.payload.mergedId, event.payload.restoredId),
    'account.removed': (event, ctx) => internal(ctx).accountRemoved(event.workspaceId, event.payload.accountId ?? event.accountId),
    'contact.removed': (event, ctx) => internal(ctx).contactRemoved(event.workspaceId, event.payload.contactId ?? event.contactId),
  },

  async tick(ctx, {workspace, now}) { await internal(ctx).tick(workspace, now ?? ctx.now()); },

  async erase(ctx, {workspace, contactId, needles}) {
    await internal(ctx).erase(workspace, {contactId});
    if (!needles?.length) return;
    await eraseMentions(ctx.db, workspace, 'gtm_visitors_visits', ['url', 'referrer'], needles);
    await eraseMentions(ctx.db, workspace, 'gtm_visitors_sessions', ['pages', 'organisation', 'company_name'], needles, {mode: 'scrub'});
    await eraseMentions(ctx.db, workspace, 'gtm_visitors_alerts', ['title', 'why', 'body'], needles, {mode: 'scrub'});
  },
});
