// The event contract registry. Every event type the engine knows is declared once, with a description and its payload
// fields: the kernel's own events and the shared facts here, each module's in its `emits`. A module also lists what it
// `consumes`. The engine refuses (at run time) a module emitting a type it did not declare; checkContracts finds the
// static problems (a consumed type nobody declares, a handler missing from `consumes`); GET /kernel/events/contracts
// serves the whole registry to agents. docs/gtm-engine.md, "Event contracts", is the reference.
//
// A payload declaration is {field: '<type>[?] [pii] [— description]'}: `?` marks an optional field, `pii` a field that
// holds personal data (erasure redacts it). The type word is documentation (string, integer, boolean, object, list,
// iso, micros, id, 'a'|'b', …); the engine checks field names, not value types.
import {GtmError} from './errors.mjs';

export const EVENT_TYPE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,4}$/;
const FIELD = /^[a-zA-Z][a-zA-Z0-9_]*$/;
const SPEC = /^\s*(\S+?)(\?)?(?:\s+(pii))?(?:\s*(?:—|–|--|-)\s*([\s\S]*))?\s*$/;

// '<type>[?] [pii] [— description]' → {type, optional, pii, description}, or null when unreadable.
export function parseField(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const m = SPEC.exec(text);
  if (!m) return null;
  return {type: m[1], optional: Boolean(m[2]), pii: Boolean(m[3]), description: (m[4] ?? '').trim()};
}

// {type: {description, payload}} as written → normalised and checked; throws via `fail(message)`.
export function normaliseDeclarations(declared, fail, {allowShared = false, owner} = {}) {
  const out = {};
  for (const [type, spec] of Object.entries(declared ?? {})) {
    if (!EVENT_TYPE.test(type)) fail('emits: "' + type + '" is not an event type');
    if (allowShared && SHARED_EVENTS[type]) {
      if (spec !== true && !(spec && typeof spec === 'object' && spec.payload === undefined)) fail('emits["' + type + '"]: a shared fact is declared by the kernel; write true or {description}');
      out[type] = {shared: true, description: String(spec?.description ?? SHARED_EVENTS[type].description)};
      continue;
    }
    if (owner && !type.startsWith(owner + '.')) fail('emits: "' + type + '" is neither ' + owner + '.… nor a shared fact');
    if (!spec || typeof spec !== 'object' || typeof spec.description !== 'string' || !spec.description.trim()) fail('emits["' + type + '"] needs {description, payload}');
    const payload = {};
    for (const [field, text] of Object.entries(spec.payload ?? {})) {
      if (!FIELD.test(field)) fail('emits["' + type + '"].payload: "' + field + '" is not a field name');
      const parsed = parseField(text);
      if (!parsed) fail('emits["' + type + '"].payload.' + field + ' must be a string like \'string? — what it is\'');
      payload[field] = {...parsed, text};
    }
    out[type] = {description: spec.description.trim(), payload};
  }
  return out;
}

const kernelFail = message => { throw new GtmError(500, 'contract_invalid', 'kernel: ' + message); };

// The kernel's own events (emitted only by the kernel).
export const KERNEL_EVENTS = normaliseDeclarations({
  'account.created': {description: 'An account was created', payload: {account: 'object — the account as stored'}},
  'account.updated': {description: 'An account changed', payload: {account: 'object — the account after the change', changed: 'list — the fields that changed'}},
  'account.removed': {description: 'An account was deleted', payload: {accountId: 'id', domain: 'string? — its domain, null when none'}},
  'contact.created': {description: 'A contact was created', payload: {contact: 'object pii — the contact as stored'}},
  'contact.updated': {description: 'A contact changed', payload: {contact: 'object pii — the contact after the change', changed: 'list — the fields that changed'}},
  'contact.removed': {description: 'A contact was deleted (or erased: then every module has also had its erase hook called)', payload: {contactId: 'id', erased: 'boolean? — true when removed by kernel.privacy.erase'}},
  'suppression.added': {description: 'A suppression entry was added, refreshed or merged (never weakened: see "suppression")', payload: {entry: 'object pii — the entry as it now stands (value may be an address)'}},
  'suppression.removed': {description: 'A suppression entry was removed (a protected one only by a forced, noted admin removal)', payload: {entry: 'object pii — the entry as it was',
    forced: 'boolean? — true when a protected entry (unsubscribed, complained, bounced) was removed', actorId: 'string? — who removed it, when an actor did', note: 'string? pii — why'}},
  'config.updated': {description: 'A module\'s workspace config changed', payload: {module: 'string', changed: 'list — the keys that changed', revision: 'integer'}},
}, kernelFail);

// The people on an opportunity (optional on every opportunity.* fact; the event's contactId is the primary contact).
const OPPORTUNITY_CONTACTS = {contactIds: 'list? — ids of the contacts on the opportunity (contact roles), the primary one included',
  contactRoles: "object? — {contactId: role}, role a slug such as 'decision_maker', 'economic_buyer', 'champion', 'user'"};

// Facts several modules (or the host) produce and consume. Any module may emit them after listing them in `emits`
// (as `true`); the host may always. Extra payload fields are allowed on shared facts.
export const SHARED_EVENTS = normaliseDeclarations({
  'email.sent': {description: 'An email left through a mailer', payload: {messageId: 'string', from: 'string pii — the sending mailbox', to: 'string|list pii — recipients',
    subject: 'string pii', channel: "'email'", sequenceId: 'string?', stepId: 'string?', variantId: 'string?', sendingDomain: 'string?'}},
  'email.delivered': {description: 'The receiving server accepted a message', payload: {messageId: 'string'}},
  'email.replied': {description: 'A reply arrived', payload: {messageId: 'string', inReplyTo: 'string?', references: 'string|list? — the References header (message ids)',
    from: 'string pii', subject: 'string? pii', text: 'string? pii — the reply text (untrusted)', receivedAt: 'iso'}},
  'email.bounced': {description: 'A message bounced. The kernel suppresses the address when the bounce is hard (see "Suppression loop")', payload: {messageId: 'string?', email: 'string pii',
    kind: "'hard'|'soft' — the ESP's own label", code: 'string? — SMTP reply and/or enhanced status code, e.g. "550 5.1.1"', diagnostic: 'string? pii', sendingDomain: 'string?'}},
  'email.complained': {description: 'A recipient marked a message as spam (feedback loop). The kernel suppresses the address on all channels', payload: {messageId: 'string?', email: 'string pii', sendingDomain: 'string?'}},
  'email.unsubscribed': {description: 'A recipient unsubscribed. The kernel suppresses the address on all channels', payload: {email: 'string pii', messageId: 'string?',
    method: "string? — 'one_click' (the kernel route), 'link', 'reply', 'esp'"}},
  'activity.logged': {description: 'A touch on another channel was logged', payload: {channel: "string — 'linkedin'|'call'|'sms'|'meeting'|…", kind: 'string', outcome: 'string?', ownerId: 'string?', note: 'string? pii'}},
  'meeting.booked': {description: 'A meeting was booked', payload: {meetingId: 'string', startsAt: 'iso', ownerId: 'string?', source: 'string?'}},
  'meeting.held': {description: 'A meeting took place', payload: {meetingId: 'string', heldAt: 'iso'}},
  'lead.received': {description: 'An inbound lead (form, chat, demo request)', payload: {form: 'string?', source: 'string', fields: 'object pii — the submitted fields'}},
  'web.visited': {description: 'A website visit', payload: {url: 'string', ip: 'string? pii — drop once resolved', domain: 'string?', referrer: 'string?', sessionId: 'string?'}},
  'opportunity.created': {description: 'An opportunity was opened', payload: {opportunityId: 'string', stage: 'string', amountMicros: 'micros?', currency: 'string?', ...OPPORTUNITY_CONTACTS}},
  'opportunity.updated': {description: 'An opportunity changed', payload: {opportunityId: 'string', stage: 'string?', amountMicros: 'micros?', currency: 'string?', changed: 'list', ...OPPORTUNITY_CONTACTS}},
  'opportunity.closed': {description: 'An opportunity was won or lost', payload: {opportunityId: 'string', won: 'boolean', amountMicros: 'micros?', currency: 'string?', closedAt: 'iso', ...OPPORTUNITY_CONTACTS}},
}, kernelFail);
export const SHARED_EVENT_TYPES = new Set(Object.keys(SHARED_EVENTS));

// Types nobody can declare (the host's own inbound facts are free-form by convention).
const isHostType = type => type.startsWith('host.');
const isPattern = key => key === '*' || key.endsWith('.*');

// The declaration that governs a type: {owner, description, payload, shared?} or null.
export function declarationOf(modules, type) {
  if (KERNEL_EVENTS[type]) return {owner: 'kernel', ...KERNEL_EVENTS[type]};
  if (SHARED_EVENTS[type]) return {owner: 'shared', ...SHARED_EVENTS[type]};
  for (const m of modules) { const d = m.emits?.[type]; if (d && !d.shared) return {owner: m.name, ...d}; }
  return null;
}

// Payload problems of an emitted event against its declaration: undeclared fields, missing required fields.
// Shared facts allow extra fields. → [message].
export function payloadProblems(declaration, payload) {
  if (!declaration) return [];
  const problems = [], fields = declaration.payload || {}, given = payload && typeof payload === 'object' ? payload : {};
  if (declaration.owner !== 'shared') for (const key of Object.keys(given)) if (!fields[key]) problems.push('undeclared payload field ' + key);
  for (const [key, f] of Object.entries(fields)) if (!f.optional && given[key] === undefined) problems.push('missing payload field ' + key);
  return problems;
}

// Optional consumption (a module's consumesOptional) against the modules installed together: when the owner of a type is
// installed it must declare the type and every payload field the consumer reads; when it is absent nothing is checked.
// → [message]. createEngine runs this too (a throw under strictContracts, a warning otherwise).
export function optionalConsumptionProblems(modules) {
  const problems = [], installed = new Set(modules.map(m => m.name));
  for (const m of modules) for (const [type, fields] of Object.entries(m.consumesOptional ?? {})) {
    const owner = type.split('.')[0];
    if (!installed.has(owner)) continue;
    const d = declarationOf(modules, type);
    if (!d) { problems.push(m.name + ': consumesOptional ' + type + ', which the installed ' + owner + ' does not declare'); continue; }
    for (const f of fields) if (!d.payload?.[f]) problems.push(m.name + ': consumesOptional ' + type + ' reads payload field ' + f + ', which ' + owner + ' does not declare');
  }
  return problems;
}

// Static contract problems of a set of modules installed together. → [message] (empty when sound).
export function checkContracts(modules) {
  const problems = [], declared = type => Boolean(declarationOf(modules, type)) || isHostType(type);
  for (const m of modules) {
    if (!m.contractDeclared) { problems.push(m.name + ': declares no event contract (add emits and consumes, even if empty)'); continue; }
    const optional = m.consumesOptional ?? {};
    const consumes = new Set([...m.consumes, ...Object.keys(optional)]);
    for (const type of m.consumes) if (!isPattern(type) && !declared(type)) problems.push(m.name + ': consumes ' + type + ', which nobody declares');
    for (const key of Object.keys(m.on)) {
      if (!isPattern(key) && !declared(key) && !optional[key]) problems.push(m.name + ': has an on handler for ' + key + ', which nobody declares');
      if (key !== '*' && !consumes.has(key)) problems.push(m.name + ': has an on handler for ' + key + ' but does not list it in consumes');
    }
    for (const type of Object.keys(m.emits)) if (m.emits[type].shared && !SHARED_EVENTS[type]) problems.push(m.name + ': emits ' + type + ' as shared, but it is not a shared fact');
  }
  return [...problems, ...optionalConsumptionProblems(modules)];
}

// The registry as agents read it (GET /kernel/events/contracts).
export function registry(modules) {
  const types = {};
  const add = (type, decl, owner) => {
    types[type] = {type, owner, description: decl.description,
      payload: Object.fromEntries(Object.entries(decl.payload ?? {}).map(([k, f]) => [k, {type: f.type, optional: f.optional, pii: f.pii, description: f.description}])),
      emitters: owner === 'shared' ? ['host'] : [owner], consumers: []};
  };
  for (const [type, d] of Object.entries(KERNEL_EVENTS)) add(type, d, 'kernel');
  for (const [type, d] of Object.entries(SHARED_EVENTS)) add(type, d, 'shared');
  for (const m of modules) for (const [type, d] of Object.entries(m.emits)) {
    if (d.shared) { if (types[type]) types[type].emitters.push(m.name); } else add(type, d, m.name);
  }
  for (const m of modules) for (const type of [...m.consumes, ...Object.keys(m.consumesOptional ?? {})]) {
    for (const t of Object.values(types)) if (type === t.type || type === '*' || (type.endsWith('.*') && t.type.startsWith(type.slice(0, -1)))) t.consumers.push(m.name);
  }
  return {
    format: 'payload fields: {type, optional, pii, description}; "pii" fields are redacted by erasure; host.* types are free-form',
    types: Object.values(types).sort((a, b) => a.type.localeCompare(b.type)),
    modules: modules.map(m => ({name: m.name, emits: Object.keys(m.emits).sort(), consumes: [...m.consumes].sort(), consumesOptional: {...(m.consumesOptional ?? {})}})),
  };
}
