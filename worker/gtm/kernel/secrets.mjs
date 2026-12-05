// Secrets at rest through the optional `secrets` port. sealSecret stores 'sealed:v1:' + ports.secrets.seal(plaintext)
// when the host gives the port, and the plaintext unchanged when it does not (behaviour as before the port existed).
// openSecret reads both forms, so rows written before the host added the port keep working; a sealed value with no
// port is a 503 (the key is gone, the secret cannot be read).
import {GtmError} from './errors.mjs';

const PREFIX = 'sealed:v1:';
export const isSealed = stored => typeof stored === 'string' && stored.startsWith(PREFIX);

export async function sealSecret(ports, plaintext) {
  if (!ports.secrets) return plaintext;
  const sealed = await ports.secrets.seal(String(plaintext));
  if (typeof sealed !== 'string' || !sealed) throw new GtmError(500, 'secrets_failed', 'The secrets port returned no sealed text');
  return PREFIX + sealed;
}

export async function openSecret(ports, stored) {
  if (!isSealed(stored)) return stored;
  if (!ports.secrets) throw new GtmError(503, 'port_missing', 'This secret was sealed with the secrets port, which the host has not configured');
  return ports.secrets.open(stored.slice(PREFIX.length));
}
