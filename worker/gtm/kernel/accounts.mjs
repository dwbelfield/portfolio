// Accounts: the companies. One row per company per workspace, matched by domain (unique when present).
// Events: account.created {account}, account.updated {account, changed}, account.removed {accountId, domain}.
import {MERGED_STAGE} from './normalize.mjs';
import * as v from './validate.mjs';
import {notFound, badInput, conflict} from './errors.mjs';
import {parseObject, toJson, mergeObject, sameJson} from './json.mjs';
import {normalizeDomain, companyKey, cleanName} from './normalize.mjs';
import {keyset, pageOf} from './cursor.mjs';

export const accountFromRow = row => row && {
  id: row.id, workspaceId: row.workspace_id, name: row.name, nameKey: row.name_key, domain: row.domain, ownerId: row.owner_id,
  lifecycleStage: row.lifecycle_stage, firmographics: parseObject(row.firmographics), technographics: parseObject(row.technographics),
  attributes: parseObject(row.attributes), externalIds: parseObject(row.external_ids), source: row.source, createdAt: row.created_at, updatedAt: row.updated_at,
};

// Plain fields replace; JSON fields (firmographics, technographics, attributes, externalIds) merge key by key, a key
// set to null being removed.
const PLAIN = ['name', 'domain', 'ownerId', 'lifecycleStage', 'source'];
const JSON_FIELDS = ['firmographics', 'technographics', 'attributes', 'externalIds'];
const COLUMN = {name: 'name', domain: 'domain', ownerId: 'owner_id', lifecycleStage: 'lifecycle_stage', source: 'source',
  firmographics: 'firmographics', technographics: 'technographics', attributes: 'attributes', externalIds: 'external_ids'};

function cleanInput(input) {
  v.object(input, 'account');
  const out = {};
  if (input.name !== undefined) out.name = cleanName(v.string(input.name, 'name', {max: 300}));
  if (input.domain !== undefined) out.domain = input.domain === null || input.domain === '' ? null : v.domain(input.domain, 'domain');
  if (input.ownerId !== undefined) out.ownerId = v.string(input.ownerId, 'ownerId', {nullable: true, max: 200});
  if (input.lifecycleStage !== undefined) out.lifecycleStage = v.slug(input.lifecycleStage, 'lifecycleStage');
  if (input.source !== undefined) out.source = v.string(input.source, 'source', {nullable: true, max: 60});
  for (const field of JSON_FIELDS) if (input[field] !== undefined) out[field] = v.object(input[field], field);
  return out;
}

export function createAccounts(k) {
  const {db} = k;

  const byId = async (workspace, id) => accountFromRow(await db.prepare('SELECT * FROM gtm_accounts WHERE workspace_id = ? AND id = ?').bind(workspace, id).first());
  const byDomain = async (workspace, domain) => accountFromRow(await db.prepare('SELECT * FROM gtm_accounts WHERE workspace_id = ? AND domain = ?').bind(workspace, domain).first());

  async function insert(workspace, clean) {
    const name = clean.name || clean.domain;
    if (!name) throw badInput('an account needs a name or a domain');
    const now = k.now(), id = k.id('acc');
    const row = {
      id, workspace_id: workspace, name, name_key: companyKey(name), domain: clean.domain ?? null, owner_id: clean.ownerId ?? null,
      lifecycle_stage: clean.lifecycleStage ?? 'prospect', firmographics: toJson(mergeObject({}, clean.firmographics)),
      technographics: toJson(mergeObject({}, clean.technographics)), attributes: toJson(mergeObject({}, clean.attributes)),
      external_ids: toJson(mergeObject({}, clean.externalIds)), source: clean.source ?? null, created_at: now, updated_at: now,
    };
    await db.prepare(`INSERT INTO gtm_accounts (id, workspace_id, name, name_key, domain, owner_id, lifecycle_stage, firmographics, technographics, attributes, external_ids, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...Object.values(row)).run();
    const account = accountFromRow(row);
    await k.emit(workspace, {type: 'account.created', accountId: id, payload: {account}});
    return account;
  }

  async function apply(workspace, current, clean) {
    const next = {...current};
    for (const field of PLAIN) if (clean[field] !== undefined) next[field] = clean[field];
    for (const field of JSON_FIELDS) if (clean[field] !== undefined) next[field] = mergeObject(current[field], clean[field]);
    if (!next.name) throw badInput('name cannot be empty');
    const changed = [...PLAIN, ...JSON_FIELDS].filter(f => !sameJson(current[f], next[f]));
    if (!changed.length) return {account: current, changed};
    next.nameKey = companyKey(next.name);
    next.updatedAt = k.now();
    const sets = changed.map(f => COLUMN[f] + ' = ?'), values = changed.map(f => (JSON_FIELDS.includes(f) ? toJson(next[f]) : next[f]));
    try {
      await db.prepare(`UPDATE gtm_accounts SET ${sets.join(', ')}, name_key = ?, updated_at = ? WHERE workspace_id = ? AND id = ?`)
        .bind(...values, next.nameKey, next.updatedAt, workspace, current.id).run();
    } catch (error) {
      if (/UNIQUE constraint failed/i.test(String(error?.message))) throw conflict('Another account already has the domain ' + next.domain);
      throw error;
    }
    await k.emit(workspace, {type: 'account.updated', accountId: current.id, payload: {account: next, changed}});
    return {account: next, changed};
  }

  return {
    get: (workspace, id) => byId(v.workspaceId(workspace), v.string(id, 'id', {max: 100})),
    getByDomain: (workspace, domain) => byDomain(v.workspaceId(workspace), v.domain(domain, 'domain')),

    // Finds the account by id, then domain, then (only when no domain is known) exact name key among accounts with no
    // domain; updates it with the input, or creates one. → {account, created, changed: [field…]}.
    async upsert(workspace, input) {
      v.workspaceId(workspace);
      const clean = cleanInput(input);
      let current = null;
      if (input.id) { current = await byId(workspace, input.id); if (!current) throw notFound('Account'); }
      if (!current && clean.domain) current = await byDomain(workspace, clean.domain);
      if (!current && !clean.domain && clean.name) {
        current = accountFromRow(await db.prepare('SELECT * FROM gtm_accounts WHERE workspace_id = ? AND name_key = ? AND domain IS NULL ORDER BY created_at LIMIT 1')
          .bind(workspace, companyKey(clean.name)).first());
      }
      if (!current) {
        try { return {account: await insert(workspace, clean), created: true, changed: []}; } catch (error) {
          // Another request created the same domain first: update that one instead.
          if (!/UNIQUE constraint failed/i.test(String(error?.message)) || !clean.domain) throw error;
          current = await byDomain(workspace, clean.domain);
          if (!current) throw error;
        }
      }
      return {...(await apply(workspace, current, clean)), created: false};
    },

    // Updates an existing account. → {account, changed}. 404 if it does not exist.
    async update(workspace, id, patch) {
      v.workspaceId(workspace);
      const current = await byId(workspace, v.string(id, 'id', {max: 100}));
      if (!current) throw notFound('Account');
      return apply(workspace, current, cleanInput(patch));
    },

    // Newest first. Filters: ownerId, lifecycleStage, domain, q (start of the name key or domain).
    async list(workspace, {ownerId, lifecycleStage, domain, q, limit, cursor, includeMerged} = {}) {
      v.workspaceId(workspace);
      const where = ['workspace_id = ?'], params = [workspace];
      if (ownerId) { where.push('owner_id = ?'); params.push(ownerId); }
      if (lifecycleStage) { where.push('lifecycle_stage = ?'); params.push(lifecycleStage); }
      // Merge tombstones (lifecycleStage 'merged', left by hygiene) are hidden unless asked for by stage or includeMerged.
      else if (includeMerged !== true && includeMerged !== 'true') { where.push('lifecycle_stage != ?'); params.push(MERGED_STAGE); }
      if (domain) { where.push('domain = ?'); params.push(normalizeDomain(domain) ?? domain); }
      if (q) { const key = companyKey(q), d = String(q).trim().toLowerCase(); where.push('(substr(name_key, 1, ?) = ? OR substr(domain, 1, ?) = ?)'); params.push(key.length, key, d.length, d); }
      const page = keyset({cursor, columns: ['created_at', 'id'], direction: 'desc', limit});
      const rows = (await db.prepare(`SELECT * FROM gtm_accounts WHERE ${where.join(' AND ')}${page.and} ORDER BY ${page.orderBy} LIMIT ?`)
        .bind(...params, ...page.params, page.limit + 1).all()).results;
      return pageOf(rows, page.limit, r => [r.created_at, r.id], accountFromRow);
    },

    // Deletes the account; its contacts keep existing with account_id cleared. Events stay (history).
    async remove(workspace, id) {
      v.workspaceId(workspace);
      const current = await byId(workspace, v.string(id, 'id', {max: 100}));
      if (!current) throw notFound('Account');
      await db.batch([
        db.prepare('UPDATE gtm_contacts SET account_id = NULL, updated_at = ? WHERE workspace_id = ? AND account_id = ?').bind(k.now(), workspace, id),
        db.prepare('DELETE FROM gtm_accounts WHERE workspace_id = ? AND id = ?').bind(workspace, id),
      ]);
      await k.emit(workspace, {type: 'account.removed', accountId: id, payload: {accountId: id, domain: current.domain}});
      return {removed: true};
    },
  };
}
