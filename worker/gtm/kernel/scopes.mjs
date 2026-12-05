// Capability scopes. An actor is {id, role, scopes?}. The role gives a default set; `scopes`, when the host passes it
// (an agent's token, an API key), narrows that set — it never widens it (a viewer token listing 'send' still cannot
// send). Routes may require a scope; the kernel services that send or spend check it when they are given an actor.
// docs/gtm-engine.md, "Scopes and untrusted content", says exactly what is and is not enforced.
import {GtmError} from './errors.mjs';

export const SCOPES = ['read', 'crm.write', 'spend', 'draft', 'send', 'config'];
export const ROLE_SCOPES = Object.freeze({
  viewer: Object.freeze(['read']),
  member: Object.freeze(['read', 'crm.write', 'spend', 'draft', 'send']),
  admin: Object.freeze([...SCOPES]),
});

// The scopes an actor actually has.
export function scopesOf(actor) {
  if (!actor || typeof actor !== 'object') return [];
  const base = ROLE_SCOPES[actor.role] ?? ROLE_SCOPES.viewer;
  if (!Array.isArray(actor.scopes)) return [...base];
  return base.filter(s => actor.scopes.includes(s));
}
export const hasScope = (actor, scope) => scopesOf(actor).includes(scope);

// Throws 403 scope_missing unless the actor has the scope. With no actor (a module or the kernel acting on its own),
// nothing is checked: scopes bound what a caller may make the engine do, not the engine's own work.
export function requireScope(actor, scope, what = 'This') {
  if (actor === undefined || actor === null) return;
  if (!hasScope(actor, scope)) throw new GtmError(403, 'scope_missing', what + ' needs the ' + scope + ' scope', {scope});
}
