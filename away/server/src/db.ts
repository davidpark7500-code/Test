import { createClient, type Client } from "@libsql/client";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

/**
 * libSQL client: a local SQLite file in development (DATABASE_URL=file:./data/away.db),
 * or a hosted libSQL database in production with the same code.
 */
export async function openDatabase(url: string, authToken?: string): Promise<Client> {
  if (url.startsWith("file:") && !url.includes(":memory:")) {
    mkdirSync(dirname(url.slice("file:".length)), { recursive: true });
  }
  const db = createClient({ url, authToken });
  await migrate(db);
  return db;
}

/** Append-only. Each entry runs once, in order; the applied version is kept in schema_version. */
const MIGRATIONS: string[][] = [
  // 1: milestones 1-2
  [
    `CREATE TABLE IF NOT EXISTS members (
       id TEXT PRIMARY KEY,
       name TEXT NOT NULL,
       cell_number TEXT NOT NULL UNIQUE,
       dedicated_number TEXT UNIQUE,
       carrier TEXT,
       rings_ipad INTEGER NOT NULL DEFAULT 1,
       created_at TEXT NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS devices (
       id TEXT PRIMARY KEY,
       name TEXT NOT NULL,
       token_hash TEXT NOT NULL UNIQUE,
       created_at TEXT NOT NULL,
       last_seen_at TEXT
     )`,
    `CREATE TABLE IF NOT EXISTS pairing_codes (
       code_hash TEXT PRIMARY KEY,
       expires_at TEXT NOT NULL,
       used_at TEXT
     )`,
    `CREATE TABLE IF NOT EXISTS calls (
       sid TEXT PRIMARY KEY,
       direction TEXT NOT NULL,
       from_number TEXT,
       to_number TEXT,
       forwarded_from TEXT,
       member_id TEXT,
       attribution TEXT NOT NULL,
       status TEXT NOT NULL,
       started_at TEXT NOT NULL,
       ended_at TEXT,
       duration_seconds INTEGER
     )`,
    `CREATE INDEX IF NOT EXISTS calls_started_at ON calls(started_at DESC)`,
    `CREATE TABLE IF NOT EXISTS voicemails (
       id TEXT PRIMARY KEY,
       call_sid TEXT NOT NULL,
       from_number TEXT,
       member_id TEXT,
       recording_url TEXT NOT NULL,
       duration_seconds INTEGER,
       transcription TEXT,
       transcription_status TEXT,
       created_at TEXT NOT NULL,
       listened_at TEXT
     )`,
    `CREATE INDEX IF NOT EXISTS voicemails_created_at ON voicemails(created_at DESC)`,
  ],
  // 2: milestones 3-6
  [
    `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `ALTER TABLE members ADD COLUMN is_home INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE members ADD COLUMN photo BLOB`,
    `ALTER TABLE members ADD COLUMN photo_type TEXT`,
    `ALTER TABLE calls ADD COLUMN note TEXT`,
    `ALTER TABLE calls ADD COLUMN seen_at TEXT`,
    `CREATE TABLE IF NOT EXISTS messages (
       id TEXT PRIMARY KEY,
       provider_id TEXT UNIQUE,
       direction TEXT NOT NULL,
       other_number TEXT NOT NULL,
       house_number TEXT,
       body TEXT NOT NULL DEFAULT '',
       media_json TEXT NOT NULL DEFAULT '[]',
       status TEXT NOT NULL,
       error TEXT,
       created_at TEXT NOT NULL,
       read_at TEXT
     )`,
    `CREATE INDEX IF NOT EXISTS messages_thread ON messages(other_number, created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS media (
       id TEXT PRIMARY KEY,
       token TEXT NOT NULL UNIQUE,
       content_type TEXT NOT NULL,
       data BLOB NOT NULL,
       created_at TEXT NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS favorites (
       number TEXT PRIMARY KEY,
       name TEXT NOT NULL,
       created_at TEXT NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS forwarding_tests (
       id TEXT PRIMARY KEY,
       member_id TEXT NOT NULL,
       call_id TEXT,
       status TEXT NOT NULL,
       attribution TEXT,
       detail TEXT,
       started_at TEXT NOT NULL,
       finished_at TEXT
     )`,
  ],
  // 3: lock-screen notifications (APNs token per paired iPad)
  [
    `ALTER TABLE devices ADD COLUMN apns_token TEXT`,
    `ALTER TABLE devices ADD COLUMN apns_env TEXT`,
  ],
];

async function migrate(db: Client) {
  await db.execute("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)");
  const r = await db.execute("SELECT version FROM schema_version LIMIT 1");
  let version = r.rows[0] ? Number(r.rows[0].version) : 0;
  if (!r.rows[0]) {
    // Databases from before versioning start at 0; migration 1 is all CREATE ... IF NOT EXISTS, so it's safe to re-run.
    await db.execute({ sql: "INSERT INTO schema_version (version) VALUES (?)", args: [0] });
  }
  for (let v = version; v < MIGRATIONS.length; v++) {
    for (const sql of MIGRATIONS[v]) await db.execute(sql);
    await db.execute({ sql: "UPDATE schema_version SET version = ?", args: [v + 1] });
  }
}
