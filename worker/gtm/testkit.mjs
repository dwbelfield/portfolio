// The test kit: a fresh in-memory engine with every port faked, schema applied and one workspace provisioned.
// NODE ONLY (it uses gtm/storage/sqlite.mjs). A feature test:
//
//   import test from 'node:test';
//   import assert from 'node:assert/strict';
//   import {testKit} from '../gtm/testkit.mjs';
//   import icp from '../gtm/icp/module.mjs';
//
//   test('scores an account', async t => {
//     const kit = await testKit(t, {modules: [icp]});
//     const {account} = await kit.kernel.accounts.upsert(kit.ws, {name: 'Acme', domain: 'acme.test'});
//     assert.equal((await kit.engine.service('icp').score(kit.ws, account.id)).tier, 'A');
//   });
import {createEngine, migrate} from './index.mjs';
import {sqliteDatabase} from './storage/sqlite.mjs';
import {fakeClock, sequentialIds, recordingLogger, fakeFetch, fakeDns, fakeLlm, fakeMailer, fakeNotifier} from './ports/fakes.mjs';

export * from './ports/fakes.mjs';
export {sqliteDatabase} from './storage/sqlite.mjs';

// t: a node:test context (closes the database when the test ends) or null. options:
//   modules: the modules to install (default none: the kernel alone)
//   now: the fake clock's start (default 2026-01-05T12:00:00.000Z, a Monday at noon UTC)
//   workspace: the provisioned workspace id (default 'ws_test')
//   ports: overrides or additions (e.g. {providers: [fakeProvider(…)]}); a port set to undefined is removed
//   settings: createEngine settings over TEST_SETTINGS (publicUrl https://hooks.gtm.test/<ws>, an unsubscribe secret,
//     llmTiers fake-small / fake-mid / fake-large, strictContracts: true); a setting set to undefined is removed
// → {engine, kernel, db, ws, clock, ports, settings, logger, mailer, notifier, llm, dns, fetch, request, emit, tick, advance, close}
export const TEST_SETTINGS = Object.freeze({
  publicUrl: workspace => 'https://hooks.gtm.test/' + workspace,
  unsubscribeSecret: 'test-unsubscribe-secret-0123456789',
  llmTiers: {small: 'fake-small', mid: 'fake-mid', large: 'fake-large'},
  strictContracts: true,
});
export async function testKit(t, {modules = [], now, workspace = 'ws_test', ports: overrides = {}, settings: settingOverrides = {}} = {}) {
  const db = sqliteDatabase(':memory:');
  t?.after?.(() => db.close());
  const ports = {clock: fakeClock(now), ids: sequentialIds(), logger: recordingLogger(), fetch: fakeFetch(), dns: fakeDns(), llm: fakeLlm(),
    mailer: fakeMailer(), notifier: fakeNotifier(), providers: [], ...overrides};
  for (const [name, value] of Object.entries(ports)) if (value === undefined) delete ports[name];
  const clock = ports.clock;
  const settings = {...TEST_SETTINGS, ...settingOverrides};
  for (const [name, value] of Object.entries(settings)) if (value === undefined) delete settings[name];
  await migrate(db, modules);
  const engine = createEngine({db, ports, modules, settings});
  await engine.kernel.workspaces.ensure(workspace, {name: 'Test workspace'});

  // An HTTP call through engine.handle as the given actor (default a member). With {public: true}, a call the way a
  // host serves public routes: no actor, engine.handle(request, {workspace, public: true}). A string body is sent as
  // is (its exact bytes reach req.rawBody). → {status, body, headers}.
  async function request(method, path, body, {actor = {id: 'user_test', role: 'member'}, ws = workspace, headers = {}, public: isPublic = false} = {}) {
    const init = {method, headers: {'content-type': 'application/json', ...headers}};
    if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
    const options = isPublic ? {workspace: ws, public: true} : {workspace: ws, actor};
    const response = await engine.handle(new Request('https://gtm.test' + path, init), options);
    const text = await response.text();
    return {status: response.status, body: text ? JSON.parse(text) : null, headers: Object.fromEntries(response.headers)};
  }

  return {
    engine, kernel: engine.kernel, db, ws: workspace, clock, ports: engine.ports, settings,
    logger: ports.logger, mailer: ports.mailer, notifier: ports.notifier, llm: ports.llm, dns: ports.dns, fetch: ports.fetch,
    request,
    emit: (input, options) => engine.emit(workspace, input, options),
    tick: () => engine.tick(),
    // Moves the clock on (ms or {days, hours, minutes, seconds}) and runs a tick. → the tick report.
    advance: async by => { clock.advance(by); return engine.tick(); },
    close: () => db.close(),
  };
}
