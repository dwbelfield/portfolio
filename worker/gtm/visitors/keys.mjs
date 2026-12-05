// visitors: per-workspace secrets kept in gtm_visitors_secrets (sealed through the optional `secrets` port when the host
// has one): the IP-hash salt (one per rotation epoch), the click-token HMAC keys and the beacon signing secret. Plus
// the first-party click token itself. Web Crypto only (the kernel's helpers).
import {sealSecret, openSecret, hmacSha256, sha256Hex, toHex, toBase64Url, fromBase64Url, safeEqual, DAY} from '../index.mjs';

const encoder = new TextEncoder(), decoder = new TextDecoder();

export function createKeys(ctx) {
  const memo = new Map(); // `${workspace}|${kind}|${keyId}` → plaintext secret; an isolate-lifetime cache of unsealed values

  const select = (workspace, kind, keyId) => ctx.db.prepare('SELECT * FROM gtm_visitors_secrets WHERE workspace_id = ? AND kind = ? AND key_id = ?').bind(workspace, kind, keyId).first();
  async function open(row) {
    const cacheKey = `${row.workspace_id}|${row.kind}|${row.key_id}`;
    if (!memo.has(cacheKey)) memo.set(cacheKey, await openSecret(ctx.ports, row.secret));
    return memo.get(cacheKey);
  }
  async function create(workspace, kind, keyId, status = 'active') {
    // 256 bits from Web Crypto. Never the ids port: a host may plug in sequential or time-sortable ids (R1-L1).
    const secret = toHex(crypto.getRandomValues(new Uint8Array(32)));
    await ctx.db.prepare('INSERT OR IGNORE INTO gtm_visitors_secrets (workspace_id, kind, key_id, secret, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(workspace, kind, keyId, await sealSecret(ctx.ports, secret), status, ctx.now()).run();
    return select(workspace, kind, keyId);
  }
  const activeRow = (workspace, kind) => ctx.db.prepare(`SELECT * FROM gtm_visitors_secrets WHERE workspace_id = ? AND kind = ? AND status = 'active' ORDER BY created_at DESC, key_id DESC LIMIT 1`).bind(workspace, kind).first();

  // A new active key of the kind; the previous one is retired (still verifies until pruned). → {keyId, secret}.
  async function rotate(workspace, kind) {
    const rows = (await ctx.db.prepare('SELECT key_id FROM gtm_visitors_secrets WHERE workspace_id = ? AND kind = ?').bind(workspace, kind).all()).results;
    const next = 'k' + (Math.max(0, ...rows.map(r => Number(String(r.key_id).slice(1)) || 0)) + 1);
    await ctx.db.prepare(`UPDATE gtm_visitors_secrets SET status = 'retired' WHERE workspace_id = ? AND kind = ? AND status = 'active'`).bind(workspace, kind).run();
    const row = await create(workspace, kind, next);
    return {keyId: next, secret: await open(row)};
  }
  async function active(workspace, kind, {create: make = true} = {}) {
    let row = await activeRow(workspace, kind);
    if (!row && make) { await create(workspace, kind, 'k1'); row = await activeRow(workspace, kind); }
    return row ? {keyId: row.key_id, secret: await open(row)} : null;
  }
  async function byId(workspace, kind, keyId) {
    const row = await select(workspace, kind, keyId);
    return row ? {keyId, secret: await open(row), status: row.status} : null;
  }

  // ---- salted network hashes ----------------------------------------------------------------------------------------------
  const epochOf = (nowIso, rotationDays) => Math.floor(Date.parse(nowIso) / (rotationDays * DAY));
  async function saltFor(workspace, nowIso, rotationDays) {
    const id = String(epochOf(nowIso, rotationDays));
    const cacheKey = `${workspace}|ip_salt|${id}`;
    if (memo.has(cacheKey)) return memo.get(cacheKey);
    const row = (await select(workspace, 'ip_salt', id)) ?? (await create(workspace, 'ip_salt', id));
    return open(row);
  }
  // A keyed hash of `text` under the workspace's current salt (an HMAC, truncated to 128 bits). The label separates uses
  // (an IP hash is never comparable to a session-key hash).
  async function hash(workspace, label, text, nowIso, rotationDays) {
    const salt = await saltFor(workspace, nowIso, rotationDays);
    return toHex(await hmacSha256(salt, label + ':' + text)).slice(0, 32);
  }

  // ---- first-party click tokens -----------------------------------------------------------------------------------------------
  // token = base64url(JSON {v, k, c, m?, e}) + '.' + base64url(first 16 bytes of HMAC-SHA256(key, 'visitors-click:v1.' + body)).
  // It names the contact in clear (base64), like the kernel's unsubscribe token: it goes only to that contact, in a link
  // we send, and it expires.
  async function signToken(workspace, {contactId, messageId, ttlDays}) {
    const key = await active(workspace, 'click');
    const exp = Math.floor(Date.parse(ctx.now()) / 1000) + Math.round(ttlDays * 86400);
    const payload = {v: 1, k: key.keyId, c: contactId, e: exp};
    if (messageId) payload.m = messageId;
    const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
    const sig = (await hmacSha256(key.secret, 'visitors-click:v1.' + body)).slice(0, 16);
    return {token: body + '.' + toBase64Url(sig), expiresAt: new Date(exp * 1000).toISOString()};
  }
  // → {valid: true, contactId, messageId} or {valid: false, reason}.
  async function verifyToken(workspace, token) {
    if (typeof token !== 'string' || token.length > 600 || !token.includes('.')) return {valid: false, reason: 'malformed'};
    const [body, sig, extra] = token.split('.');
    if (extra !== undefined || !body || !sig) return {valid: false, reason: 'malformed'};
    const raw = fromBase64Url(body);
    let payload;
    try { payload = JSON.parse(decoder.decode(raw ?? new Uint8Array())); } catch { return {valid: false, reason: 'malformed'}; }
    if (!payload || payload.v !== 1 || typeof payload.k !== 'string' || typeof payload.c !== 'string' || !Number.isFinite(payload.e)) return {valid: false, reason: 'malformed'};
    const key = await byId(workspace, 'click', payload.k);
    if (!key) return {valid: false, reason: 'unknown_key'};
    const expected = toBase64Url((await hmacSha256(key.secret, 'visitors-click:v1.' + body)).slice(0, 16));
    if (!safeEqual(expected, sig)) return {valid: false, reason: 'bad_signature'};
    if (payload.e * 1000 < Date.parse(ctx.now())) return {valid: false, reason: 'expired'};
    return {valid: true, contactId: payload.c, messageId: typeof payload.m === 'string' ? payload.m : null};
  }

  // HMAC check for the beacon: header `t=<unix seconds>,v1=<hex>` over `${t}.${rawBody}`. Only the active secret verifies:
  // rotating it is how a leaked secret is cut off.
  async function verifyBeacon(workspace, header, rawBody, toleranceSeconds) {
    const m = /^t=(\d{9,12}),v1=([0-9a-f]{64})$/.exec(String(header ?? '').trim());
    if (!m) return false;
    if (Math.abs(Date.parse(ctx.now()) / 1000 - Number(m[1])) > toleranceSeconds) return false;
    const rows = (await ctx.db.prepare(`SELECT * FROM gtm_visitors_secrets WHERE workspace_id = ? AND kind = 'beacon' AND status = 'active'`).bind(workspace).all()).results;
    for (const row of rows) {
      const expected = toHex(await hmacSha256(await open(row), m[1] + '.' + rawBody));
      if (safeEqual(expected, m[2])) return true;
    }
    return false;
  }

  return {rotate, active, byId, hash, signToken, verifyToken, verifyBeacon, sha256Hex, epochOf};
}
