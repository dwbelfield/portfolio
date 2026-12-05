// A D1-shaped database over node:sqlite, for tests and for hosts that are not on Cloudflare. NODE ONLY: the engine
// itself never imports this file; a host (or gtm/testkit.mjs) creates the database and passes it in.
//
// The shape is Cloudflare D1's: db.prepare(sql).bind(...values) → first(column?) / all() / run() / raw(), db.batch(),
// db.exec(). It also holds code to D1's rules where SQLite alone would be more forgiving, so a test that passes here
// does not fail on D1: undefined or an object as a bound value is refused, booleans are stored as 1/0, at most 100
// bound values a statement, and no explicit transactions (D1 runs each batch as one transaction instead).
import {DatabaseSync} from 'node:sqlite';

export const D1_MAX_BOUND = 100;
const TRANSACTION = /^\s*(BEGIN|COMMIT|END|ROLLBACK|SAVEPOINT|RELEASE)\b/i;

function bindable(value, sql) {
  if (value === undefined) throw new TypeError(`D1_TYPE_ERROR: Type 'undefined' not supported for value 'undefined' in: ${sql.slice(0, 80)}`);
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'bigint') return value;
  if (value instanceof Uint8Array || value instanceof ArrayBuffer) return value instanceof ArrayBuffer ? new Uint8Array(value) : value;
  throw new TypeError(`D1_TYPE_ERROR: Type '${Array.isArray(value) ? 'array' : typeof value}' not supported in: ${sql.slice(0, 80)}`);
}

const plainRow = row => (row ? {...row} : null);

// path: ':memory:' (default) or a file. Returns the D1-shaped database; `.sqlite` is the underlying DatabaseSync,
// `.stats.statements` counts statements run (for tests that count work), `.close()` closes it.
export function sqliteDatabase(path = ':memory:') {
  const sqlite = new DatabaseSync(path);
  const stats = {statements: 0};
  let closed = false;

  const prepared = (sql, params) => {
    if (TRANSACTION.test(sql)) throw new Error('D1_ERROR: explicit transactions are not supported; use db.batch()');
    if (params.length > D1_MAX_BOUND) throw new Error('D1_ERROR: too many SQL variables (' + params.length + ', D1 allows ' + D1_MAX_BOUND + ')');
    stats.statements++;
    return sqlite.prepare(sql);
  };
  const meta = (changes = 0, lastRowId = 0) => ({changes: Number(changes), last_row_id: Number(lastRowId), rows_written: Number(changes), duration: 0, changed_db: changes > 0});
  const isReader = stmt => stmt.columns().length > 0;

  class Statement {
    constructor(sql, params = []) { this.sql = sql; this.params = params; }
    bind(...values) { return new Statement(this.sql, values.map(v => bindable(v, this.sql))); }
    async first(column) { return this.firstSync(column); }
    firstSync(column) {
      const row = plainRow(prepared(this.sql, this.params).get(...this.params));
      if (column === undefined) return row;
      if (!row) return null;
      if (!(column in row)) throw new Error('D1_COLUMN_NOTFOUND: Column not found: ' + column);
      return row[column];
    }
    async all() { return this.execute(); }
    async run() { return this.execute(); }
    async raw({columnNames = false} = {}) {
      const stmt = prepared(this.sql, this.params);
      const rows = stmt.all(...this.params).map(r => Object.values(r));
      return columnNames ? [stmt.columns().map(c => c.name), ...rows] : rows;
    }
    execute() {
      const stmt = prepared(this.sql, this.params);
      if (isReader(stmt)) {
        const results = stmt.all(...this.params).map(plainRow);
        const {changes, id} = sqlite.prepare('SELECT changes() AS changes, last_insert_rowid() AS id').get();
        return {success: true, results, meta: meta(/\bRETURNING\b/i.test(this.sql) ? changes : 0, id)};
      }
      const {changes, lastInsertRowid} = stmt.run(...this.params);
      return {success: true, results: [], meta: meta(changes, lastInsertRowid)};
    }
  }

  return {
    sqlite,
    stats,
    prepare: sql => new Statement(sql),
    // All or nothing, as D1 runs a batch.
    async batch(statements) {
      if (!Array.isArray(statements)) throw new TypeError('batch() takes a list of prepared statements');
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(s => {
          if (!(s instanceof Statement)) throw new TypeError('batch() takes statements made by this database\'s prepare()');
          return s.execute();
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    async exec(sql) {
      if (TRANSACTION.test(sql)) throw new Error('D1_ERROR: explicit transactions are not supported; use db.batch()');
      sqlite.exec(sql);
      return {count: sql.split(';').filter(s => s.trim()).length, duration: 0};
    },
    close: () => { if (!closed) { closed = true; sqlite.close(); } },
  };
}
