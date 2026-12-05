// Workspaces: the tenants. The host owns who belongs to a workspace; the engine keeps only the id, a name and
// whether it is active, so that tick() knows which workspaces to run periodic work for.
import * as v from './validate.mjs';
import {notFound} from './errors.mjs';

const fromRow = row => row && {id: row.workspace_id, name: row.name, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at};

export function createWorkspaces(k) {
  const {db} = k;
  const service = {
    // Creates the workspace if new; updates the name if given. Safe to call on every provisioning.
    async ensure(workspace, {name} = {}) {
      v.workspaceId(workspace);
      const clean = v.string(name, 'name', {optional: true, max: 200});
      const now = k.now();
      await db.prepare(`INSERT INTO gtm_workspaces (workspace_id, name, status, created_at, updated_at) VALUES (?, ?, 'active', ?, ?)
        ON CONFLICT (workspace_id) DO UPDATE SET name = CASE WHEN ? IS NULL THEN name ELSE excluded.name END, updated_at = CASE WHEN ? IS NULL THEN updated_at ELSE excluded.updated_at END`)
        .bind(workspace, clean ?? '', now, now, clean ?? null, clean ?? null).run();
      return service.get(workspace);
    },
    async get(workspace) {
      v.workspaceId(workspace);
      return fromRow(await db.prepare('SELECT * FROM gtm_workspaces WHERE workspace_id = ?').bind(workspace).first());
    },
    async list({status = 'active'} = {}) {
      return (await db.prepare('SELECT * FROM gtm_workspaces WHERE status = ? ORDER BY workspace_id').bind(status).all()).results.map(fromRow);
    },
    // 'active' or 'paused'. A paused workspace keeps its data; tick() skips it.
    async setStatus(workspace, status) {
      v.workspaceId(workspace);
      v.oneOf(status, 'status', ['active', 'paused']);
      const result = await db.prepare('UPDATE gtm_workspaces SET status = ?, updated_at = ? WHERE workspace_id = ?').bind(status, k.now(), workspace).run();
      if (!result.meta.changes) throw notFound('Workspace');
      return service.get(workspace);
    },
  };
  return service;
}
