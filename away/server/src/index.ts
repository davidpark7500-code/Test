import { createApp } from "./app.js";
import { configProblems, loadConfig } from "./config.js";
import { openDatabase } from "./db.js";
import { Store } from "./store.js";
import { createTelephonyProvider } from "./telephony/index.js";

const cfg = loadConfig();
const provider = createTelephonyProvider(cfg);
const problems = [...configProblems(cfg), ...provider.configProblems()];
if (problems.length) {
  console.warn(`⚠️  Configuration incomplete (provider: ${provider.name}). The server will start, but calls won't work until you fix:`);
  for (const p of problems) console.warn("   - " + p);
}

const db = await openDatabase(cfg.databaseUrl, cfg.databaseAuthToken);
const app = createApp(cfg, new Store(db, { maxMembers: cfg.maxMembers, sharedNumber: cfg.sharedNumber }), provider);
app.listen(cfg.port, () => {
  console.log(`Away server (${provider.name}) listening on http://localhost:${cfg.port}`);
  if (cfg.publicBaseUrl) console.log(`Incoming-call webhook: POST ${cfg.publicBaseUrl}/webhooks/voice/inbound`);
});
