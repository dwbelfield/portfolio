// The GTM engine's public entry. Runs in Cloudflare Workers and Node 22; imports nothing outside gtm/.
// Node-only extras live elsewhere on purpose: gtm/storage/sqlite.mjs (a D1-shaped node:sqlite database) and
// gtm/testkit.mjs (a fresh engine with fakes for tests). docs/gtm-engine.md is the reference.
export {createEngine} from './kernel/engine.mjs';
export {defineModule, RESERVED_NAMES, unscopedWriteRoutes} from './kernel/define.mjs';
export {GtmError, isGtmError, badInput, notFound, conflict, forbidden, unavailable} from './kernel/errors.mjs';
export {json, ROLES, redactUrl, networkOf} from './kernel/router.mjs';
export {safeLogger, safeLogData, errorCode, SAFE_LOG_FIELDS} from './kernel/log.mjs';
export {kernelSchema} from './kernel/kernel-schema.mjs';
export {splitSql, checkSchema, fragments, applySchema, combinedSql} from './kernel/schema.mjs';
export {EVENT_TYPE, MAX_DEPTH, SHARED_EVENT_TYPES, matches as eventMatches} from './kernel/events.mjs';
export {SUPPRESSION_KINDS, PROTECTED_REASONS, IRREMOVABLE_REASONS, isProtectedSuppression, classifyBounce, hashEmail} from './kernel/suppression.mjs';
export {KERNEL_EVENTS, SHARED_EVENTS, parseField, checkContracts, optionalConsumptionProblems, registry as eventRegistry, declarationOf, payloadProblems} from './kernel/contracts.mjs';
export {SCOPES, ROLE_SCOPES, scopesOf, hasScope, requireScope} from './kernel/scopes.mjs';
export {MAIL_PURPOSES, UNSUBSCRIBE_PLACEHOLDER} from './kernel/mail.mjs';
export {LLM_TIERS, DEFAULT_LLM_TIMEOUT_MS} from './kernel/llm.mjs';
export {signUnsubscribeToken, verifyUnsubscribeToken} from './kernel/compliance.mjs';
export {redactPayload, ERASED, PERSONAL_KEYS, needlesFor, rowsMentioning, eraseMentions, scrub as scrubText} from './kernel/privacy.mjs';
export {explanation} from './kernel/explain.mjs';
export {sealSecret, openSecret, isSealed} from './kernel/secrets.mjs';
export {sha256Hex, hmacSha256, toHex, toBase64Url, fromBase64Url, safeEqual} from './kernel/crypto.mjs';
export {SETTINGS} from './kernel/engine.mjs';
export {SEVERITIES} from './kernel/alerts.mjs';
export * from './kernel/normalize.mjs';
export {parseJson, parseObject, toJson, mergeObject} from './kernel/json.mjs';
export {encodeCursor, decodeCursor, clampLimit, keyset, pageOf, DEFAULT_LIMIT, MAX_LIMIT} from './kernel/cursor.mjs';
export {toIso, nowIso, addMs, SECOND, MINUTE, HOUR, DAY, MICROS, toMicros, fromMicros} from './kernel/time.mjs';
export * as v from './kernel/validate.mjs';
export {PORTS, systemClock, randomIds, consoleLogger, silentLogger, resolvePorts, providersFor, requirePort, dohDns} from './ports/ports.mjs';

import {kernelSchema} from './kernel/kernel-schema.mjs';
import {fragments, applySchema, combinedSql} from './kernel/schema.mjs';
// The schema of the kernel and these modules applied to db (idempotent). For tests and standalone hosts.
export const migrate = (db, modules = []) => applySchema(db, fragments(kernelSchema, modules));
// The same as one SQL text, for a host that reviews and applies schema itself (Mythener: a reviewed migration).
export const schemaSql = (modules = [], options) => combinedSql(fragments(kernelSchema, modules), options);
