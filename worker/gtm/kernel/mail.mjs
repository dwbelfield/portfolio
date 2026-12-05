// Sending email through the mailer port with the suppression check built in. Modules that send email use this, not
// ports.mailer directly, so that no message reaches a suppressed address, and every outreach message carries one-click
// unsubscribe headers (RFC 8058) or is not sent at all.
import * as v from './validate.mjs';
import {GtmError} from './errors.mjs';
import {toJson} from './json.mjs';
import {requirePort} from '../ports/ports.mjs';
import {requireScope} from './scopes.mjs';
import {unsubscribeHeaders, unsubscribeUrl} from './compliance.mjs';

// outreach: sales/marketing mail to a prospect or customer (one recipient; unsubscribe headers added; fails closed
//   without the host's publicUrl and unsubscribeSecret settings).
// transactional: mail the recipient asked for or needs (a booking confirmation, a reply in a thread they started).
// internal: mail to the workspace's own people or systems (seed inboxes, alerts to the team).
export const MAIL_PURPOSES = ['outreach', 'transactional', 'internal'];
const HEADER_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,76}$/;
// The placeholder an outreach body may carry for a visible opt-out link: the kernel replaces it with the recipient's
// one-click unsubscribe URL (the same one List-Unsubscribe names). Only outreach has such a URL: elsewhere it is a 400.
export const UNSUBSCRIBE_PLACEHOLDER = '{{unsubscribeUrl}}';
const escapeHtml = text => text.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);

export function createMail(k, settings) {
  return {
    // message: {from, to (string or list), cc?, bcc?, replyTo?, subject, text?, html?, headers?, tags?, metadata?}.
    // tags: up to 20 strings (≤ 128 chars) and metadata: a JSON object (≤ 4 KB) go to the mailer as given, for the ESP to
    // echo back on its webhooks (which test, which variant); neither is stored by the kernel.
    // options: {purpose (required), module, channel = 'email', contactId?, actor?}. With an actor, it needs the `send`
    // scope. Every recipient is checked; any suppressed one refuses the whole message with GtmError 409 'suppressed'
    // (details.recipients). In outreach text/html, {{unsubscribeUrl}} becomes the recipient's unsubscribe URL (a visible
    // opt-out next to List-Unsubscribe); in other mail it is a 400. → {messageId, recipients, purpose}.
    async send(workspace, message, {module = 'kernel', channel = 'email', contactId, purpose, actor} = {}) {
      v.workspaceId(workspace);
      v.object(message, 'message');
      v.oneOf(purpose, 'purpose', MAIL_PURPOSES);
      requireScope(actor, 'send', 'Sending mail');
      const mailer = requirePort(k.ports, 'mailer');
      const list = field => (message[field] === undefined ? [] : Array.isArray(message[field]) ? message[field] : [message[field]]);
      const to = list('to').map((a, i) => v.email(a, 'to[' + i + ']')), cc = list('cc').map((a, i) => v.email(a, 'cc[' + i + ']')), bcc = list('bcc').map((a, i) => v.email(a, 'bcc[' + i + ']'));
      if (!to.length) throw new GtmError(400, 'invalid_input', 'to is required');
      v.string(message.from, 'from', {max: 320});
      v.string(message.subject, 'subject', {max: 998});
      if (!message.text && !message.html) throw new GtmError(400, 'invalid_input', 'a message needs text or html');
      v.array(message.tags, 'tags', {optional: true, max: 20, each: (t, n) => v.string(t, n, {max: 128})});
      if (message.metadata !== undefined) { v.object(message.metadata, 'metadata'); toJson(message.metadata, {maxBytes: 4096, name: 'metadata'}); }
      const headers = {};
      for (const [name, value] of Object.entries(v.object(message.headers, 'headers', {optional: true}) ?? {})) {
        if (!HEADER_NAME.test(name) || typeof value !== 'string' || /[\r\n]/.test(value)) throw new GtmError(400, 'invalid_input', 'headers.' + name + ' must be a header name with a one-line string value');
        if (/^list-unsubscribe(-post)?$/i.test(name)) continue;   // the kernel sets these for outreach, nobody else
        headers[name] = value;
      }
      const recipients = [...new Set([...to, ...cc, ...bcc])], blocked = [];
      if (purpose === 'outreach' && recipients.length !== 1) throw new GtmError(400, 'invalid_input', 'Outreach goes to exactly one recipient (its unsubscribe link names them)');
      for (const email of recipients) {
        const check = await k.suppression().isSuppressed(workspace, {email, channel, contactId: recipients.length === 1 ? contactId : undefined});
        if (check.suppressed) blocked.push({email, reason: check.reason});
      }
      if (blocked.length) throw new GtmError(409, 'suppressed', 'Not sent: ' + blocked.length + ' recipient(s) suppressed', {recipients: blocked, module});
      const body = {};
      const hasPlaceholder = ['text', 'html'].some(f => typeof message[f] === 'string' && message[f].includes(UNSUBSCRIBE_PLACEHOLDER));
      if (hasPlaceholder && purpose !== 'outreach') throw new GtmError(400, 'invalid_input', UNSUBSCRIBE_PLACEHOLDER + ' is only filled in outreach mail');
      if (purpose === 'outreach') {
        Object.assign(headers, await unsubscribeHeaders(settings, workspace, recipients[0]));
        if (hasPlaceholder) {
          const url = await unsubscribeUrl(settings, workspace, recipients[0]);
          if (typeof message.text === 'string') body.text = message.text.replaceAll(UNSUBSCRIBE_PLACEHOLDER, url);
          if (typeof message.html === 'string') body.html = message.html.replaceAll(UNSUBSCRIBE_PLACEHOLDER, escapeHtml(url));
        }
      }
      const result = await mailer.send({...message, ...body, to, cc: cc.length ? cc : undefined, bcc: bcc.length ? bcc : undefined,
        headers: Object.keys(headers).length ? headers : undefined, purpose, workspace});
      return {messageId: result?.messageId ?? null, recipients, purpose};
    },
  };
}
