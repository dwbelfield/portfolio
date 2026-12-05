// The engine never logs personal data. Every log line a module or the kernel writes goes through safeLogger, which
// keeps the message and only the data fields below, as plain short values: ids, names of steps, routes and modules,
// counts and error codes. An Error (or an `error` field) becomes its code (`error.code`, else its name), never its
// message or stack, which can quote a payload. A string that looks like an address or a URL is replaced by
// [redacted], so a recipient address, a recipient domain under `domain`, or an unsubscribe link cannot reach the log.
// Hosts may still filter further (the Mythener host keeps fewer fields).
export const SAFE_LOG_FIELDS = new Set(['step', 'module', 'type', 'code', 'status', 'attempts', 'subscriber', 'method', 'route', 'who', 'workspace',
  'event', 'eventId', 'alert', 'timer', 'id', 'runId', 'phase', 'replyId', 'stepRunId', 'enrollmentId', 'leadId', 'moveId', 'triggerId', 'contactId',
  'accountId', 'pauseId', 'domainId', 'candidate', 'mergeId', 'entityType', 'entityId', 'entryId', 'field', 'fields', 'provider', 'segment',
  'operation', 'costMicros', 'maxCostMicros', 'action', 'problems', 'subject', 'key', 'count']);
const LOOKS_PERSONAL = /@|:\/\//;

export function errorCode(error) {
  if (error === null || error === undefined) return undefined;
  if (typeof error === 'object') return String(error.code ?? error.name ?? 'error').slice(0, 60);
  return 'error';
}
function clean(value) {
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return LOOKS_PERSONAL.test(value) ? '[redacted]' : value.slice(0, 120);
  if (Array.isArray(value)) return value.slice(0, 20).map(clean).filter(v => v !== undefined);
  return undefined;
}
export function safeLogData(data) {
  if (!data || typeof data !== 'object') return undefined;
  const out = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === 'error' || key === 'cause') { const code = errorCode(value); if (code && out.code === undefined) out.code = code; continue; }
    if (!SAFE_LOG_FIELDS.has(key)) continue;
    const kept = clean(value);
    if (kept !== undefined) out[key] = kept;
  }
  return out;
}
export function safeLogger(logger) {
  const line = level => (message, data) => logger[level](String(message).slice(0, 200), safeLogData(data));
  return Object.freeze({error: line('error'), warn: line('warn'), info: line('info')});
}
