// Deterministic in-memory fakes of every port, for tests and demos. Each records what it was asked (`calls`, `sent`)
// and can be told to fail. Runs anywhere (no Node built-ins).
import {toIso} from '../kernel/time.mjs';

// A clock that moves only when told. set(iso), advance(ms) or advance({days, hours, minutes, seconds}).
export function fakeClock(start = '2026-01-05T12:00:00.000Z') {
  let ms = Date.parse(start);
  return {
    now: () => new Date(ms),
    iso: () => new Date(ms).toISOString(),
    set: at => { ms = Date.parse(toIso(at)); },
    advance: by => {
      ms += typeof by === 'number' ? by : ((by.days || 0) * 86400 + (by.hours || 0) * 3600 + (by.minutes || 0) * 60 + (by.seconds || 0)) * 1000 + (by.ms || 0);
      return new Date(ms).toISOString();
    },
  };
}

// Ids numbered per prefix: acc_000001, acc_000002, con_000001 …
export function sequentialIds() {
  const counts = new Map();
  return {next: prefix => { const n = (counts.get(prefix) || 0) + 1; counts.set(prefix, n); return prefix + '_' + String(n).padStart(6, '0'); }};
}

// A logger that keeps its entries: [{level, message, data}].
export function recordingLogger() {
  const entries = [];
  const at = level => (message, data) => { entries.push({level, message, data}); };
  return {entries, error: at('error'), warn: at('warn'), info: at('info')};
}

// fetch answering from routes: {'GET https://x.test/a': answer, 'https://x.test/b': answer, 'https://x.test/c*': answer}.
// A key without a method matches any method; one ending * matches by prefix. An answer is a Response, a plain value
// (sent as JSON 200), an Error (thrown, as a network failure is), or a function (request) => one of those.
// fetch.on(key, answer) adds a route; fetch.calls holds {method, url, headers, body}. No route: throws, naming it.
export function fakeFetch(routes = {}) {
  const table = new Map(Object.entries(routes));
  const fetch = async (input, init = {}) => {
    const request = new Request(input, init);
    const body = request.body ? await request.text() : null;
    const call = {method: request.method, url: request.url, headers: Object.fromEntries(request.headers), body};
    fetch.calls.push(call);
    const answer = find(table, request.method, request.url);
    if (answer === undefined) throw new Error('fakeFetch: no route for ' + request.method + ' ' + request.url);
    let value = typeof answer === 'function' ? await answer({...call, json: () => JSON.parse(body)}) : answer;
    if (value instanceof Error) throw value;
    if (value instanceof Response) return value.clone();
    return new Response(JSON.stringify(value), {status: 200, headers: {'content-type': 'application/json'}});
  };
  fetch.calls = [];
  fetch.on = (key, answer) => { table.set(key, answer); return fetch; };
  return fetch;
}
function find(table, method, url) {
  for (const key of [method + ' ' + url, url]) if (table.has(key)) return table.get(key);
  for (const [key, answer] of table) {
    if (!key.endsWith('*')) continue;
    const [m, pattern] = key.includes(' ') ? key.split(' ', 2) : [null, key];
    if ((!m || m === method) && url.startsWith(pattern.slice(0, -1))) return answer;
  }
  return undefined;
}

// DNS from a table: {'acme.test': {TXT: ['v=spf1 -all'], MX: ['10 mx.acme.test']}}. Unknown: []. An Error as the
// value throws (a resolver failure). dns.set(name, type, values), dns.calls.
export function fakeDns(records = {}) {
  const table = {...records}, calls = [];
  const dns = {
    calls,
    async resolve(name, type) {
      calls.push({name, type});
      const value = table[String(name).toLowerCase()]?.[type];
      if (value instanceof Error) throw value;
      return value ? [...value] : [];
    },
    set(name, type, values) { table[name.toLowerCase()] = {...table[name.toLowerCase()], [type]: values}; return dns; },
  };
  return dns;
}

// An LLM that answers by rules. llm.on(match, answer, method?): match is a string the prompt must contain, a RegExp,
// or a function (request) => boolean; answer is the response object or a function (request) => it.
// llm.script(operation, answer | [answers]): answers for one kernel.llm operation (request.operation), used before the
// `on` rules; a list is consumed in order (the last one repeats). complete() answers {text, usage}; structured()
// answers {data, usage}; an answer may carry usage and costMicros. Unmatched: complete gives {text: ''}, structured
// throws. llm.usage({inputTokens, outputTokens, costMicros?}) sets the default usage reported.
// llm.calls holds [{method, request, operation, module, tier, model}] (kernel.llm passes those in the request).
export function fakeLlm({rules = []} = {}) {
  const list = [...rules], scripts = new Map();
  let usage = {inputTokens: 0, outputTokens: 0}, cost;
  const pick = async (method, request) => {
    llm.calls.push({method, request, operation: request.operation, module: request.module, tier: request.tier, model: request.model});
    let answer;
    const script = request.operation !== undefined ? scripts.get(request.operation) : undefined;
    if (script) answer = script.length > 1 ? script.shift() : script[0];
    else {
      const text = [request.system, request.prompt].filter(Boolean).join('\n');
      const rule = list.find(r => (!r.method || r.method === method) && (typeof r.match === 'function' ? r.match(request) : r.match instanceof RegExp ? r.match.test(text) : text.includes(r.match)));
      answer = rule?.answer;
    }
    if (typeof answer === 'function') answer = await answer(request);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const base = () => ({usage: {...usage}, ...(cost === undefined ? {} : {costMicros: cost})});
  const llm = {
    calls: [],
    on(match, answer, method) { list.push({match, answer, method}); return llm; },
    script(operation, answers) { scripts.set(operation, Array.isArray(answers) ? [...answers] : [answers]); return llm; },
    usage({inputTokens = 0, outputTokens = 0, costMicros} = {}) { usage = {inputTokens, outputTokens}; cost = costMicros; return llm; },
    async complete(request) { const a = await pick('complete', request); return {text: '', ...base(), ...(typeof a === 'string' ? {text: a} : a)}; },
    async structured(request) {
      const a = await pick('structured', request);
      if (a === undefined) throw new Error('fakeLlm: no rule for structured request');
      return a && typeof a === 'object' && 'data' in a ? {...base(), ...a} : {data: a, ...base()};
    },
  };
  return llm;
}

// A secrets port that "seals" by reversing the text (NOT encryption: tests only). Sealed values start 'fake-sealed:'.
// secrets.calls holds [{method, value}].
export function fakeSecrets() {
  const calls = [];
  return {
    calls,
    async seal(plaintext) { calls.push({method: 'seal'}); return 'fake-sealed:' + [...String(plaintext)].reverse().join(''); },
    async open(sealed) {
      calls.push({method: 'open'});
      if (!String(sealed).startsWith('fake-sealed:')) throw new Error('fakeSecrets: not sealed by me');
      return [...String(sealed).slice('fake-sealed:'.length)].reverse().join('');
    },
  };
}

// A mailer that keeps what it sends. mailer.failNext(error) makes the next send throw.
export function fakeMailer() {
  let fail = null, n = 0;
  const sent = [];
  return {
    sent,
    failNext(error = new Error('fakeMailer: send failed')) { fail = error; },
    async send(message) {
      if (fail) { const e = fail; fail = null; throw e; }
      const messageId = 'msg-' + (++n);
      sent.push({...message, messageId});
      return {messageId};
    },
  };
}

// A notifier that keeps its alerts. notifier.failNext(error) makes the next notify throw.
export function fakeNotifier() {
  let fail = null;
  const sent = [];
  return {
    sent,
    failNext(error = new Error('fakeNotifier: notify failed')) { fail = error; },
    async notify(alert) {
      if (fail) { const e = fail; fail = null; throw e; }
      sent.push(alert);
    },
  };
}

// A data provider adapter. answer(capability, input) gives the lookup result (or a partial one); an Error is thrown.
// Default: {found: false}. adapter.calls holds [{capability, input}].
export function fakeProvider({name = 'fake', capabilities = ['company.enrich'], costMicros = 0, answer = () => ({found: false})} = {}) {
  const calls = [];
  return {
    name, capabilities, costMicros, calls,
    async lookup(capability, input) {
      calls.push({capability, input});
      const result = await answer(capability, input);
      if (result instanceof Error) throw result;
      return {found: false, data: null, confidence: 0, costMicros: typeof costMicros === 'number' ? costMicros : costMicros[capability] || 0, ...result};
    },
  };
}
