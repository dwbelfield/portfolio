// kernel.privacy: erasure of one person, and bounded retention of the event log.
//
// erase(ws, {contactId} | {email}) removes the person from everything the engine keeps:
//   1. every installed module's erase(ctx, {workspace, contactId, email}) hook runs (in install order; a failing hook is
//      reported and alerted, the rest still run; erase() is safe to run again);
//   2. the address is suppressed as an `email_hash` entry (sha256 of the normalised address), so the person is never
//      contacted again, and the plain-address suppression entries for it are deleted;
//   3. the contact row is deleted and contact.removed {contactId, erased: true} emitted;
//   4. event payloads of that contact, or that mention the address / LinkedIn URL / phone / full name, are redacted:
//      fields declared `pii` for the event type, the usual personal keys anywhere (email, from, to, text, …) and any
//      string containing one of those values become '[erased]'; type, ids and timestamps stay. A dedupe key containing
//      the address is replaced by a hash;
//   5. the same values are scrubbed from the kernel's other tables (alerts, usage meta, timers, failures) and cached
//      LLM responses and stored idempotent responses that contain them are deleted.
// What it cannot do: reach the host's own stores, the mailer's or ESP's logs, backups, or copies a person or module
// made outside the engine's tables. The hash is pseudonymous, not anonymous: anyone holding a candidate address can
// hash it and confirm the match (that is what lets suppression work). See docs/gtm-engine.md, "Erasure".
import * as v from './validate.mjs';
import {notFound, badInput} from './errors.mjs';
import {parseJson} from './json.mjs';
import {normalizeEmail, untaggedEmail} from './normalize.mjs';
import {hashEmail} from './suppression.mjs';
import {sha256Hex} from './crypto.mjs';
import {addMs, DAY} from './time.mjs';
import {declarationOf} from './contracts.mjs';
import {errorCode} from './log.mjs';

export const ERASED = '[erased]';
// Keys that hold personal data wherever they appear in a payload.
export const PERSONAL_KEYS = new Set(['email', 'emails', "from", 'to', 'cc', 'bcc', 'replyTo', 'recipient', 'recipientEmail', 'address', 'firstName', 'lastName',
  'fullName', 'phone', 'linkedinUrl', 'title', 'fromTitle', 'toTitle', 'jobTitle', 'subject', 'text', 'html', 'body', 'snippet', 'diagnostic', 'note', 'ip', 'fields']);
const KEEP_IN_PII_OBJECT = /^(id|[a-zA-Z]*Id|[a-zA-Z]*At|workspaceId|lifecycleStage|source)$/;
export const DEFAULT_EVENT_RETENTION_DAYS = 730;

const contains = (text, needles) => { const low = String(text).toLowerCase(); return needles.some(n => low.includes(n)); };

// A payload with personal data removed. piiTop: the top-level fields the type declares pii.
export function redactPayload(payload, {piiTop = new Set(), needles = []} = {}) {
  const walk = (value, key, depth, wholeObject) => {
    if (value === null || value === undefined) return value;
    if (typeof value === 'string') return wholeObject || PERSONAL_KEYS.has(key) || contains(value, needles) ? ERASED : value;
    if (typeof value !== 'object') return wholeObject && !KEEP_IN_PII_OBJECT.test(key) ? null : value;
    if (Array.isArray(value)) return value.map(item => walk(item, key, depth + 1, wholeObject || PERSONAL_KEYS.has(key)));
    const out = {};
    for (const [k, item] of Object.entries(value)) {
      if (wholeObject) out[k] = KEEP_IN_PII_OBJECT.test(k) && typeof item !== 'object' ? item : walk(item, k, depth + 1, true);
      else out[k] = walk(item, k, depth + 1, depth === 0 && piiTop.has(k) && item && typeof item === 'object');
    }
    return out;
  };
  return walk(payload, '', 0, false);
}

// Case-insensitive replacement of each needle in a text (JSON-safe: needles with quotes or backslashes are skipped).
export function scrub(text, needles) {
  let out = String(text);
  for (const n of needles) {
    if (/["\\]/.test(n)) continue;
    out = out.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ERASED);
  }
  return out;
}

// The lowercase values that identify a person in stored text: the address and its untagged form, the LinkedIn URL,
// the phone, and the full name when it has two words (a single first name is too common to search for).
export function needlesFor({email, contact} = {}) {
  const address = normalizeEmail(contact?.email ?? email ?? '');
  const name = String(contact?.fullName ?? '').trim();
  return [...new Set([address, address && untaggedEmail(address), contact?.linkedinUrl, contact?.phone, name.includes(' ') && name.length >= 5 ? name : null]
    .filter(Boolean).map(s => String(s).toLowerCase()))];
}

// Rows of a table (in this workspace) whose columns contain one of the needles (or match `extra`).
export async function rowsMentioning(db, workspace, table, columns, needles, extra = null) {
  const ors = [], params = [workspace];
  for (const c of columns) for (const n of needles) { ors.push(`instr(lower(${c}), ?) > 0`); params.push(n); }
  if (extra) { ors.push(extra.sql); params.push(...extra.params); }
  if (!ors.length) return [];
  return (await db.prepare(`SELECT * FROM ${table} WHERE workspace_id = ? AND (${ors.join(' OR ')})`).bind(workspace, ...params.slice(1)).all()).results;
}

// For a module's erase hook: deletes (mode 'delete') or scrubs to '[erased]' (mode 'scrub', for rows that must stay)
// the rows of `table` whose `columns` mention the person. `key` is the table's primary key column. → rows touched.
export async function eraseMentions(db, workspace, table, columns, needles, {mode = 'delete', key = 'id'} = {}) {
  let touched = 0;
  for (const row of await rowsMentioning(db, workspace, table, columns, needles)) {
    if (mode === 'delete') await db.prepare(`DELETE FROM ${table} WHERE workspace_id = ? AND ${key} = ?`).bind(workspace, row[key]).run();
    else await db.prepare(`UPDATE ${table} SET ${columns.map(c => c + ' = ?').join(', ')} WHERE workspace_id = ? AND ${key} = ?`)
      .bind(...columns.map(c => (row[c] === null ? null : scrub(row[c], needles))), workspace, row[key]).run();
    touched++;
  }
  return touched;
}

export function createPrivacy(k, {modules, contextFor, settings}) {
  const {db} = k;
  const retentionDays = settings.eventRetentionDays === undefined ? DEFAULT_EVENT_RETENTION_DAYS : settings.eventRetentionDays;
  const matching = (table, columns, workspace, needles, extra) => rowsMentioning(db, workspace, table, columns, needles, extra);

  async function erase(workspace, {contactId, email} = {}) {
    v.workspaceId(workspace);
    if (!contactId && !email) throw badInput('erase needs a contactId or an email');
    const contact = contactId ? await k.contacts().get(workspace, v.string(contactId, 'contactId', {max: 100}))
      : await k.contacts().getByEmail(workspace, v.email(email, 'email'));
    if (contactId && !contact && !email) throw notFound('Contact');
    const address = normalizeEmail(contact?.email ?? email ?? '');
    const id = contact?.id ?? contactId ?? null;
    const needles = needlesFor({email: address, contact});
    const report = {contactId: id, hooks: [], suppressed: false, eventsRedacted: 0, rowsScrubbed: 0, rowsDeleted: 0};

    // 1. module hooks
    for (const m of modules) {
      if (!m.erase) continue;
      try { await m.erase(contextFor(m.name), {workspace, contactId: id, email: address || null, needles}); report.hooks.push({module: m.name, ok: true}); } catch (error) {
        const message = String(error?.message ?? error).slice(0, 300);
        report.hooks.push({module: m.name, ok: false, error: message});
        k.ports.logger.error('erase hook failed', {module: m.name, error});
        await k.alerts().raise(workspace, {module: 'kernel', severity: 'critical', title: 'An erasure is incomplete',
          body: 'The ' + m.name + ' erase hook failed (' + errorCode(error) + '). Run the erasure again once it is fixed.', dedupeKey: 'erase-failed:' + m.name + ':' + (id ?? 'email') + ':' + k.now().slice(0, 10)});
      }
    }
    // 2. suppression by hash; the plain-address entries go
    if (address) {
      await k.suppression().add(workspace, {kind: 'email_hash', value: await hashEmail(address), channel: 'all', reason: 'erased', source: 'kernel'});
      report.suppressed = true;
      // the address, its untagged form and every +tag variant of it, from the list and from its history
      const plain = [...new Set([address, untaggedEmail(address)])], base = untaggedEmail(address), cut = base.lastIndexOf('@');
      const which = `kind = 'email' AND (value IN (${plain.map(() => '?').join(', ')}) OR (value >= ? AND value < ? AND substr(value, ?) = ?))`;
      const whichParams = [...plain, base.slice(0, cut) + '+', base.slice(0, cut) + ',', -(base.length - cut), base.slice(cut)];
      for (const table of ['gtm_suppressions', 'gtm_suppression_history']) {
        const gone = await db.prepare(`DELETE FROM ${table} WHERE workspace_id = ? AND ${which}`).bind(workspace, ...whichParams).run();
        report.rowsDeleted += gone.meta.changes;
      }
    }
    // 3. the contact
    if (contact) {
      await db.prepare('DELETE FROM gtm_contacts WHERE workspace_id = ? AND id = ?').bind(workspace, contact.id).run();
      await k.emit(workspace, {type: 'contact.removed', contactId: contact.id, payload: {contactId: contact.id, erased: true}});
    }
    // 4. the event log
    const events = await matching('gtm_events', ['payload', 'dedupe_key'], workspace, needles, id ? {sql: 'contact_id = ?', params: [id]} : null);
    for (const row of events) {
      const declaration = declarationOf(modules, row.type);
      const piiTop = new Set(Object.entries(declaration?.payload ?? {}).filter(([, f]) => f.pii).map(([key]) => key));
      const payload = JSON.stringify(redactPayload(parseJson(row.payload, {}), {piiTop, needles}));
      const dedupe = row.dedupe_key && contains(row.dedupe_key, needles) ? 'erased:' + await sha256Hex(row.dedupe_key) : row.dedupe_key;
      if (payload === row.payload && dedupe === row.dedupe_key) continue;
      await db.prepare('UPDATE gtm_events SET payload = ?, dedupe_key = ? WHERE id = ?').bind(payload, dedupe, row.id).run();
      report.eventsRedacted++;
    }
    // 5. the kernel's other tables
    if (needles.length) {
      for (const [table, columns] of [['gtm_alerts', ['title', 'body', 'data']], ['gtm_usage', ['meta', 'subject_id']], ['gtm_timers', ['payload', 'last_error']],
        ['gtm_event_failures', ['last_error']], ['gtm_suppressions', ['note']], ['gtm_suppression_history', ['note']]]) {
        for (const row of await matching(table, columns, workspace, needles)) {
          const sets = columns.map(c => c + ' = ?'), values = columns.map(c => (row[c] === null ? null : scrub(row[c], needles)));
          await db.prepare(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`).bind(...values, row.id).run();
          report.rowsScrubbed++;
        }
      }
      for (const [table, columns] of [['gtm_llm_cache', ['response']], ['gtm_idempotency', ['response_body']]]) {
        for (const row of await matching(table, columns, workspace, needles)) {
          await db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(row.id).run();
          report.rowsDeleted++;
        }
      }
    }
    // 6. what the notifier already delivered, when the host's notifier can reach it (optional notifier.erase(needles, {workspace}))
    if (needles.length && typeof k.ports.notifier?.erase === 'function') {
      try { report.notifier = {ok: true, removed: Number(await k.ports.notifier.erase(needles, {workspace})) || 0}; } catch (error) {
        report.notifier = {ok: false, code: errorCode(error)};
        k.ports.logger.error('notifier erase failed', {error});
      }
    }
    report.complete = report.hooks.every(h => h.ok) && report.notifier?.ok !== false;
    return report;
  }

  // Deletes events recorded more than eventRetentionDays ago (and their settled handler failures), at most `limit` per
  // call. tick() runs it. settings.eventRetentionDays null keeps everything.
  async function pruneEvents(now, limit = 500) {
    if (retentionDays === null) return 0;
    const cutoff = addMs(now, -retentionDays * DAY);
    const gone = await db.prepare('DELETE FROM gtm_events WHERE id IN (SELECT id FROM gtm_events WHERE recorded_at < ? LIMIT ?)').bind(cutoff, limit).run();
    await db.prepare(`DELETE FROM gtm_event_failures WHERE id IN (SELECT id FROM gtm_event_failures WHERE status IN ('done', 'dead') AND updated_at < ? LIMIT ?)`).bind(cutoff, limit).run();
    return gone.meta.changes;
  }

  return {erase, pruneEvents, retentionDays: () => retentionDays};
}
