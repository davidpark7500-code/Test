import type { Config } from "./config.js";
import { openDatabase } from "./db.js";
import { Store } from "./store.js";

/** Opens the database and wraps it in a Store configured from env defaults. */
export async function openStore(cfg: Config): Promise<Store> {
  const db = await openDatabase(cfg.databaseUrl, cfg.databaseAuthToken);
  return new Store(db, {
    maxMembers: cfg.maxMembers,
    defaults: { householdName: cfg.householdName, sharedNumber: cfg.sharedNumber || null, timezone: cfg.timezone },
  });
}
