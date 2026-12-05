// Safe JSON for columns and payloads. Reading never throws; writing refuses what would not round-trip.
import {badInput} from './errors.mjs';

// A stored JSON column back to a value: the fallback for null, empty or unreadable text.
export function parseJson(text, fallback = null) {
  if (text === null || text === undefined || text === '') return fallback;
  if (typeof text !== 'string') return text;
  try { return JSON.parse(text); } catch { return fallback; }
}

// A JSON object column: always a plain object.
export const parseObject = text => {
  const value = parseJson(text, {});
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
};

// A value to stored JSON text, at most maxBytes long (UTF-8). undefined is stored as null.
export function toJson(value, {maxBytes = 64 * 1024, name = 'value'} = {}) {
  let text;
  try { text = JSON.stringify(value === undefined ? null : value); } catch (error) { throw badInput(name + ' is not serialisable as JSON: ' + error.message); }
  if (text === undefined) throw badInput(name + ' is not serialisable as JSON');
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > maxBytes) throw badInput(name + ' is ' + bytes + ' bytes of JSON; the limit is ' + maxBytes);
  return text;
}

// Shallow merge of a JSON object patch: a key set to null is removed, any other value replaces.
export function mergeObject(base, patch) {
  const out = {...(base || {})};
  for (const [key, value] of Object.entries(patch || {})) {
    if (value === null) delete out[key];
    else if (value !== undefined) out[key] = value;
  }
  return out;
}

export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
