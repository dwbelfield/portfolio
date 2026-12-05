// createEngine: wires the database, the ports and the installed modules into one engine.
// See docs/gtm-engine.md for the public surface; this file is the only place the pieces meet.
import {GtmError} from './errors.mjs';
import {resolvePorts, providersFor} from '../ports/ports.mjs';
import {nowIso, toIso, addMs} from './time.mjs';
import {kernelSchema} from './kernel-schema.mjs';
import {fragments, applySchema, combinedSql} from './schema.mjs';
import {createEvents, SHARED_EVENT_TYPES, REDISPATCH_AFTER} from './events.mjs';
import {KERNEL_EVENTS, payloadProblems, registry, optionalConsumptionProblems} from './contracts.mjs';
import {complianceSubscribers, unsubscribeRoutes} from './compliance.mjs';
import {createIdempotency} from './idempotency.mjs';
import {createLlm, tierModels} from './llm.mjs';
import {createPrivacy} from './privacy.mjs';
import {createWorkspaces} from './workspaces.mjs';
import {createAccounts} from './accounts.mjs';
import {createContacts} from './contacts.mjs';
import {createSuppression} from './suppression.mjs';
import {createConfig} from './config.mjs';
import {createAlerts} from './alerts.mjs';
import {createUsage} from './usage.mjs';
import {createTimers} from './timers.mjs';
import {createRateLimits} from './ratelimits.mjs';
import {createMail} from './mail.mjs';
import {createRouter} from './router.mjs';
import {kernelRoutes} from './routes.mjs';
import {safeLogger} from './log.mjs';

// settings (all optional; the host's configuration, never stored in the database):
//   publicUrl           (workspace) => 'https://…' (or a string with '{workspace}'): the base of the workspace's public
//                       entry; outreach unsubscribe links point at <publicUrl>/kernel/unsubscribe/<token>
//   unsubscribeSecret   string (≥ 16 chars): signs unsubscribe tokens. Without it or publicUrl, outreach mail fails closed
//   llmTiers            {small, mid, large}: a model id or {model, inputMicrosPerMTok?, outputMicrosPerMTok?} each
//   llmCacheTtlMs       default TTL of kernel.llm's response cache (7 days)
//   llmTimeoutMs        how long kernel.llm waits for the port (30 000); a call may pass its own timeoutMs
//   eventRetentionDays  events older than this are pruned by tick (default 730; null keeps everything)
//   strictContracts     true: an emitted payload that does not match its declaration throws (tests); false (default):
//                       it is logged as a warning. An undeclared event TYPE always throws.
export const SETTINGS = ['publicUrl', 'unsubscribeSecret', 'llmTiers', 'llmCacheTtlMs', 'llmTimeoutMs', 'eventRetentionDays', 'strictContracts'];
function checkSettings(given) {
  const settings = {...(given ?? {})}, bad = why => new GtmError(500, 'settings_invalid', 'settings.' + why);
  for (const key of Object.keys(settings)) if (!SETTINGS.includes(key)) throw bad(key + ' is not a setting (known: ' + SETTINGS.join(', ') + ')');
  if (settings.publicUrl !== undefined && typeof settings.publicUrl !== 'function' && typeof settings.publicUrl !== 'string') throw bad('publicUrl must be a function or a string');
  if (settings.unsubscribeSecret !== undefined && (typeof settings.unsubscribeSecret !== 'string' || settings.unsubscribeSecret.length < 16)) throw bad('unsubscribeSecret must be a string of at least 16 characters');
  tierModels(settings.llmTiers);
  if (settings.llmCacheTtlMs !== undefined && !(Number.isSafeInteger(settings.llmCacheTtlMs) && settings.llmCacheTtlMs >= 0)) throw bad('llmCacheTtlMs must be an integer ≥ 0');
  if (settings.llmTimeoutMs !== undefined && !(Number.isSafeInteger(settings.llmTimeoutMs) && settings.llmTimeoutMs >= 1 && settings.llmTimeoutMs <= 600_000)) throw bad('llmTimeoutMs must be an integer from 1 to 600000');
  if (settings.eventRetentionDays !== undefined && settings.eventRetentionDays !== null && !(Number.isFinite(settings.eventRetentionDays) && settings.eventRetentionDays >= 1)) throw bad('eventRetentionDays must be ≥ 1 or null');
  return Object.freeze(settings);
}

export function createEngine({db, ports: given = {}, modules = [], settings: givenSettings = {}} = {}) {
  if (!db || typeof db.prepare !== 'function' || typeof db.batch !== 'function') throw new GtmError(500, 'db_invalid', 'createEngine needs a D1-shaped db (prepare, batch)');
  // Every log line the engine writes goes through safeLogger (kernel/log.mjs): ids, codes and counts only.
  const resolved = resolvePorts(given);
  const ports = Object.freeze({...resolved, logger: safeLogger(resolved.logger)});
  const settings = checkSettings(givenSettings);
  // A payload that does not match its declaration: thrown (strict) or logged.
  const contractDrift = (who, type, problems) => {
    if (!problems.length) return;
    const message = who + ' emitted ' + type + ' with ' + problems.join(', ') + ' (see emits in its module.mjs / docs "Event contracts")';
    if (settings.strictContracts) throw new GtmError(500, 'event_payload_invalid', message, {type, problems});
    ports.logger.warn('event contract drift', {who, type, problems});
  };

  // Modules: made by defineModule, unique names, their requirements met.
  const byName = new Map();
  for (const m of modules) {
    if (!m?.defined) throw new GtmError(500, 'module_invalid', 'Install modules made by defineModule()');
    if (byName.has(m.name)) throw new GtmError(500, 'module_invalid', 'Module ' + m.name + ' is installed twice');
    byName.set(m.name, m);
  }
  for (const m of modules) {
    for (const port of m.requires.ports) if (ports[port] === undefined) throw new GtmError(500, 'port_missing', 'Module ' + m.name + ' requires the ' + port + ' port');
    for (const other of m.requires.modules) if (!byName.has(other)) throw new GtmError(500, 'module_missing', 'Module ' + m.name + ' requires module ' + other);
  }
  // Optional consumption (consumesOptional) whose owner is installed must agree with the owner's declaration.
  const optionalProblems = optionalConsumptionProblems(modules);
  if (optionalProblems.length) {
    if (settings.strictContracts) throw new GtmError(500, 'contract_mismatch', optionalProblems.join('; '), {problems: optionalProblems});
    ports.logger.warn('event contract mismatch', {problems: optionalProblems});
  }

  // The kernel services share one context. Services reach each other lazily (k.alerts(), k.suppression()) because
  // they are created in sequence.
  let kernel = null;
  const k = {
    db, ports,
    now: () => nowIso(ports.clock),
    id: prefix => ports.ids.next(prefix),
    emit: (workspace, input) => {
      const type = String(input?.type ?? '');
      if (KERNEL_EVENTS[type]) contractDrift('kernel', type, payloadProblems({owner: 'kernel', ...KERNEL_EVENTS[type]}, input.payload));
      return events.emit(workspace, input, {source: 'kernel'});
    },
    alerts: () => kernel.alerts,
    suppression: () => kernel.suppression,
    contacts: () => kernel.contacts,
    usage: () => kernel.usage,
  };
  // The kernel's compliance handlers (suppression loop) run first, then the modules' in install order.
  const subscribers = [...complianceSubscribers(k), ...modules.flatMap(m => Object.entries(m.on).map(([pattern, handler]) => ({module: m.name, pattern, handler})))];
  const events = createEvents(k, subscribers, (name, cause) => contextFor(name, cause));
  kernel = Object.freeze({
    workspaces: createWorkspaces(k),
    accounts: createAccounts(k),
    contacts: createContacts(k),
    suppression: createSuppression(k),
    config: createConfig(k, byName),
    events: {get: events.get, list: events.list, failures: events.failures},
    alerts: createAlerts(k),
    usage: createUsage(k),
    timers: createTimers(k, byName),
    rateLimits: createRateLimits(k, byName),
    mail: createMail(k, settings),
    llm: createLlm(k, settings),
    privacy: createPrivacy(k, {modules, contextFor: name => contextFor(name), settings}),
  });
  const idempotency = createIdempotency(k);

  // The ctx a module's services, handlers, routes and tick get. With a cause (the event being handled), emit()
  // records the chain (cause_id, depth) so loops stop at MAX_DEPTH.
  const contexts = new Map();
  function contextFor(name, cause = null) {
    if (!cause && contexts.has(name)) return contexts.get(name);
    const ctx = Object.freeze({
      module: name, db, ports, kernel, engine: api,
      now: k.now, id: k.id,
      config: workspace => kernel.config.get(workspace, name),
      emit: async (workspace, input, {cause: explicit} = {}) => {
        const type = String(input?.type ?? '');
        if (name !== 'kernel' && !type.startsWith(name + '.') && !SHARED_EVENT_TYPES.has(type)) {
          throw new GtmError(500, 'event_type_invalid', 'Module ' + name + ' may only emit its own events (' + name + '.…) or shared facts, not ' + type);
        }
        const declared = byName.get(name)?.emits?.[type];
        if (name !== 'kernel' && !declared) throw new GtmError(500, 'event_undeclared', 'Module ' + name + ' emitted ' + type + ', which its emits does not declare');
        if (declared && !declared.shared) contractDrift(name, type, payloadProblems({owner: name, ...declared}, input.payload));
        return events.emit(workspace, input, {source: name, cause: explicit ?? cause});
      },
      timers: {
        set: (workspace, key, dueAt, payload) => kernel.timers.set(workspace, {module: name, key, dueAt, payload}),
        get: (workspace, key) => kernel.timers.get(workspace, name, key),
        cancel: (workspace, key) => kernel.timers.cancel(workspace, name, key),
        list: (workspace, options) => kernel.timers.list(workspace, name, options),
      },
      // Engine-wide (cross-workspace) minimum interval per key, namespaced by this module (kernel.rateLimits).
      rateLimit: Object.freeze({
        take: (key, intervalMs) => kernel.rateLimits.take({module: name, key, intervalMs}),
        peek: key => kernel.rateLimits.peek({module: name, key}),
      }),
      providers: capability => providersFor(ports, capability),
      services: () => api.service(name),
      log: ports.logger,
      untrusted: options => untrustedContext(name, options),
    });
    if (!cause) contexts.set(name, ctx);
    return ctx;
  }

  // A context for code that handles text from outside (replies, fetched pages): it reads the CRM and config but cannot
  // send mail, spend (providers, enrichment, paid lookups), write, emit, set timers or reach the database, ports or
  // other modules — those members are absent or throw 403 untrusted_context. With {llm: true} it may make tool-less
  // model calls (kernel.llm.call with untrusted: true forced; still recorded in usage).
  function untrustedContext(name, {llm = false} = {}) {
    const deny = what => () => { throw new GtmError(403, 'untrusted_context', 'An untrusted-content context cannot ' + what); };
    const pick = (service, names) => Object.freeze(Object.fromEntries(names.map(n => [n, service[n]])));
    return Object.freeze({
      module: name, untrusted: true, now: k.now, id: k.id, log: ports.logger,
      config: workspace => kernel.config.get(workspace, name),
      emit: deny('emit events'),
      kernel: Object.freeze({
        accounts: pick(kernel.accounts, ['get', 'getByDomain', 'list']),
        contacts: pick(kernel.contacts, ['get', 'getByEmail', 'list']),
        suppression: pick(kernel.suppression, ['isSuppressed']),
        events: pick(kernel.events, ['get', 'list']),
        mail: Object.freeze({send: deny('send mail')}),
        llm: Object.freeze(llm ? {available: kernel.llm.available, tiers: kernel.llm.tiers,
          call: (workspace, request) => kernel.llm.call(workspace, {...request, untrusted: true}),
          tryCall: (workspace, request) => kernel.llm.tryCall(workspace, {...request, untrusted: true})}
          : {available: () => false, call: deny('spend on a model call (pass {llm: true} for tool-less calls)'), tryCall: deny('spend on a model call')}),
      }),
    });
  }

  // Services: each module's services(ctx), created once every module is known, so they can find each other.
  const services = new Map();
  const api = {
    db, ports, kernel,
    modules: () => modules.map(m => m.name),
    has: name => byName.has(name),
    // A module's services; GtmError 501 module_missing if it is not installed.
    service(name) {
      if (!byName.has(name)) throw new GtmError(501, 'module_missing', 'Module ' + name + ' is not installed');
      return services.get(name);
    },
    // A module's services, or null when it is not installed: for optional collaboration.
    optional: name => (byName.has(name) ? services.get(name) : null),
    emit: (workspace, input, {cause, source = 'host'} = {}) => events.emit(workspace, input, {cause, source}),
    // The event contract registry (the same as GET /kernel/events/contracts).
    contracts: () => registry(modules),
    handle: null,
    tick: null,
    pending: null,
    publicRoutes: null,
    migrate: () => applySchema(db, fragments(kernelSchema, modules)),
    schemaSql: options => combinedSql(fragments(kernelSchema, modules), options),
  };
  for (const m of modules) services.set(m.name, Object.freeze(m.services ? m.services(contextFor(m.name)) || {} : {}));

  // Public routes (access 'public'): what the host exposes without an actor, through engine.handle(…, {public: true}).
  // The kernel's own: GET and POST /kernel/unsubscribe/:token (one-click unsubscribe; GET shows a page that POSTs).
  const kernelRouteList = [
    ...kernelRoutes(kernel, () => modules.map(m => ({name: m.name, description: m.description,
      publicRoutes: publicRoutes().filter(r => r.module === m.name).map(({method, path}) => ({method, path}))})), {contracts: () => registry(modules)}),
    ...unsubscribeRoutes(k, settings),
  ].map(r => ({...r, scope: r.scope ?? null, module: 'kernel'}));
  const publicRoutes = () => [{name: 'kernel', routes: kernelRouteList}, ...modules].flatMap(m => m.routes.filter(r => r.access === 'public')
    .map(r => ({module: m.name, method: r.method, path: '/' + m.name + (r.path === '/' ? '' : r.path)})));
  api.publicRoutes = publicRoutes;
  const routes = [...kernelRouteList, ...modules.flatMap(m => m.routes.map(r => ({...r, module: m.name})))];
  const router = createRouter(routes, {logger: ports.logger, idempotency});
  api.handle = (request, options) => router(request, options, name => contextFor(name));

  // Periodic work. The host calls it on a schedule (every minute to every few minutes). Order: due timers, event
  // retries, stale events, each module's tick for each active workspace, then the alerts outbox. One failing step
  // never stops the next; the report lists the errors.
  api.tick = async (at) => {
    const now = at === undefined ? k.now() : toIso(at), errors = [];
    const step = async (label, fn) => { try { return await fn(); } catch (error) {
      errors.push({step: label, error: String(error?.message ?? error)});
      ports.logger.error('tick step failed', {step: label, error});
      return null;
    } };
    const timers = await step('timers', () => kernel.timers.runDue(now, name => {
      const m = byName.get(name);
      return m?.onTimer ? timer => m.onTimer(timer, contextFor(name)) : undefined;
    }));
    const retries = await step('event retries', () => events.retryDue(now));
    const redispatched = await step('stale events', () => events.redispatchStale(now));
    const workspaces = (await step('workspaces', () => kernel.workspaces.list())) || [];
    const ticked = {};
    for (const m of modules) {
      if (!m.tick) continue;
      ticked[m.name] = 0;
      for (const ws of workspaces) {
        const done = await step(m.name + ' tick ' + ws.id, async () => { await m.tick(contextFor(m.name), {workspace: ws.id, now}); return true; });
        if (done) ticked[m.name]++;
      }
    }
    const alerts = await step('alerts', () => kernel.alerts.flush(now));
    const pruned = await step('retention', async () => ({events: await kernel.privacy.pruneEvents(now), idempotency: await idempotency.prune(now), llmCache: await kernel.llm.prune(now), rateLimits: await kernel.rateLimits.prune(now)}));
    return {now, timers, retries, redispatched, workspaces: workspaces.length, ticked, alerts, pruned, errors};
  };

  // What a tick would pick up at `at`, counted and nothing else: no write, no send, no handler runs. For a host's dry run or
  // a health check. → {now, workspaces, timers: {module: n}, events: {retries: {module: n}, stale: n}, alerts: {module: n}, total}.
  api.pending = async (at) => {
    const now = at === undefined ? k.now() : toIso(at);
    const rows = async (sql, ...bind) => (await db.prepare(sql).bind(...bind).all()).results;
    const byModule = list => Object.fromEntries(list.filter(r => r.n > 0).map(r => [r.module, r.n]));
    const timers = byModule(await rows(`SELECT module, COUNT(*) AS n FROM gtm_timers WHERE status = 'pending' AND due_at <= ? GROUP BY module ORDER BY module`, now));
    const retries = {};
    for (const r of await rows(`SELECT subscriber, COUNT(*) AS n FROM gtm_event_failures WHERE status = 'retrying' AND next_attempt_at <= ? GROUP BY subscriber`, now)) {
      const module = String(r.subscriber).split(':')[0];
      retries[module] = (retries[module] ?? 0) + r.n;
    }
    const stale = (await db.prepare('SELECT COUNT(*) AS n FROM gtm_events WHERE dispatched_at IS NULL AND recorded_at <= ?').bind(addMs(now, -REDISPATCH_AFTER)).first())?.n ?? 0;
    const alerts = byModule(await rows(`SELECT module, COUNT(*) AS n FROM gtm_alerts WHERE status = 'pending' AND next_attempt_at <= ? GROUP BY module ORDER BY module`, now));
    const workspaces = (await db.prepare(`SELECT COUNT(*) AS n FROM gtm_workspaces WHERE status = 'active'`).first())?.n ?? 0;
    const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
    return {now, workspaces, timers, events: {retries, stale}, alerts, total: sum(timers) + sum(retries) + stale + sum(alerts)};
  };

  return Object.freeze(api);
}
