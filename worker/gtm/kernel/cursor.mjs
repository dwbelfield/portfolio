// Keyset pagination. A cursor is an opaque string holding the sort key of the last row returned; the next page
// continues strictly after it, so rows inserted meanwhile never shift a page.
//
//   const page = keyset({cursor, columns: ['created_at', 'id'], direction: 'desc'});
//   const rows = (await db.prepare(`SELECT * FROM gtm_x WHERE workspace_id = ?${page.and} ORDER BY ${page.orderBy} LIMIT ?`)
//     .bind(ws, ...page.params, page.limit + 1).all()).results;
//   return pageOf(rows, page.limit, row => [row.created_at, row.id], toObject);
import {badInput} from './errors.mjs';

export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 200;

const toBase64Url = text => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = text => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

export const encodeCursor = values => toBase64Url(JSON.stringify(values));
export function decodeCursor(cursor, length) {
  try {
    const values = JSON.parse(fromBase64Url(String(cursor)));
    if (Array.isArray(values) && values.length === length && values.every(v => typeof v === 'string' || typeof v === 'number')) return values;
  } catch { /* fall through */ }
  throw badInput('cursor is not valid for this list');
}

export function clampLimit(limit, {fallback = DEFAULT_LIMIT, max = MAX_LIMIT} = {}) {
  if (limit === undefined || limit === null || limit === '') return fallback;
  const n = Number(limit);
  if (!Number.isInteger(n) || n < 1) throw badInput('limit must be a positive integer');
  return Math.min(n, max);
}

// The SQL pieces for one page: `and` (a condition to append to a WHERE, empty on the first page), its params, the
// ORDER BY list and the clamped limit. Columns are trusted identifiers chosen by the caller, never user input.
export function keyset({cursor, columns, direction = 'desc', limit}) {
  const op = direction === 'asc' ? '>' : '<', dir = direction === 'asc' ? 'ASC' : 'DESC';
  const orderBy = columns.map(c => c + ' ' + dir).join(', ');
  const out = {and: '', params: [], orderBy, limit: clampLimit(limit)};
  if (cursor === undefined || cursor === null || cursor === '') return out;
  const values = decodeCursor(cursor, columns.length);
  // (a, b) < (x, y)  ==  a < x OR (a = x AND b < y), spelled out for engines without row values.
  const parts = [];
  for (let i = 0; i < columns.length; i++) {
    const eq = columns.slice(0, i).map(c => c + ' = ?');
    parts.push('(' + [...eq, columns[i] + ' ' + op + ' ?'].join(' AND ') + ')');
    out.params.push(...values.slice(0, i), values[i]);
  }
  out.and = ' AND (' + parts.join(' OR ') + ')';
  return out;
}

// One page from rows fetched with LIMIT limit + 1: the items (mapped) and the cursor for the next page, or null.
export function pageOf(rows, limit, keyOf, map = row => row) {
  const more = rows.length > limit, kept = more ? rows.slice(0, limit) : rows;
  return {items: kept.map(map), next: more ? encodeCursor(keyOf(kept.at(-1))) : null};
}
