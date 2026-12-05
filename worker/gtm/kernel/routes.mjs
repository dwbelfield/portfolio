// The kernel's own HTTP routes, under /kernel/…: the shared entities, suppression, config, events, alerts, usage,
// the event contract registry and erasure. Same rules as module routes (GET needs read access, writes need write,
// config needs admin); entity and suppression writes also need the crm.write scope, config the config scope. Removing a
// protected suppression also needs an admin with the config scope (kernel/suppression.mjs remove()).
import {notFound} from './errors.mjs';

export function kernelRoutes(kernel, listModules, {contracts}) {
  const found = (value, what) => { if (!value) throw notFound(what); return value; };
  return [
    {method: 'GET', path: '/modules', handler: () => ({modules: listModules()})},

    {method: 'GET', path: '/accounts', handler: ({workspace, query}) => kernel.accounts.list(workspace, query)},
    {method: 'POST', path: '/accounts', scope: 'crm.write', handler: ({workspace, body}) => kernel.accounts.upsert(workspace, {...body, source: body.source ?? 'api'})},
    {method: 'GET', path: '/accounts/:id', handler: async ({workspace, params}) => ({account: found(await kernel.accounts.get(workspace, params.id), 'Account')})},
    {method: 'PATCH', path: '/accounts/:id', scope: 'crm.write', handler: ({workspace, params, body}) => kernel.accounts.update(workspace, params.id, body)},
    {method: 'DELETE', path: '/accounts/:id', access: 'admin', scope: 'crm.write', handler: ({workspace, params}) => kernel.accounts.remove(workspace, params.id)},

    {method: 'GET', path: '/contacts', handler: ({workspace, query}) => kernel.contacts.list(workspace, query)},
    {method: 'POST', path: '/contacts', scope: 'crm.write', handler: ({workspace, body}) => kernel.contacts.upsert(workspace, {...body, source: body.source ?? 'api'})},
    {method: 'GET', path: '/contacts/:id', handler: async ({workspace, params}) => ({contact: found(await kernel.contacts.get(workspace, params.id), 'Contact')})},
    {method: 'PATCH', path: '/contacts/:id', scope: 'crm.write', handler: ({workspace, params, body}) => kernel.contacts.update(workspace, params.id, body)},
    {method: 'DELETE', path: '/contacts/:id', access: 'admin', scope: 'crm.write', handler: ({workspace, params, query}) => kernel.contacts.remove(workspace, params.id, {suppress: query.suppress === 'true'})},

    {method: 'GET', path: '/suppressions', handler: ({workspace, query}) => kernel.suppression.list(workspace, {...query, activeOnly: query.activeOnly !== 'false'})},
    {method: 'POST', path: '/suppressions', scope: 'crm.write', handler: async ({workspace, body}) => ({entry: await kernel.suppression.add(workspace, {...body, source: body.source ?? 'api'})})},
    {method: 'POST', path: '/suppressions/check', access: 'read', handler: ({workspace, body}) => kernel.suppression.isSuppressed(workspace, body)},
    // Unprotected entries: crm.write. Protected ones (unsubscribed, complained, bounced): ?force=true&note=… by an admin
    // with the config scope (checked by the service against the actor); erased and legal entries never.
    {method: 'DELETE', path: '/suppressions/:id', scope: 'crm.write', handler: ({workspace, params, query, actor}) =>
      kernel.suppression.remove(workspace, params.id, {force: query.force === 'true', note: query.note, actor})},
    {method: 'GET', path: '/suppressions/history', handler: ({workspace, query}) => kernel.suppression.history(workspace, query)},

    {method: 'GET', path: '/config/:module', handler: ({workspace, params}) => kernel.config.describe(workspace, params.module)},
    {method: 'PUT', path: '/config/:module', access: 'admin', scope: 'config', handler: ({workspace, params, body, actor}) =>
      kernel.config.set(workspace, params.module, body.values ?? {}, {baseRevision: body.baseRevision, actor})},

    {method: 'GET', path: '/events/contracts', handler: () => contracts()},
    {method: 'POST', path: '/privacy/erase', access: 'admin', scope: 'crm.write', handler: ({workspace, body}) => kernel.privacy.erase(workspace, {contactId: body.contactId, email: body.email})},
    {method: 'GET', path: '/events', handler: ({workspace, query}) => kernel.events.list(workspace, query)},
    {method: 'GET', path: '/events/:id', handler: async ({workspace, params}) => ({event: found(await kernel.events.get(workspace, params.id), 'Event')})},
    {method: 'GET', path: '/alerts', handler: ({workspace, query}) => kernel.alerts.list(workspace, query)},
    {method: 'GET', path: '/usage', handler: async ({workspace, query}) => ({totals: await kernel.usage.summary(workspace, query)})},
  ].map(route => ({...route, access: route.access ?? (route.method === 'GET' ? 'read' : 'write')}));
}
