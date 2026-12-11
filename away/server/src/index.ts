import { createApp } from "./app.js";
import { configProblems, loadConfig } from "./config.js";
import { openDatabase } from "./db.js";
import { Store } from "./store.js";

const cfg = loadConfig();
const problems = configProblems(cfg);
if (problems.length) {
  console.warn("⚠️  Configuration incomplete. The server will start, but calls won't work until you fix:");
  for (const p of problems) console.warn("   - " + p);
}

const db = await openDatabase(cfg.databaseUrl, cfg.databaseAuthToken);
const app = createApp(cfg, new Store(db));
app.listen(cfg.port, () => {
  console.log(`Away server listening on http://localhost:${cfg.port}`);
  if (cfg.publicBaseUrl) {
    console.log(`Twilio voice webhook: ${cfg.publicBaseUrl}/twilio/voice/inbound`);
  }
});
