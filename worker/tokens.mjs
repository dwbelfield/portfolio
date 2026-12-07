// Signed tokens: `<value>.<expires ms>.<HMAC-SHA256>`, one secret, a purpose mixed in so one kind can't pass for another.
// Used by booking.mjs (form tokens, cancel links) and brief.mjs (the address a lookup reads and answers).
const encoder = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
}
const sameText = (a, b) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
export async function signToken(secret, purpose, value, expires) {
  return `${value}.${expires}.${await hmac(secret, `${purpose}|${value}|${expires}`)}`;
}
/** Null for a token that isn't ours; otherwise its value, and whether it has run out. */
export async function readToken(secret, purpose, token, now = Date.now()) {
  if (typeof token !== "string" || token.length > 300) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [value, expiresText, signature] = parts;
  const expires = Number(expiresText);
  if (!value || !Number.isSafeInteger(expires)) return null;
  if (!sameText(signature, await hmac(secret, `${purpose}|${value}|${expires}`))) return null;
  return { value, expires, expired: now >= expires };
}
