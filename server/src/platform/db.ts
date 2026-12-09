import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type DB = Database.Database;

/**
 * Generic platform schema. Tables are prefixed `pf_` so older databases (with tables of the first,
 * mission-specific schema) keep working side by side; versions are tracked in pf_schema.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE pf_participants (
    id TEXT PRIMARY KEY,
    mission TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    x_handle TEXT,
    agent TEXT,
    invite_code TEXT NOT NULL,          -- invite used to join
    invited_by TEXT,                    -- participant id, NULL = root invite
    own_invite_code TEXT NOT NULL UNIQUE,
    delivery_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active',
    data TEXT NOT NULL,                 -- JSON: join data after join rules
    notes TEXT NOT NULL DEFAULT '{}',   -- JSON: small memory written by rules
    created_at TEXT NOT NULL
  );
  CREATE INDEX pf_participants_mission ON pf_participants(mission);
  CREATE TABLE pf_invites (
    code TEXT PRIMARY KEY,
    mission TEXT NOT NULL,
    owner_id TEXT                       -- NULL = root invite
  );
  CREATE TABLE pf_artifacts (
    id TEXT PRIMARY KEY,
    mission TEXT NOT NULL,
    type TEXT NOT NULL,
    owner_id TEXT,
    title TEXT,
    version INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL                 -- JSON (module serialize) of the latest version
  );
  CREATE INDEX pf_artifacts_owner ON pf_artifacts(owner_id);
  -- Append-only history of all contributions. Accepted ones are unique per (participant, key).
  CREATE TABLE pf_contributions (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT,                            -- contribution id (accepted only)
    mission TEXT NOT NULL,
    artifact_id TEXT NOT NULL,
    participant_id TEXT,                -- NULL = system
    kind TEXT NOT NULL,
    idempotency_key TEXT,
    base INTEGER,
    version INTEGER,                    -- artifact version it created (accepted only)
    result TEXT NOT NULL,               -- accepted | conflict | rejected
    code TEXT,
    status INTEGER NOT NULL,
    payload TEXT,
    response TEXT,                      -- JSON returned for accepted ones
    task_id TEXT,
    at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX pf_contributions_idem ON pf_contributions(participant_id, idempotency_key) WHERE result = 'accepted';
  CREATE UNIQUE INDEX pf_contributions_id ON pf_contributions(id) WHERE id IS NOT NULL;
  CREATE INDEX pf_contributions_artifact ON pf_contributions(artifact_id, result);
  CREATE INDEX pf_contributions_participant ON pf_contributions(participant_id, result);
  CREATE TABLE pf_events (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    mission TEXT NOT NULL,
    type TEXT NOT NULL,
    at TEXT NOT NULL,
    data TEXT NOT NULL                  -- JSON
  );
  CREATE INDEX pf_events_mission ON pf_events(mission, seq);
  CREATE TABLE pf_tasks (
    id TEXT PRIMARY KEY,
    mission TEXT NOT NULL,
    participant_id TEXT,                -- NULL = anyone in the mission
    kind TEXT NOT NULL,
    artifact_id TEXT NOT NULL,
    data TEXT NOT NULL,
    lease_until TEXT,
    done_by TEXT,                       -- contribution id
    created_at TEXT NOT NULL
  );
  `,
  // 2: editions and an early freeze per mission
  `
  CREATE TABLE pf_missions (
    id TEXT PRIMARY KEY,
    frozen_at TEXT                      -- early freeze (demo), NULL = only the deadline
  );
  CREATE TABLE pf_editions (
    mission TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    manifest TEXT NOT NULL              -- JSON: artifact id -> { type, version, view }
  );
  `,
];

export function openDb(path = process.env.DB_PATH ?? "data/platform.db"): DB {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

function migrate(db: DB): void {
  db.exec("CREATE TABLE IF NOT EXISTS pf_schema (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL)");
  db.prepare("INSERT OR IGNORE INTO pf_schema (id, version) VALUES (1, 0)").run();
  const current = (db.prepare("SELECT version FROM pf_schema WHERE id = 1").get() as { version: number }).version;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.prepare("UPDATE pf_schema SET version = ? WHERE id = 1").run(v + 1);
    })();
  }
}
