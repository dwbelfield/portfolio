// kernel.llm: the one way modules call a language model. It wraps the llm port with
// - tiers: callers ask for 'small' | 'mid' | 'large'; the host maps each to a model id (settings.llmTiers), so no module
//   names a model and a deprecation is a host setting change;
// - a content-hash response cache in gtm_llm_cache (per workspace, with a TTL);
// - automatic usage: every uncached call is recorded in the usage ledger (tokens and cost, as the port reports them,
//   or priced from the tier's per-million-token prices when the port reports no cost);
// - a cost ceiling (maxCostMicros) checked before the call when the tier has prices;
// - untrusted: true, which asserts the call carries no tools (for text from outside: replies, scraped pages);
// - a typed absence: call() throws 503 llm_unavailable with no llm port; tryCall() returns null, so a module can fall
//   back to rules;
// - a timeout (request.timeoutMs, default settings.llmTimeoutMs, 30 s): the port gets {timeoutMs, signal} (an AbortSignal
//   that fires at the deadline) and the kernel stops waiting then: call() throws 504 llm_timeout, tryCall() returns null
//   (the same clean fallback as no port). Nothing is cached or recorded for a call that timed out;
// - tiered prices: a tier's prices may change with the prompt's size (priceBands: the whole request is billed at the
//   band its input tokens fall in); the same priceOf prices the maxCostMicros estimate and the recorded cost. The
//   kernel holds no model names or prices: the host's settings.llmTiers supply them;
// - effort: 'minimal' | 'low' | 'medium' | 'high' passed to the port (thinking/effort control; thinking bills as output).
//   Default: the tier's `effort` setting, else 'minimal' on the small tier (closed-set classification), else none.
//   A port that does not understand it ignores it;
// - personalData: true (and untrusted) are passed to the port: the input holds personal data, so a host can keep it
//   off retaining endpoints (e.g. a provider's batch API); the kernel only passes them;
// - a retired model (the port throws status 410 or code llm_model_unavailable): the call records a zero-cost usage
//   row with meta.outcome 'model_unavailable', raises one kernel alert per tier per day, and throws 503
//   llm_model_unavailable; tryCall() returns null for it (rules still take over, but the operator is told).
import * as v from './validate.mjs';
import {GtmError, badInput} from './errors.mjs';
import {parseObject, toJson} from './json.mjs';
import {sha256Hex} from './crypto.mjs';
import {addMs, DAY} from './time.mjs';
import {requireScope} from './scopes.mjs';

export const LLM_TIERS = ['small', 'mid', 'large'];
export const DEFAULT_LLM_CACHE_TTL = 7 * DAY;
export const DEFAULT_LLM_TIMEOUT_MS = 30_000;
export const LLM_EFFORTS = ['minimal', 'low', 'medium', 'high'];
const PRICES = ['inputMicrosPerMTok', 'outputMicrosPerMTok'];
const priceOk = x => Number.isFinite(x) && x >= 0;

// settings.llmTiers: {small: 'model-id' | {model, inputMicrosPerMTok?, outputMicrosPerMTok?, priceBands?, effort?}, mid, large}.
// priceBands: [{aboveInputTokens, inputMicrosPerMTok, outputMicrosPerMTok}]: a request whose input tokens exceed a
// band's threshold is billed wholly at that band's prices (the highest threshold it exceeds); needs the base prices.
export function tierModels(given = {}) {
  const out = {};
  for (const [tier, value] of Object.entries(given ?? {})) {
    if (!LLM_TIERS.includes(tier)) throw new GtmError(500, 'settings_invalid', 'settings.llmTiers: unknown tier ' + tier + ' (small, mid, large)');
    const spec = typeof value === 'string' ? {model: value} : value;
    if (!spec || typeof spec.model !== 'string' || !spec.model) throw new GtmError(500, 'settings_invalid', 'settings.llmTiers.' + tier + ' needs a model id');
    const bad = what => new GtmError(500, 'settings_invalid', 'settings.llmTiers.' + tier + '.' + what);
    for (const price of PRICES) if (spec[price] !== undefined && !priceOk(spec[price])) throw bad(price + ' must be a number ≥ 0');
    if (spec.effort !== undefined && !LLM_EFFORTS.includes(spec.effort)) throw bad('effort must be one of ' + LLM_EFFORTS.join(', '));
    let bands;
    if (spec.priceBands !== undefined) {
      if (!Array.isArray(spec.priceBands) || spec.priceBands.length > 10) throw bad('priceBands must be a list of at most 10 bands');
      if (!PRICES.every(price => priceOk(spec[price]))) throw bad('priceBands needs the base inputMicrosPerMTok and outputMicrosPerMTok');
      bands = spec.priceBands.map((b, i) => {
        if (!b || !Number.isSafeInteger(b.aboveInputTokens) || b.aboveInputTokens < 1 || !PRICES.every(price => priceOk(b[price]))) throw bad('priceBands[' + i + '] needs aboveInputTokens (an integer ≥ 1) and both prices (numbers ≥ 0)');
        return Object.freeze({aboveInputTokens: b.aboveInputTokens, inputMicrosPerMTok: b.inputMicrosPerMTok, outputMicrosPerMTok: b.outputMicrosPerMTok});
      }).sort((a, b) => a.aboveInputTokens - b.aboveInputTokens);
      if (new Set(bands.map(b => b.aboveInputTokens)).size !== bands.length) throw bad('priceBands thresholds must differ');
    }
    out[tier] = Object.freeze({model: spec.model, inputMicrosPerMTok: spec.inputMicrosPerMTok, outputMicrosPerMTok: spec.outputMicrosPerMTok,
      ...(bands ? {priceBands: Object.freeze(bands)} : {}), ...(spec.effort ? {effort: spec.effort} : {})});
  }
  return Object.freeze(out);
}

const priced = t => Number.isFinite(t.inputMicrosPerMTok) && Number.isFinite(t.outputMicrosPerMTok);
// The cost of one request: the whole request at the prices of the highest band whose threshold its input exceeds
// (else the base prices). Used for both the pre-call ceiling and the recorded cost.
export function priceOf(t, inputTokens, outputTokens) {
  const band = (t.priceBands ?? []).reduce((hit, b) => inputTokens > b.aboveInputTokens ? b : hit, t);
  return Math.ceil((inputTokens * band.inputMicrosPerMTok + outputTokens * band.outputMicrosPerMTok) / 1_000_000);
}
const retired = error => error?.status === 410 || error?.code === 'llm_model_unavailable';

export function createLlm(k, settings) {
  const {db} = k, tiers = tierModels(settings.llmTiers), cacheTtl = settings.llmCacheTtlMs ?? DEFAULT_LLM_CACHE_TTL, defaultTimeout = settings.llmTimeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;

  // request: {tier, module, operation, input: string | {system?, prompt, maxTokens?, temperature?}, schema?, cacheKey?,
  //   cache = true, cacheTtlMs?, maxCostMicros?, untrusted = false, personalData = false, effort?, tools?, subjectType?, subjectId?,
  //   dedupeKey?, actor?, timeoutMs?}
  // → {text | data, usage: {inputTokens, outputTokens}, costMicros, model, tier, cached, overBudget?}
  async function call(workspace, request) {
    v.workspaceId(workspace);
    v.object(request, 'llm request');
    const tier = v.oneOf(request.tier, 'tier', LLM_TIERS);
    const module = v.string(request.module, 'module', {max: 40}), operation = v.string(request.operation, 'operation', {max: 60});
    const input = typeof request.input === 'string' ? {prompt: request.input} : v.object(request.input, 'input');
    const prompt = v.string(input.prompt, 'input.prompt', {max: 400_000, trim: false});
    const system = v.string(input.system, 'input.system', {optional: true, max: 100_000, trim: false});
    const maxTokens = v.integer(input.maxTokens, 'input.maxTokens', {optional: true, min: 1, max: 200_000});
    const temperature = v.number(input.temperature, 'input.temperature', {optional: true, min: 0, max: 2});
    const schema = v.object(request.schema, 'schema', {optional: true});
    const untrusted = v.boolean(request.untrusted, 'untrusted', {optional: true}) ?? false;
    const personalData = v.boolean(request.personalData, 'personalData', {optional: true}) ?? false;
    const askedEffort = request.effort === undefined ? undefined : v.oneOf(request.effort, 'effort', LLM_EFFORTS);
    if (request.tools !== undefined && untrusted) throw badInput('untrusted: true calls carry no tools');
    const maxCostMicros = v.integer(request.maxCostMicros, 'maxCostMicros', {optional: true, min: 0});
    const cacheKey = v.string(request.cacheKey, 'cacheKey', {optional: true, max: 300});
    const ttl = v.integer(request.cacheTtlMs, 'cacheTtlMs', {optional: true, min: 0}) ?? cacheTtl;
    const useCache = request.cache !== false && ttl > 0;
    const timeoutMs = v.integer(request.timeoutMs, 'timeoutMs', {optional: true, min: 1, max: 600_000}) ?? defaultTimeout;
    requireScope(request.actor, 'spend', 'A model call');
    const port = k.ports.llm;
    if (!port) throw new GtmError(503, 'llm_unavailable', 'No llm port is configured: fall back to rules');
    const t = tiers[tier];
    if (!t) throw new GtmError(503, 'llm_tier_unmapped', 'The host maps no model to the ' + tier + ' tier (settings.llmTiers)');
    const effort = askedEffort ?? t.effort ?? (tier === 'small' ? 'minimal' : undefined);

    if (maxCostMicros !== undefined && priced(t)) {
      const estimate = priceOf(t, Math.ceil(((system ?? '').length + prompt.length + (schema ? JSON.stringify(schema).length : 0)) / 3), maxTokens ?? 1024);
      if (estimate > maxCostMicros) throw new GtmError(402, 'llm_over_budget', 'This call could cost up to ' + estimate + ' micros; the ceiling is ' + maxCostMicros, {estimateMicros: estimate, maxCostMicros});
    }

    const key = await sha256Hex(JSON.stringify([t.model, module, operation, cacheKey ?? {system, prompt, schema, maxTokens, temperature}, ...(effort ? [effort] : [])]));
    const now = k.now();
    if (useCache) {
      const hit = await db.prepare('SELECT response FROM gtm_llm_cache WHERE workspace_id = ? AND cache_key = ? AND expires_at > ?').bind(workspace, key, now).first();
      if (hit) return {...parseObject(hit.response), costMicros: 0, model: t.model, tier, cached: true};
    }

    const controller = new AbortController();
    const portRequest = {system, prompt, maxTokens, temperature, model: t.model, tier, module, operation, noTools: untrusted || request.tools === undefined, untrusted, personalData,
      ...(effort ? {effort} : {}),
      ...(request.tools !== undefined ? {tools: request.tools} : {}), ...(schema ? {schema} : {}), timeoutMs, signal: controller.signal};
    let timer;
    const deadline = new Promise((_, reject) => { timer = setTimeout(() => {
      const error = new GtmError(504, 'llm_timeout', 'The model did not answer within ' + timeoutMs + ' ms');
      controller.abort(error); reject(error);
    }, timeoutMs); });
    let answer;
    try {
      answer = await Promise.race([schema ? port.structured(portRequest) : port.complete(portRequest), deadline]).finally(() => clearTimeout(timer));
    } catch (error) {
      if (retired(error)) await modelUnavailable(workspace, {tier, model: t.model, module, operation, subjectType: request.subjectType, subjectId: request.subjectId}, now);
      throw error;
    }
    const usage = {inputTokens: Math.max(0, Math.round(Number(answer?.usage?.inputTokens) || 0)), outputTokens: Math.max(0, Math.round(Number(answer?.usage?.outputTokens) || 0))};
    const costMicros = Number.isFinite(answer?.costMicros) ? Math.max(0, Math.round(answer.costMicros)) : priced(t) ? priceOf(t, usage.inputTokens, usage.outputTokens) : 0;
    await k.usage().record(workspace, {module, provider: t.model, operation, units: usage.inputTokens + usage.outputTokens, costMicros,
      subjectType: request.subjectType, subjectId: request.subjectId, dedupeKey: request.dedupeKey, meta: {tier, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens}});
    const result = schema ? {data: answer?.data ?? null, usage} : {text: String(answer?.text ?? ''), usage};
    if (useCache) {
      await db.prepare(`INSERT INTO gtm_llm_cache (id, workspace_id, cache_key, module, operation, model, response, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (workspace_id, cache_key) DO UPDATE SET response = excluded.response, created_at = excluded.created_at, expires_at = excluded.expires_at`)
        .bind(k.id('llc'), workspace, key, module, operation, t.model, toJson(result, {name: 'llm response', maxBytes: 512 * 1024}), now, addMs(now, ttl)).run();
    }
    const out = {...result, costMicros, model: t.model, tier, cached: false};
    if (maxCostMicros !== undefined && costMicros > maxCostMicros) {
      k.ports.logger.warn('llm call cost more than its ceiling', {module, operation, costMicros, maxCostMicros});
      out.overBudget = true;
    }
    return out;
  }

  // A retired model: a distinct usage row (no cost) for every refused call, and one alert per tier per day, then a
  // typed 503 the caller (tryCall) turns into its rules fallback.
  async function modelUnavailable(workspace, {tier, model, module, operation, subjectType, subjectId}, now) {
    await k.usage().record(workspace, {module, provider: model, operation, units: 0, costMicros: 0, subjectType, subjectId, meta: {tier, outcome: 'model_unavailable'}});
    await k.alerts().raise(workspace, {module: 'kernel', severity: 'warning', title: 'The ' + tier + ' model tier is unavailable',
      body: 'The model mapped to the ' + tier + ' tier answered that it is unavailable (retired?). Calls on this tier fall back to rules until settings.llmTiers maps a model that answers.',
      data: {tier, model, module, operation}, dedupeKey: 'llm-model-unavailable:' + tier + ':' + String(now).slice(0, 10)});
    throw new GtmError(503, 'llm_model_unavailable', 'The model of the ' + tier + ' tier is unavailable (retired?)', {tier, model});
  }

  return {
    available: () => Boolean(k.ports.llm),
    tiers: () => Object.fromEntries(Object.entries(tiers).map(([tier, t]) => [tier, t.model])),
    call,
    // call(), or null when no llm port is configured, the call timed out or the tier's model is unavailable (any other
    // failure still throws).
    tryCall: async (workspace, request) => {
      if (!k.ports.llm) return null;
      try { return await call(workspace, request); } catch (error) {
        if (error?.code !== 'llm_timeout' && error?.code !== 'llm_model_unavailable') throw error;
        k.ports.logger.warn(error.code === 'llm_timeout' ? 'llm call timed out; falling back' : 'llm model unavailable; falling back', {module: request?.module, operation: request?.operation, code: error.code});
        return null;
      }
    },
    async prune(now, limit = 500) {
      return (await db.prepare('DELETE FROM gtm_llm_cache WHERE id IN (SELECT id FROM gtm_llm_cache WHERE expires_at <= ? LIMIT ?)').bind(now, limit).run()).meta.changes;
    },
  };
}
