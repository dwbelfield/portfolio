// visitors: real-time rep alerts. Rules decide WHY an account's visit matters; cool-downs, daily caps, quiet hours and a
// digest mode decide WHETHER and WHEN the owner hears about it. Alerts go through the kernel alerts outbox (never mail).
// An alert names the company, the pages and the reasons, and says plainly that the match is company-level.
import {addMs, MINUTE, DAY, HOUR} from '../index.mjs';
import {isQuiet} from './net.mjs';

const SEVERITY_RANK = {info: 0, warning: 1, critical: 2};
const maxSeverity = list => list.reduce((best, s) => (SEVERITY_RANK[s] > SEVERITY_RANK[best] ? s : best), 'info');
const dayStart = nowIso => nowIso.slice(0, 10) + 'T00:00:00.000Z';

export function createAlerts(ctx) {
  const db = ctx.db;

  async function hasOpenOpportunity(workspace, account) {
    if (await db.prepare('SELECT 1 AS ok FROM gtm_visitors_opps WHERE workspace_id = ? AND account_id = ? AND open = 1 LIMIT 1').bind(workspace, account.id).first()) return true;
    return account.lifecycleStage === 'opportunity';
  }

  async function tierOf(workspace, account) {
    const icp = ctx.engine.optional('icp');
    if (typeof icp?.tierOf !== 'function') return null;
    try {
      const answer = await icp.tierOf(workspace, account.id);
      const tier = typeof answer === 'string' ? answer : answer?.tier;
      return tier ? String(tier) : null;
    } catch (error) { ctx.log.warn('visitors: icp.tierOf failed', {error}); return null; }
  }

  // The reason text of each rule type, or null when the rule does not apply to this session.
  async function check(workspace, rule, {session, account, cfg, now}) {
    const pages = session.pageViews, topPages = session.pages.filter(p => p.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, 3).map(p => p.path);
    switch (rule.type) {
      case 'owned_account': return account.ownerId ? 'an account you own' : null;
      case 'high_intent_page': return session.highIntentHits >= (rule.minHits ?? 1) ? 'viewed high-intent pages' + (topPages.length ? ' (' + topPages.join(', ') + ')' : '') : null;
      case 'target_account': {
        const t = cfg.alerts.targetAccounts, listed = t.accountIds.includes(account.id) || (account.domain && t.domains.includes(account.domain));
        return listed && pages >= (rule.minPages ?? 1) ? 'a target account' : null;
      }
      case 'icp_tier': {
        if (pages < (rule.minPages ?? 1)) return null;
        const tier = await tierOf(workspace, account);
        return tier && (rule.tiers ?? ['A', 'B']).includes(tier) ? 'ICP tier ' + tier : null;
      }
      case 'open_opportunity': return pages >= (rule.minPages ?? 1) && await hasOpenOpportunity(workspace, account) ? 'has an open opportunity' : null;
      case 'first_visit': {
        if (pages < (rule.minPages ?? 1)) return null;
        const days = rule.days ?? 30;
        const prior = await db.prepare('SELECT 1 AS ok FROM gtm_visitors_sessions WHERE workspace_id = ? AND account_id = ? AND id <> ? AND started_at >= ? LIMIT 1')
          .bind(workspace, account.id, session.id, addMs(now, -days * DAY)).first();
        return prior ? null : `first visit in ${days} days`;
      }
      case 'visit_surge': {
        const windowMs = (rule.windowHours ?? 24) * HOUR, baselineMs = (rule.baselineDays ?? 14) * DAY;
        const recent = (await db.prepare('SELECT COUNT(*) AS n FROM gtm_visitors_sessions WHERE workspace_id = ? AND account_id = ? AND started_at >= ?').bind(workspace, account.id, addMs(now, -windowMs)).first()).n;
        if (recent < (rule.minSessions ?? 3)) return null;
        const before = (await db.prepare('SELECT COUNT(*) AS n FROM gtm_visitors_sessions WHERE workspace_id = ? AND account_id = ? AND started_at >= ? AND started_at < ?')
          .bind(workspace, account.id, addMs(now, -windowMs - baselineMs), addMs(now, -windowMs)).first()).n;
        const usual = before / (baselineMs / windowMs);
        if (usual > 0 && recent < (rule.factor ?? 2) * usual) return null;
        return `${recent} sessions in the last ${rule.windowHours ?? 24}h` + (usual > 0 ? ` (usually ${Math.round(usual * 10) / 10})` : ' (none before)');
      }
      default: return null;
    }
  }

  const count = async (sql, ...params) => (await db.prepare(sql).bind(...params).first()).n;

  // Decide and deliver (or queue) the alert for a resolved session. Never throws into the visit.
  // → {status: 'sent' | 'queued' | 'none' | reason, alertId?, rules?}
  async function evaluate(workspace, cfg, session, account) {
    const a = cfg.alerts;
    if (!a.enabled) return {status: 'disabled'};
    const owner = account.ownerId ?? null, target = owner ? a.targetTemplate.replaceAll('{ownerId}', owner) : a.unownedTarget;
    if (!target) return {status: 'no_owner'};
    const now = ctx.now(), matched = [];
    for (const rule of a.rules) {
      if (!rule.enabled) continue;
      const cutoff = addMs(now, -(rule.cooldownMinutes ?? a.cooldownMinutes) * MINUTE), tag = ',' + rule.id + ',';
      const cooled = await db.prepare('SELECT 1 AS ok FROM gtm_visitors_alerts WHERE workspace_id = ? AND account_id = ? AND instr(rule_ids, ?) > 0 AND (created_at > ? OR session_id = ?) LIMIT 1')
        .bind(workspace, account.id, tag, cutoff, session.id).first();
      if (cooled) continue;
      const reason = await check(workspace, rule, {session, account, cfg, now});
      if (reason) matched.push({rule, reason});
    }
    if (!matched.length) return {status: 'none'};
    const today = dayStart(now);
    if (await count('SELECT COUNT(*) AS n FROM gtm_visitors_alerts WHERE workspace_id = ? AND account_id = ? AND created_at >= ?', workspace, account.id, today) >= a.maxPerAccountPerDay) return {status: 'account_cap'};
    const ownerCapped = await count('SELECT COUNT(*) AS n FROM gtm_visitors_alerts WHERE workspace_id = ? AND target = ? AND created_at >= ?', workspace, target, today) >= a.maxPerOwnerPerDay;

    const reasons = matched.map(m => m.reason), pageList = session.pages.slice(0, 5).map(p => p.path);
    const via = {click_token: 'a tracked email link we sent', asn_org: 'the network organisation', ip_lookup: 'a paid IP-to-company lookup', cache: 'a cached earlier match'}[session.method] ?? session.method;
    const id = ctx.id('vat');
    const row = {id, workspace_id: workspace, account_id: account.id, session_id: session.id, owner_id: owner, target, rule_ids: ',' + matched.map(m => m.rule.id).join(',') + ',',
      severity: maxSeverity(matched.map(m => m.rule.severity ?? 'info')), title: `${account.name} is on your site: ${reasons[0]}`,
      why: reasons.join('; '), body: [`Why: ${reasons.join('; ')}.`, `Pages: ${pageList.join(', ') || 'none'} (${session.pageViews} page views, ${session.highIntentHits} high-intent).`,
        `Matched by ${via}, confidence ${Math.round(session.confidence * 100)}%. This is a company-level match: the visitor is not identified.`].join('\n'),
      status: 'queued', kernel_alert_id: null, created_at: now, delivered_at: null};
    await db.prepare(`INSERT INTO gtm_visitors_alerts (id, workspace_id, account_id, session_id, owner_id, target, rule_ids, severity, title, why, body, status, kernel_alert_id, created_at, delivered_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...Object.values(row)).run();
    const ruleIds = matched.map(m => m.rule.id);
    if (a.mode === 'digest' || isQuiet(a.quietHours, now) || ownerCapped) return {status: 'queued', alertId: id, rules: ruleIds, why: ownerCapped ? 'owner_cap' : a.mode === 'digest' ? 'digest' : 'quiet_hours'};
    try {
      const alert = await ctx.kernel.alerts.raise(workspace, {module: 'visitors', severity: row.severity, title: row.title, body: row.body, target,
        data: {accountId: account.id, ownerId: owner, sessionId: session.id, rules: ruleIds, pages: pageList, method: session.method, confidence: session.confidence}, dedupeKey: 'visitors:alert:' + id});
      await db.prepare(`UPDATE gtm_visitors_alerts SET status = 'sent', kernel_alert_id = ?, delivered_at = ? WHERE id = ? AND workspace_id = ?`).bind(alert.id, now, id, workspace).run();
      return {status: 'sent', alertId: id, rules: ruleIds};
    } catch (error) {
      ctx.log.warn('visitors: alert delivery failed; kept for the next digest', {error});
      return {status: 'queued', alertId: id, rules: ruleIds, why: 'delivery_failed'};
    }
  }

  // Tick: deliver queued alerts as one digest per target, once quiet hours are over (and, in digest mode, the digest
  // interval has passed). Bounded: at most 200 queued rows per call.
  async function flushQueued(workspace, cfg, now) {
    const a = cfg.alerts;
    const queued = (await db.prepare(`SELECT * FROM gtm_visitors_alerts WHERE workspace_id = ? AND status = 'queued' ORDER BY created_at, id LIMIT 200`).bind(workspace).all()).results;
    if (!queued.length || isQuiet(a.quietHours, now)) return {digests: 0, alerts: 0};
    if (a.mode === 'digest') {
      const last = (await db.prepare(`SELECT MAX(delivered_at) AS at FROM gtm_visitors_alerts WHERE workspace_id = ? AND status = 'digested'`).bind(workspace).first()).at;
      if (last && Date.parse(now) < Date.parse(last) + a.digest.everyMinutes * MINUTE) return {digests: 0, alerts: 0};
    }
    const byTarget = new Map();
    for (const row of queued) byTarget.set(row.target, [...(byTarget.get(row.target) ?? []), row]);
    let digests = 0, alerts = 0;
    for (const [target, rows] of byTarget) {
      const shown = rows.slice(0, a.digest.maxItems), more = rows.length - shown.length;
      const lines = shown.map(r => `- ${r.title} [${r.why}]`);
      try {
        const alert = await ctx.kernel.alerts.raise(workspace, {module: 'visitors', severity: maxSeverity(rows.map(r => r.severity)),
          title: `Website visitors: ${rows.length} account${rows.length === 1 ? '' : 's'} worth a look`,
          body: lines.join('\n') + (more > 0 ? `\n…and ${more} more.` : '') + '\nCompany-level matches only: no individual is identified.', target,
          data: {alertIds: rows.map(r => r.id), accountIds: [...new Set(rows.map(r => r.account_id))]}, dedupeKey: 'visitors:digest:' + rows[0].id});
        for (const r of rows) await db.prepare(`UPDATE gtm_visitors_alerts SET status = 'digested', kernel_alert_id = ?, delivered_at = ? WHERE id = ? AND workspace_id = ? AND status = 'queued'`).bind(alert.id, now, r.id, workspace).run();
        digests++; alerts += rows.length;
      } catch (error) { ctx.log.warn('visitors: digest delivery failed; retrying next tick', {error}); }
    }
    return {digests, alerts};
  }

  return {evaluate, flushQueued};
}
