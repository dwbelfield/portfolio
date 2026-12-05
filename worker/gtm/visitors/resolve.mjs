// visitors: the resolution waterfall, cheapest step first. See module.mjs for the contract. `resolve` reads the database
// and (only when allowed and the session shows intent) calls the paid lookup; it writes nothing except, with
// {remember: true}, the prefix cache. The raw IP exists only inside these function calls.
import {companyKey, addMs, DAY} from '../index.mjs';
import {parseIp, isPublicIp, canonicalIp, prefixOf, classifyNetwork, organisationName, normaliseAsn, clean} from './net.mjs';

const round = n => Math.round(n * 1000) / 1000;

export function createResolver(ctx, keys) {
  const optional = name => ctx.engine.optional(name);

  // Follow a merge tombstone to its survivor (docs/gtm-engine.md, "Merged records"); null when gone.
  async function liveRecord(kind, workspace, id) {
    const service = kind === 'account' ? ctx.kernel.accounts : ctx.kernel.contacts;
    let record = id ? await service.get(workspace, id) : null;
    for (let hops = 0; record && record.lifecycleStage === 'merged' && hops < 3; hops++) {
      const to = record.attributes?.hygieneMergedInto;
      record = to ? await service.get(workspace, to) : null;
    }
    return record && record.lifecycleStage !== 'merged' ? record : null;
  }

  // Name and/or domain → an account. Through hygiene.matchAccount when installed, else exact domain / exact name key.
  async function matchCompany(workspace, {name, domain}, cfg) {
    const none = {accountId: null, confidence: 0, method: 'none', ambiguous: false};
    const hygiene = optional('hygiene');
    try {
      if (hygiene) {
        const m = await hygiene.matchAccount(workspace, {...(name ? {companyName: name} : {}), ...(domain ? {domain} : {})});
        return m.accountId ? {accountId: m.accountId, confidence: m.confidence, method: m.method, ambiguous: false} : {...none, method: m.method, ambiguous: !!m.ambiguous};
      }
      if (domain) {
        const account = await ctx.kernel.accounts.getByDomain(workspace, domain);
        if (account && account.lifecycleStage !== 'merged') return {accountId: account.id, confidence: 1, method: 'exact_domain', ambiguous: false};
      }
      const key = name ? companyKey(name) : '';
      if (key) {
        const exact = (await ctx.kernel.accounts.list(workspace, {q: key, limit: 10})).items.filter(a => a.nameKey === key);
        if (exact.length === 1) return {accountId: exact[0].id, confidence: cfg.resolution.nameOnlyConfidence, method: 'exact_name', ambiguous: false};
        if (exact.length > 1) return {...none, ambiguous: true};
      }
    } catch (error) { ctx.log.warn('visitors: company match failed', {error}); }
    return none;
  }

  // Paid lookups today: the daily ledger (every paid lookup, the standalone resolve service included), or the sessions
  // that paid today when they show more (rows from before the ledger existed).
  async function paidToday(workspace) {
    const day = ctx.now().slice(0, 10), dayStart = day + 'T00:00:00.000Z';
    const row = await ctx.db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(cost_micros), 0) AS cost FROM gtm_visitors_sessions WHERE workspace_id = ? AND paid_at >= ?').bind(workspace, dayStart).first();
    const ledger = await ctx.db.prepare('SELECT count, cost_micros FROM gtm_visitors_paid_daily WHERE workspace_id = ? AND day = ?').bind(workspace, day).first();
    return {count: Math.max(row?.n ?? 0, ledger?.count ?? 0), costMicros: Math.max(row?.cost ?? 0, ledger?.cost_micros ?? 0)};
  }
  const ledger = (workspace, count, costMicros) => ctx.db.prepare(`INSERT INTO gtm_visitors_paid_daily (workspace_id, day, count, cost_micros) VALUES (?, ?, ?, ?)
      ON CONFLICT (workspace_id, day) DO UPDATE SET count = MAX(0, count + excluded.count), cost_micros = cost_micros + excluded.cost_micros`)
    .bind(workspace, ctx.now().slice(0, 10), count, costMicros).run();

  async function writeCache(workspace, cfg, prefix, entry) {
    const days = entry.status === 'negative' ? cfg.cache.negativeTtlDays : cfg.cache.ttlDays;
    if (!prefix || days <= 0) return;
    const now = ctx.now();
    await ctx.db.prepare(`INSERT INTO gtm_visitors_cache (workspace_id, prefix, status, account_id, company_name, company_domain, via_method, confidence, reason, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (workspace_id, prefix) DO UPDATE SET status = excluded.status, account_id = excluded.account_id, company_name = excluded.company_name, company_domain = excluded.company_domain,
        via_method = excluded.via_method, confidence = excluded.confidence, reason = excluded.reason, created_at = excluded.created_at, expires_at = excluded.expires_at`)
      .bind(workspace, prefix, entry.status, entry.accountId ?? null, entry.companyName ?? null, entry.domain ?? null, entry.via ?? null, entry.confidence ?? 0, entry.reason ?? null, now, addMs(now, days * DAY)).run();
  }

  // info: {ip?, asn?, asOrganization?, country?, clickToken?}. options: {intent: {pages, intentScore}, allowPaid = true,
  // remember = false}. → {status: 'resolved' | 'unresolved' | 'unresolvable', method, confidence, accountId, contactId,
  // companyName, domain, organisation, networkClass, reason, prefix, costMicros, paid: {attempted, found}, candidate, trail}.
  async function resolve(workspace, info, {intent = null, allowPaid = true, remember = false, config} = {}) {
    const cfg = config ?? await ctx.config(workspace);
    const r = {status: 'unresolved', method: null, confidence: 0, accountId: null, contactId: null, companyName: null, domain: null, organisation: null,
      networkClass: null, reason: null, prefix: null, costMicros: 0, paid: {attempted: false, found: false}, candidate: null, trail: []};
    const step = (name, outcome, extra = {}) => r.trail.push({step: name, outcome, ...extra});
    const resolved = (account, method, confidence, extra = {}) => Object.assign(r, {status: 'resolved', method, confidence: round(confidence), accountId: account.id,
      companyName: extra.companyName ?? account.name, domain: account.domain ?? extra.domain ?? null, reason: null}, extra.patch ?? {});
    const asn = normaliseAsn(info.asn), org = organisationName(info.asOrganization);

    // 1. a signed first-party click token: the contact (and so the account) is known.
    if (cfg.clickTokens.enabled && info.clickToken) {
      const t = await keys.verifyToken(workspace, info.clickToken);
      if (!t.valid) step('click_token', t.reason);
      else {
        const contact = await liveRecord('contact', workspace, t.contactId);
        const account = contact?.accountId ? await liveRecord('account', workspace, contact.accountId) : null;
        if (!contact) step('click_token', 'contact_gone');
        else {
          r.contactId = contact.id;
          if (account) { step('click_token', 'matched'); return resolved(account, 'click_token', cfg.resolution.tokenConfidence); }
          step('click_token', 'contact_without_account');
        }
      }
    }

    // 2. the network: a private address names no company; an ISP, hosting, mobile, VPN or education network is unresolvable
    // (never guessed); a business network's organisation name is matched to an account.
    const ip = info.ip ? parseIp(info.ip) : null;
    if (info.ip && !ip) step('network', 'invalid_ip');
    if (ip && !isPublicIp(ip)) { step('network', 'private_ip'); return Object.assign(r, {status: 'unresolvable', reason: 'private_ip'}); }
    if (ip) r.prefix = prefixOf(ip, cfg.prefix);
    const network = classifyNetwork({asn, asOrganization: org}, cfg.network);
    r.networkClass = network.class;
    r.organisation = org || null;
    if (network.class !== 'unknown' && network.class !== 'business') {
      step('network', network.class, {via: network.via, matched: network.matched});
      return Object.assign(r, {status: 'unresolvable', reason: network.class});
    }
    if (network.class === 'business' && org) {
      const m = await matchCompany(workspace, {name: org}, cfg);
      const confidence = m.confidence * cfg.resolution.orgMatchFactor;
      if (m.accountId && confidence >= cfg.resolution.minConfidence) {
        const account = await liveRecord('account', workspace, m.accountId);
        if (account) {
          step('asn_org', 'matched', {match: m.method, confidence: round(confidence)});
          if (remember) await writeCache(workspace, cfg, r.prefix, {status: 'resolved', accountId: account.id, via: 'asn_org', confidence});
          return resolved(account, 'asn_org', confidence);
        }
      }
      if (m.accountId) { r.candidate = {accountId: m.accountId, confidence: round(confidence), method: m.method}; r.reason = 'low_confidence'; step('asn_org', 'low_confidence', {confidence: round(confidence)}); }
      else { r.reason = m.ambiguous ? 'ambiguous_match' : 'no_account_match'; step('asn_org', r.reason); }
    } else if (network.class === 'unknown') step('network', 'no_network_info');
    if (!ip && network.class === 'unknown' && !r.contactId) return Object.assign(r, {status: 'unresolvable', reason: 'no_network_info'});
    if (!ip) { r.reason ??= 'contact_without_account'; return r; }

    // 3. a previous resolution of the same network prefix.
    const cached = await ctx.db.prepare('SELECT * FROM gtm_visitors_cache WHERE workspace_id = ? AND prefix = ? AND expires_at > ?').bind(workspace, r.prefix, ctx.now()).first();
    let negative = false;
    if (cached) {
      if (cached.status === 'resolved' && org) step('cache', 'skipped_organisation_known'); // a prefix says nothing about a network whose organisation we were told
      else if (cached.status === 'resolved') {
        const account = await liveRecord('account', workspace, cached.account_id);
        const confidence = cached.confidence * cfg.resolution.cacheDiscount;
        if (account && confidence >= cfg.resolution.minConfidence) { step('cache', 'hit', {via: cached.via_method}); return resolved(account, 'cache', confidence); }
        step('cache', account ? 'low_confidence' : 'account_gone');
      } else {
        negative = true;
        if (cached.company_name || cached.company_domain) { // a company we found before but had no account for: the CRM may have it now
          const m = await matchCompany(workspace, {name: cached.company_name, domain: cached.company_domain}, cfg);
          const account = m.accountId ? await liveRecord('account', workspace, m.accountId) : null;
          const confidence = cached.confidence * Math.min(1, m.confidence) * cfg.resolution.cacheDiscount;
          if (account && confidence >= cfg.resolution.minConfidence) { step('cache', 'hit_negative_now_matched'); return resolved(account, 'cache', confidence); }
          Object.assign(r, {companyName: cached.company_name, domain: cached.company_domain});
        }
        r.reason = cached.reason ?? 'no_company';
        step('cache', 'negative', {reason: r.reason});
      }
    } else step('cache', 'miss');

    // 4. the paid lookup, only when the session earns it.
    const gate = (() => {
      if (!allowPaid) return 'paid_not_allowed';
      if (!cfg.paid.enabled) return 'paid_disabled';
      if (negative) return 'negative_cache';
      if (cfg.paid.requireIntent) {
        const pages = intent?.pages ?? 0, score = intent?.intentScore ?? 0;
        const ok = (cfg.paid.minPages !== null && pages >= cfg.paid.minPages) || (cfg.paid.minIntentScore !== null && score >= cfg.paid.minIntentScore);
        if (!ok) return 'not_enough_intent';
      }
      return null;
    })();
    if (gate) { step('ip_lookup', 'skipped', {why: gate}); r.reason ??= gate === 'paid_not_allowed' || gate === 'paid_disabled' ? gate : gate === 'negative_cache' ? 'no_company' : gate; return r; }
    const enrichment = optional('enrichment');
    if (!enrichment) { step('ip_lookup', 'skipped', {why: 'no_provider'}); r.reason ??= 'no_provider'; return r; }
    const today = await paidToday(workspace);
    if (today.count >= cfg.paid.maxPerDay || today.costMicros >= cfg.paid.dailyBudgetMicros) { step('ip_lookup', 'skipped', {why: 'daily_cap'}); r.reason ??= 'paid_daily_cap'; return r; }
    r.paid.attempted = true;
    await ledger(workspace, 1, 0);                               // counted before the call: concurrent callers see it
    let result;
    try { result = await enrichment.lookup(workspace, cfg.paid.capability, {ip: canonicalIp(ip)}, {budgetMicros: cfg.paid.budgetMicros}); }
    catch (error) { step('ip_lookup', 'error', {error: clean(error?.message, 120)}); r.reason = 'lookup_failed'; return r; }
    r.costMicros = result.costMicros ?? 0;
    if (!result.providersTried?.length) { await ledger(workspace, -1, 0); r.paid.attempted = false; step('ip_lookup', 'skipped', {why: 'no_provider'}); r.reason ??= 'no_provider'; return r; }
    if (r.costMicros) await ledger(workspace, 0, r.costMicros);
    const name = clean(result.data?.name, 200) || null, domain = clean(result.data?.domain, 200).toLowerCase() || null;
    const providerConfidence = Math.max(result.fields?.domain?.confidence ?? 0, result.fields?.name?.confidence ?? 0);
    if (!result.found || (!name && !domain)) {
      step('ip_lookup', 'no_company', {costMicros: r.costMicros});
      r.reason = 'no_company';
      if (remember) await writeCache(workspace, cfg, r.prefix, {status: 'negative', reason: 'no_company'});
      return r;
    }
    r.paid.found = true;
    Object.assign(r, {companyName: name, domain});
    const m = await matchCompany(workspace, {name, domain}, cfg);
    let account = m.accountId ? await liveRecord('account', workspace, m.accountId) : null;
    let confidence = providerConfidence * Math.min(1, m.confidence);
    if (!account && cfg.resolution.createAccounts && (name || domain)) {
      account = (await ctx.kernel.accounts.upsert(workspace, {name: name ?? domain, ...(domain ? {domain} : {}), source: 'visitors'})).account;
      confidence = providerConfidence;
      step('ip_lookup', 'account_created');
    }
    if (account && confidence >= cfg.resolution.minConfidence) {
      step('ip_lookup', 'matched', {confidence: round(confidence), costMicros: r.costMicros});
      if (remember) await writeCache(workspace, cfg, r.prefix, {status: 'resolved', accountId: account.id, companyName: name, domain, via: 'ip_lookup', confidence});
      return resolved(account, 'ip_lookup', confidence, {companyName: name ?? account.name});
    }
    if (account) { r.candidate = {accountId: account.id, confidence: round(confidence), method: m.method}; r.reason = 'low_confidence'; step('ip_lookup', 'low_confidence', {confidence: round(confidence)}); }
    else { r.reason = 'company_not_in_crm'; step('ip_lookup', 'company_not_in_crm'); }
    if (remember) await writeCache(workspace, cfg, r.prefix, {status: 'negative', companyName: name, domain, confidence: providerConfidence, reason: r.reason});
    return r;
  }

  return {resolve, liveRecord, matchCompany};
}
