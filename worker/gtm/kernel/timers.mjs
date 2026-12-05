// Durable timers: "call me back at this time" for SLA clocks, out-of-office returns, warmup steps, sequence steps.
// One timer per (workspace, module, key): set() again replaces it. When it is due, tick() calls the owning module's
// onTimer(timer, ctx); success deletes it, a throw retries it (1, 5, 30 min, 2 h) and after 5 attempts marks it dead.
// A handler may set() the same key again to reschedule, to any time (the lease time included): the new due time survives
// the handler's completion. The claim is a lease token (the row's due_at moved to now + LEASE together with attempts + 1);
// set() resets attempts to 0, so the post-handler delete or retry applies only while the row still carries that token.
import * as v from './validate.mjs';
import {notFound} from './errors.mjs';
import {parseObject, toJson} from './json.mjs';
import {addMs, MINUTE, HOUR} from './time.mjs';

const MAX_ATTEMPTS = 5;
const BACKOFF = [MINUTE, 5 * MINUTE, 30 * MINUTE, 2 * HOUR];
const LEASE = 5 * MINUTE;

export const timerFromRow = row => row && {
  id: row.id, workspaceId: row.workspace_id, module: row.module, key: row.timer_key, dueAt: row.due_at, payload: parseObject(row.payload),
  status: row.status, attempts: row.attempts, lastError: row.last_error, createdAt: row.created_at, updatedAt: row.updated_at,
};

// modules: Map(name → module); handlerFor(name): the module's onTimer bound to its ctx, or undefined.
export function createTimers(k, modules) {
  const {db} = k;
  const checkModule = name => { if (!modules.has(name)) throw notFound('Module ' + name); return name; };

  const service = {
    // {module, key, dueAt, payload?} → the timer.
    async set(workspace, {module, key, dueAt, payload = {}}) {
      v.workspaceId(workspace);
      checkModule(module);
      const cleanKey = v.string(key, 'key', {max: 200}), due = v.timestamp(dueAt, 'dueAt'), now = k.now();
      await db.prepare(`INSERT INTO gtm_timers (id, workspace_id, module, timer_key, due_at, payload, status, attempts, last_error, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, '', ?, ?)
        ON CONFLICT (workspace_id, module, timer_key) DO UPDATE SET due_at = excluded.due_at, payload = excluded.payload, status = 'pending', attempts = 0,
          last_error = '', updated_at = excluded.updated_at`).bind(k.id('tmr'), workspace, module, cleanKey, due, toJson(payload, {name: 'timer payload'}), now, now).run();
      return service.get(workspace, module, cleanKey);
    },
    async get(workspace, module, key) {
      v.workspaceId(workspace);
      return timerFromRow(await db.prepare('SELECT * FROM gtm_timers WHERE workspace_id = ? AND module = ? AND timer_key = ?').bind(workspace, module, key).first());
    },
    // → true if there was one.
    async cancel(workspace, module, key) {
      v.workspaceId(workspace);
      const result = await db.prepare('DELETE FROM gtm_timers WHERE workspace_id = ? AND module = ? AND timer_key = ?').bind(workspace, module, key).run();
      return result.meta.changes > 0;
    },
    // A module's timers in a workspace, soonest first. Filters: status, keyPrefix.
    async list(workspace, module, {status, keyPrefix, limit = 200} = {}) {
      v.workspaceId(workspace);
      const where = ['workspace_id = ?', 'module = ?'], params = [workspace, module];
      if (status) { where.push('status = ?'); params.push(status); }
      if (keyPrefix) { where.push('substr(timer_key, 1, ?) = ?'); params.push(keyPrefix.length, keyPrefix); }
      const rows = (await db.prepare(`SELECT * FROM gtm_timers WHERE ${where.join(' AND ')} ORDER BY due_at, id LIMIT ?`).bind(...params, Math.min(Number(limit) || 200, 1000)).all()).results;
      return rows.map(timerFromRow);
    },

    // Runs due timers (all workspaces). handlerFor(module) gives (timer) => Promise. Called by tick().
    async runDue(now, handlerFor, limit = 100) {
      const due = (await db.prepare(`SELECT * FROM gtm_timers WHERE status = 'pending' AND due_at <= ? ORDER BY due_at LIMIT ?`).bind(now, limit).all()).results;
      let fired = 0, failed = 0;
      for (const row of due) {
        const leased = addMs(now, LEASE), claimed = row.attempts + 1;
        const claim = await db.prepare(`UPDATE gtm_timers SET due_at = ?, attempts = ?, updated_at = ? WHERE id = ? AND status = 'pending' AND due_at = ? AND attempts = ?`)
          .bind(leased, claimed, now, row.id, row.due_at, row.attempts).run();
        if (!claim.meta.changes) continue;
        // The lease token: (due_at, attempts) as claimed. set() resets attempts to 0, so a handler's reschedule (even to
        // exactly the lease time) no longer matches and survives; a later claim (lease expired) changes both.
        const holdsLease = 'id = ? AND due_at = ? AND attempts = ?', lease = [row.id, leased, claimed];
        const timer = timerFromRow({...row, attempts: claimed}), handler = handlerFor(row.module);
        try {
          if (!handler) throw new Error('module ' + row.module + ' has no onTimer handler installed');
          await handler(timer);
          await db.prepare('DELETE FROM gtm_timers WHERE ' + holdsLease).bind(...lease).run();
          fired++;
        } catch (error) {
          failed++;
          const dead = timer.attempts >= MAX_ATTEMPTS, message = String(error?.message ?? error).slice(0, 1000);
          k.ports.logger.error('timer failed', {timer: row.id, module: row.module, key: row.timer_key, attempts: timer.attempts, error});
          await db.prepare('UPDATE gtm_timers SET status = ?, due_at = ?, last_error = ?, updated_at = ? WHERE ' + holdsLease)
            .bind(dead ? 'dead' : 'pending', dead ? now : addMs(now, BACKOFF[Math.min(timer.attempts - 1, BACKOFF.length - 1)]), message, now, ...lease).run();
          if (dead) await k.alerts().raise(row.workspace_id, {module: 'kernel', severity: 'warning', title: 'A timer gave up',
            body: row.module + ' timer ' + row.timer_key + ' failed ' + timer.attempts + ' times: ' + message, dedupeKey: 'timer-dead:' + row.id + ':' + row.created_at, data: {module: row.module, key: row.timer_key}});
        }
      }
      return {fired, failed};
    },
  };
  return service;
}
