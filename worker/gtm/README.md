# GTM engine

A go-to-market engine as a library: a small kernel (accounts, contacts, suppression, events, timers, alerts, usage,
mail, model calls, erasure, an HTTP router) and fifteen feature modules that talk to each other only through the
kernel's events and services. It has no dependencies, runs in Cloudflare Workers and Node 22, stores everything in one
D1-shaped SQL database, and reaches the outside world only through ports the host supplies. Nothing in `gtm/` imports
from outside `gtm/`.

- Contract (kernel, modules, events, scopes, erasure, ports, logging): `docs/gtm-engine.md`
- The first host, Mythener's Worker, and what it took: `docs/gtm-host-mythener.md`
- Tools for AI agents over the engine: `docs/gtm-agent-tools.md`, `gtm/agent/SKILL.md`

## The modules

| Module | What it does |
|---|---|
| `hygiene` | Duplicate detection and merges with undo, lead-to-account matching, stale-record decay, validation. |
| `enrichment` | Provider waterfall in cost-per-hit order, with confidence and per-field provenance, within budgets. |
| `signals` | Job changes, funding and hiring webhooks, engagement, and an intent score per account or contact. |
| `inbox` | Sending domains and mailboxes: DNS authentication checks, warm-up, caps, rotation, placement tests. |
| `experiments` | A/B cohorts with holdouts, metrics, and fixed-horizon significance checks. |
| `icp` | Fit scoring from hand-set or fitted scorecards: tiers, completeness, backtests. |
| `visitors` | Company-level (never person-level) visitor resolution from network data and first-party click tokens; rep alerts. |
| `champions` | Tracks past champions' job moves; warm intros and re-engagement triggers. |
| `replies` | Classifies replies (rules first, a model when available), out-of-office dates, referrals, alert routing with SLAs. |
| `deliverability` | Bounce, complaint and unsubscribe rates, health scores, alerts, conservative auto-pause through `inbox`. |
| `routing` | Inbound lead routing: territory rules, round-robin pools, speed-to-lead SLA timers. |
| `research` | Account research briefs whose claims are verified against quoted sources. |
| `attribution` | Immutable touches, sourced and meeting-sourced pipeline, credit models on read, cost per opportunity. |
| `tam` | Candidate companies, segments, lookalikes, exclusions, coverage that partitions the market, promotion to accounts. |
| `orchestrator` | Sequences: automated email through `inbox`, LinkedIn/call/manual steps as tasks for people, guards re-checked before every send. |

**Dependencies.** Three are hard (`createEngine` refuses the engine without them): `champions` needs `signals`;
`deliverability` and `orchestrator` need `inbox`. Every other link is optional: a module checks `engine.has(name)` or
declares `consumesOptional`, and works, with less, when the other is absent. Any order that puts `signals` before
`champions` and `inbox` before its two dependants installs; `cloud/gtm-modules.mjs` lists the order this repository
uses: `hygiene, enrichment, signals, inbox, experiments, icp, visitors, champions, replies, deliverability, routing,
research, attribution, tam, orchestrator`.

## Embedding it in another product

1. **Give it its own database** (D1 or anything with `prepare/bind/first/all/run` and `batch`); `gtm/storage/sqlite.mjs`
   is a Node stand-in. Use the binding's presence as the on/off switch.
2. **Pick the modules** and create the schema: `schemaSql(modules)` gives idempotent `CREATE … IF NOT EXISTS` SQL to
   review and apply (`migrate(db, modules)` applies it directly, for tests and standalone hosts). A change to an
   existing table is a migration you write; the engine has none.
3. **Write the ports** you have (docs/gtm-engine.md, "Ports"): `mailer`, `notifier` (optionally with `erase`), `llm`,
   `dns` (`dohDns` over your `fetch` is included), `fetch`, `secrets`, `providers`, `logger`, `clock`, `ids`. Leave out
   any you lack; each module has a fallback.
4. **Set the settings**: `publicUrl` and `unsubscribeSecret` (without both, outreach mail is refused), `llmTiers` and
   `llmTimeoutMs` if you have a model.
5. **Create the engine once per process**: `createEngine({db, ports, modules, settings})`, then
   `engine.kernel.workspaces.ensure(id)` for each workspace.
6. **Mount the operator API**: authenticate with your own system, then `engine.handle(request, {workspace, actor: {id,
   role, scopes?}, basePath})`. Every write route needs a scope; narrow `scopes` for tokens and agents.
7. **Mount the public entry separately**: `engine.handle(request, {workspace, public: true, basePath, network})` for
   exactly `engine.publicRoutes()`, with the workspace fixed by your URL, a body cap, and the caller's network metadata.
8. **Run `engine.tick()` every 1 to 5 minutes**, with an off / dry-run (`engine.pending()`) / on switch.
9. **Feed it facts it cannot see**: `engine.emit` the shared facts your systems know (`email.replied`, `email.bounced`,
   `meeting.booked`, `opportunity.created`, …; the contracts are in `GET /kernel/events/contracts`).
10. **Test with `gtm/testkit.mjs`** (fake ports, in-memory database), and keep a test that your schema file is current.

## What is not included

- **Real provider adapters.** No enrichment, IP-to-company, job-change, blocklist, search or transcription provider is
  implemented; only the adapter shape and fakes. Until you write adapters, those lookups find nothing.
- **Inbound mail.** Nothing turns a received reply, bounce, complaint or ESP delivery event into the engine's facts;
  the host must parse its mail or ESP webhooks and emit them (or post replies to the signed `replies` intake). Without
  it, the suppression loop learns only from one-click unsubscribes.
- **A user interface.** There is an HTTP API and an agent tool layer, no screens.
- **Scheduling.** The engine does not schedule itself; the host calls `tick()`.
- **Migrations, backups and retention of the host's own copies** (delivered notifications, mail logs) are the host's.
