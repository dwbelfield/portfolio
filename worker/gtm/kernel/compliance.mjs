// The compliance loop, built into the kernel so no module can forget it:
// - email.bounced (hard, by enhanced status code: classifyBounce), email.unsubscribed and email.complained each add a
//   suppression entry. The handlers are idempotent: an event already applied (or a permanent entry already there for
//   the address and channel) changes nothing.
// - Outreach mail carries RFC 8058 one-click unsubscribe headers: a List-Unsubscribe https URL on the workspace's public
//   entry with an HMAC-signed token naming the workspace and the recipient, plus List-Unsubscribe-Post.
// - The public route POST /kernel/unsubscribe/:token verifies the token, writes the suppression before it answers, then
//   emits email.unsubscribed. GET on the same URL (a person opening the link) shows a confirmation page that POSTs; it
//   changes nothing by itself, since mail scanners prefetch links.
// The signing secret and the public URL come from the host (createEngine settings), never from the database.
import {GtmError} from './errors.mjs';
import {normalizeEmail} from './normalize.mjs';
import {classifyBounce, hashEmail} from './suppression.mjs';
import {hmacSha256, toBase64Url, textToBase64Url, base64UrlToText, safeEqual} from './crypto.mjs';

const TOKEN_CONTEXT = 'gtm-unsubscribe:v1.';

// settings.publicUrl: (workspace) => 'https://hooks.example.com/gtm/<token>' or a string containing '{workspace}'.
export function publicBaseFor(settings, workspace) {
  const given = settings.publicUrl;
  if (!given) return null;
  const base = typeof given === 'function' ? given(workspace) : String(given).replaceAll('{workspace}', encodeURIComponent(workspace));
  if (typeof base !== 'string' || !/^https:\/\/[^\s/]+/.test(base)) throw new GtmError(500, 'settings_invalid', 'settings.publicUrl must give an https URL for the workspace');
  return base.replace(/\/+$/, '');
}

export async function signUnsubscribeToken(secret, {workspace, email}) {
  const body = textToBase64Url(JSON.stringify({v: 1, w: workspace, e: email}));
  return body + '.' + toBase64Url(await hmacSha256(secret, TOKEN_CONTEXT + body));
}

// → {workspace, email} or null (malformed, or the signature does not match).
export async function verifyUnsubscribeToken(secret, token) {
  const [body, sig, extra] = String(token ?? '').split('.');
  if (!body || !sig || extra !== undefined || body.length > 2000) return null;
  if (!safeEqual(sig, toBase64Url(await hmacSha256(secret, TOKEN_CONTEXT + body)))) return null;
  let data;
  try { data = JSON.parse(base64UrlToText(body) ?? ''); } catch { return null; }
  const email = normalizeEmail(data?.e ?? '');
  if (data?.v !== 1 || typeof data.w !== 'string' || !email) return null;
  return {workspace: data.w, email};
}

// The unsubscribe URL for one recipient, or null when the host set no publicUrl / unsubscribeSecret.
export async function unsubscribeUrl(settings, workspace, email) {
  const base = publicBaseFor(settings, workspace);
  if (!base || !settings.unsubscribeSecret) return null;
  return base + '/kernel/unsubscribe/' + await signUnsubscribeToken(settings.unsubscribeSecret, {workspace, email});
}

// The one-click headers for one recipient, or GtmError 503 unsubscribe_unconfigured (outreach fails closed).
export async function unsubscribeHeaders(settings, workspace, email) {
  const url = await unsubscribeUrl(settings, workspace, email);
  if (!url) throw new GtmError(503, 'unsubscribe_unconfigured', 'Outreach mail needs one-click unsubscribe: the host must set settings.publicUrl and settings.unsubscribeSecret');
  return {'List-Unsubscribe': '<' + url + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'};
}

// The kernel's own event subscribers (they run before any module's, in this order).
export function complianceSubscribers(k) {
  const {db} = k;
  async function addFor(event, {reason, channel}) {
    const p = event.payload ?? {};
    let email = normalizeEmail(typeof p.email === 'string' ? p.email : '');
    if (!email && event.contactId) email = normalizeEmail((await db.prepare('SELECT email FROM gtm_contacts WHERE workspace_id = ? AND id = ?').bind(event.workspaceId, event.contactId).first())?.email ?? '');
    if (!email) { k.ports.logger.warn('compliance: ' + event.type + ' names no address; nothing suppressed', {event: event.id}); return; }
    const note = 'event ' + event.id;
    // applied already, or a permanent entry already covers the channel: nothing to do
    const covered = await db.prepare(`SELECT 1 AS ok FROM gtm_suppressions WHERE workspace_id = ? AND kind = 'email' AND value = ? AND channel IN (?, 'all')
      AND (note = ? OR expires_at IS NULL) LIMIT 1`).bind(event.workspaceId, email, channel, note).first();
    if (covered) return;
    const hash = await hashEmail(email);
    if (await db.prepare("SELECT 1 AS ok FROM gtm_suppressions WHERE workspace_id = ? AND kind = 'email_hash' AND value = ? AND expires_at IS NULL").bind(event.workspaceId, hash).first()) return;
    await k.suppression().add(event.workspaceId, {kind: 'email', value: email, channel, reason, source: 'kernel', note});
  }
  return [
    {module: 'kernel', pattern: 'email.bounced', handler: event => (classifyBounce(event.payload ?? {}).hard ? addFor(event, {reason: 'bounced', channel: 'email'}) : undefined)},
    {module: 'kernel', pattern: 'email.unsubscribed', handler: event => addFor(event, {reason: 'unsubscribed', channel: 'all'})},
    {module: 'kernel', pattern: 'email.complained', handler: event => addFor(event, {reason: 'complained', channel: 'all'})},
  ];
}

// The page a person sees when they open the unsubscribe link in a browser. Plain HTML, no styling (this layer has no UI;
// a host that wants a branded page serves its own and has it POST to the same URL), no address shown, never cached,
// never framed, no referrer (the token is in the URL). The form posts back to the same URL with the RFC 8058 body.
const PAGE_HEADERS = {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; form-action 'self'; frame-ancestors 'none'"};
const page = (title, body, status = 200) => new Response('<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
  + '<meta name="robots" content="noindex"><title>' + title + '</title></head><body><main><h1>' + title + '</h1>' + body + '</main></body></html>\n', {status, headers: PAGE_HEADERS});
const CONFIRM_PAGE = () => page('Unsubscribe', '<p>Stop receiving these emails?</p><form method="post"><input type="hidden" name="List-Unsubscribe" value="One-Click">'
  + '<button type="submit">Unsubscribe</button></form>');
const DONE_PAGE = () => page('You are unsubscribed', '<p>You will not receive these emails again.</p>');
const INVALID_PAGE = () => page('Link not valid', '<p>This unsubscribe link is not valid. Reply to the email and ask to be removed instead.</p>', 401);
const wantsHtml = request => /text\/html/i.test(request?.headers?.get?.('accept') ?? '');

// GET and POST /kernel/unsubscribe/:token (public). GET changes nothing (mail scanners and link previews fetch links):
// it answers a confirmation page whose form POSTs back. POST (RFC 8058 one-click from the mail client, or that form)
// writes the suppression before it answers, then emits email.unsubscribed. A browser (Accept: text/html) gets a page,
// a mail client the JSON {unsubscribed: true}.
export function unsubscribeRoutes(k, settings) {
  const verify = async (workspace, token) => {
    if (!settings.unsubscribeSecret) throw new GtmError(404, 'not_found', 'No such route');
    const found = await verifyUnsubscribeToken(settings.unsubscribeSecret, token);
    return found && found.workspace === workspace ? found : null;
  };
  return [
    {method: 'GET', path: '/unsubscribe/:token', access: 'public', handler: async ({workspace, params}) => ((await verify(workspace, params.token)) ? CONFIRM_PAGE() : INVALID_PAGE())},
    {method: 'POST', path: '/unsubscribe/:token', access: 'public', handler: async ({workspace, params, request}) => {
      const token = await verify(workspace, params.token);
      if (!token) {
        if (wantsHtml(request)) return INVALID_PAGE();
        throw new GtmError(401, 'token_invalid', 'This unsubscribe link is not valid');
      }
      const hash = await hashEmail(token.email), day = k.now().slice(0, 10);
      const erased = await k.db.prepare("SELECT 1 AS ok FROM gtm_suppressions WHERE workspace_id = ? AND kind = 'email_hash' AND value = ?").bind(workspace, hash).first();
      if (!erased) {
        await k.suppression().add(workspace, {kind: 'email', value: token.email, channel: 'all', reason: 'unsubscribed', source: 'one_click'});
        await k.emit(workspace, {type: 'email.unsubscribed', payload: {email: token.email, method: 'one_click'}, dedupeKey: 'kernel.unsubscribe:' + hash + ':' + day});
      }
      return wantsHtml(request) ? DONE_PAGE() : {unsubscribed: true};
    }},
  ];
}
