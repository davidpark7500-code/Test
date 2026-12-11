import { createClient, type Client } from "@libsql/client";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

/**
 * libSQL client: a local SQLite file in development (DATABASE_URL=file:./data/away.db),
 * or a hosted libSQL database (e.g. Turso) in production with the same code.
 */
export async function openDatabase(url: string, authToken?: string): Promise<Client> {
  if (url.startsWith("file:") && !url.includes(":memory:")) {
    mkdirSync(dirname(url.slice("file:".length)), { recursive: true });
  }
  const db = createClient({ url, authToken });
  await migrate(db);
  return db;
}

const MIGRATIONS: string[] = [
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
];

async function migrate(db: Client) {
  for (const sql of MIGRATIONS) await db.execute(sql);
}
