// The JSON HTTP router. The host authenticates the caller and passes {workspace, actor}; the router matches
// /<module>/<route path> (after the host's basePath), checks the actor's role against the route's access, parses
// the JSON body and query, calls the handler and answers JSON. The handler also gets the body text as received
// (req.rawBody), for signatures over the exact bytes.
// Public routes (access 'public', for outside systems such as signed webhooks) are a separate surface: they are served
// only when the host calls with {workspace, public: true} (no actor; the handler verifies the caller itself), and a
// public call reaches nothing else. Without `public`, an actor is required and public routes are not found. Errors: a GtmError answers its status with
// {error: {code, message, details?}}; anything else answers 500 {error: {code: 'internal'}} and is logged.
// Scopes: a route may require one (route.scope); the actor's scopes come from its role, narrowed by actor.scopes.
// Network metadata: the host may pass {network: {ip, asn, asOrganization, country, region}} (what its edge knows about the
// caller); handlers get it, checked and trimmed, as req.network (null when not given).
// Idempotency-Key (write routes with an actor): see idempotency.mjs. Logs carry the route pattern and the error code, never the
// URL. redactUrl (for hosts) gives a URL as it may be logged: no query
// values, no unsubscribe token, no long opaque path segment.
import {GtmError, forbidden} from './errors.mjs';
import {workspaceId} from './validate.mjs';
import {hasScope} from './scopes.mjs';

export const ROLES = {viewer: 1, member: 2, admin: 3};
const NEEDS = {read: 1, write: 2, admin: 3};
const MAX_BODY = 1024 * 1024;

export const json = (body, status = 200, headers = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), {status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers}});

const errorResponse = error => json({error: error.toJSON()}, error.status);

// The request URL as it may be logged: no query values (an intake ?token=, an address), the segment after
// /unsubscribe/ (the token names the recipient) and any long opaque segment (a workspace token in the host's public
// path, a signature) replaced by [redacted]. Engine ids (prefix_hex) stay, for debugging.
const ENGINE_ID = /^[a-z][a-z0-9]{1,11}_[0-9a-z]{1,64}$/;
export function redactUrl(href) {
  let url;
  try { url = new URL(href); } catch { return '[unparseable url]'; }
  const parts = url.pathname.split('/');
  const path = parts.map((part, i) => (i > 0 && /^(unsubscribe|token|tokens)$/i.test(parts[i - 1])) || (part.length >= 24 && !ENGINE_ID.test(part)) ? '[redacted]' : part).join('/');
  const keys = [...new Set([...url.searchParams.keys()])];
  return path + (keys.length ? '?' + keys.map(key => encodeURIComponent(key) + '=[redacted]').join('&') : '');
}

// The host's network metadata about the caller, each field checked and trimmed; anything else is dropped. → frozen object | null.
export function networkOf(given) {
  if (given === undefined || given === null) return null;
  if (typeof given !== 'object' || Array.isArray(given)) throw new GtmError(500, 'host_invalid', 'network must be an object {ip, asn, asOrganization, country, region}');
  const text = (value, max) => (typeof value === 'string' && value.trim() ? value.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, max) : undefined);
  const asn = typeof given.asn === 'number' ? given.asn : typeof given.asn === 'string' && /^(?:AS)?\d{1,10}$/i.test(given.asn.trim()) ? Number(given.asn.trim().replace(/^AS/i, '')) : undefined;
  const out = {ip: text(given.ip, 64), asn: Number.isSafeInteger(asn) && asn >= 0 ? asn : undefined, asOrganization: text(given.asOrganization, 200),
    country: text(given.country, 8), region: text(given.region, 60)};
  return Object.freeze(Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)));
}

function compile(module, route) {
  const keys = [];
  const pattern = ('/' + module + (route.path === '/' ? '' : route.path)).replace(/:([a-zA-Z][a-zA-Z0-9]*)/g, (_, key) => { keys.push(key); return '([^/]+)'; });
  return {...route, module, keys, regex: new RegExp('^' + pattern + '/?$')};
}

// routes: [{module, method, path, access, handler}] → handle(request, {workspace, actor, basePath}, contextFor).
export function createRouter(routes, {logger, idempotency = null}) {
  const table = routes.map(r => compile(r.module, r));
  // Logged: the method, the route PATTERN (never the URL: a path can carry an unsubscribe token) and the error's code.
  const fromError = (error, request, route) => {
    if (error instanceof GtmError) return errorResponse(error);
    logger.error('request failed', {method: request?.method, route: route ? '/' + route.module + route.path : 'unmatched', error});
    return json({error: {code: 'internal', message: 'Internal error'}}, 500);
  };

  return async function handle(request, {workspace, actor, basePath = '', public: isPublic = false, network} = {}, contextFor) {
    let route = null;
    try {
      if (isPublic !== true && isPublic !== false) throw new GtmError(500, 'host_invalid', 'public must be true or false');
      if (!isPublic && (!actor || typeof actor !== 'object')) throw new GtmError(401, 'unauthenticated', 'No actor: the host must authenticate the request');
      workspaceId(workspace);
      const url = new URL(request.url);
      let path = url.pathname;
      if (basePath) {
        if (path !== basePath && !path.startsWith(basePath.replace(/\/$/, '') + '/')) throw new GtmError(404, 'not_found', 'No such route');
        path = path.slice(basePath.replace(/\/$/, '').length) || '/';
      }
      // A literal segment wins over a :param (GET /x/summary before GET /x/:id).
      const matching = table.filter(r => r.regex.test(path));
      const candidates = matching.filter(r => (r.access === 'public') === isPublic).sort((a, b) => a.keys.length - b.keys.length);
      if (!candidates.length) {
        if (!isPublic && matching.length) throw new GtmError(404, 'public_route', 'This is a public route: the host serves it only through its public endpoint');
        throw new GtmError(404, 'not_found', 'No such route');
      }
      const method = request.method === 'HEAD' ? 'GET' : request.method;
      route = candidates.find(r => r.method === method) ?? null;
      if (!route && !isPublic && matching.some(r => r.method === method)) throw new GtmError(404, 'public_route', 'This is a public route: the host serves it only through its public endpoint');
      if (!route) return json({error: {code: 'method_not_allowed', message: 'Use ' + [...new Set(candidates.map(r => r.method))].join(', ')}}, 405, {allow: [...new Set(candidates.map(r => r.method))].join(', ')});
      const role = isPublic ? null : ROLES[actor.role] ? actor.role : 'viewer';
      if (!isPublic && ROLES[role] < NEEDS[route.access]) throw forbidden('This needs ' + route.access + ' access');
      const caller = isPublic ? null : {...actor, role};
      if (route.scope && !hasScope(caller, route.scope)) throw new GtmError(403, 'scope_missing', 'This needs the ' + route.scope + ' scope', {scope: route.scope});

      const match = route.regex.exec(path), params = {};
      try { route.keys.forEach((key, i) => { params[key] = decodeURIComponent(match[i + 1]); }); } catch { throw new GtmError(400, 'invalid_input', 'Malformed path'); }
      const {rawBody, body} = await readBody(request, method, {lenient: isPublic});
      const net = networkOf(network);
      const query = Object.fromEntries(url.searchParams);
      const invoke = async () => {
        const result = await route.handler({workspace, actor: caller, public: isPublic, params, query, body, rawBody, method, path, request, network: net}, contextFor(route.module));
        if (result instanceof Response) return result;
        return result === undefined ? json(null, 204) : json(result);
      };
      const key = request.headers.get('idempotency-key');
      if (key === null || isPublic || method === 'GET' || !idempotency) return await invoke();
      const begun = await idempotency.begin({workspace, actorId: String(caller.id ?? ''), key, route: method + ' ' + path,
        request: method + ' ' + path + '\n' + url.search + '\n' + rawBody});
      if (begun.replay) {
        return new Response(begun.replay.status === 204 ? null : begun.replay.body, {status: begun.replay.status,
          headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'idempotent-replayed': 'true'}});
      }
      let response;
      try { response = await invoke(); } catch (error) { response = fromError(error, request, route); }
      await idempotency.finish(begun.id, response.status, response.status === 204 ? '' : await response.clone().text());
      return response;
    } catch (error) {
      return fromError(error, request, route);
    }
  };
}

// → {rawBody: the body text as received ('' for GET/DELETE or none), body: the parsed JSON object ({} when empty)}.
// A body that is not a JSON object is a 400, except on a public route (lenient), where body is null and the handler
// reads rawBody itself (form-encoded webhooks, JSON arrays).
async function readBody(request, method, {lenient = false} = {}) {
  if (method === 'GET' || method === 'DELETE') return {rawBody: '', body: {}};
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).length > MAX_BODY) throw new GtmError(413, 'too_large', 'Request body over 1 MB');
  if (!rawBody.trim()) return {rawBody, body: {}};
  let value;
  try { value = JSON.parse(rawBody); } catch { value = undefined; }
  if (value && typeof value === 'object' && !Array.isArray(value)) return {rawBody, body: value};
  if (lenient) return {rawBody, body: null};
  throw new GtmError(400, 'invalid_json', 'The request body must be a JSON object');
}
