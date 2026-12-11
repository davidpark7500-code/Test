import express from "express";
import type { Config } from "./config.js";
import { requireTwilioSignature } from "./auth.js";
import { apiRouter } from "./routes/api.js";
import { voiceRouter } from "./routes/voice.js";
import type { Store } from "./store.js";

export function createApp(cfg: Config, store: Store) {
  const app = express();
  app.set("trust proxy", true); // behind ngrok / a hosting proxy
  app.disable("x-powered-by");

  app.get("/health", (_req, res) => { res.json({ ok: true }); });

  // Twilio posts application/x-www-form-urlencoded.
  app.use("/twilio", express.urlencoded({ extended: false }), requireTwilioSignature(cfg));
  app.use("/twilio/voice", voiceRouter(cfg, store));

  app.use("/api", express.json({ limit: "100kb" }), apiRouter(cfg, store));

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[server] unhandled error", err);
    res.status(500).json({ error: "internal_error" });
  });
  return app;
}
