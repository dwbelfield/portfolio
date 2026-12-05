// The event log and in-process bus.
//
// emit() appends one row to gtm_events (append-only; rows are never updated except dispatched_at), then calls every
// matching subscriber in module order, awaiting each. Delivery semantics, precisely:
// - The event is durable before any subscriber runs. A subscriber that throws does not stop the others, does not
//   fail the emit, and is recorded in gtm_event_failures; engine.tick() retries it with backoff (1 min, 5 min, 30 min,
//   2 h) and after 5 failed attempts marks it dead and raises a kernel alert.
// - dispatched_at is set once every subscriber has been tried. If the process dies between the append and that point,
//   tick() re-dispatches the event to all subscribers once it is 5 minutes old (some may then see it twice).
// - So each subscriber sees each event AT LEAST ONCE in the normal case, and possibly more than once: handlers must be
//   idempotent (key their writes on event.id). Ordering is per emit call only; retries arrive out of order.
// - An event with a dedupeKey already used in the workspace is not stored again or dispatched: emit returns the
//   original with duplicate: true.
import {GtmError, badInput} from './errors.mjs';
import {parseObject, toJson} from './json.mjs';
import {keyset, pageOf} from './cursor.mjs';
import {addMs, MINUTE, HOUR} from './time.mjs';
import * as v from './validate.mjs';

// The event type pattern and the shared fact events are declared with the contract registry (contracts.mjs).
export {EVENT_TYPE, SHARED_EVENT_TYPES} from './contracts.mjs';
import {EVENT_TYPE} from './contracts.mjs';
export const MAX_DEPTH = 8;
export const MAX_ATTEMPTS = 5;
const BACKOFF = [MINUTE, 5 * MINUTE, 30 * MINUTE, 2 * HOUR];
export const REDISPATCH_AFTER = 5 * MINUTE;
const CLAIM_LEASE = 5 * MINUTE;

export const matches = (pattern, type) => pattern === '*' || pattern === type || (pattern.endsWith('.*') && type.startsWith(pattern.slice(0, -1)));

export const eventFromRow = row => row && {
  id: row.id, workspaceId: row.workspace_id, type: row.type, accountId: row.account_id, contactId: row.contact_id,
  payload: parseObject(row.payload), source: row.source, dedupeKey: row.dedupe_key, causeId: row.cause_id, depth: row.depth,
  occurredAt: row.occurred_at, recordedAt: row.recorded_at, dispatchedAt: row.dispatched_at,
};

// k: {db, ports, now, id, alerts()}. subscribers: [{module, pattern, handler}]. contextFor(module, event): the ctx a
// handler gets. Returns {emit, get, list, retryDue, redispatchStale}.
export function createEvents(k, subscribers, contextFor) {
  const {db} = k;

  async function emit(workspace, input, {source = 'host', cause = null} = {}) {
    v.workspaceId(workspace);
    v.object(input, 'event');
    const type = v.string(input.type, 'event type', {max: 120});
    if (!EVENT_TYPE.test(type)) throw badInput('event type must be dot-separated lowercase words, like account.created');
    const depth = cause ? (cause.depth || 0) + 1 : 0;
    if (depth > MAX_DEPTH) throw new GtmError(500, 'event_depth', 'Event chain deeper than ' + MAX_DEPTH + ' (a handler loop?) at ' + type);
    const now = k.now();
    const row = {
      id: k.id('evt'), workspace_id: workspace, type,
      account_id: v.string(input.accountId, 'accountId', {optional: true, max: 100}) ?? null,
      contact_id: v.string(input.contactId, 'contactId', {optional: true, max: 100}) ?? null,
      payload: toJson(input.payload ?? {}, {name: 'event payload'}),
      source: v.string(input.source ?? source, 'source', {max: 60}),
      dedupe_key: v.string(input.dedupeKey, 'dedupeKey', {optional: true, max: 300}) ?? null,
      cause_id: cause?.id ?? null, depth,
      occurred_at: v.timestamp(input.occurredAt, 'occurredAt', {optional: true}) ?? now,
      recorded_at: now,
    };
    const result = await db.prepare(`INSERT OR IGNORE INTO gtm_events (id, workspace_id, type, account_id, contact_id, payload, source, dedupe_key, cause_id, depth, occurred_at, recorded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(row.id, row.workspace_id, row.type, row.account_id, row.contact_id, row.payload, row.source,
      row.dedupe_key, row.cause_id, row.depth, row.occurred_at, row.recorded_at).run();
    if (!result.meta.changes) {
      const existing = await db.prepare('SELECT * FROM gtm_events WHERE workspace_id = ? AND dedupe_key = ?').bind(workspace, row.dedupe_key).first();
      return {event: eventFromRow(existing), duplicate: true, failures: []};
    }
    const event = eventFromRow({...row, dispatched_at: null});
    const failures = await dispatch(event);
    event.dispatchedAt = k.now();
    await db.prepare('UPDATE gtm_events SET dispatched_at = ? WHERE id = ?').bind(event.dispatchedAt, event.id).run();
    return {event, duplicate: false, failures};
  }

  // Every matching subscriber, in order; failures recorded, never thrown.
  async function dispatch(event) {
    const failures = [];
    for (const sub of subscribers) {
      if (!matches(sub.pattern, event.type)) continue;
      const key = sub.module + ':' + sub.pattern;
      try { await sub.handler(event, contextFor(sub.module, event)); } catch (error) {
        failures.push({subscriber: key, error: String(error?.message ?? error)});
        k.ports.logger.error('event handler failed', {subscriber: key, event: event.id, type: event.type, error});
        await recordFailure(event, key, error);
      }
    }
    return failures;
  }

  async function recordFailure(event, subscriber, error, previous = null) {
    const now = k.now(), message = String(error?.message ?? error).slice(0, 1000);
    if (!previous) {
      await db.prepare(`INSERT INTO gtm_event_failures (id, workspace_id, event_id, subscriber, status, attempts, last_error, next_attempt_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'retrying', 1, ?, ?, ?, ?)
        ON CONFLICT (event_id, subscriber) DO UPDATE SET status = 'retrying', attempts = attempts + 1, last_error = excluded.last_error,
          next_attempt_at = excluded.next_attempt_at, updated_at = excluded.updated_at`)
        .bind(k.id('evf'), event.workspaceId, event.id, subscriber, message, addMs(now, BACKOFF[0]), now, now).run();
      return;
    }
    const attempts = previous.attempts + 1, dead = attempts >= MAX_ATTEMPTS;
    await db.prepare('UPDATE gtm_event_failures SET status = ?, attempts = ?, last_error = ?, next_attempt_at = ?, updated_at = ? WHERE id = ?')
      .bind(dead ? 'dead' : 'retrying', attempts, message, dead ? now : addMs(now, BACKOFF[Math.min(attempts - 1, BACKOFF.length - 1)]), now, previous.id).run();
    if (dead) await k.alerts().raise(event.workspaceId, {module: 'kernel', severity: 'warning', title: 'An event handler gave up',
      body: subscriber + ' failed ' + attempts + ' times on ' + event.type + ' (' + event.id + '): ' + message, dedupeKey: 'event-dead:' + previous.id,
      data: {eventId: event.id, subscriber}});
  }

  // Retries failures whose time has come. Each is claimed first, so overlapping ticks do not run it twice.
  async function retryDue(now, limit = 50) {
    const due = (await db.prepare(`SELECT * FROM gtm_event_failures WHERE status = 'retrying' AND next_attempt_at <= ? ORDER BY next_attempt_at LIMIT ?`).bind(now, limit).all()).results;
    let retried = 0, recovered = 0;
    for (const failure of due) {
      const claim = await db.prepare(`UPDATE gtm_event_failures SET next_attempt_at = ? WHERE id = ? AND status = 'retrying' AND next_attempt_at = ?`)
        .bind(addMs(now, CLAIM_LEASE), failure.id, failure.next_attempt_at).run();
      if (!claim.meta.changes) continue;
      retried++;
      const event = eventFromRow(await db.prepare('SELECT * FROM gtm_events WHERE id = ?').bind(failure.event_id).first());
      const sub = subscribers.find(s => s.module + ':' + s.pattern === failure.subscriber);
      if (!event || !sub) {
        await db.prepare(`UPDATE gtm_event_failures SET status = 'dead', last_error = ?, updated_at = ? WHERE id = ?`)
          .bind(event ? 'subscriber is no longer installed' : 'event no longer exists', now, failure.id).run();
        continue;
      }
      try {
        await sub.handler(event, contextFor(sub.module, event));
        await db.prepare(`UPDATE gtm_event_failures SET status = 'done', updated_at = ? WHERE id = ?`).bind(now, failure.id).run();
        recovered++;
      } catch (error) {
        k.ports.logger.error('event handler retry failed', {subscriber: failure.subscriber, event: event.id, error});
        await recordFailure(event, failure.subscriber, error, failure);
      }
    }
    return {retried, recovered};
  }

  // Events stored but never marked dispatched (the process died mid-emit), re-dispatched once they are old enough
  // that no emit can still be running them.
  async function redispatchStale(now, limit = 50) {
    const stale = (await db.prepare('SELECT * FROM gtm_events WHERE dispatched_at IS NULL AND recorded_at <= ? ORDER BY recorded_at LIMIT ?')
      .bind(addMs(now, -REDISPATCH_AFTER), limit).all()).results;
    let count = 0;
    for (const row of stale) {
      const claim = await db.prepare('UPDATE gtm_events SET dispatched_at = ? WHERE id = ? AND dispatched_at IS NULL').bind(now, row.id).run();
      if (!claim.meta.changes) continue;
      count++;
      await dispatch(eventFromRow({...row, dispatched_at: now}));
    }
    return count;
  }

  async function get(workspace, id) {
    v.workspaceId(workspace);
    return eventFromRow(await db.prepare('SELECT * FROM gtm_events WHERE workspace_id = ? AND id = ?').bind(workspace, id).first());
  }

  // Newest first. Filters: type (exact), typePrefix ('signals.' etc.), accountId, contactId, since, until (occurred_at).
  async function list(workspace, {type, typePrefix, accountId, contactId, since, until, limit, cursor} = {}) {
    v.workspaceId(workspace);
    const where = ['workspace_id = ?'], params = [workspace];
    if (type) { where.push('type = ?'); params.push(type); }
    if (typePrefix) { where.push('substr(type, 1, ?) = ?'); params.push(typePrefix.length, typePrefix); }
    if (accountId) { where.push('account_id = ?'); params.push(accountId); }
    if (contactId) { where.push('contact_id = ?'); params.push(contactId); }
    if (since) { where.push('occurred_at >= ?'); params.push(v.timestamp(since, 'since')); }
    if (until) { where.push('occurred_at < ?'); params.push(v.timestamp(until, 'until')); }
    const page = keyset({cursor, columns: ['occurred_at', 'id'], direction: 'desc', limit});
    const rows = (await db.prepare(`SELECT * FROM gtm_events WHERE ${where.join(' AND ')}${page.and} ORDER BY ${page.orderBy} LIMIT ?`)
      .bind(...params, ...page.params, page.limit + 1).all()).results;
    return pageOf(rows, page.limit, r => [r.occurred_at, r.id], eventFromRow);
  }

  async function failures(workspace, {status} = {}) {
    v.workspaceId(workspace);
    const rows = (await db.prepare(`SELECT * FROM gtm_event_failures WHERE workspace_id = ?${status ? ' AND status = ?' : ''} ORDER BY created_at, id LIMIT 200`)
      .bind(...[workspace, status].filter(Boolean)).all()).results;
    return rows.map(r => ({id: r.id, eventId: r.event_id, subscriber: r.subscriber, status: r.status, attempts: r.attempts, lastError: r.last_error, nextAttemptAt: r.next_attempt_at}));
  }

  return {emit, get, list, failures, retryDue, redispatchStale};
}
