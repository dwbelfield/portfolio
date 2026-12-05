// Small input validators. Each returns the cleaned value or throws GtmError 400 naming the field. `optional: true`
// lets undefined and null through as undefined (null as null with `nullable: true`).
import {badInput} from './errors.mjs';
import {normalizeEmail, normalizeDomain} from './normalize.mjs';

const absent = value => value === undefined || value === null;
function skip(value, {optional, nullable}) {
  if (!absent(value)) return false;
  if (value === null && nullable) return true;
  if (optional || nullable) return true;
  return false;
}
const out = (value, {nullable}) => (value === null && nullable ? null : undefined);

export function string(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  if (typeof value !== 'string') throw badInput(name + ' must be a string');
  const text = opts.trim === false ? value : value.trim();
  const {min = opts.optional || opts.nullable ? 0 : 1, max = 1000, pattern} = opts;
  if (text.length < min) throw badInput(name + (min === 1 ? ' is required' : ' must be at least ' + min + ' characters'));
  if (text.length > max) throw badInput(name + ' must be at most ' + max + ' characters');
  if (pattern && !pattern.test(text)) throw badInput(name + ' is not in the expected format');
  return text;
}

export function integer(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  const n = typeof value === 'string' && /^-?\d+$/.test(value.trim()) ? Number(value) : value;
  if (!Number.isSafeInteger(n)) throw badInput(name + ' must be an integer');
  if (opts.min !== undefined && n < opts.min) throw badInput(name + ' must be at least ' + opts.min);
  if (opts.max !== undefined && n > opts.max) throw badInput(name + ' must be at most ' + opts.max);
  return n;
}

export function number(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  if (typeof value !== 'number' || !Number.isFinite(value)) throw badInput(name + ' must be a number');
  if (opts.min !== undefined && value < opts.min) throw badInput(name + ' must be at least ' + opts.min);
  if (opts.max !== undefined && value > opts.max) throw badInput(name + ' must be at most ' + opts.max);
  return value;
}

export function boolean(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  if (typeof value !== 'boolean') throw badInput(name + ' must be true or false');
  return value;
}

export function oneOf(value, name, allowed, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  if (!allowed.includes(value)) throw badInput(name + ' must be one of: ' + allowed.join(', '));
  return value;
}

// A lowercase identifier: letters, digits and underscores, starting with a letter (stages, kinds, channels).
export const slug = (value, name, opts = {}) => string(value, name, {max: 40, pattern: /^[a-z][a-z0-9_]*$/, ...opts});

export function object(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw badInput(name + ' must be an object');
  return value;
}

export function array(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  if (!Array.isArray(value)) throw badInput(name + ' must be a list');
  if (opts.max !== undefined && value.length > opts.max) throw badInput(name + ' has more than ' + opts.max + ' items');
  return opts.each ? value.map((item, i) => opts.each(item, name + '[' + i + ']')) : value;
}

// An ISO-8601 timestamp, returned in the engine's canonical form (UTC, milliseconds, Z).
export function timestamp(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  const ms = value instanceof Date ? value.getTime() : typeof value === 'string' && /^\d{4}-\d\d-\d\d/.test(value) ? Date.parse(value) : NaN;
  if (!Number.isFinite(ms)) throw badInput(name + ' must be an ISO-8601 timestamp');
  return new Date(ms).toISOString();
}

export function email(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  const clean = normalizeEmail(typeof value === 'string' ? value : '');
  if (!clean) throw badInput(name + ' is not a valid email address');
  return clean;
}

export function domain(value, name, opts = {}) {
  if (skip(value, opts)) return out(value, opts);
  const clean = normalizeDomain(typeof value === 'string' ? value : '');
  if (!clean) throw badInput(name + ' is not a valid domain');
  return clean;
}

// The workspace argument every service takes: a non-empty id the host chose.
export const WORKSPACE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
export function workspaceId(value) {
  if (typeof value !== 'string' || !WORKSPACE_PATTERN.test(value)) throw badInput('workspace must be an id of 1 to 64 letters, digits, _ . : or -');
  return value;
}
