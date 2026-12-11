/** Prints a one-time 6-digit code to pair an iPad with this server. Usage: npm run pair */
import { loadConfig } from "../config.js";
import { openDatabase } from "../db.js";
import { Store } from "../store.js";

const cfg = loadConfig();
const store = new Store(await openDatabase(cfg.databaseUrl, cfg.databaseAuthToken), { maxMembers: cfg.maxMembers, sharedNumber: cfg.sharedNumber });
const { code, expiresAt } = await store.createPairingCode(10);
console.log(`\n  Pairing code: ${code}\n  Valid until ${new Date(expiresAt).toLocaleTimeString()} (10 minutes, one use).\n`);
console.log(`  On the iPad enter server URL ${cfg.publicBaseUrl || "<your PUBLIC_BASE_URL>"} and this code.\n`);
