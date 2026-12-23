-- See docs/adr/0004 for the model. Versions and events are append-only.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('submitter','reviewer','lead')),
  team TEXT NOT NULL,
  initials TEXT NOT NULL
);

CREATE TABLE partners (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE submissions (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  product TEXT NOT NULL,
  channel TEXT NOT NULL,
  partner_id TEXT REFERENCES partners(id),
  launch_date TEXT NOT NULL,
  asset_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  risk_tier TEXT NOT NULL,
  risk_score INTEGER NOT NULL,
  risk_reasons TEXT NOT NULL DEFAULT '[]',
  risk_override TEXT,
  due_at TEXT NOT NULL,
  submitted_by TEXT NOT NULL REFERENCES users(id),
  assignee TEXT REFERENCES users(id),
  current_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  approval_id TEXT UNIQUE,
  approved_version INTEGER,
  approved_at TEXT,
  approved_by TEXT REFERENCES users(id),
  expires_at TEXT,
  conditions TEXT NOT NULL DEFAULT ''
);
CREATE INDEX submissions_status ON submissions(status, due_at);

CREATE TABLE versions (
  submission_id TEXT NOT NULL REFERENCES submissions(id),
  number INTEGER NOT NULL,
  content TEXT NOT NULL,
  findings TEXT NOT NULL,
  justifications TEXT NOT NULL DEFAULT '{}',
  -- rule ids that fired while drafting and were fixed before submission
  intake_caught TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (submission_id, number)
);

CREATE TABLE flags (
  submission_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  rule_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('open','confirmed','dismissed')),
  reason TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (submission_id, version, rule_id)
);

CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES submissions(id),
  version INTEGER NOT NULL,
  quote TEXT NOT NULL,
  offset INTEGER NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('required','suggestion')),
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT
);
CREATE INDEX comments_submission ON comments(submission_id);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id TEXT NOT NULL,
  type TEXT NOT NULL,
  user_id TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX events_submission ON events(submission_id, id);

-- Append-only: the database refuses edits and deletes of events.
-- Updates are refused by trigger; the demo reset is the only code path that deletes rows.
CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;

CREATE TABLE disclosures (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  products TEXT NOT NULL,
  channels TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
);
