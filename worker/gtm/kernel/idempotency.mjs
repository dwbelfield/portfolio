// Idempotency-Key on write routes. The first request with a key stores (workspace, actor, key, route) with a hash of
// the request and, once answered, the response, for 24 hours. A repeat with the same request gets the stored response
// (header Idempotent-Replayed: true); a repeat with a different body is 409 idempotency_mismatch; a repeat while the
// first is still running is 409 idempotency_in_progress. 5xx answers are not stored (the client may retry). Expired
// records are pruned by tick().
import {GtmError} from './errors.mjs';
import {sha256Hex} from './crypto.mjs';
import {addMs, HOUR} from './time.mjs';

export const IDEMPOTENCY_TTL = 24 * HOUR;
const MAX_STORED = 256 * 1024;
export const KEY_PATTERN = /^[\x21-\x7e]{1,255}$/;

export function createIdempotency(k) {
  const {db} = k;
  return {
    // → {id} for a fresh request, or {replay: {status, body}}. Throws 409 on a mismatch or a request still running.
    async begin({workspace, actorId, key, route, request}) {
      if (!KEY_PATTERN.test(key)) throw new GtmError(400, 'invalid_input', 'Idempotency-Key must be 1 to 255 visible ASCII characters');
      const hash = await sha256Hex(request), now = k.now();
      for (let attempt = 0; attempt < 2; attempt++) {
        const id = k.id('idm');
        const inserted = await db.prepare(`INSERT OR IGNORE INTO gtm_idempotency (id, workspace_id, actor_id, idem_key, route, request_hash, status, created_at, expires_at)
          VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`).bind(id, workspace, actorId, key, route, hash, now, addMs(now, IDEMPOTENCY_TTL)).run();
        if (inserted.meta.changes) return {id};
        const row = await db.prepare('SELECT * FROM gtm_idempotency WHERE workspace_id = ? AND actor_id = ? AND idem_key = ? AND route = ?').bind(workspace, actorId, key, route).first();
        if (!row) continue;
        if (row.expires_at <= now) { await db.prepare('DELETE FROM gtm_idempotency WHERE id = ?').bind(row.id).run(); continue; }
        if (row.request_hash !== hash) throw new GtmError(409, 'idempotency_mismatch', 'This Idempotency-Key was used with a different request');
        if (row.status !== 'done') throw new GtmError(409, 'idempotency_in_progress', 'A request with this Idempotency-Key is still being processed; retry shortly');
        return {replay: {status: row.response_status, body: row.response_body}};
      }
      throw new GtmError(409, 'idempotency_in_progress', 'A request with this Idempotency-Key is still being processed; retry shortly');
    },
    // Stores the answer (status < 500), or forgets the key so a retry runs again.
    async finish(id, status, body) {
      if (status >= 500 || new TextEncoder().encode(body ?? '').length > MAX_STORED) {
        if (status < 500) k.ports.logger.warn('idempotency: response too large to store; the key is not kept', {id});
        await db.prepare('DELETE FROM gtm_idempotency WHERE id = ?').bind(id).run();
        return;
      }
      await db.prepare(`UPDATE gtm_idempotency SET status = 'done', response_status = ?, response_body = ? WHERE id = ?`).bind(status, body ?? '', id).run();
    },
    async prune(now, limit = 500) {
      const result = await db.prepare('DELETE FROM gtm_idempotency WHERE id IN (SELECT id FROM gtm_idempotency WHERE expires_at <= ? LIMIT ?)').bind(now, limit).run();
      return result.meta.changes;
    },
  };
}
