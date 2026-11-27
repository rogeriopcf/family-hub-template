-- Family Hub template. One clean schema (events, items, school, reading,
-- challenges, post-its, parent chat wall, digest log). No sample rows.

CREATE TABLE IF NOT EXISTS family_events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  start_date  TEXT NOT NULL,
  end_date    TEXT,
  time        TEXT,
  category    TEXT NOT NULL DEFAULT 'school'
              CHECK (category IN ('school','holiday','term','activity','medical','birthday','other')),
  child       TEXT,
  location    TEXT,
  notes       TEXT,
  created_by  TEXT,
  updated_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_family_events_start ON family_events(start_date);

CREATE TABLE IF NOT EXISTS family_notes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  body        TEXT,
  pinned      INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1)),
  pin_scope   TEXT CHECK (pin_scope IN ('shared','private')),
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS family_info (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category    TEXT NOT NULL DEFAULT 'contact'
              CHECK (category IN ('contact','term_dates','school','medical','other')),
  label       TEXT NOT NULL,
  value       TEXT,
  notes       TEXT,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS family_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  type          TEXT NOT NULL DEFAULT 'event'
                CHECK (type IN ('club','trip','homework','payment','event','other')),
  title         TEXT NOT NULL,
  child         TEXT,
  date          TEXT,
  end_date      TEXT,
  time          TEXT,
  end_time      TEXT,
  recurrence    TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none','weekly')),
  until_date    TEXT,
  due_date      TEXT,
  amount_cents  INTEGER,
  status        TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','done','cancelled')),
  location      TEXT,
  notes         TEXT,
  url           TEXT,
  source        TEXT,
  words         TEXT,
  set_date      TEXT,
  subject       TEXT,
  weekdays      TEXT,
  any_day       INTEGER NOT NULL DEFAULT 0,
  created_by    TEXT,
  updated_by    TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_family_items_when ON family_items(COALESCE(date, due_date));
CREATE INDEX IF NOT EXISTS idx_family_items_type ON family_items(type, status);

CREATE TABLE IF NOT EXISTS family_kids (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  child       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  year        TEXT,
  class_name  TEXT,
  teacher     TEXT,
  staff       TEXT,
  school      TEXT,
  class_url   TEXT,
  notes       TEXT,
  source      TEXT,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS family_contacts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  role        TEXT,
  email       TEXT,
  phone       TEXT,
  child       TEXT,
  class_url   TEXT,
  notes       TEXT,
  source      TEXT,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS family_routines (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'routine' CHECK (kind IN ('routine','rule')),
  child       TEXT,
  weekdays    TEXT,
  frequency   TEXT NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('weekly','any_day','daily','none')),
  time        TEXT,
  details     TEXT,
  url         TEXT,
  links       TEXT,
  source      TEXT,
  active      INTEGER NOT NULL DEFAULT 1,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_family_routines_kind ON family_routines(kind, active);

CREATE TABLE IF NOT EXISTS family_challenges (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  emoji        TEXT,
  description  TEXT,
  prize        TEXT,
  steps        TEXT NOT NULL DEFAULT '[]',
  kids         TEXT NOT NULL DEFAULT '[]',
  progress     TEXT NOT NULL DEFAULT '{}',
  due_date     TEXT,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed')),
  source       TEXT,
  sort         INTEGER NOT NULL DEFAULT 0,
  created_by   TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_family_challenges_status ON family_challenges(status, sort);

CREATE TABLE IF NOT EXISTS family_reading (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  child       TEXT NOT NULL,
  date        TEXT NOT NULL,
  book        TEXT NOT NULL,
  pages       TEXT,
  page_count  INTEGER,
  comment     TEXT,
  reader      TEXT,
  author      TEXT,
  read_time   TEXT,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_family_reading_when ON family_reading(child, date);

CREATE TABLE IF NOT EXISTS family_word_ticks (
  child      TEXT NOT NULL,
  word       TEXT NOT NULL,
  known      INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (child, word)
);

CREATE TABLE IF NOT EXISTS family_links (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  url         TEXT NOT NULL,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS family_layout (
  email      TEXT PRIMARY KEY,
  sections   TEXT NOT NULL,
  hidden     TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS family_activity (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT,
  section    TEXT NOT NULL,
  summary    TEXT NOT NULL,
  undo_json  TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  undone_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_family_activity_recent ON family_activity(section, created_at);

CREATE TABLE IF NOT EXISTS family_files (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  target_kind  TEXT NOT NULL CHECK (target_kind IN ('item', 'event', 'chat')),
  target_id    INTEGER,
  filename     TEXT NOT NULL,
  content_type TEXT NOT NULL,
  bytes        INTEGER NOT NULL,
  r2_key       TEXT NOT NULL UNIQUE,
  created_by   TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_family_files_target ON family_files(target_kind, target_id);

CREATE TABLE IF NOT EXISTS family_config (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  title       TEXT,
  titles      TEXT NOT NULL DEFAULT '{}',
  pins        TEXT NOT NULL DEFAULT '[]',
  hidden_tabs TEXT NOT NULL DEFAULT '[]',
  removed     TEXT NOT NULL DEFAULT '[]',
  extras      TEXT NOT NULL DEFAULT '[]',
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
INSERT OR IGNORE INTO family_config (id) VALUES (1);

CREATE TABLE IF NOT EXISTS family_blocks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  section_id  TEXT NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_family_blocks_section ON family_blocks(section_id, sort, id);

CREATE TABLE IF NOT EXISTS family_wall (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_email  TEXT NOT NULL,
  sender_name   TEXT NOT NULL,
  body          TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_family_wall_id ON family_wall(id);

CREATE TABLE IF NOT EXISTS family_digest_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sent_on     TEXT NOT NULL UNIQUE,
  recipients  TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
