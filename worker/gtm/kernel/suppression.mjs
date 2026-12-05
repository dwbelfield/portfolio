// The suppression list: who must not be contacted, per workspace, by email address, by domain or by account, on one
// channel or all of them, optionally until a date. Every module that reaches out (email, LinkedIn, calls, ads) MUST
// ask isSuppressed() (or guard()) right before it acts; kernel.mail.send does so itself.
// Events: suppression.added {entry}, suppression.removed {entry, forced?, actorId?, note?}.
//
// Integrity (docs/gtm-engine.md, "suppression"): an entry is never weakened by a later write.
// - add() merges monotonically into the (kind, value, channel) entry: permanent beats expiring, a later expiry beats an
//   earlier one, and a protected reason (PROTECTED_REASONS: erased > legal > complained > unsubscribed > bounced) is
//   never replaced by a weaker one. Every add is recorded in gtm_suppression_history (requested and resulting state).
// - remove() refuses protected entries (409 suppression_protected) unless {force: true, note} is given, and, when an
//   actor is given, that actor is an admin with the `config` scope. Erased and legal entries (and every email_hash
//   entry) are never removable. A forced removal is recorded in the history and in the suppression.removed event.
// - An email entry also covers the address's +tag variants: a stored jo+news@ suppresses jo@ and every jo+x@.
import * as v from './validate.mjs';
import {notFound, badInput, GtmError} from './errors.mjs';
import {normalizeEmail, untaggedEmail, normalizeDomain, domainAndParents, isFreeMailDomain} from './normalize.mjs';
import {keyset, pageOf} from './cursor.mjs';
import {sha256Hex} from './crypto.mjs';
import {hasScope} from './scopes.mjs';

// 'email_hash' entries hold sha256('gtm-email:v1:' + normalised address) instead of the address: what erasure keeps so
// an erased person is still never contacted (see hashEmail and docs/gtm-engine.md, "Erasure").
export const SUPPRESSION_KINDS = ['email', 'domain', 'account', 'email_hash'];
// Reasons a later write can never weaken, strongest first. The first two can never be removed at all.
export const PROTECTED_REASONS = Object.freeze(['erased', 'legal', 'complained', 'unsubscribed', 'bounced']);
export const IRREMOVABLE_REASONS = Object.freeze(['erased', 'legal']);
const rankOf = reason => { const i = PROTECTED_REASONS.indexOf(reason); return i < 0 ? 0 : PROTECTED_REASONS.length - i; };
const RANK_SQL = col => 'CASE ' + col + ' ' + PROTECTED_REASONS.map(r => "WHEN '" + r + "' THEN " + rankOf(r)).join(' ') + ' ELSE 0 END';
export const isProtectedSuppression = entry => Boolean(entry) && (entry.kind === 'email_hash' || PROTECTED_REASONS.includes(entry.reason));
export const isRemovableSuppression = entry => Boolean(entry) && entry.kind !== 'email_hash' && !IRREMOVABLE_REASONS.includes(entry.reason);
export const hashEmail = async email => { const clean = normalizeEmail(email ?? ''); return clean ? sha256Hex('gtm-email:v1:' + clean) : null; };

// A bounce's class from its enhanced status code (RFC 3463), found in `code` first, then in `diagnostic`:
//   5.1.x (bad address, bad domain, no mailbox)       → hard: the address is suppressed (category 'address')
//   5.7.x (policy, authentication, blocklist)          → not suppressed: a sending-infrastructure problem ('policy')
//   other 5.x.x (mailbox full 5.2.2, system, routing)  → not suppressed ('other')
//   4.x.x                                              → soft ('transient')
// With no enhanced code, the ESP's own `kind` decides ('hard' → suppressed as 'unclassified'). → {hard, category, status}.
export function classifyBounce({kind, code, diagnostic} = {}) {
  const find = text => /\b([245])\.(\d{1,3})\.(\d{1,3})\b/.exec(String(text ?? ''));
  const m = find(code) ?? find(diagnostic);
  if (m) {
    const status = m[1] + '.' + m[2] + '.' + m[3];
    if (m[1] === '5' && m[2] === '1') return {hard: true, category: 'address', status};
    if (m[1] === '5' && m[2] === '7') return {hard: false, category: 'policy', status};
    if (m[1] === '5') return {hard: false, category: 'other', status};
    return {hard: false, category: m[1] === '4' ? 'transient' : 'not_a_bounce', status};
  }
  return kind === 'hard' ? {hard: true, category: 'unclassified', status: null} : {hard: false, category: 'transient', status: null};
}

export const suppressionFromRow = row => row && {
  id: row.id, workspaceId: row.workspace_id, kind: row.kind, value: row.value, channel: row.channel, reason: row.reason, source: row.source,
  note: row.note, expiresAt: row.expires_at, createdAt: row.created_at, updatedAt: row.updated_at,
};

export function createSuppression(k) {
  const {db} = k;

  async function cleanValue(workspace, kind, value, allowFreeMail) {
    if (kind === 'email') return v.email(value, 'value');
    if (kind === 'email_hash') return v.string(value, 'value', {pattern: /^[0-9a-f]{64}$/});
    if (kind === 'domain') {
      const domain = v.domain(value, 'value');
      if (isFreeMailDomain(domain) && !allowFreeMail) throw badInput(domain + ' is a free mail provider: suppressing it blocks every address there. Pass allowFreeMail: true if that is meant.');
      return domain;
    }
    const id = v.string(value, 'value', {max: 100});
    const found = await db.prepare('SELECT 1 AS ok FROM gtm_accounts WHERE workspace_id = ? AND id = ?').bind(workspace, id).first();
    if (!found) throw badInput('value does not name an account in this workspace');
    return id;
  }

  // The email addresses, domains and account ids a question is about.
  async function subjects(workspace, {email, domain, accountId, contactId}) {
    const emails = new Set(), domains = new Set(), accounts = new Set();
    if (contactId) {
      const contact = await db.prepare('SELECT email, account_id FROM gtm_contacts WHERE workspace_id = ? AND id = ?').bind(workspace, contactId).first();
      if (contact?.email) email ??= contact.email;
      if (contact?.account_id) accounts.add(contact.account_id);
    }
    const address = normalizeEmail(email ?? '');
    if (email !== undefined && email !== null && !address) throw badInput('email is not a valid email address');
    if (address) { emails.add(address); emails.add(untaggedEmail(address)); for (const d of domainAndParents(address)) domains.add(d); }
    if (domain) { const d = normalizeDomain(domain); if (!d) throw badInput('domain is not a valid domain'); for (const p of domainAndParents(d)) domains.add(p); }
    if (accountId) accounts.add(accountId);
    // An account whose domain the address or domain is at counts too: "do not contact anyone at Acme".
    if (domains.size) {
      const list = [...domains].slice(0, 20);
      const rows = (await db.prepare(`SELECT id FROM gtm_accounts WHERE workspace_id = ? AND domain IN (${list.map(() => '?').join(', ')})`).bind(workspace, ...list).all()).results;
      for (const r of rows) accounts.add(r.id);
    }
    const hashes = (await Promise.all([...emails].map(hashEmail))).filter(Boolean);
    return {emails: [...emails], hashes, domains: [...domains].slice(0, 20), accounts: [...accounts].slice(0, 20)};
  }

  // History: one row per add (requested and resulting state) and per removal. Cheap, and it is what an audit asks for.
  // A history write never blocks the suppression itself (a host that has not applied the new table yet still honours
  // opt-outs): a failure is logged.
  async function record(workspace, entry, {action, reason, expiresAt, source, actorId = null, note = ''}) {
    try { await recordRow(workspace, entry, {action, reason, expiresAt, source, actorId, note}); }
    catch (error) { k.ports.logger.warn('suppression history not written', {action, entryId: entry.id, error}); }
  }
  async function recordRow(workspace, entry, {action, reason, expiresAt, source, actorId, note}) {
    await db.prepare(`INSERT INTO gtm_suppression_history (id, workspace_id, entry_id, kind, value, channel, action, reason, expires_at,
      result_reason, result_expires_at, source, actor_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(k.id('suh'), workspace, entry.id, entry.kind, entry.value, entry.channel, action, reason ?? null, expiresAt ?? null,
        action === 'removed' ? null : entry.reason, action === 'removed' ? null : entry.expiresAt, source ?? null, actorId, String(note ?? '').slice(0, 1000), k.now()).run();
  }

  const service = {
    // Adds an entry, or merges into the existing one for the same (workspace, kind, value, channel) — monotonically, so a
    // later write can never weaken it: the expiry becomes the later of the two (null = permanent wins); the reason,
    // source and note follow the stronger entry (a protected reason beats an unprotected one and a weaker protected
    // one; between equals, the longer-lasting entry; a tie refreshes to the new write). input: {kind, value,
    // channel = 'all', reason, source?, note?, expiresAt?, allowFreeMail?}. → entry (the merged state).
    async add(workspace, input) {
      v.workspaceId(workspace);
      v.object(input, 'suppression');
      const kind = v.oneOf(input.kind, 'kind', SUPPRESSION_KINDS);
      const value = await cleanValue(workspace, kind, input.value, input.allowFreeMail === true);
      const channel = v.slug(input.channel ?? 'all', 'channel');
      const reason = v.slug(input.reason, 'reason');
      const source = v.string(input.source, 'source', {optional: true, max: 60}) ?? null;
      const note = v.string(input.note, 'note', {optional: true, max: 1000}) ?? '';
      const expiresAt = v.timestamp(input.expiresAt, 'expiresAt', {optional: true}) ?? null;
      const now = k.now(), rank = rankOf(reason);
      const old = 'gtm_suppressions';
      // The new write wins the reason when it is stronger: higher protection rank, or the same rank and at least as lasting.
      const newWins = `(? > ${RANK_SQL(old + '.reason')} OR (? = ${RANK_SQL(old + '.reason')} AND (excluded.expires_at IS NULL OR (${old}.expires_at IS NOT NULL AND excluded.expires_at >= ${old}.expires_at))))`;
      await db.prepare(`INSERT INTO gtm_suppressions (id, workspace_id, kind, value, channel, reason, source, note, expires_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (workspace_id, kind, value, channel) DO UPDATE SET
          reason = CASE WHEN ${newWins} THEN excluded.reason ELSE ${old}.reason END,
          source = CASE WHEN ${newWins} THEN excluded.source ELSE ${old}.source END,
          note = CASE WHEN ${newWins} THEN excluded.note ELSE ${old}.note END,
          expires_at = CASE WHEN ${old}.expires_at IS NULL OR excluded.expires_at IS NULL THEN NULL ELSE max(${old}.expires_at, excluded.expires_at) END,
          updated_at = excluded.updated_at`)
        .bind(k.id('sup'), workspace, kind, value, channel, reason, source, note, expiresAt, now, now, rank, rank, rank, rank, rank, rank).run();
      const entry = suppressionFromRow(await db.prepare('SELECT * FROM gtm_suppressions WHERE workspace_id = ? AND kind = ? AND value = ? AND channel = ?')
        .bind(workspace, kind, value, channel).first());
      const kept = entry.reason !== reason || entry.expiresAt !== expiresAt;
      await record(workspace, entry, {action: kept ? 'merged' : 'added', reason, expiresAt, source, note});
      await k.emit(workspace, {type: 'suppression.added', accountId: kind === 'account' ? value : undefined, payload: {entry}});
      return entry;
    },

    // Removes an entry. A protected one (PROTECTED_REASONS, or any email_hash entry) answers 409 suppression_protected
    // unless options.force is true and options.note says why; with options.actor (a route), the actor must also be an
    // admin with the `config` scope (403 otherwise). Erased and legal entries and email_hash entries are never removed
    // (409 suppression_irremovable). The removal is recorded in the history and in suppression.removed.
    // options: {force?, note?, actor?}. → {removed: true}.
    async remove(workspace, id, {force = false, note, actor} = {}) {
      v.workspaceId(workspace);
      const entry = suppressionFromRow(await db.prepare('SELECT * FROM gtm_suppressions WHERE workspace_id = ? AND id = ?').bind(workspace, v.string(id, 'id', {max: 100})).first());
      if (!entry) throw notFound('Suppression');
      const reasonNote = v.string(note, 'note', {optional: true, max: 1000}) ?? '';
      const guarded = isProtectedSuppression(entry);
      if (guarded) {
        if (!isRemovableSuppression(entry)) throw new GtmError(409, 'suppression_irremovable', 'A ' + (entry.kind === 'email_hash' ? 'hashed (erasure)' : entry.reason) + ' suppression is never removed', {reason: entry.reason, kind: entry.kind});
        if (force !== true || !reasonNote.trim()) throw new GtmError(409, 'suppression_protected', 'This ' + entry.reason + ' suppression is protected: removing it needs force: true and a note saying why (an admin with the config scope)', {reason: entry.reason});
        if (actor !== undefined && actor !== null && !(actor.role === 'admin' && hasScope(actor, 'config'))) throw new GtmError(403, 'scope_missing', 'Removing a ' + entry.reason + ' suppression needs an admin with the config scope', {scope: 'config'});
      }
      await db.prepare('DELETE FROM gtm_suppressions WHERE workspace_id = ? AND id = ?').bind(workspace, id).run();
      const actorId = actor?.id === undefined || actor?.id === null ? null : String(actor.id).slice(0, 200);
      await record(workspace, entry, {action: 'removed', reason: entry.reason, expiresAt: entry.expiresAt, source: entry.source, actorId, note: reasonNote});
      await k.emit(workspace, {type: 'suppression.removed', payload: {entry, ...(guarded ? {forced: true} : {}), ...(actorId ? {actorId} : {}), ...(reasonNote ? {note: reasonNote} : {})}});
      return {removed: true};
    },

    // The audit trail of entries (newest first): {entryId?, kind?, value?, limit, cursor} → page of {id, entryId, kind,
    // value, channel, action: 'added'|'merged'|'removed', reason, expiresAt (as asked), resultReason, resultExpiresAt
    // (what the entry became), source, actorId, note, createdAt}.
    async history(workspace, {entryId, kind, value, limit, cursor} = {}) {
      v.workspaceId(workspace);
      const where = ['workspace_id = ?'], params = [workspace];
      if (entryId) { where.push('entry_id = ?'); params.push(String(entryId)); }
      if (kind) { where.push('kind = ?'); params.push(v.oneOf(kind, 'kind', SUPPRESSION_KINDS)); }
      if (value) { where.push('value = ?'); params.push(kind === 'email' ? (normalizeEmail(value) ?? String(value)) : String(value).toLowerCase()); }
      const page = keyset({cursor, columns: ['created_at', 'id'], direction: 'desc', limit});
      const rows = (await db.prepare(`SELECT * FROM gtm_suppression_history WHERE ${where.join(' AND ')}${page.and} ORDER BY ${page.orderBy} LIMIT ?`)
        .bind(...params, ...page.params, page.limit + 1).all()).results;
      return pageOf(rows, page.limit, r => [r.created_at, r.id], r => ({id: r.id, entryId: r.entry_id, kind: r.kind, value: r.value, channel: r.channel,
        action: r.action, reason: r.reason, expiresAt: r.expires_at, resultReason: r.result_reason, resultExpiresAt: r.result_expires_at,
        source: r.source, actorId: r.actor_id, note: r.note, createdAt: r.created_at}));
    },

    // THE check. query: {email?, domain?, accountId?, contactId?, channel = 'email', at? (ISO, default now)}.
    // An entry applies when its channel is 'all' or the one asked, it has not expired, and it names the address
    // (with or without its +tag, or any +tag variant of its untagged form; addresses are compared lowercased), its domain or a parent domain, the account given, the contact's account, or an
    // account whose domain matches. → {suppressed, reason (of the first entry) or null, entries}.
    async isSuppressed(workspace, query = {}) {
      v.workspaceId(workspace);
      v.object(query, 'query');
      const channel = v.slug(query.channel ?? 'email', 'channel');
      const at = v.timestamp(query.at, 'at', {optional: true}) ?? k.now();
      const {emails, hashes, domains, accounts} = await subjects(workspace, query);
      const ors = [], params = [workspace, channel, at];
      for (const [kind, values] of [['email', emails], ['email_hash', hashes], ['domain', domains], ['account', accounts]]) {
        if (!values.length) continue;
        ors.push(`(kind = '${kind}' AND value IN (${values.map(() => '?').join(', ')}))`);
        params.push(...values);
      }
      // +tag variants of the untagged address (a stored jo+news@acme.test covers jo@acme.test): an index range on the
      // local part ('jo+' ≤ value < 'jo,') and the domain suffix.
      for (const base of new Set(emails.map(untaggedEmail).filter(Boolean))) {
        const cut = base.lastIndexOf('@'), local = base.slice(0, cut), suffix = base.slice(cut);
        ors.push(`(kind = 'email' AND value >= ? AND value < ? AND substr(value, ?) = ?)`);
        params.push(local + '+', local + ',', -suffix.length, suffix);
      }
      if (!ors.length) throw badInput('isSuppressed needs an email, domain, accountId or contactId');
      const rows = (await db.prepare(`SELECT * FROM gtm_suppressions WHERE workspace_id = ? AND channel IN ('all', ?) AND (expires_at IS NULL OR expires_at > ?)
        AND (${ors.join(' OR ')}) ORDER BY created_at, id`).bind(...params).all()).results;
      const entries = rows.map(suppressionFromRow);
      return {suppressed: entries.length > 0, reason: entries[0]?.reason ?? null, entries};
    },

    // isSuppressed, throwing GtmError 409 'suppressed' when it is.
    async guard(workspace, query) {
      const result = await service.isSuppressed(workspace, query);
      if (result.suppressed) throw new GtmError(409, 'suppressed', 'Suppressed (' + result.reason + ')', {reason: result.reason, entryIds: result.entries.map(e => e.id)});
      return result;
    },

    // Newest first. Filters: kind, channel, reason, activeOnly (default true: unexpired at now).
    async list(workspace, {kind, channel, reason, activeOnly = true, limit, cursor} = {}) {
      v.workspaceId(workspace);
      const where = ['workspace_id = ?'], params = [workspace];
      if (kind) { where.push('kind = ?'); params.push(kind); }
      if (channel) { where.push('channel = ?'); params.push(channel); }
      if (reason) { where.push('reason = ?'); params.push(reason); }
      if (activeOnly && activeOnly !== 'false') { where.push('(expires_at IS NULL OR expires_at > ?)'); params.push(k.now()); }
      const page = keyset({cursor, columns: ['created_at', 'id'], direction: 'desc', limit});
      const rows = (await db.prepare(`SELECT * FROM gtm_suppressions WHERE ${where.join(' AND ')}${page.and} ORDER BY ${page.orderBy} LIMIT ?`)
        .bind(...params, ...page.params, page.limit + 1).all()).results;
      return pageOf(rows, page.limit, r => [r.created_at, r.id], suppressionFromRow);
    },
  };
  return service;
}
