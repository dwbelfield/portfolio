// Engine-wide rate limits: a minimum interval between uses of one key, shared by EVERY workspace of the engine (the
// one kernel store that crosses workspaces). For politeness toward outside hosts (research's per-host fetch interval)
// where per-workspace state would let N tenants hit one host N times as often. Rows hold only the module, the key and
// a time (keys must not be personal data); workspace_id is always '*'. tick prunes rows long past their time.
import * as v from './validate.mjs';
import {notFound} from './errors.mjs';
import {addMs, DAY} from './time.mjs';

const ENGINE = '*';

export function createRateLimits(k, modules) {
  const {db} = k;
  const check = (module, key) => {
    if (!modules.has(module)) throw notFound('Module ' + module);
    return v.string(key, 'key', {max: 300});
  };
  const get = (module, key) => db.prepare('SELECT next_allowed_at FROM gtm_rate_limits WHERE workspace_id = ? AND module = ? AND limit_key = ?').bind(ENGINE, module, key).first();
  return {
    // When the key may next be used: an ISO time, or null when it is free now.
    async peek({module, key}) {
      const clean = check(module, key), row = await get(module, clean), now = k.now();
      return row && row.next_allowed_at > now ? row.next_allowed_at : null;
    },
    // Takes the slot when it is free (atomically: one caller wins a race) and holds it for intervalMs.
    // → {allowed: true, until} | {allowed: false, until (when it frees)}.
    async take({module, key, intervalMs}) {
      const clean = check(module, key), ms = v.integer(intervalMs, 'intervalMs', {min: 0, max: 7 * DAY}), now = k.now(), until = addMs(now, ms);
      const result = await db.prepare(`INSERT INTO gtm_rate_limits (workspace_id, module, limit_key, next_allowed_at, updated_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (workspace_id, module, limit_key) DO UPDATE SET next_allowed_at = excluded.next_allowed_at, updated_at = excluded.updated_at
        WHERE gtm_rate_limits.next_allowed_at <= ?`).bind(ENGINE, module, clean, until, now, now).run();
      if (result.meta.changes) return {allowed: true, until};
      return {allowed: false, until: (await get(module, clean))?.next_allowed_at ?? now};
    },
    // Rows whose time passed a day ago (bounded).
    async prune(now, limit = 500) {
      return (await db.prepare(`DELETE FROM gtm_rate_limits WHERE rowid IN (SELECT rowid FROM gtm_rate_limits WHERE next_allowed_at <= ? LIMIT ?)`).bind(addMs(now, -DAY), limit).run()).meta.changes;
    },
  };
}
