/**
 * The returning-visitor key: the one-way code that stays the same when a visitor comes back, on any day.
 *
 * It is made from their address, the kind of device, browser and system, and the browser's first language, hashed
 * under a secret this Worker made for itself (site_keys). An IPv6 address counts by its /64, since the rest of it
 * changes by the hour. Two people behind one office address with the same kind of browser share a key; one person who
 * changes network gets a new one. It cannot be turned back into an address.
 *
 * addressCode() is the same idea for the address alone, whatever browser is on it. Only the owner's own address is
 * ever kept that way (site_own, analytics.mjs), so that his visits can be left out of the numbers.
 *
 * Two places use the key, and only for a visit the consent rules allow (never the EU, EEA, UK or Switzerland, never a
 * browser that sends Global Privacy Control or Do Not Track):
 *   analytics.mjs  writes it on a session the visitors module kept, so a return visit shows as the same visitor
 *   booking.mjs    writes it on a booking, so the name someone typed on /book shows on that visitor's sessions
 */
import { parseIp, isPublicIp, prefixOf } from "./gtm/visitors/net.mjs";
import { browserOf } from "./identify.mjs";

export const optedOut = (request) => request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1";

async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The secret, read once per isolate and database.
const secrets = new WeakMap();
function secretFor(db) {
  if (!secrets.has(db)) {
    secrets.set(db, (async () => {
      await db.prepare("INSERT OR IGNORE INTO site_keys (name, value) VALUES ('returning', ?)").bind(crypto.randomUUID() + crypto.randomUUID()).run();
      return (await db.prepare("SELECT value FROM site_keys WHERE name = 'returning'").first()).value;
    })().catch((error) => {
      secrets.delete(db);
      throw error;
    }));
  }
  return secrets.get(db);
}

/** The key for this request, given its parsed public address and what browserOf() made of its user agent. Null without an address. */
export async function returningKey(request, env, address, seenWith) {
  if (!address) return null;
  const language = (request.headers.get("accept-language") || "").split(",")[0].trim().toLowerCase().slice(0, 16);
  const where = prefixOf(address, { v4Bits: 32, v6Bits: 64 });
  return (await sha256([await secretFor(env.ANALYTICS_DB), where, seenWith.device, seenWith.browser, seenWith.os, language].join("|"))).slice(0, 32);
}

/** A one-way code of the address alone (an IPv6 address by its /64). */
export async function addressCode(env, address) {
  return (await sha256([await secretFor(env.ANALYTICS_DB), "address", prefixOf(address, { v4Bits: 32, v6Bits: 64 })].join("|"))).slice(0, 32);
}

/**
 * The key of a visitor the analytics already follow, or null. For a request that is not a page beacon (a booking):
 * null when the browser asked not to be tracked, when the address is not a public one, and when no session carries
 * the key. That last test is what keeps the consent rules: a session exists only for a visit the visitors module
 * kept, so a visitor from the EU, EEA, UK or Switzerland never has one. Never throws.
 */
export async function knownVisitorKey(request, env) {
  try {
    if (optedOut(request)) return null;
    const parsed = parseIp(request.headers.get("cf-connecting-ip") || "");
    if (!parsed || !isPublicIp(parsed)) return null;
    const key = await returningKey(request, env, parsed, browserOf(request.headers.get("user-agent") || ""));
    if (!key) return null;
    const seen = await env.ANALYTICS_DB.prepare("SELECT 1 AS x FROM site_sessions WHERE v = ? LIMIT 1").bind(key).first();
    return seen ? key : null;
  } catch {
    return null;
  }
}
