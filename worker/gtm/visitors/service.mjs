// visitors: the service layer. See module.mjs for the contract. createService(ctx) → {api, internal}: `api` is
// engine.service('visitors'); `internal` is for this module's own handlers, tick, routes and erase hook.
import {badInput, notFound, v, keyset, pageOf, addMs, MINUTE, DAY, explanation, toJson, parseJson, sha256Hex} from '../index.mjs';
import {parseIp, canonicalIp, botMatch, cleanUrl, cleanReferrer, scorePath, clean} from './net.mjs';
import {createKeys} from './keys.mjs';
import {createResolver} from './resolve.mjs';
import {createAlerts} from './alerts.mjs';
import {validateAlerts} from './config.mjs';

const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const sessionFromRow = row => row && {
  id: row.id, accountId: row.account_id, contactId: row.contact_id, status: row.status, method: row.method, confidence: row.confidence, reason: row.reason,
  networkClass: row.network_class, organisation: row.organisation, companyName: row.company_name, companyDomain: row.company_domain, country: row.country,
  startedAt: row.started_at, lastAt: row.last_at, pageViews: row.page_views, highIntentHits: row.high_intent_hits, intentScore: row.intent_score,
  pages: parseJson(row.pages, []), costMicros: row.cost_micros, paidAt: row.paid_at, webVisitedEmittedAt: row.web_emitted_at, legalBasis: row.legal_basis,
};
const visitFromRow = row => row && {id: row.id, sessionId: row.session_id, occurredAt: row.occurred_at, path: row.url, referrer: row.referrer, country: row.country, region: row.region,
  weight: row.weight, highIntent: !!row.high_intent, legalBasis: row.legal_basis, contactId: row.contact_id};
const alertFromRow = row => row && {id: row.id, accountId: row.account_id, sessionId: row.session_id, ownerId: row.owner_id, target: row.target, rules: row.rule_ids.split(',').filter(Boolean),
  severity: row.severity, title: row.title, why: row.why, body: row.body, status: row.status, kernelAlertId: row.kernel_alert_id, createdAt: row.created_at, deliveredAt: row.delivered_at};

export function createService(ctx) {
  const db = ctx.db;
  const keys = createKeys(ctx);
  const resolver = createResolver(ctx, keys);
  const alerts = createAlerts(ctx);

  async function drop(workspace, reason) {
    await db.prepare(`INSERT INTO gtm_visitors_drops (workspace_id, day, reason, count) VALUES (?, ?, ?, 1) ON CONFLICT (workspace_id, day, reason) DO UPDATE SET count = count + 1`)
      .bind(workspace, ctx.now().slice(0, 10), reason).run();
    return {recorded: false, dropped: reason};
  }

  const consentGiven = consent => consent === true || consent?.granted === true;
  function consentRequired(cfg, country) {
    const c = cfg.consent;
    if (c.mode === 'none') return false;
    if (c.mode === 'all') return true;
    return country ? c.requiredCountries.includes(country) : c.unknownCountry === 'require';
  }

  // ---- intake -------------------------------------------------------------------------------------------------------------
  // input: {ip?, asn?, asOrganization?, country?, region?, userAgent?, url, referrer?, clickToken?, sessionKey?, occurredAt?, consent?}
  async function recordVisit(workspace, input, {allowPaid = true} = {}) {
    v.workspaceId(workspace);
    v.object(input, 'visit');
    const cfg = await ctx.config(workspace);
    if (!cfg.enabled) return drop(workspace, 'disabled');
    const country = /^[A-Za-z]{2}$/.test(String(input.country ?? '').trim()) ? String(input.country).trim().toUpperCase() : null; // anything else is 'unknown'
    // 1. Consent first: nothing below runs (no hash, lookup or row) for a visit that lacks the consent its region needs.
    if (consentRequired(cfg, country) && !consentGiven(input.consent)) return drop(workspace, 'consent');
    const url = cleanUrl(v.string(input.url, 'url', {max: 4000}), cfg.url, {keepAll: true});
    if (!url) throw badInput('url must be an http(s) URL or a path');
    if (botMatch(input.userAgent, cfg.bots)) return drop(workspace, 'bot');
    const page = scorePath(url.path, cfg.intent);
    if (page.excluded) return drop(workspace, 'excluded_page');
    const now = ctx.now();
    let occurredAt = v.timestamp(input.occurredAt, 'occurredAt', {optional: true}) ?? now;
    if (Date.parse(occurredAt) > Date.parse(now) + 5 * MINUTE) occurredAt = now;
    if (Date.parse(occurredAt) < Date.parse(now) - cfg.retention.visitDays * DAY) return drop(workspace, 'too_old');

    // 2. The raw address is parsed and hashed here and goes no further than the resolver.
    const ip = input.ip ? parseIp(input.ip) : null;
    const rotation = cfg.ipSalt.rotationDays;
    const ipHash = ip ? await keys.hash(workspace, 'ip', canonicalIp(ip), now, rotation) : null;
    const sessionKey = v.string(input.sessionKey, 'sessionKey', {optional: true, nullable: true, max: 200}) ?? null;
    const groupKey = sessionKey ? await keys.hash(workspace, 'session', sessionKey, now, rotation) : ipHash ? 'ip:' + ipHash : null;
    const dedupeKey = (await sha256Hex([workspace, groupKey ?? '', url.href, occurredAt].join('|'))).slice(0, 40);
    const duplicate = await db.prepare('SELECT id, session_id FROM gtm_visitors_visits WHERE workspace_id = ? AND dedupe_key = ?').bind(workspace, dedupeKey).first();
    if (duplicate) return {recorded: false, duplicate: true, visitId: duplicate.id, sessionId: duplicate.session_id};
    if (cfg.rateLimit.enabled && groupKey) {
      const window = new Date(Math.floor(Date.parse(now) / MINUTE) * MINUTE).toISOString();
      await db.prepare(`INSERT INTO gtm_visitors_rate (workspace_id, ip_hash, window_start, count) VALUES (?, ?, ?, 1) ON CONFLICT (workspace_id, ip_hash, window_start) DO UPDATE SET count = count + 1`)
        .bind(workspace, groupKey, window).run();
      const used = (await db.prepare('SELECT count FROM gtm_visitors_rate WHERE workspace_id = ? AND ip_hash = ? AND window_start = ?').bind(workspace, groupKey, window).first()).count;
      if (used > cfg.rateLimit.perMinute) return drop(workspace, 'rate_limited');
    }
    const clickToken = input.clickToken ?? url.query[cfg.clickTokens.param] ?? null;
    const legalBasis = consentRequired(cfg, country) ? cfg.consent.legalBasisConsented : consentGiven(input.consent) ? cfg.consent.legalBasisConsented : cfg.consent.legalBasisOther;

    // 3. The session: same group key within the inactivity gap.
    const gap = cfg.session.gapMinutes * MINUTE;
    let session = groupKey ? sessionFromRow(await db.prepare(`SELECT * FROM gtm_visitors_sessions WHERE workspace_id = ? AND group_key = ? AND started_at <= ? AND last_at >= ? ORDER BY last_at DESC LIMIT 1`)
      .bind(workspace, groupKey, addMs(occurredAt, gap), addMs(occurredAt, -gap)).first()) : null;
    const newSession = !session;
    if (newSession) {
      session = {id: ctx.id('vs'), accountId: null, contactId: null, status: 'pending', method: null, confidence: 0, reason: null, networkClass: null, organisation: null, companyName: null,
        companyDomain: null, country, startedAt: occurredAt, lastAt: occurredAt, pageViews: 0, highIntentHits: 0, intentScore: 0, pages: [], costMicros: 0, paidAt: null, webVisitedEmittedAt: null, legalBasis};
      await db.prepare(`INSERT INTO gtm_visitors_sessions (id, workspace_id, group_key, status, country, started_at, last_at, legal_basis, pages, created_at, updated_at)
        VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, '[]', ?, ?)`).bind(session.id, workspace, groupKey, country, occurredAt, occurredAt, legalBasis, now, now).run();
    }
    const entry = session.pages.find(p => p.path === url.path);
    if (entry) entry.hits++;
    else if (session.pages.length < cfg.session.maxPagesStored) session.pages.push({path: url.path, hits: 1, weight: page.weight});
    session.pageViews++;
    if (page.high) session.highIntentHits++;
    session.intentScore = round(session.pages.reduce((sum, p) => sum + p.weight, 0), 2);
    session.startedAt = occurredAt < session.startedAt ? occurredAt : session.startedAt;
    session.lastAt = occurredAt > session.lastAt ? occurredAt : session.lastAt;

    const visitId = ctx.id('vv');
    await db.prepare(`INSERT INTO gtm_visitors_visits (id, workspace_id, session_id, occurred_at, url, referrer, country, region, ip_hash, legal_basis, weight, high_intent, contact_id, dedupe_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`).bind(visitId, workspace, session.id, occurredAt, url.href, cleanReferrer(input.referrer, cfg.url.referrer), country,
      clean(input.region, 60) || null, ipHash, legalBasis, page.weight, page.high ? 1 : 0, dedupeKey, now).run();

    // 4. Resolve (cheap steps repeat on each visit of an unresolved session; the paid step runs at most once per session).
    let resolution = {status: session.status, method: session.method, confidence: session.confidence, accountId: session.accountId, contactId: session.contactId, reason: session.reason};
    const retry = session.status === 'pending' || (session.status === 'unresolved') || (clickToken && !session.accountId && session.status !== 'resolved');
    if (retry) {
      const r = await resolver.resolve(workspace, {ip: input.ip, asn: input.asn, asOrganization: input.asOrganization, country, clickToken}, {
        intent: {pages: session.pageViews, intentScore: session.intentScore}, allowPaid: allowPaid && !session.paidAt, remember: true, config: cfg});
      resolution = r;
      session.status = r.status; session.method = r.method; session.confidence = r.confidence; session.reason = r.reason; session.accountId = r.accountId;
      session.contactId = r.contactId ?? session.contactId; session.networkClass = r.networkClass; session.organisation = r.organisation;
      session.companyName = r.companyName; session.companyDomain = r.domain;
      session.costMicros += r.costMicros;
      if (r.paid.attempted) session.paidAt = now;
    }
    if (session.contactId) await db.prepare('UPDATE gtm_visitors_visits SET contact_id = ? WHERE workspace_id = ? AND id = ?').bind(session.contactId, workspace, visitId).run();
    await db.prepare(`UPDATE gtm_visitors_sessions SET account_id = ?, orig_account_id = COALESCE(orig_account_id, ?), contact_id = ?, orig_contact_id = COALESCE(orig_contact_id, ?), status = ?, method = ?,
      confidence = ?, reason = ?, network_class = ?, organisation = ?, company_name = ?, company_domain = ?, started_at = ?, last_at = ?, page_views = ?, high_intent_hits = ?, intent_score = ?,
      pages = ?, cost_micros = ?, paid_at = ?, updated_at = ? WHERE workspace_id = ? AND id = ?`).bind(session.accountId, session.accountId, session.contactId, session.contactId, session.status,
      session.method, session.confidence, session.reason, session.networkClass, session.organisation, session.companyName, session.companyDomain, session.startedAt, session.lastAt,
      session.pageViews, session.highIntentHits, session.intentScore, toJson(session.pages, {name: 'pages'}), session.costMicros, session.paidAt, now, workspace, session.id).run();

    // 5. The shared fact, once per resolved session (and once more at its first high-intent page).
    const emitted = [];
    if (session.status === 'resolved' && (session.accountId || session.contactId)) {
      const account = session.accountId ? await resolver.liveRecord('account', workspace, session.accountId) : null;
      const payload = {url: url.href, referrer: cleanReferrer(input.referrer, cfg.url.referrer) ?? undefined, sessionId: session.id, domain: account?.domain ?? session.companyDomain ?? undefined,
        method: session.method, confidence: session.confidence, pageViews: session.pageViews, highIntentHits: session.highIntentHits, intentScore: session.intentScore};
      const common = {accountId: session.accountId ?? undefined, contactId: session.contactId ?? undefined, occurredAt, payload};
      if (!session.webVisitedEmittedAt) {
        await ctx.emit(workspace, {...common, type: 'web.visited', dedupeKey: 'visitors:session:' + session.id});
        await db.prepare('UPDATE gtm_visitors_sessions SET web_emitted_at = ? WHERE workspace_id = ? AND id = ?').bind(now, workspace, session.id).run();
        session.webVisitedEmittedAt = now; emitted.push('web.visited');
      } else if (page.high && session.highIntentHits === 1) {
        await ctx.emit(workspace, {...common, type: 'web.visited', dedupeKey: 'visitors:session:' + session.id + ':intent'});
        emitted.push('web.visited:intent');
      }
    }

    // 6. Alerts for resolved account visits.
    let alert = {status: 'none'};
    if (session.status === 'resolved' && session.accountId) {
      const account = await resolver.liveRecord('account', workspace, session.accountId);
      if (account) {
        try { alert = await alerts.evaluate(workspace, cfg, session, account); }
        catch (error) { ctx.log.warn('visitors: alert evaluation failed', {error}); alert = {status: 'error'}; }
      }
    }
    return {recorded: true, visitId, sessionId: session.id, newSession, legalBasis, resolution: {status: resolution.status, method: resolution.method, confidence: resolution.confidence,
      accountId: resolution.accountId ?? null, contactId: resolution.contactId ?? null, reason: resolution.reason ?? null}, emitted, alert};
  }

  // ---- click tokens -----------------------------------------------------------------------------------------------------------
  // → {token, param, expiresAt}, or null while config clickTokens.enabled is false (callers then leave the link untagged).
  async function issueClickToken(workspace, {contactId, messageId, ttlDays} = {}) {
    v.workspaceId(workspace);
    const cfg = await ctx.config(workspace);
    v.string(contactId, 'contactId', {max: 100});
    if (!cfg.clickTokens.enabled) return null;
    const contact = await ctx.kernel.contacts.get(workspace, contactId);
    if (!contact || contact.lifecycleStage === 'merged') throw notFound('Contact');
    const signed = await keys.signToken(workspace, {contactId, messageId: v.string(messageId, 'messageId', {optional: true, max: 200}), ttlDays: v.number(ttlDays, 'ttlDays', {optional: true, min: 0.01, max: 365}) ?? cfg.clickTokens.ttlDays});
    return {...signed, param: cfg.clickTokens.param};
  }
  // The url with the token appended as its query parameter, or the url unchanged while tokens are disabled.
  async function tagUrl(workspace, url, options) {
    const issued = await issueClickToken(workspace, options);
    if (!issued) return url;
    const parsed = new URL(url);
    parsed.searchParams.set(issued.param, issued.token);
    return parsed.toString();
  }

  // ---- reports ----------------------------------------------------------------------------------------------------------------
  const windowOf = (days, now) => ({days, from: addMs(now, -days * DAY), to: now});

  async function stats(workspace, {days = 30} = {}) {
    v.workspaceId(workspace);
    days = v.integer(days, 'days', {min: 1, max: 3650});
    const cfg = await ctx.config(workspace), now = ctx.now(), w = windowOf(days, now);
    const rows = (await db.prepare(`SELECT status, method, reason, COUNT(*) AS n, COUNT(DISTINCT account_id) AS accounts, COALESCE(SUM(cost_micros), 0) AS cost, SUM(CASE WHEN paid_at IS NOT NULL THEN 1 ELSE 0 END) AS paid
      FROM gtm_visitors_sessions WHERE workspace_id = ? AND started_at >= ? GROUP BY status, method, reason`).bind(workspace, w.from).all()).results;
    const total = rows.reduce((s, r) => s + r.n, 0), byStatus = {resolved: 0, unresolved: 0, unresolvable: 0, pending: 0};
    const byMethod = {}, unresolved = {}, unresolvable = {};
    let cost = 0, paidSessions = 0, paidResolved = 0;
    for (const r of rows) {
      byStatus[r.status] = (byStatus[r.status] ?? 0) + r.n;
      cost += r.cost; paidSessions += r.paid;
      if (r.status === 'resolved') { byMethod[r.method] = {sessions: (byMethod[r.method]?.sessions ?? 0) + r.n, costMicros: (byMethod[r.method]?.costMicros ?? 0) + r.cost}; if (r.method === 'ip_lookup') paidResolved += r.n; }
      else if (r.status === 'unresolved') unresolved[r.reason ?? 'unknown'] = (unresolved[r.reason ?? 'unknown'] ?? 0) + r.n;
      else if (r.status === 'unresolvable') unresolvable[r.reason ?? 'unknown'] = (unresolvable[r.reason ?? 'unknown'] ?? 0) + r.n;
    }
    const methodAccounts = (await db.prepare(`SELECT method, COUNT(DISTINCT account_id) AS accounts FROM gtm_visitors_sessions WHERE workspace_id = ? AND started_at >= ? AND status = 'resolved' GROUP BY method`).bind(workspace, w.from).all()).results;
    for (const r of methodAccounts) byMethod[r.method].accounts = r.accounts;
    const distinctAccounts = (await db.prepare(`SELECT COUNT(DISTINCT account_id) AS n FROM gtm_visitors_sessions WHERE workspace_id = ? AND started_at >= ? AND status = 'resolved'`).bind(workspace, w.from).first()).n;
    const share = map => Object.fromEntries(Object.entries(map).map(([k, n]) => [k, {sessions: n, share: total ? round(n / total) : 0}]));
    const unmatched = (await db.prepare(`SELECT COALESCE(company_name, organisation) AS name, company_domain AS domain, COUNT(*) AS sessions FROM gtm_visitors_sessions
      WHERE workspace_id = ? AND started_at >= ? AND status = 'unresolved' AND COALESCE(company_name, organisation) IS NOT NULL GROUP BY name, domain ORDER BY sessions DESC, name LIMIT 20`).bind(workspace, w.from).all()).results;
    const drops = (await db.prepare('SELECT reason, SUM(count) AS n FROM gtm_visitors_drops WHERE workspace_id = ? AND day >= ? GROUP BY reason').bind(workspace, w.from.slice(0, 10)).all()).results;
    const resolvableBase = byStatus.resolved + byStatus.unresolved + byStatus.pending;
    return {window: w, sessions: total, byStatus,
      // Measured, not assumed: the share of sessions that reached a matched account, with and without the networks that can never resolve.
      resolutionRate: total ? round(byStatus.resolved / total) : 0,
      resolutionRateOfResolvable: resolvableBase ? round(byStatus.resolved / resolvableBase) : 0,
      byMethod, unresolvedByReason: share(unresolved), unresolvableByReason: share(unresolvable), resolvedAccounts: distinctAccounts,
      cost: {totalMicros: cost, paidLookups: paidSessions, paidResolvedSessions: paidResolved, perResolvedSessionMicros: byStatus.resolved ? Math.round(cost / byStatus.resolved) : null,
        perResolvedAccountMicros: distinctAccounts ? Math.round(cost / distinctAccounts) : null, perPaidResolvedSessionMicros: paidResolved ? Math.round(cost / paidResolved) : null,
        paidHitRate: paidSessions ? round(paidResolved / paidSessions) : null},
      topUnmatchedOrganisations: unmatched.map(r => ({name: r.name, domain: r.domain, sessions: r.sessions})),
      dropped: Object.fromEntries(drops.map(r => [r.reason, r.n]))};
  }

  const activityScore = (cfg, a, now) => {
    const s = cfg.scoring, recent = a.lastVisitAt && Date.parse(a.lastVisitAt) >= Date.parse(now) - s.recentDays * DAY ? s.recentBonus : 0;
    const inputs = [
      {name: 'sessions', value: a.sessions, contribution: a.sessions * s.session, source: 'visitors'},
      {name: 'distinct days', value: a.distinctDays, contribution: a.distinctDays * s.day, source: 'visitors'},
      {name: 'page views', value: a.pageViews, contribution: a.pageViews * s.pageView, source: 'visitors'},
      {name: 'high-intent hits', value: a.highIntentHits, contribution: a.highIntentHits * s.highIntentHit, source: 'visitors'},
      {name: 'summed page weight', value: a.intentScore, contribution: a.intentScore * s.intentScore, source: 'visitors'},
      {name: 'recent visit', value: a.lastVisitAt, contribution: recent, source: 'visitors', asOf: a.lastVisitAt ?? undefined},
    ].map(i => ({...i, contribution: round(i.contribution, 2)}));
    return explanation({score: round(inputs.reduce((sum, i) => sum + i.contribution, 0), 2), version: 'visitors-activity-v1', inputs, computedAt: now,
      method: 'weighted sum of session, day, page-view and intent counts in the window (heuristic ranking, not a probability; weights in config scoring)'});
  };

  const aggregateSql = `COUNT(*) AS sessions, COUNT(DISTINCT substr(started_at, 1, 10)) AS days, COALESCE(SUM(page_views), 0) AS pv, COALESCE(SUM(high_intent_hits), 0) AS hi,
    COALESCE(SUM(intent_score), 0) AS intent, MIN(started_at) AS first_at, MAX(last_at) AS last_at`;
  const rollup = r => ({sessions: r.sessions, distinctDays: r.days, pageViews: r.pv, highIntentHits: r.hi, intentScore: round(r.intent, 2), firstVisitAt: r.first_at ?? null, lastVisitAt: r.last_at ?? null});

  async function accountActivity(workspace, accountId, {days = 30} = {}) {
    v.workspaceId(workspace);
    days = v.integer(days, 'days', {min: 1, max: 3650});
    const account = await ctx.kernel.accounts.get(workspace, accountId);
    if (!account) throw notFound('Account');
    const cfg = await ctx.config(workspace), now = ctx.now(), w = windowOf(days, now);
    const totals = rollup(await db.prepare(`SELECT ${aggregateSql} FROM gtm_visitors_sessions WHERE workspace_id = ? AND account_id = ? AND started_at >= ?`).bind(workspace, accountId, w.from).first());
    const recent = (await db.prepare('SELECT * FROM gtm_visitors_sessions WHERE workspace_id = ? AND account_id = ? AND started_at >= ? ORDER BY started_at DESC, id DESC LIMIT 50').bind(workspace, accountId, w.from).all()).results.map(sessionFromRow);
    const pageHits = new Map();
    for (const s of recent) for (const p of s.pages) pageHits.set(p.path, {path: p.path, hits: (pageHits.get(p.path)?.hits ?? 0) + p.hits, weight: p.weight});
    const byMethod = (await db.prepare('SELECT method, COUNT(*) AS n FROM gtm_visitors_sessions WHERE workspace_id = ? AND account_id = ? AND started_at >= ? GROUP BY method').bind(workspace, accountId, w.from).all()).results;
    const recentAlerts = (await db.prepare('SELECT * FROM gtm_visitors_alerts WHERE workspace_id = ? AND account_id = ? ORDER BY created_at DESC, id DESC LIMIT 10').bind(workspace, accountId).all()).results.map(alertFromRow);
    return {accountId, accountName: account.name, window: w, ...totals, byMethod: Object.fromEntries(byMethod.map(r => [r.method ?? 'unknown', r.n])),
      topPages: [...pageHits.values()].sort((a, b) => b.hits - a.hits || b.weight - a.weight).slice(0, 10),
      recentSessions: recent.slice(0, 10).map(s => ({id: s.id, startedAt: s.startedAt, lastAt: s.lastAt, pageViews: s.pageViews, highIntentHits: s.highIntentHits, method: s.method, confidence: s.confidence, pages: s.pages.slice(0, 5).map(p => p.path)})),
      alerts: recentAlerts, explanation: activityScore(cfg, totals, now)};
  }

  async function topAccounts(workspace, {days = 30, limit = 20, minSessions = 1} = {}) {
    v.workspaceId(workspace);
    days = v.integer(days, 'days', {min: 1, max: 3650});
    limit = v.integer(limit, 'limit', {min: 1, max: 200});
    const cfg = await ctx.config(workspace), now = ctx.now(), w = windowOf(days, now);
    const rows = (await db.prepare(`SELECT account_id, ${aggregateSql} FROM gtm_visitors_sessions WHERE workspace_id = ? AND account_id IS NOT NULL AND started_at >= ?
      GROUP BY account_id HAVING COUNT(*) >= ? ORDER BY MAX(last_at) DESC LIMIT 500`).bind(workspace, w.from, minSessions).all()).results;
    const ranked = rows.map(r => ({accountId: r.account_id, ...rollup(r)})).map(a => ({...a, explanation: activityScore(cfg, a, now)}))
      .sort((a, b) => b.explanation.score - a.explanation.score || a.accountId.localeCompare(b.accountId)).slice(0, limit);
    const items = [];
    for (const a of ranked) {
      const account = await ctx.kernel.accounts.get(workspace, a.accountId);
      if (!account || account.lifecycleStage === 'merged') continue;
      items.push({...a, score: a.explanation.score, name: account.name, domain: account.domain, ownerId: account.ownerId});
    }
    return {window: w, items};
  }

  async function listSessions(workspace, {accountId, status, since, limit, cursor} = {}) {
    v.workspaceId(workspace);
    const page = keyset({cursor, columns: ['started_at', 'id'], direction: 'desc', limit});
    const where = ['workspace_id = ?'], params = [workspace];
    if (accountId) { where.push('account_id = ?'); params.push(accountId); }
    if (status) { where.push('status = ?'); params.push(v.oneOf(status, 'status', ['pending', 'resolved', 'unresolved', 'unresolvable'])); }
    if (since) { where.push('started_at >= ?'); params.push(v.timestamp(since, 'since')); }
    const rows = (await db.prepare(`SELECT * FROM gtm_visitors_sessions WHERE ${where.join(' AND ')}${page.and} ORDER BY ${page.orderBy} LIMIT ?`).bind(...params, ...page.params, page.limit + 1).all()).results;
    return pageOf(rows, page.limit, r => [r.started_at, r.id], sessionFromRow);
  }
  async function getSession(workspace, id) {
    v.workspaceId(workspace);
    const session = sessionFromRow(await db.prepare('SELECT * FROM gtm_visitors_sessions WHERE workspace_id = ? AND id = ?').bind(workspace, id).first());
    if (!session) throw notFound('Session');
    const visits = (await db.prepare('SELECT * FROM gtm_visitors_visits WHERE workspace_id = ? AND session_id = ? ORDER BY occurred_at, id LIMIT 200').bind(workspace, id).all()).results.map(visitFromRow);
    const sessionAlerts = (await db.prepare('SELECT * FROM gtm_visitors_alerts WHERE workspace_id = ? AND session_id = ? ORDER BY created_at').bind(workspace, id).all()).results.map(alertFromRow);
    return {...session, visits, alerts: sessionAlerts};
  }
  async function listAlerts(workspace, {status, accountId, limit, cursor} = {}) {
    v.workspaceId(workspace);
    const page = keyset({cursor, columns: ['created_at', 'id'], direction: 'desc', limit});
    const where = ['workspace_id = ?'], params = [workspace];
    if (status) { where.push('status = ?'); params.push(v.oneOf(status, 'status', ['queued', 'sent', 'digested'])); }
    if (accountId) { where.push('account_id = ?'); params.push(accountId); }
    const rows = (await db.prepare(`SELECT * FROM gtm_visitors_alerts WHERE ${where.join(' AND ')}${page.and} ORDER BY ${page.orderBy} LIMIT ?`).bind(...params, ...page.params, page.limit + 1).all()).results;
    return pageOf(rows, page.limit, r => [r.created_at, r.id], alertFromRow);
  }

  // ---- alert rules (stored in the module's kernel config under `alerts`) --------------------------------------------------------------
  async function alertRules(workspace) { v.workspaceId(workspace); return (await ctx.config(workspace)).alerts; }
  // changes: any of the alerts config keys (rules replaces the list; objects such as quietHours replace as a whole object).
  async function saveAlertRules(workspace, changes, {actor, baseRevision} = {}) {
    v.workspaceId(workspace);
    v.object(changes, 'alerts');
    const merged = {...(await ctx.config(workspace)).alerts, ...changes};
    validateAlerts(merged);
    await ctx.kernel.config.set(workspace, 'visitors', {alerts: merged}, {actor, baseRevision});
    return (await ctx.config(workspace)).alerts;
  }

  // ---- secrets for the host ---------------------------------------------------------------------------------------------------------
  // Create (or rotate) the beacon signing secret; returned once. The host's edge code signs `${t}.${body}` with it.
  async function rotateBeaconSecret(workspace) { v.workspaceId(workspace); const k = await keys.rotate(workspace, 'beacon'); return {keyId: k.keyId, secret: k.secret}; }
  async function rotateClickTokenKey(workspace) { v.workspaceId(workspace); return {keyId: (await keys.rotate(workspace, 'click')).keyId}; }

  async function resolve(workspace, info, options = {}) {
    v.workspaceId(workspace);
    v.object(info, 'networkInfo');
    return resolver.resolve(workspace, info, {intent: options.intent ?? null, allowPaid: options.allowPaid ?? false, remember: false});
  }

  const api = {recordVisit, issueClickToken, tagUrl, resolve, accountActivity, topAccounts, stats, alertRules, saveAlertRules, sessions: listSessions, session: getSession, alerts: listAlerts,
    rotateBeaconSecret, rotateClickTokenKey};

  // ---- internal: handlers, tick, erase -------------------------------------------------------------------------------------------------
  async function repoint(workspace, entityType, fromId, toId) {
    if (!fromId || !toId || fromId === toId) return;
    if (entityType === 'account') {
      for (const table of ['gtm_visitors_sessions', 'gtm_visitors_alerts', 'gtm_visitors_opps', 'gtm_visitors_cache']) {
        await db.prepare(`UPDATE ${table} SET account_id = ? WHERE workspace_id = ? AND account_id = ?`).bind(toId, workspace, fromId).run();
      }
    } else if (entityType === 'contact') {
      await db.prepare('UPDATE gtm_visitors_sessions SET contact_id = ? WHERE workspace_id = ? AND contact_id = ?').bind(toId, workspace, fromId).run();
      await db.prepare('UPDATE gtm_visitors_visits SET contact_id = ? WHERE workspace_id = ? AND contact_id = ?').bind(toId, workspace, fromId).run();
    }
  }
  // Undo of a merge: rows that were resolved to the merged record (orig_*) and now point at the survivor go back.
  async function restore(workspace, entityType, survivorId, mergedId, restoredId) {
    const to = restoredId || mergedId;
    if (entityType === 'account') {
      await db.prepare('UPDATE gtm_visitors_sessions SET account_id = ? WHERE workspace_id = ? AND orig_account_id = ? AND account_id = ?').bind(to, workspace, mergedId, survivorId).run();
      await db.prepare(`UPDATE gtm_visitors_alerts SET account_id = ? WHERE workspace_id = ? AND account_id = ? AND session_id IN (SELECT id FROM gtm_visitors_sessions WHERE workspace_id = ? AND orig_account_id = ?)`)
        .bind(to, workspace, survivorId, workspace, mergedId).run();
    } else if (entityType === 'contact') {
      await db.prepare(`UPDATE gtm_visitors_visits SET contact_id = ? WHERE workspace_id = ? AND contact_id = ? AND session_id IN (SELECT id FROM gtm_visitors_sessions WHERE workspace_id = ? AND orig_contact_id = ?)`)
        .bind(to, workspace, survivorId, workspace, mergedId).run();
      await db.prepare('UPDATE gtm_visitors_sessions SET contact_id = ? WHERE workspace_id = ? AND orig_contact_id = ? AND contact_id = ?').bind(to, workspace, mergedId, survivorId).run();
    }
  }
  async function noteOpportunity(workspace, event, open) {
    const id = event.payload?.opportunityId, accountId = event.accountId;
    if (!id || !accountId) return;
    await db.prepare(`INSERT INTO gtm_visitors_opps (workspace_id, opportunity_id, account_id, open, updated_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (workspace_id, opportunity_id) DO UPDATE SET account_id = excluded.account_id, open = excluded.open, updated_at = excluded.updated_at WHERE excluded.updated_at >= gtm_visitors_opps.updated_at`)
      .bind(workspace, id, accountId, open ? 1 : 0, event.occurredAt).run();
  }
  async function accountRemoved(workspace, accountId) {
    await db.prepare('UPDATE gtm_visitors_sessions SET account_id = NULL, orig_account_id = NULL, status = ?, reason = ? WHERE workspace_id = ? AND account_id = ?').bind('unresolved', 'account_removed', workspace, accountId).run();
    for (const table of ['gtm_visitors_alerts', 'gtm_visitors_opps', 'gtm_visitors_cache']) await db.prepare(`DELETE FROM ${table} WHERE workspace_id = ? AND account_id = ?`).bind(workspace, accountId).run();
  }
  async function contactRemoved(workspace, contactId) {
    await db.prepare('UPDATE gtm_visitors_sessions SET contact_id = NULL, orig_contact_id = NULL WHERE workspace_id = ? AND contact_id = ?').bind(workspace, contactId).run();
    await db.prepare('UPDATE gtm_visitors_visits SET contact_id = NULL WHERE workspace_id = ? AND contact_id = ?').bind(workspace, contactId).run();
  }

  // Bounded retention work. Each statement touches at most `pruneBatch` rows.
  async function prune(workspace, cfg, now) {
    const batch = cfg.retention.pruneBatch, out = {};
    const remove = async (name, table, where, ...params) => {
      const r = await db.prepare(`DELETE FROM ${table} WHERE workspace_id = ? AND rowid IN (SELECT rowid FROM ${table} WHERE workspace_id = ? AND ${where} LIMIT ?)`).bind(workspace, workspace, ...params, batch).run();
      out[name] = r.meta.changes;
    };
    await remove('visits', 'gtm_visitors_visits', 'occurred_at < ?', addMs(now, -cfg.retention.visitDays * DAY));
    await remove('sessions', 'gtm_visitors_sessions', 'last_at < ?', addMs(now, -cfg.retention.sessionDays * DAY));
    await remove('alerts', 'gtm_visitors_alerts', `created_at < ? AND status <> 'queued'`, addMs(now, -cfg.retention.alertDays * DAY));
    await remove('rate', 'gtm_visitors_rate', 'window_start < ?', addMs(now, -10 * MINUTE));
    await remove('cache', 'gtm_visitors_cache', 'expires_at < ?', now);
    await remove('drops', 'gtm_visitors_drops', 'day < ?', addMs(now, -cfg.retention.sessionDays * DAY).slice(0, 10));
    await remove('paidDaily', 'gtm_visitors_paid_daily', 'day < ?', addMs(now, -cfg.retention.sessionDays * DAY).slice(0, 10));
    await remove('opps', 'gtm_visitors_opps', 'open = 0 AND updated_at < ?', addMs(now, -cfg.retention.sessionDays * DAY));
    // A closed session no longer needs its pseudonymous grouping key.
    const closed = await db.prepare(`UPDATE gtm_visitors_sessions SET group_key = NULL WHERE workspace_id = ? AND rowid IN (SELECT rowid FROM gtm_visitors_sessions WHERE workspace_id = ? AND group_key IS NOT NULL AND last_at < ? LIMIT ?)`)
      .bind(workspace, workspace, addMs(now, -2 * cfg.session.gapMinutes * MINUTE), batch).run();
    out.keysCleared = closed.meta.changes;
    // Salts no visit row can still reference (their epoch ended longer ago than visit retention), and retired token keys past their last token's expiry.
    const rotationMs = cfg.ipSalt.rotationDays * DAY;
    for (const row of (await db.prepare(`SELECT key_id FROM gtm_visitors_secrets WHERE workspace_id = ? AND kind = 'ip_salt'`).bind(workspace).all()).results) {
      if ((Number(row.key_id) + 1) * rotationMs + cfg.retention.visitDays * DAY < Date.parse(now)) await db.prepare(`DELETE FROM gtm_visitors_secrets WHERE workspace_id = ? AND kind = 'ip_salt' AND key_id = ?`).bind(workspace, row.key_id).run();
    }
    await db.prepare(`DELETE FROM gtm_visitors_secrets WHERE workspace_id = ? AND kind = 'click' AND status = 'retired' AND created_at < ?`).bind(workspace, addMs(now, -(cfg.clickTokens.ttlDays + 400) * DAY)).run();
    return out;
  }

  async function tick(workspace, now) {
    const cfg = await ctx.config(workspace);
    const pruned = await prune(workspace, cfg, now);
    const flushed = await alerts.flushQueued(workspace, cfg, now);
    return {pruned, flushed};
  }

  async function erase(workspace, {contactId, needles}) {
    if (contactId) {
      const sessionIds = (await db.prepare('SELECT id FROM gtm_visitors_sessions WHERE workspace_id = ? AND (contact_id = ? OR orig_contact_id = ?)').bind(workspace, contactId, contactId).all()).results.map(r => r.id);
      for (const id of sessionIds) {
        await db.prepare('DELETE FROM gtm_visitors_visits WHERE workspace_id = ? AND session_id = ?').bind(workspace, id).run();
        await db.prepare('DELETE FROM gtm_visitors_alerts WHERE workspace_id = ? AND session_id = ?').bind(workspace, id).run();
        await db.prepare('DELETE FROM gtm_visitors_sessions WHERE workspace_id = ? AND id = ?').bind(workspace, id).run();
      }
      await db.prepare('DELETE FROM gtm_visitors_visits WHERE workspace_id = ? AND contact_id = ?').bind(workspace, contactId).run();
    }
  }

  return {api, internal: {repoint, restore, noteOpportunity, accountRemoved, contactRemoved, tick, erase, keys, verifyBeacon: keys.verifyBeacon}};
}
