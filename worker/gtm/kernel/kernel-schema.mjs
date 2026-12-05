// The kernel's own tables. Modules may READ these in SQL (columns are documented in docs/gtm-engine.md) but write
// them only through the kernel services, which keep the events, normalisation and invariants.
export const kernelSchema = `
CREATE TABLE IF NOT EXISTS gtm_workspaces (
  workspace_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gtm_accounts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  domain TEXT,
  owner_id TEXT,
  lifecycle_stage TEXT NOT NULL DEFAULT 'prospect',
  firmographics TEXT NOT NULL DEFAULT '{}',
  technographics TEXT NOT NULL DEFAULT '{}',
  attributes TEXT NOT NULL DEFAULT '{}',
  external_ids TEXT NOT NULL DEFAULT '{}',
  source TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_accounts_domain ON gtm_accounts (workspace_id, domain) WHERE domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS gtm_accounts_name_key ON gtm_accounts (workspace_id, name_key);
CREATE INDEX IF NOT EXISTS gtm_accounts_owner ON gtm_accounts (workspace_id, owner_id);
CREATE INDEX IF NOT EXISTS gtm_accounts_created ON gtm_accounts (workspace_id, created_at, id);

CREATE TABLE IF NOT EXISTS gtm_contacts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  email TEXT,
  email_domain TEXT,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  account_id TEXT,
  owner_id TEXT,
  lifecycle_stage TEXT NOT NULL DEFAULT 'lead',
  linkedin_url TEXT,
  phone TEXT,
  attributes TEXT NOT NULL DEFAULT '{}',
  external_ids TEXT NOT NULL DEFAULT '{}',
  source TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_contacts_email ON gtm_contacts (workspace_id, email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS gtm_contacts_linkedin ON gtm_contacts (workspace_id, linkedin_url) WHERE linkedin_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS gtm_contacts_account ON gtm_contacts (workspace_id, account_id);
CREATE INDEX IF NOT EXISTS gtm_contacts_email_domain ON gtm_contacts (workspace_id, email_domain);
CREATE INDEX IF NOT EXISTS gtm_contacts_created ON gtm_contacts (workspace_id, created_at, id);

CREATE TABLE IF NOT EXISTS gtm_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  type TEXT NOT NULL,
  account_id TEXT,
  contact_id TEXT,
  payload TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL,
  dedupe_key TEXT,
  cause_id TEXT,
  depth INTEGER NOT NULL DEFAULT 0,
  occurred_at TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  dispatched_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_events_dedupe ON gtm_events (workspace_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS gtm_events_occurred ON gtm_events (workspace_id, occurred_at, id);
CREATE INDEX IF NOT EXISTS gtm_events_type ON gtm_events (workspace_id, type, occurred_at);
CREATE INDEX IF NOT EXISTS gtm_events_account ON gtm_events (workspace_id, account_id, occurred_at);
CREATE INDEX IF NOT EXISTS gtm_events_contact ON gtm_events (workspace_id, contact_id, occurred_at);
CREATE INDEX IF NOT EXISTS gtm_events_undispatched ON gtm_events (recorded_at) WHERE dispatched_at IS NULL;
CREATE INDEX IF NOT EXISTS gtm_events_recorded ON gtm_events (recorded_at);

CREATE TABLE IF NOT EXISTS gtm_event_failures (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  subscriber TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'retrying',
  attempts INTEGER NOT NULL DEFAULT 1,
  last_error TEXT NOT NULL DEFAULT '',
  next_attempt_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_event_failures_pair ON gtm_event_failures (event_id, subscriber);
CREATE INDEX IF NOT EXISTS gtm_event_failures_due ON gtm_event_failures (status, next_attempt_at);

CREATE TABLE IF NOT EXISTS gtm_suppressions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'all',
  reason TEXT NOT NULL,
  source TEXT,
  note TEXT NOT NULL DEFAULT '',
  expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_suppressions_entry ON gtm_suppressions (workspace_id, kind, value, channel);
CREATE INDEX IF NOT EXISTS gtm_suppressions_created ON gtm_suppressions (workspace_id, created_at, id);

-- The audit trail of the suppression list: every add (asked and resulting state) and every removal (who, why).
CREATE TABLE IF NOT EXISTS gtm_suppression_history (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  entry_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  value TEXT NOT NULL,
  channel TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT,
  expires_at TEXT,
  result_reason TEXT,
  result_expires_at TEXT,
  source TEXT,
  actor_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS gtm_suppression_history_entry ON gtm_suppression_history (workspace_id, entry_id, created_at);
CREATE INDEX IF NOT EXISTS gtm_suppression_history_value ON gtm_suppression_history (workspace_id, kind, value, created_at);
CREATE INDEX IF NOT EXISTS gtm_suppression_history_created ON gtm_suppression_history (workspace_id, created_at, id);

CREATE TABLE IF NOT EXISTS gtm_config (
  workspace_id TEXT NOT NULL,
  module TEXT NOT NULL,
  overrides TEXT NOT NULL DEFAULT '{}',
  revision INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, module)
);

CREATE TABLE IF NOT EXISTS gtm_alerts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  module TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  target TEXT,
  dedupe_key TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  next_attempt_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sent_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_alerts_dedupe ON gtm_alerts (workspace_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS gtm_alerts_due ON gtm_alerts (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS gtm_alerts_created ON gtm_alerts (workspace_id, created_at, id);

CREATE TABLE IF NOT EXISTS gtm_usage (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  module TEXT NOT NULL,
  provider TEXT NOT NULL,
  operation TEXT NOT NULL,
  units INTEGER NOT NULL DEFAULT 1,
  cost_micros INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  subject_type TEXT,
  subject_id TEXT,
  dedupe_key TEXT,
  meta TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_usage_dedupe ON gtm_usage (workspace_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS gtm_usage_occurred ON gtm_usage (workspace_id, occurred_at);
CREATE INDEX IF NOT EXISTS gtm_usage_subject ON gtm_usage (workspace_id, subject_type, subject_id);

CREATE TABLE IF NOT EXISTS gtm_timers (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  module TEXT NOT NULL,
  timer_key TEXT NOT NULL,
  due_at TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_timers_key ON gtm_timers (workspace_id, module, timer_key);
CREATE INDEX IF NOT EXISTS gtm_timers_due ON gtm_timers (status, due_at);

CREATE TABLE IF NOT EXISTS gtm_idempotency (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  idem_key TEXT NOT NULL,
  route TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  response_status INTEGER,
  response_body TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_idempotency_key ON gtm_idempotency (workspace_id, actor_id, idem_key, route);
CREATE INDEX IF NOT EXISTS gtm_idempotency_expires ON gtm_idempotency (expires_at);

CREATE TABLE IF NOT EXISTS gtm_llm_cache (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  cache_key TEXT NOT NULL,
  module TEXT NOT NULL,
  operation TEXT NOT NULL,
  model TEXT NOT NULL,
  response TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS gtm_llm_cache_key ON gtm_llm_cache (workspace_id, cache_key);
CREATE INDEX IF NOT EXISTS gtm_llm_cache_expires ON gtm_llm_cache (expires_at);

CREATE TABLE IF NOT EXISTS gtm_rate_limits (
  workspace_id TEXT NOT NULL,
  module TEXT NOT NULL,
  limit_key TEXT NOT NULL,
  next_allowed_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, module, limit_key)
);
CREATE INDEX IF NOT EXISTS gtm_rate_limits_next ON gtm_rate_limits (next_allowed_at);
`;
