// The module contract. A feature module is a plain object made by defineModule(); the engine installs it.
// See docs/gtm-engine.md, "The module contract", for every field.
import {GtmError} from './errors.mjs';
import {checkSchema} from './schema.mjs';
import {EVENT_TYPE, normaliseDeclarations} from './contracts.mjs';
import {SCOPES} from './scopes.mjs';

// Names the kernel uses for itself and its entities: no module may take them (event types start with them).
export const RESERVED_NAMES = new Set(['kernel', 'gtm', 'host', 'account', 'accounts', 'contact', 'contacts', 'suppression', 'config', 'workspace',
  'workspaces', 'event', 'events', 'alert', 'alerts', 'usage', 'timer', 'timers', 'mail', 'module', 'modules',
  // The first words of the shared fact events (events.mjs SHARED_EVENT_TYPES).
  'email', 'activity', 'meeting', 'lead', 'web', 'opportunity']);
export const MODULE_NAME = /^[a-z][a-z0-9]{1,23}$/;
export const ROUTE_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
export const ACCESS = ['read', 'write', 'admin', 'public'];
const FIELDS = new Set(['name', 'description', 'requires', 'schema', 'defaults', 'validateConfig', 'services', 'routes', 'on', 'tick', 'onTimer',
  'emits', 'consumes', 'consumesOptional', 'erase']);

const invalid = (name, why) => new GtmError(500, 'module_invalid', 'Module ' + name + ': ' + why);

// The write routes (not GET, not public, not access 'read') of a module that neither name a scope nor say `scope: null`
// on purpose: what a reviewer should look at. A write route that sends, spends, writes CRM data or changes config needs
// the matching scope (docs/gtm-engine.md, "Scopes"). → [{module, method, path}].
export function unscopedWriteRoutes(module) {
  return (module?.routes ?? []).filter(r => r.method !== 'GET' && r.access !== 'public' && r.access !== 'read' && !r.scope && !r.scopeDeclared)
    .map(r => ({module: module.name, method: r.method, path: r.path}));
}

export function defineModule(spec) {
  if (!spec || typeof spec !== 'object') throw invalid('?', 'defineModule takes an object');
  const {name} = spec;
  if (typeof name !== 'string' || !MODULE_NAME.test(name)) throw invalid(String(name), 'name must be 2 to 24 lowercase letters and digits, starting with a letter');
  if (RESERVED_NAMES.has(name)) throw invalid(name, 'name is reserved by the kernel');
  for (const key of Object.keys(spec)) if (!FIELDS.has(key)) throw invalid(name, 'unknown field ' + key + ' (known: ' + [...FIELDS].join(', ') + ')');

  const requires = {ports: [], modules: [], ...(spec.requires || {})};
  if (!Array.isArray(requires.ports) || !Array.isArray(requires.modules)) throw invalid(name, 'requires.ports and requires.modules must be lists');
  const schema = spec.schema ?? '';
  if (schema) checkSchema(schema, name);
  const defaults = spec.defaults ?? {};
  if (!defaults || typeof defaults !== 'object' || Array.isArray(defaults)) throw invalid(name, 'defaults must be an object');
  for (const fn of ['validateConfig', 'services', 'tick', 'onTimer', 'erase']) if (spec[fn] !== undefined && typeof spec[fn] !== 'function') throw invalid(name, fn + ' must be a function');

  const routes = (spec.routes ?? []).map((route, i) => {
    const where = 'routes[' + i + ']';
    if (!route || !ROUTE_METHODS.includes(route.method)) throw invalid(name, where + '.method must be one of ' + ROUTE_METHODS.join(', '));
    if (typeof route.path !== 'string' || !/^\/(?:[a-z0-9_-]+|:[a-zA-Z][a-zA-Z0-9]*)?(?:\/(?:[a-z0-9_-]+|:[a-zA-Z][a-zA-Z0-9]*))*$/.test(route.path)) throw invalid(name, where + '.path must look like /things/:id');
    if (typeof route.handler !== 'function') throw invalid(name, where + '.handler must be a function');
    // 'public' (no actor; the handler verifies the caller) is never a default: it must be written out.
    const access = route.access ?? (route.method === 'GET' ? 'read' : 'write');
    if (!ACCESS.includes(access)) throw invalid(name, where + '.access must be one of ' + ACCESS.join(', '));
    // scope: the capability an actor needs besides the access level (docs: "Scopes"). Never on a public route. `scope: null`
    // written out says "no scope, on purpose" (unscopedWriteRoutes does not report it).
    if (route.scope !== undefined && route.scope !== null && (!SCOPES.includes(route.scope) || access === 'public')) throw invalid(name, where + '.scope must be one of ' + SCOPES.join(', ') + ' (and not on a public route)');
    return {method: route.method, path: route.path, access, scope: route.scope ?? null, scopeDeclared: 'scope' in route, handler: route.handler};
  });
  // Scopes cannot regress: a write route must name the scope it needs, or say `scope: null` on purpose (docs "Scopes").
  const unscoped = unscopedWriteRoutes({name, routes});
  if (unscoped.length) throw invalid(name, 'write routes need a scope (or an explicit scope: null): ' + unscoped.map(r => r.method + ' ' + r.path).join(', '));
  const seen = new Set();
  for (const r of routes) { const key = r.method + ' ' + r.path.replace(/:[^/]+/g, ':'); if (seen.has(key)) throw invalid(name, 'two routes for ' + key); seen.add(key); }

  const on = spec.on ?? {};
  for (const [pattern, handler] of Object.entries(on)) {
    if (pattern !== '*' && !EVENT_TYPE.test(pattern.endsWith('.*') ? pattern.slice(0, -2) + '.x' : pattern)) throw invalid(name, 'on: "' + pattern + '" is not an event type or a pattern like signals.*');
    if (typeof handler !== 'function') throw invalid(name, 'on["' + pattern + '"] must be a function');
  }

  // The event contract: what this module emits (own types with payload declarations, shared facts as `true`) and
  // consumes. A module without them may emit nothing; checkContracts reports it.
  const fail = why => { throw invalid(name, why); };
  if (spec.emits !== undefined && (!spec.emits || typeof spec.emits !== 'object' || Array.isArray(spec.emits))) fail('emits must be an object {type: {description, payload}}');
  const emits = normaliseDeclarations(spec.emits ?? {}, fail, {allowShared: true, owner: name});
  if (spec.consumes !== undefined && (!Array.isArray(spec.consumes) || spec.consumes.some(t => typeof t !== 'string'))) fail('consumes must be a list of event types');
  const consumes = [...new Set(spec.consumes ?? [])];
  for (const t of consumes) if (t !== '*' && !EVENT_TYPE.test(t.endsWith('.*') ? t.slice(0, -2) + '.x' : t)) fail('consumes: "' + t + '" is not an event type or a pattern like signals.*');

  // Optional consumption: exact types owned by another module that may not be installed, with the payload fields this module
  // reads. checkContracts tolerates an absent owner and, when the owner is installed, checks that it declares every field.
  if (spec.consumesOptional !== undefined && (!spec.consumesOptional || typeof spec.consumesOptional !== 'object' || Array.isArray(spec.consumesOptional))) {
    fail('consumesOptional must be an object {type: [payload fields read]}');
  }
  const consumesOptional = {};
  for (const [t, fields] of Object.entries(spec.consumesOptional ?? {})) {
    if (!EVENT_TYPE.test(t)) fail('consumesOptional: "' + t + '" is not an exact event type (patterns are not allowed)');
    const owner = t.split('.')[0];
    if (owner === name) fail('consumesOptional: "' + t + '" is this module\'s own type');
    if (owner === 'host' || RESERVED_NAMES.has(owner) || !MODULE_NAME.test(owner)) fail('consumesOptional: "' + t + '" is not another module\'s type (kernel and shared facts are always declared: use consumes)');
    if (consumes.includes(t)) fail('consumesOptional: "' + t + '" is also in consumes; list it once');
    if (!Array.isArray(fields) || fields.some(f => typeof f !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(f))) fail('consumesOptional["' + t + '"] must be a list of payload field names');
    consumesOptional[t] = Object.freeze([...new Set(fields)]);
  }

  return Object.freeze({
    name, description: String(spec.description ?? ''), requires: Object.freeze({ports: [...requires.ports], modules: [...requires.modules]}), schema,
    defaults: Object.freeze({...defaults}), validateConfig: spec.validateConfig, services: spec.services, routes: Object.freeze(routes),
    on: Object.freeze({...on}), tick: spec.tick, onTimer: spec.onTimer, erase: spec.erase,
    emits: Object.freeze(emits), consumes: Object.freeze(consumes), consumesOptional: Object.freeze(consumesOptional), contractDeclared: spec.emits !== undefined && spec.consumes !== undefined, defined: true,
  });
}
