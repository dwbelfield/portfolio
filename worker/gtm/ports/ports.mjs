// The ports: every way the engine touches the outside world, injected by the host. This file holds each port's
// shape (checked when the engine is created), the defaults the engine supplies when the host gives none (clock, ids,
// logger), and real implementations that need nothing but other ports (DNS over HTTPS through the fetch port).
// Fakes for tests are in ./fakes.mjs. Nothing here may import Node built-ins: it runs in Cloudflare Workers.
import {GtmError} from '../kernel/errors.mjs';

// Each port and the methods it must have. A port the host leaves out is undefined in ctx.ports, except the three
// with defaults. `providers` is a list of adapters, each with the PROVIDER shape.
export const PORTS = {
  clock: ['now'],                    // now(): Date
  ids: ['next'],                     // next(prefix): string, unique, e.g. 'acc_3f…'
  logger: ['error', 'warn', 'info'], // each (message, data?): void
  fetch: null,                       // a function with the WHATWG fetch signature
  dns: ['resolve'],                  // resolve(name, type 'TXT'|'MX'|'A'|'AAAA'|'CNAME'|'NS'): Promise<string[]>
  llm: ['complete', 'structured'],   // see docs/gtm-engine.md, "Ports"
  mailer: ['send'],                  // send(message): Promise<{messageId}>
  notifier: ['notify'],              // notify(alert): Promise<void>; optional erase(needles, {workspace}): Promise<number> (kernel erasure)
  providers: 'list',                 // [{name, capabilities, costMicros, lookup}]
  secrets: ['seal', 'open'],         // seal(plaintext): Promise<string>, open(sealed): Promise<string> — encryption at rest, host-keyed
};
export const PROVIDER = ['name', 'capabilities', 'lookup'];

export const systemClock = {now: () => new Date()};
export const randomIds = {next: prefix => prefix + '_' + crypto.randomUUID().replaceAll('-', '')};
export const consoleLogger = {
  error: (message, data) => console.error('[gtm] ' + message, data ?? ''),
  warn: (message, data) => console.warn('[gtm] ' + message, data ?? ''),
  info: () => {},
};
export const silentLogger = {error: () => {}, warn: () => {}, info: () => {}};

// The host's ports with defaults filled in, each checked against its shape. Unknown names are refused so a typo
// (`mail` for `mailer`) fails at start-up rather than at the first send.
export function resolvePorts(given = {}) {
  for (const name of Object.keys(given)) if (!(name in PORTS)) throw new GtmError(500, 'port_invalid', 'Unknown port: ' + name + ' (known: ' + Object.keys(PORTS).join(', ') + ')');
  const ports = {clock: systemClock, ids: randomIds, logger: consoleLogger, ...stripUndefined(given)};
  for (const [name, shape] of Object.entries(PORTS)) {
    const port = ports[name];
    if (port === undefined) continue;
    if (shape === null) {
      if (typeof port !== 'function') throw invalid(name, 'must be a function');
      // Called as ports.fetch(…), Workers' global fetch throws "Illegal invocation"; a wrapper calls it bare. Its own
      // properties (a fake's .calls) are kept.
      ports[name] = Object.assign((...args) => port(...args), port);
      continue;
    }
    if (shape === 'list') {
      if (!Array.isArray(port)) throw invalid(name, 'must be a list of provider adapters');
      port.forEach(checkProvider);
      const names = port.map(p => p.name);
      if (new Set(names).size !== names.length) throw invalid(name, 'has two adapters with the same name');
      continue;
    }
    for (const method of shape) if (typeof port?.[method] !== 'function') throw invalid(name, 'has no ' + method + '() method');
  }
  return Object.freeze(ports);
}
const stripUndefined = object => Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined));
const invalid = (name, why) => new GtmError(500, 'port_invalid', 'Port ' + name + ' ' + why);

export function checkProvider(adapter) {
  if (!adapter || typeof adapter.name !== 'string' || !adapter.name) throw invalid('providers', 'has an adapter with no name');
  if (!Array.isArray(adapter.capabilities) || !adapter.capabilities.every(c => typeof c === 'string')) throw invalid('providers', adapter.name + ': capabilities must be a list of strings');
  if (typeof adapter.lookup !== 'function') throw invalid('providers', adapter.name + ': has no lookup() method');
  return adapter;
}

// The adapters that offer a capability, in the order the host listed them.
export const providersFor = (ports, capability) => (ports.providers || []).filter(p => p.capabilities.includes(capability));

// A port a piece of work cannot do without: the port, or GtmError 503 port_missing.
export function requirePort(ports, name) {
  const port = ports[name];
  if (port === undefined || (Array.isArray(port) && !port.length)) throw new GtmError(503, 'port_missing', 'This needs the ' + name + ' port, which the host has not configured');
  return port;
}

const DNS_TYPES = {A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28};
// A DNS port over DNS-over-HTTPS (JSON API), using only the fetch port: works in Workers and Node alike.
// resolve(name, type) gives the record data as strings: TXT with its quoted segments joined, MX as
// "<priority> <exchange>", names without a trailing dot. No such name or no such record: [].
export function dohDns({fetch, endpoint = 'https://cloudflare-dns.com/dns-query'}) {
  if (typeof fetch !== 'function') throw invalid('dns', 'over HTTPS needs a fetch function');
  return {
    async resolve(name, type) {
      const code = DNS_TYPES[type];
      if (!code) throw new GtmError(400, 'invalid_input', 'Unsupported DNS record type: ' + type);
      const response = await fetch(endpoint + '?name=' + encodeURIComponent(name) + '&type=' + type, {headers: {accept: 'application/dns-json'}});
      if (!response.ok) throw new GtmError(502, 'dns_failed', 'DNS lookup failed with HTTP ' + response.status);
      const answer = await response.json();
      if (answer.Status === 3) return [];
      if (answer.Status !== 0) throw new GtmError(502, 'dns_failed', 'DNS lookup failed with status ' + answer.Status);
      return (answer.Answer || []).filter(r => r.type === code).map(r => cleanRecord(type, String(r.data)));
    },
  };
}
function cleanRecord(type, data) {
  if (type === 'TXT') { const parts = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => m[1].replace(/\\(.)/g, '$1')); return parts.length ? parts.join('') : data; }
  return data.replace(/\.$/, '').replace(/\.(\s|$)/g, '$1');
}
