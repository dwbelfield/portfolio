// Per-workspace configuration, one JSON object per module: the module's `defaults` with the workspace's stored
// overrides on top (shallow, key by key), checked by the module's validateConfig. The kernel's own settings live
// under the module name 'kernel'. Event: config.updated {module, changed, revision}.
import * as v from './validate.mjs';
import {notFound, conflict, badInput} from './errors.mjs';
import {parseObject, toJson, mergeObject, sameJson} from './json.mjs';

// modules: Map(name → {defaults, validateConfig}).
export function createConfig(k, modules) {
  const {db} = k;
  const moduleOf = name => {
    const m = modules.get(name);
    if (!m) throw notFound('Module ' + name);
    return m;
  };
  const stored = async (workspace, name) => db.prepare('SELECT overrides, revision, updated_at, updated_by FROM gtm_config WHERE workspace_id = ? AND module = ?').bind(workspace, name).first();
  const effective = (m, overrides) => {
    const merged = mergeObject(m.defaults || {}, overrides);
    return m.validateConfig ? m.validateConfig(merged) ?? merged : merged;
  };

  const service = {
    // The effective configuration (defaults + overrides), as validated. Never throws for a stored value that the
    // module's newer validation rejects: it falls back to the defaults and logs, so a deploy never bricks a workspace.
    async get(workspace, name) {
      v.workspaceId(workspace);
      const m = moduleOf(name), row = await stored(workspace, name);
      try { return effective(m, parseObject(row?.overrides)); } catch (error) {
        k.ports.logger.warn('stored config no longer valid; using defaults', {workspace, module: name, error});
        return effective(m, {});
      }
    },

    // What is stored, for an editor: {values (effective), overrides, defaults, revision, updatedAt, updatedBy}.
    async describe(workspace, name) {
      v.workspaceId(workspace);
      const m = moduleOf(name), row = await stored(workspace, name), overrides = parseObject(row?.overrides);
      return {module: name, values: await service.get(workspace, name), overrides, defaults: m.defaults || {}, revision: row?.revision ?? 0,
        updatedAt: row?.updated_at ?? null, updatedBy: row?.updated_by ?? null};
    },

    // Merges `changes` into the stored overrides (a key set to null goes back to its default), validates the result,
    // and stores it. baseRevision, when given, must match the stored revision (409 otherwise). → describe().
    async set(workspace, name, changes, {baseRevision, actor} = {}) {
      v.workspaceId(workspace);
      const m = moduleOf(name);
      v.object(changes, 'config');
      for (const key of Object.keys(changes)) if (m.defaults && !(key in m.defaults)) throw badInput('Unknown setting for ' + name + ': ' + key);
      const row = await stored(workspace, name), revision = row?.revision ?? 0;
      if (baseRevision !== undefined && baseRevision !== null && Number(baseRevision) !== revision) throw conflict('The configuration changed since it was read', {revision});
      const before = parseObject(row?.overrides), overrides = mergeObject(before, changes);
      effective(m, overrides); // throws the module's own 400 when invalid
      if (sameJson(before, overrides)) return service.describe(workspace, name);
      const now = k.now(), by = actor?.id ?? null;
      const result = await db.prepare(`INSERT INTO gtm_config (workspace_id, module, overrides, revision, updated_by, updated_at) VALUES (?, ?, ?, 1, ?, ?)
        ON CONFLICT (workspace_id, module) DO UPDATE SET overrides = excluded.overrides, revision = gtm_config.revision + 1, updated_by = excluded.updated_by,
          updated_at = excluded.updated_at WHERE gtm_config.revision = ?`).bind(workspace, name, toJson(overrides), by, now, revision).run();
      if (!result.meta.changes) throw conflict('The configuration changed while it was being saved');
      const changed = [...new Set([...Object.keys(before), ...Object.keys(overrides)])].filter(key => !sameJson(before[key], overrides[key]));
      await k.emit(workspace, {type: 'config.updated', payload: {module: name, changed, revision: revision + 1}});
      return service.describe(workspace, name);
    },
  };
  return service;
}
