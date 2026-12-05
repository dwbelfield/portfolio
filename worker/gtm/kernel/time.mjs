// Time as the engine stores it: ISO-8601 UTC strings with milliseconds (2026-12-02T09:30:00.000Z), which sort
// correctly as text. The clock port gives the current Date; these turn it into stored form and do arithmetic.

export const toIso = value => new Date(value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value)).toISOString();
export const nowIso = clock => clock.now().toISOString();
export const addMs = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString();

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

// Money is stored as integer micros of the currency unit: 1 USD = 1,000,000 micros, so $0.0042 is 4200.
export const MICROS = 1_000_000;
export const toMicros = amount => Math.round(Number(amount) * MICROS);
export const fromMicros = micros => Number(micros) / MICROS;
