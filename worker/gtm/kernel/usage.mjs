// The usage and cost ledger: one row per billable unit of outside work (an enrichment lookup, an LLM call, a sent
// email, a DNS check from a paid API). Costs are integer micros of the currency (1 USD = 1,000,000). Append-only.
// A dedupeKey makes record() idempotent (a retried lookup is not charged twice).
import * as v from './validate.mjs';
import {parseObject, toJson} from './json.mjs';

export const usageFromRow = row => row && {
  id: row.id, workspaceId: row.workspace_id, module: row.module, provider: row.provider, operation: row.operation, units: row.units,
  costMicros: row.cost_micros, currency: row.currency, subjectType: row.subject_type, subjectId: row.subject_id, dedupeKey: row.dedupe_key,
  meta: parseObject(row.meta), occurredAt: row.occurred_at,
};

const GROUPS = {provider: 'provider', module: 'module', operation: 'operation', day: 'substr(occurred_at, 1, 10)', month: 'substr(occurred_at, 1, 7)'};

export function createUsage(k) {
  const {db} = k;
  return {
    // input: {module, provider, operation, units = 1, costMicros = 0, currency = 'USD', subjectType?, subjectId?,
    // dedupeKey?, meta?, occurredAt?}. → {entry, duplicate}.
    async record(workspace, input) {
      v.workspaceId(workspace);
      v.object(input, 'usage');
      const row = {
        id: k.id('use'), workspace_id: workspace, module: v.string(input.module, 'module', {max: 40}), provider: v.string(input.provider, 'provider', {max: 60}),
        operation: v.string(input.operation, 'operation', {max: 60}), units: v.integer(input.units ?? 1, 'units', {min: 0}),
        cost_micros: v.integer(input.costMicros ?? 0, 'costMicros', {min: 0}), currency: v.string(input.currency ?? 'USD', 'currency', {pattern: /^[A-Z]{3}$/}),
        subject_type: v.string(input.subjectType, 'subjectType', {optional: true, max: 40}) ?? null,
        subject_id: v.string(input.subjectId, 'subjectId', {optional: true, max: 100}) ?? null,
        dedupe_key: v.string(input.dedupeKey, 'dedupeKey', {optional: true, max: 300}) ?? null,
        meta: toJson(input.meta ?? {}, {name: 'usage meta', maxBytes: 8 * 1024}),
        occurred_at: v.timestamp(input.occurredAt, 'occurredAt', {optional: true}) ?? k.now(),
      };
      const result = await db.prepare(`INSERT OR IGNORE INTO gtm_usage (id, workspace_id, module, provider, operation, units, cost_micros, currency, subject_type, subject_id, dedupe_key, meta, occurred_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...Object.values(row)).run();
      if (!result.meta.changes) return {entry: usageFromRow(await db.prepare('SELECT * FROM gtm_usage WHERE workspace_id = ? AND dedupe_key = ?').bind(workspace, row.dedupe_key).first()), duplicate: true};
      return {entry: usageFromRow(row), duplicate: false};
    },

    // Totals over [from, to) (occurred_at), grouped by provider, module, operation, day or month, and filtered by
    // module, provider, subjectType/subjectId. → [{key, units, costMicros, count, currency}] largest cost first.
    async summary(workspace, {from, to, groupBy = 'provider', module, provider, subjectType, subjectId} = {}) {
      v.workspaceId(workspace);
      v.oneOf(groupBy, 'groupBy', Object.keys(GROUPS));
      const where = ['workspace_id = ?'], params = [workspace];
      if (from) { where.push('occurred_at >= ?'); params.push(v.timestamp(from, 'from')); }
      if (to) { where.push('occurred_at < ?'); params.push(v.timestamp(to, 'to')); }
      for (const [column, value] of [['module', module], ['provider', provider], ['subject_type', subjectType], ['subject_id', subjectId]]) {
        if (value) { where.push(column + ' = ?'); params.push(value); }
      }
      const rows = (await db.prepare(`SELECT ${GROUPS[groupBy]} AS key, currency, SUM(units) AS units, SUM(cost_micros) AS cost, COUNT(*) AS n
        FROM gtm_usage WHERE ${where.join(' AND ')} GROUP BY key, currency ORDER BY cost DESC, key`).bind(...params).all()).results;
      return rows.map(r => ({key: r.key, currency: r.currency, units: r.units, costMicros: r.cost, count: r.n}));
    },
  };
}
