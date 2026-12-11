CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  site_url TEXT
) STRICT;

CREATE TABLE site_users (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  email TEXT NOT NULL CHECK (email = lower(email)),
  name TEXT,
  password_hash TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  activation_token_hash TEXT UNIQUE,
  activation_expires_at TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(project_id,email),
  UNIQUE(project_id,id)
) STRICT;

CREATE TABLE briefings (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  external_submission_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','reviewed')),
  answers TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(answers)),
  specification_markdown TEXT,
  submitted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(project_id,external_submission_id),
  FOREIGN KEY(project_id,external_submission_id) REFERENCES site_users(project_id,id) ON DELETE CASCADE
) STRICT;

CREATE TABLE briefing_attachments (
  id TEXT PRIMARY KEY,
  briefing_id TEXT NOT NULL REFERENCES briefings(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('logo','brand_guide','reference')),
  storage_path TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK(size_bytes > 0 AND size_bytes <= 10485760),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

CREATE TABLE briefing_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL REFERENCES projects(id),
  briefing_id TEXT REFERENCES briefings(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(payload)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
CREATE INDEX briefing_attachments_briefing_idx ON briefing_attachments(briefing_id,created_at);
CREATE INDEX briefing_events_project_idx ON briefing_events(project_id,created_at);
CREATE TABLE migration_state (name TEXT PRIMARY KEY, completed_at TEXT NOT NULL) STRICT;
