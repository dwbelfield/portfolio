// Normalisation shared by every module, so that the same person or company compares equal everywhere.
// Pure functions; each returns null for input it cannot make sense of rather than throwing.

// An email address: trimmed, lowercased, with a mailto: or display name removed. null when it is not one.
export function normalizeEmail(input) {
  if (typeof input !== 'string') return null;
  let text = input.trim();
  const angle = /<([^<>]+)>\s*$/.exec(text);
  if (angle) text = angle[1].trim();
  text = text.replace(/^mailto:/i, '').toLowerCase();
  if (text.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+$/.test(text)) return null;
  const at = text.lastIndexOf('@'), local = text.slice(0, at), domain = normalizeDomain(text.slice(at + 1));
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..') || !domain) return null;
  return local + '@' + domain;
}

// The address without a +tag (jo+news@x.com → jo@x.com), for matching; the tagged address is still the one to send to.
export function untaggedEmail(input) {
  const email = normalizeEmail(input);
  if (!email) return null;
  const at = email.lastIndexOf('@'), local = email.slice(0, at).split('+')[0];
  return local ? local + '@' + email.slice(at + 1) : email;
}

// A domain from a bare host, a URL or an email address: lowercase, no scheme, port, path, trailing dot or leading
// www. null when it is not a plausible public domain (at least two labels, valid characters, an alphabetic TLD).
export function normalizeDomain(input) {
  if (typeof input !== 'string') return null;
  let text = input.trim().toLowerCase();
  if (!text) return null;
  if (text.includes('@') && !text.includes('/')) text = text.slice(text.lastIndexOf('@') + 1);
  text = text.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^\/\//, '');
  text = text.split(/[/?#]/)[0].replace(/^[^@]*@/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  text = text.replace(/^www\d*\./, '');
  if (text.length > 253) return null;
  const labels = text.split('.');
  if (labels.length < 2) return null;
  if (!labels.every(l => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) return null;
  if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(labels.at(-1))) return null;
  return text;
}

// The domain of an email address, or of a URL, or the domain given.
export const domainOf = input => normalizeDomain(input);

// The domain and each parent with at least two labels: mail.eu.acme.com → [mail.eu.acme.com, eu.acme.com, acme.com].
// Not a public-suffix check: acme.co.uk also yields co.uk. Use it for matching, never to decide ownership.
export function domainAndParents(input) {
  const domain = normalizeDomain(input);
  if (!domain) return [];
  const labels = domain.split('.'), out = [];
  for (let i = 0; i <= labels.length - 2; i++) out.push(labels.slice(i).join('.'));
  return out;
}

// Free and consumer mail providers: an address there says nothing about the person's company.
export const FREE_MAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.uk', 'yahoo.fr', 'yahoo.de', 'yahoo.es', 'yahoo.it', 'yahoo.co.jp', 'yahoo.com.br',
  'ymail.com', 'rocketmail.com', 'hotmail.com', 'hotmail.co.uk', 'hotmail.fr', 'hotmail.de', 'hotmail.it', 'hotmail.es', 'outlook.com',
  'outlook.fr', 'outlook.de', 'live.com', 'live.co.uk', 'live.fr', 'msn.com', 'aol.com', 'aim.com', 'icloud.com', 'me.com', 'mac.com',
  'proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me', 'gmx.com', 'gmx.net', 'gmx.de', 'web.de', 'mail.com', 'email.com',
  'yandex.com', 'yandex.ru', 'mail.ru', 'inbox.ru', 'bk.ru', 'list.ru', 'zoho.com', 'zohomail.com', 'qq.com', '163.com', '126.com',
  'sina.com', 'fastmail.com', 'fastmail.fm', 'hey.com', 'tutanota.com', 'tuta.io', 'hushmail.com', 'laposte.net', 'orange.fr',
  'free.fr', 'wanadoo.fr', 'btinternet.com', 'comcast.net', 'verizon.net', 'att.net', 'sbcglobal.net', 'cox.net', 'naver.com',
  'daum.net', 'rediffmail.com', 'seznam.cz', 'wp.pl', 'o2.pl', 'libero.it', 'virgilio.it', 't-online.de', 'bigpond.com', 'optusnet.com.au',
]);
export function isFreeMailDomain(input) {
  const domain = normalizeDomain(input);
  return Boolean(domain && FREE_MAIL_DOMAINS.has(domain));
}

// Shared mailboxes rather than a person: info@, sales@, noreply@ and the like.
const ROLE_LOCAL_PARTS = new Set(['admin', 'administrator', 'billing', 'careers', 'contact', 'enquiries', 'feedback', 'hello', 'help', 'hi',
  'hr', 'info', 'inquiries', 'jobs', 'marketing', 'media', 'no-reply', 'noreply', 'do-not-reply', 'donotreply', 'office', 'postmaster',
  'press', 'privacy', 'sales', 'security', 'support', 'team', 'webmaster', 'abuse', 'accounts', 'legal', 'mailer-daemon']);
export function isRoleAddress(input) {
  const email = untaggedEmail(input);
  return Boolean(email && ROLE_LOCAL_PARTS.has(email.slice(0, email.lastIndexOf('@'))));
}

// Legal-form words dropped from a company name's key.
const LEGAL_SUFFIXES = new Set(['inc', 'incorporated', 'llc', 'l l c', 'ltd', 'limited', 'corp', 'corporation', 'co', 'company', 'gmbh', 'ag',
  'sa', 'sas', 'sarl', 'bv', 'nv', 'plc', 'pty', 'srl', 'spa', 'oy', 'ab', 'as', 'aps', 'kk', 'pte', 'llp', 'lp', 'ug', 'kg', 'se', 'oyj', 'holdings', 'group']);

// A company name's matching key: lowercase ASCII, & as "and", dots and apostrophes dropped (S.A. → sa), other
// punctuation as spaces, legal forms removed, a leading "the"
// dropped. "The Acme Co., Inc." and "ACME" have the same key. Empty string for no name.
export function companyKey(input) {
  if (typeof input !== 'string') return '';
  let text = input.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  text = text.replace(/&/g, ' and ').replace(/[.'’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = text.split(' ').filter(Boolean);
  if (words[0] === 'the' && words.length > 1) words.shift();
  while (words.length > 1 && LEGAL_SUFFIXES.has(words.at(-1))) words.pop();
  return words.join(' ');
}

// A display name for a company: whitespace collapsed, otherwise as given.
export const cleanName = input => (typeof input === 'string' ? input.replace(/\s+/g, ' ').trim() : '');

// A LinkedIn profile or company URL in one canonical form (https://www.linkedin.com/in/slug), or null.
export function normalizeLinkedinUrl(input) {
  if (typeof input !== 'string' || !input.trim()) return null;
  let text = input.trim();
  if (!/^[a-z]+:\/\//i.test(text)) text = 'https://' + text;
  let url;
  try { url = new URL(text); } catch { return null; }
  if (!/(^|\.)linkedin\.com$/i.test(url.hostname)) return null;
  const match = /^\/(in|company|pub|school)\/([^/?#]+)/i.exec(url.pathname);
  if (!match) return null;
  let slug;
  try { slug = decodeURIComponent(match[2]).toLowerCase(); } catch { return null; }
  return 'https://www.linkedin.com/' + match[1].toLowerCase() + '/' + encodeURIComponent(slug);
}

// A person's full name from parts, and parts from a full name (first word / the rest).
export function splitName(full) {
  const words = cleanName(full).split(' ').filter(Boolean);
  return {firstName: words[0] || '', lastName: words.slice(1).join(' ')};
}
export const joinName = (first, last) => cleanName([first, last].filter(Boolean).join(' '));

// The lifecycle stage of a merge tombstone (hygiene keeps the losing record under its id with this stage). Kernel lists
// hide it unless asked for; every module treats such a record as gone (docs/gtm-engine.md, "Merged records").
export const MERGED_STAGE = 'merged';

// "Same person, different employment — do not merge" (docs/gtm-engine.md, "Distinct records"). A record whose
// attributes[NO_MERGE_ATTRIBUTE] lists another record's id is deliberately separate from it (e.g. champions keeps a
// person's old contact as history and creates a new contact at the new employer). hygiene never proposes or performs a
// merge of such a pair; set it with an ordinary attributes patch on either record (one side is enough).
export const NO_MERGE_ATTRIBUTE = 'noMergeWith';
const noMergeList = record => (Array.isArray(record?.attributes?.[NO_MERGE_ATTRIBUTE]) ? record.attributes[NO_MERGE_ATTRIBUTE] : []);
export const isNoMergePair = (a, b) => Boolean(a && b) && (noMergeList(a).includes(b.id) || noMergeList(b).includes(a.id));
