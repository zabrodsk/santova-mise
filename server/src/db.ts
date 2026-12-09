import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type DB = Database.Database;

const MIGRATIONS: string[] = [
  // 1: initial schema
  `
  CREATE TABLE participants (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    x_handle TEXT,
    agent TEXT,
    invite_code TEXT NOT NULL,          -- invite used to join
    invited_by TEXT,                    -- participant id, NULL = platform
    target_flake_id TEXT NOT NULL,      -- the one flake this participant may add a branch to
    flake_id TEXT NOT NULL,             -- own flake
    own_invite_code TEXT NOT NULL,
    stop_id TEXT NOT NULL UNIQUE,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    delivery_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active',   -- active | stopped
    route_tasks_left INTEGER NOT NULL DEFAULT 3,
    created_at TEXT NOT NULL
  );
  CREATE TABLE invites (
    code TEXT PRIMARY KEY,
    owner_id TEXT,                      -- NULL = platform
    flake_id TEXT NOT NULL
  );
  CREATE TABLE flakes (
    id TEXT PRIMARY KEY,
    owner_id TEXT,                      -- NULL = platform
    version INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE branches (
    id TEXT PRIMARY KEY,
    flake_id TEXT NOT NULL,
    parent_id TEXT NOT NULL,
    recipe TEXT NOT NULL,               -- JSON
    author_id TEXT,
    version INTEGER NOT NULL,
    accepted_at TEXT NOT NULL,
    UNIQUE (flake_id, version)
  );
  CREATE INDEX branches_author ON branches(author_id);
  CREATE TABLE route (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version INTEGER NOT NULL,
    stops TEXT NOT NULL,                -- JSON array of stop ids, starts and ends with "pole"
    length_km REAL NOT NULL
  );
  -- Append-only history of all writes. Accepted writes are unique per (participant, key).
  CREATE TABLE edits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    participant_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    work TEXT NOT NULL,                 -- flake id or "route"
    op TEXT NOT NULL,                   -- branch | insert | task
    base INTEGER,
    result TEXT NOT NULL,               -- accepted | conflict | rejected
    reason TEXT,
    status INTEGER NOT NULL,
    response TEXT,                      -- JSON body returned for accepted writes
    at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX edits_idem ON edits(participant_id, idempotency_key) WHERE result = 'accepted';
  CREATE TABLE route_tasks (
    id TEXT PRIMARY KEY,
    participant_id TEXT NOT NULL,
    base INTEGER NOT NULL,
    window TEXT NOT NULL,               -- JSON array of stop ids
    lease_until TEXT NOT NULL,
    result TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE events (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    at TEXT NOT NULL,
    flake_id TEXT,
    branch_id TEXT,
    stop_id TEXT,
    name TEXT
  );
  CREATE TABLE editions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    manifest TEXT NOT NULL              -- JSON: flake versions and the frozen route
  );
  CREATE TABLE clock (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    offset_ms INTEGER NOT NULL
  );
  `,
  // 2: extender switched to brancher when the axis has no room (docs/plan/vlocka.md, section 7)
  `ALTER TABLE participants ADD COLUMN role_switched INTEGER NOT NULL DEFAULT 0;`,
];

export function openDb(path = process.env.DB_PATH ?? "data/santa.db"): DB {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

function migrate(db: DB): void {
  const current = db.pragma("user_version", { simple: true }) as number;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}
