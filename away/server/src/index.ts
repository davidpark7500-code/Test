import { createApp } from "./app.js";
import { configProblems, loadConfig } from "./config.js";
import { openStore } from "./context.js";
import { createTelephonyProvider } from "./telephony/index.js";

const cfg = loadConfig();
const provider = createTelephonyProvider(cfg);
const problems = [...configProblems(cfg), ...provider.configProblems()];
if (problems.length) {
  console.warn(`⚠️  Configuration incomplete (provider: ${provider.name}). The server will start, but calls won't work until you fix:`);
  for (const p of problems) console.warn("   - " + p);
}

const store = await openStore(cfg);
const app = createApp(cfg, store, provider);
app.listen(cfg.port, () => {
  console.log(`Away server (${provider.name}) listening on http://localhost:${cfg.port}`);
  if (cfg.publicBaseUrl) console.log(`Incoming-call webhook: POST ${cfg.publicBaseUrl}/webhooks/voice/inbound`);
});
