// The schema system. The kernel and every module own a schema fragment: a string of idempotent
// `CREATE TABLE IF NOT EXISTS` / `CREATE [UNIQUE] INDEX IF NOT EXISTS` statements, never data. checkSchema enforces
// the conventions (docs/gtm-engine.md, "Schema conventions"); migrate applies fragments to a database (tests,
// standalone hosts); schemaSql emits one combined file for hosts that apply reviewed migrations out of band.
import {GtmError} from './errors.mjs';

// Statements of a SQL text, split at semicolons outside quotes, with -- and /* */ comments removed.
export function splitSql(sql) {
  const out = [];
  let current = '', quote = null;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i], next = sql[i + 1];
    if (quote) {
      current += c;
      if (c === quote) { if (next === quote) { current += next; i++; } else quote = null; }
      continue;
    }
    if (c === '-' && next === '-') { while (i < sql.length && sql[i] !== '\n') i++; current += '\n'; continue; }
    if (c === '/' && next === '*') { const end = sql.indexOf('*/', i + 2); i = end < 0 ? sql.length : end + 1; current += ' '; continue; }
    if (c === '\'' || c === '"' || c === '`') { quote = c; current += c; continue; }
    if (c === ';') { if (current.trim()) out.push(current.trim()); current = ''; continue; }
    current += c;
  }
  if (quote) throw new GtmError(500, 'schema_invalid', 'Unterminated quote in schema SQL');
  if (current.trim()) out.push(current.trim());
  return out;
}

const TABLE = /^CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([\s\S]*)\)\s*(?:WITHOUT\s+ROWID|STRICT|\s|,)*$/i;
const INDEX = /^CREATE\s+(UNIQUE\s+)?INDEX\s+IF\s+NOT\s+EXISTS\s+([A-Za-z_][A-Za-z0-9_]*)\s+ON\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)([\s\S]*)$/i;

// Checks one owner's fragment and describes it: {tables: [{name, columns}], indexes: [{name, table, unique}]}.
// owner is 'kernel' or a module name; a module's tables and indexes must be named gtm_<module>_…, the kernel's gtm_….
export function checkSchema(sql, owner) {
  if (typeof sql !== 'string') throw new GtmError(500, 'schema_invalid', owner + ': schema must be a string of SQL');
  const prefix = owner === 'kernel' ? 'gtm_' : 'gtm_' + owner + '_';
  const problems = [], tables = [], indexes = [];
  for (const statement of splitSql(sql)) {
    const short = statement.replace(/\s+/g, ' ').slice(0, 60);
    const table = TABLE.exec(statement), index = INDEX.exec(statement);
    if (table) {
      const [, name, body] = table;
      const columns = columnNames(body);
      if (!name.startsWith(prefix)) problems.push(`table ${name} must be named ${prefix}…`);
      if (!columns.includes('workspace_id')) problems.push(`table ${name} has no workspace_id column`);
      if (/\bREFERENCES\b/i.test(body)) problems.push(`table ${name} declares a foreign key (REFERENCES); the engine uses none`);
      if (/\bAUTOINCREMENT\b/i.test(body)) problems.push(`table ${name} uses AUTOINCREMENT; ids are text from the ids port`);
      tables.push({name, columns});
    } else if (index) {
      const [, unique, name, on, , rest] = index;
      if (!name.startsWith(prefix)) problems.push(`index ${name} must be named ${prefix}…`);
      if (!on.startsWith(prefix)) problems.push(`index ${name} is on ${on}, not one of ${owner}'s own tables`);
      if (rest.trim() && !/^WHERE\b/i.test(rest.trim())) problems.push(`index ${name}: unexpected text after the column list`);
      indexes.push({name, table: on, unique: Boolean(unique)});
    } else {
      problems.push('only CREATE TABLE IF NOT EXISTS and CREATE [UNIQUE] INDEX IF NOT EXISTS are allowed: ' + short);
    }
  }
  if (problems.length) throw new GtmError(500, 'schema_invalid', owner + ' schema: ' + problems.join('; '));
  return {tables, indexes};
}

// The column names of a CREATE TABLE body: the first word of each top-level definition that is not a constraint.
function columnNames(body) {
  const parts = [];
  let depth = 0, current = '';
  for (const c of body) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) { parts.push(current); current = ''; continue; }
    current += c;
  }
  parts.push(current);
  return parts.map(p => p.trim()).filter(p => p && !/^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT)\b/i.test(p))
    .map(p => p.split(/\s+/)[0].replace(/^["`[]|["`\]]$/g, ''));
}

// Each owner's fragment in install order: the kernel first, then the modules as given.
export function fragments(kernelSchema, modules) {
  return [{owner: 'kernel', sql: kernelSchema}, ...modules.filter(m => m.schema).map(m => ({owner: m.name, sql: m.schema}))];
}

// Applies the fragments to db in one batch (D1 runs a batch as one transaction). Idempotent: safe on every start.
export async function applySchema(db, list) {
  const statements = [];
  for (const {owner, sql} of list) { checkSchema(sql, owner); statements.push(...splitSql(sql)); }
  if (statements.length) await db.batch(statements.map(s => db.prepare(s)));
  return statements.length;
}

// One combined SQL text of the fragments, for a host that reviews and applies schema out of band. Schema only.
export function combinedSql(list, {title = 'GTM engine schema'} = {}) {
  const lines = ['-- ' + title + '. Generated by gtm/kernel/schema.mjs combinedSql: schema only, idempotent, no data.', ''];
  for (const {owner, sql} of list) {
    checkSchema(sql, owner);
    lines.push('-- ' + owner);
    for (const statement of splitSql(sql)) lines.push(statement + ';');
    lines.push('');
  }
  return lines.join('\n');
}
