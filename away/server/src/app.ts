import express from "express";
import type { Config } from "./config.js";
import { requireProviderSignature } from "./auth.js";
import { apiRouter } from "./routes/api.js";
import { voiceRouter } from "./routes/voice.js";
import type { Store } from "./store.js";
import type { TelephonyProvider } from "./telephony/index.js";

export function createApp(cfg: Config, store: Store, provider: TelephonyProvider) {
  const app = express();
  app.set("trust proxy", true); // behind ngrok / a hosting proxy
  app.disable("x-powered-by");

  app.get("/health", (_req, res) => { res.json({ ok: true, provider: provider.name }); });

  // Provider webhooks (form-encoded for Twilio; adapters parse their own formats).
  app.use("/webhooks", express.urlencoded({ extended: false }), express.json({ limit: "1mb" }), requireProviderSignature(cfg, provider));
  app.use("/webhooks/voice", voiceRouter(cfg, store, provider));

  app.use("/api", express.json({ limit: "100kb" }), apiRouter(cfg, store, provider));

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[server] unhandled error", err);
    res.status(500).json({ error: "internal_error" });
  });
  return app;
}
