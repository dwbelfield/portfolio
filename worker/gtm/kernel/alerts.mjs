// The alerts outbox. raise() stores the alert, then tries to deliver it through the notifier port at once; an alert
// that could not be delivered (no notifier, or it threw) stays pending and tick() retries it with backoff, up to 6
// attempts. A dedupeKey makes raise() idempotent within the workspace: the same key returns the first alert.
import * as v from './validate.mjs';
import {parseObject, toJson} from './json.mjs';
import {keyset, pageOf} from './cursor.mjs';
import {addMs, MINUTE, HOUR} from './time.mjs';

export const SEVERITIES = ['info', 'warning', 'critical'];
const MAX_ATTEMPTS = 6;
const BACKOFF = [MINUTE, 5 * MINUTE, 15 * MINUTE, HOUR, 4 * HOUR];

export const alertFromRow = row => row && {
  id: row.id, workspaceId: row.workspace_id, module: row.module, severity: row.severity, title: row.title, body: row.body, data: parseObject(row.data),
  target: row.target, dedupeKey: row.dedupe_key, status: row.status, attempts: row.attempts, lastError: row.last_error,
  nextAttemptAt: row.next_attempt_at, createdAt: row.created_at, sentAt: row.sent_at,
};

export function createAlerts(k) {
  const {db} = k;

  // One delivery attempt; never throws. → the alert as it now stands.
  async function deliver(alert) {
    const now = k.now(), notifier = k.ports.notifier;
    if (!notifier) return alert;
    try {
      await notifier.notify({id: alert.id, workspace: alert.workspaceId, module: alert.module, severity: alert.severity, title: alert.title,
        body: alert.body, data: alert.data, target: alert.target, createdAt: alert.createdAt});
      await db.prepare(`UPDATE gtm_alerts SET status = 'sent', attempts = attempts + 1, sent_at = ?, last_error = '' WHERE id = ?`).bind(now, alert.id).run();
      return {...alert, status: 'sent', attempts: alert.attempts + 1, sentAt: now, lastError: ''};
    } catch (error) {
      const attempts = alert.attempts + 1, dead = attempts >= MAX_ATTEMPTS, message = String(error?.message ?? error).slice(0, 1000);
      const next = dead ? now : addMs(now, BACKOFF[Math.min(attempts - 1, BACKOFF.length - 1)]);
      k.ports.logger.warn('alert delivery failed', {alert: alert.id, attempts, error});
      await db.prepare('UPDATE gtm_alerts SET status = ?, attempts = ?, last_error = ?, next_attempt_at = ? WHERE id = ?')
        .bind(dead ? 'dead' : 'pending', attempts, message, next, alert.id).run();
      return {...alert, status: dead ? 'dead' : 'pending', attempts, lastError: message, nextAttemptAt: next};
    }
  }

  const service = {
    // input: {module, severity = 'info', title, body?, data?, target?, dedupeKey?}. target is passed to the notifier
    // as is (a channel name, a user id: the host's notifier decides). → the alert, with status 'sent' or 'pending'.
    async raise(workspace, input) {
      v.workspaceId(workspace);
      v.object(input, 'alert');
      const now = k.now(), id = k.id('alr');
      const row = {
        id, workspace_id: workspace, module: v.string(input.module, 'module', {max: 40}), severity: v.oneOf(input.severity ?? 'info', 'severity', SEVERITIES),
        title: v.string(input.title, 'title', {max: 200}), body: v.string(input.body, 'body', {optional: true, max: 4000}) ?? '',
        data: toJson(input.data ?? {}, {name: 'alert data', maxBytes: 16 * 1024}), target: v.string(input.target, 'target', {optional: true, max: 200}) ?? null,
        dedupe_key: v.string(input.dedupeKey, 'dedupeKey', {optional: true, max: 300}) ?? null, status: 'pending', attempts: 0, last_error: '',
        next_attempt_at: now, created_at: now, sent_at: null,
      };
      const result = await db.prepare(`INSERT OR IGNORE INTO gtm_alerts (id, workspace_id, module, severity, title, body, data, target, dedupe_key, status, attempts, last_error, next_attempt_at, created_at, sent_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...Object.values(row)).run();
      if (!result.meta.changes) return {...alertFromRow(await db.prepare('SELECT * FROM gtm_alerts WHERE workspace_id = ? AND dedupe_key = ?').bind(workspace, row.dedupe_key).first()), duplicate: true};
      return deliver(alertFromRow(row));
    },

    // Delivers pending alerts that are due (all workspaces). Called by tick(). → {attempted, sent}.
    async flush(now = k.now(), limit = 50) {
      if (!k.ports.notifier) return {attempted: 0, sent: 0};
      const due = (await db.prepare(`SELECT * FROM gtm_alerts WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY next_attempt_at LIMIT ?`).bind(now, limit).all()).results;
      let attempted = 0, sent = 0;
      for (const row of due) {
        // Claim it, so overlapping ticks do not both send.
        const claim = await db.prepare(`UPDATE gtm_alerts SET next_attempt_at = ? WHERE id = ? AND status = 'pending' AND next_attempt_at = ?`).bind(addMs(now, 5 * MINUTE), row.id, row.next_attempt_at).run();
        if (!claim.meta.changes) continue;
        attempted++;
        if ((await deliver(alertFromRow(row))).status === 'sent') sent++;
      }
      return {attempted, sent};
    },

    // Newest first. Filters: status, module, severity.
    async list(workspace, {status, module, severity, limit, cursor} = {}) {
      v.workspaceId(workspace);
      const where = ['workspace_id = ?'], params = [workspace];
      if (status) { where.push('status = ?'); params.push(status); }
      if (module) { where.push('module = ?'); params.push(module); }
      if (severity) { where.push('severity = ?'); params.push(severity); }
      const page = keyset({cursor, columns: ['created_at', 'id'], direction: 'desc', limit});
      const rows = (await db.prepare(`SELECT * FROM gtm_alerts WHERE ${where.join(' AND ')}${page.and} ORDER BY ${page.orderBy} LIMIT ?`)
        .bind(...params, ...page.params, page.limit + 1).all()).results;
      return pageOf(rows, page.limit, r => [r.created_at, r.id], alertFromRow);
    },
  };
  return service;
}
