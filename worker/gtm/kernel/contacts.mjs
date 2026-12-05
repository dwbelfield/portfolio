// Contacts: the people. Matched by email (unique when present), then LinkedIn URL (unique when present).
// The kernel links a contact to an account only when told (accountId); matching leads to accounts is a module's job.
// Events: contact.created {contact}, contact.updated {contact, changed}, contact.removed {contactId} (no email: removal may be an erasure).
import {MERGED_STAGE} from './normalize.mjs';
import * as v from './validate.mjs';
import {notFound, badInput, conflict} from './errors.mjs';
import {parseObject, toJson, mergeObject, sameJson} from './json.mjs';
import {normalizeLinkedinUrl, splitName, joinName, cleanName, normalizeEmail} from './normalize.mjs';
import {keyset, pageOf} from './cursor.mjs';

export const contactFromRow = row => row && {
  id: row.id, workspaceId: row.workspace_id, email: row.email, emailDomain: row.email_domain, firstName: row.first_name, lastName: row.last_name,
  fullName: row.full_name, title: row.title, accountId: row.account_id, ownerId: row.owner_id, lifecycleStage: row.lifecycle_stage,
  linkedinUrl: row.linkedin_url, phone: row.phone, attributes: parseObject(row.attributes), externalIds: parseObject(row.external_ids),
  source: row.source, createdAt: row.created_at, updatedAt: row.updated_at,
};

const PLAIN = ['email', 'firstName', 'lastName', 'title', 'accountId', 'ownerId', 'lifecycleStage', 'linkedinUrl', 'phone', 'source'];
const JSON_FIELDS = ['attributes', 'externalIds'];
const COLUMN = {email: 'email', firstName: 'first_name', lastName: 'last_name', title: 'title', accountId: 'account_id', ownerId: 'owner_id',
  lifecycleStage: 'lifecycle_stage', linkedinUrl: 'linkedin_url', phone: 'phone', source: 'source', attributes: 'attributes', externalIds: 'external_ids'};

function cleanInput(input) {
  v.object(input, 'contact');
  const out = {};
  if (input.email !== undefined) out.email = input.email === null || input.email === '' ? null : v.email(input.email, 'email');
  // fullName (or name) is split into first and last unless those are given too.
  const full = input.fullName ?? input.name;
  if (full !== undefined && full !== null) {
    const parts = splitName(v.string(full, 'fullName', {optional: true, max: 300}) ?? '');
    if (input.firstName === undefined) out.firstName = parts.firstName;
    if (input.lastName === undefined) out.lastName = parts.lastName;
  }
  if (input.firstName !== undefined) out.firstName = cleanName(v.string(input.firstName, 'firstName', {nullable: true, max: 150}) ?? '');
  if (input.lastName !== undefined) out.lastName = cleanName(v.string(input.lastName, 'lastName', {nullable: true, max: 150}) ?? '');
  if (input.title !== undefined) out.title = cleanName(v.string(input.title, 'title', {nullable: true, max: 300}) ?? '');
  if (input.accountId !== undefined) out.accountId = v.string(input.accountId, 'accountId', {nullable: true, max: 100});
  if (input.ownerId !== undefined) out.ownerId = v.string(input.ownerId, 'ownerId', {nullable: true, max: 200});
  if (input.lifecycleStage !== undefined) out.lifecycleStage = v.slug(input.lifecycleStage, 'lifecycleStage');
  if (input.linkedinUrl !== undefined) {
    if (input.linkedinUrl === null || input.linkedinUrl === '') out.linkedinUrl = null;
    else { out.linkedinUrl = normalizeLinkedinUrl(input.linkedinUrl); if (!out.linkedinUrl) throw badInput('linkedinUrl is not a LinkedIn profile URL'); }
  }
  if (input.phone !== undefined) out.phone = v.string(input.phone, 'phone', {nullable: true, max: 40});
  if (input.source !== undefined) out.source = v.string(input.source, 'source', {nullable: true, max: 60});
  for (const field of JSON_FIELDS) if (input[field] !== undefined) out[field] = v.object(input[field], field);
  return out;
}
const domainOfEmail = email => (email ? email.slice(email.lastIndexOf('@') + 1) : null);

export function createContacts(k) {
  const {db} = k;
  const one = async (sql, ...params) => contactFromRow(await db.prepare(sql).bind(...params).first());
  const byId = (workspace, id) => one('SELECT * FROM gtm_contacts WHERE workspace_id = ? AND id = ?', workspace, id);
  const byEmail = (workspace, email) => one('SELECT * FROM gtm_contacts WHERE workspace_id = ? AND email = ?', workspace, email);
  const byLinkedin = (workspace, url) => one('SELECT * FROM gtm_contacts WHERE workspace_id = ? AND linkedin_url = ?', workspace, url);
  const uniqueFailure = error => /UNIQUE constraint failed/i.test(String(error?.message));

  async function checkAccount(workspace, accountId) {
    if (!accountId) return;
    const found = await db.prepare('SELECT 1 AS ok FROM gtm_accounts WHERE workspace_id = ? AND id = ?').bind(workspace, accountId).first();
    if (!found) throw badInput('accountId does not name an account in this workspace');
  }

  async function insert(workspace, clean) {
    if (!clean.email && !clean.linkedinUrl && !clean.firstName && !clean.lastName) throw badInput('a contact needs an email, a LinkedIn URL or a name');
    await checkAccount(workspace, clean.accountId);
    const now = k.now(), id = k.id('con');
    const row = {
      id, workspace_id: workspace, email: clean.email ?? null, email_domain: domainOfEmail(clean.email), first_name: clean.firstName ?? '',
      last_name: clean.lastName ?? '', full_name: joinName(clean.firstName, clean.lastName), title: clean.title ?? '', account_id: clean.accountId ?? null,
      owner_id: clean.ownerId ?? null, lifecycle_stage: clean.lifecycleStage ?? 'lead', linkedin_url: clean.linkedinUrl ?? null, phone: clean.phone ?? null,
      attributes: toJson(mergeObject({}, clean.attributes)), external_ids: toJson(mergeObject({}, clean.externalIds)), source: clean.source ?? null,
      created_at: now, updated_at: now,
    };
    await db.prepare(`INSERT INTO gtm_contacts (id, workspace_id, email, email_domain, first_name, last_name, full_name, title, account_id, owner_id, lifecycle_stage, linkedin_url, phone, attributes, external_ids, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...Object.values(row)).run();
    const contact = contactFromRow(row);
    await k.emit(workspace, {type: 'contact.created', contactId: id, accountId: contact.accountId, payload: {contact}});
    return contact;
  }

  async function apply(workspace, current, clean) {
    const next = {...current};
    for (const field of PLAIN) if (clean[field] !== undefined) next[field] = clean[field];
    for (const field of JSON_FIELDS) if (clean[field] !== undefined) next[field] = mergeObject(current[field], clean[field]);
    const changed = [...PLAIN, ...JSON_FIELDS].filter(f => !sameJson(current[f], next[f]));
    if (!changed.length) return {contact: current, changed};
    if (changed.includes('accountId')) await checkAccount(workspace, next.accountId);
    next.emailDomain = domainOfEmail(next.email);
    next.fullName = joinName(next.firstName, next.lastName);
    next.updatedAt = k.now();
    const sets = changed.map(f => COLUMN[f] + ' = ?'), values = changed.map(f => (JSON_FIELDS.includes(f) ? toJson(next[f]) : next[f]));
    try {
      await db.prepare(`UPDATE gtm_contacts SET ${sets.join(', ')}, email_domain = ?, full_name = ?, updated_at = ? WHERE workspace_id = ? AND id = ?`)
        .bind(...values, next.emailDomain, next.fullName, next.updatedAt, workspace, current.id).run();
    } catch (error) {
      if (uniqueFailure(error)) throw conflict('Another contact already has that email or LinkedIn URL');
      throw error;
    }
    await k.emit(workspace, {type: 'contact.updated', contactId: current.id, accountId: next.accountId, payload: {contact: next, changed}});
    return {contact: next, changed};
  }

  return {
    get: (workspace, id) => byId(v.workspaceId(workspace), v.string(id, 'id', {max: 100})),
    getByEmail: (workspace, email) => byEmail(v.workspaceId(workspace), v.email(email, 'email')),

    // Finds the contact by id, then email, then LinkedIn URL; updates it with the input, or creates one.
    // → {contact, created, changed: [field…]}.
    async upsert(workspace, input) {
      v.workspaceId(workspace);
      const clean = cleanInput(input);
      let current = null;
      if (input.id) { current = await byId(workspace, input.id); if (!current) throw notFound('Contact'); }
      if (!current && clean.email) current = await byEmail(workspace, clean.email);
      if (!current && clean.linkedinUrl) current = await byLinkedin(workspace, clean.linkedinUrl);
      if (!current) {
        try { return {contact: await insert(workspace, clean), created: true, changed: []}; } catch (error) {
          if (!uniqueFailure(error)) throw error;
          current = (clean.email && await byEmail(workspace, clean.email)) || (clean.linkedinUrl && await byLinkedin(workspace, clean.linkedinUrl));
          if (!current) throw error;
        }
      }
      return {...(await apply(workspace, current, clean)), created: false};
    },

    async update(workspace, id, patch) {
      v.workspaceId(workspace);
      const current = await byId(workspace, v.string(id, 'id', {max: 100}));
      if (!current) throw notFound('Contact');
      return apply(workspace, current, cleanInput(patch));
    },

    // Newest first. Filters: accountId, ownerId, lifecycleStage, emailDomain, q (start of full name or email).
    async list(workspace, {accountId, ownerId, lifecycleStage, emailDomain, q, limit, cursor, includeMerged} = {}) {
      v.workspaceId(workspace);
      const where = ['workspace_id = ?'], params = [workspace];
      if (accountId) { where.push('account_id = ?'); params.push(accountId); }
      if (ownerId) { where.push('owner_id = ?'); params.push(ownerId); }
      if (lifecycleStage) { where.push('lifecycle_stage = ?'); params.push(lifecycleStage); }
      // Merge tombstones (lifecycleStage 'merged', left by hygiene) are hidden unless asked for by stage or includeMerged.
      else if (includeMerged !== true && includeMerged !== 'true') { where.push('lifecycle_stage != ?'); params.push(MERGED_STAGE); }
      if (emailDomain) { where.push('email_domain = ?'); params.push(String(emailDomain).toLowerCase()); }
      if (q) { const s = String(q).trim().toLowerCase(); where.push('(substr(lower(full_name), 1, ?) = ? OR substr(email, 1, ?) = ?)'); params.push(s.length, s, s.length, s); }
      const page = keyset({cursor, columns: ['created_at', 'id'], direction: 'desc', limit});
      const rows = (await db.prepare(`SELECT * FROM gtm_contacts WHERE ${where.join(' AND ')}${page.and} ORDER BY ${page.orderBy} LIMIT ?`)
        .bind(...params, ...page.params, page.limit + 1).all()).results;
      return pageOf(rows, page.limit, r => [r.created_at, r.id], contactFromRow);
    },

    // Deletes the contact. {suppress: true} also adds the email to the suppression list (reason 'erased'), so a
    // later import cannot bring the person back into outreach.
    async remove(workspace, id, {suppress = false} = {}) {
      v.workspaceId(workspace);
      const current = await byId(workspace, v.string(id, 'id', {max: 100}));
      if (!current) throw notFound('Contact');
      await db.prepare('DELETE FROM gtm_contacts WHERE workspace_id = ? AND id = ?').bind(workspace, id).run();
      if (suppress && normalizeEmail(current.email)) await k.suppression().add(workspace, {kind: 'email', value: current.email, reason: 'erased', source: 'kernel'});
      await k.emit(workspace, {type: 'contact.removed', contactId: id, payload: {contactId: id}});
      return {removed: true};
    },
  };
}
