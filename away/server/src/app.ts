import express from "express";
import type { Config } from "./config.js";
import { requireProviderSignature } from "./auth.js";
import { EventBus } from "./events.js";
import { Glance } from "./glance.js";
import { apiRouter } from "./routes/api.js";
import { messagingRouter } from "./routes/messaging.js";
import { voiceRouter } from "./routes/voice.js";
import type { Store } from "./store.js";
import type { TelephonyProvider } from "./telephony/index.js";

export function createApp(cfg: Config, store: Store, provider: TelephonyProvider, events = new EventBus(), glance = new Glance(cfg)) {
  const app = express();
  app.set("trust proxy", true); // behind ngrok / a hosting proxy
  app.disable("x-powered-by");

  app.get("/health", (_req, res) => { res.json({ ok: true, provider: provider.name }); });

  // Outgoing MMS pictures: the provider fetches them from here. Unguessable token, images only.
  app.get("/public/media/:token", async (req, res, next) => {
    try {
      const m = await store.getMediaByToken(String(req.params.token));
      if (!m) return res.sendStatus(404);
      res.type(m.contentType).setHeader("Cache-Control", "private, max-age=3600");
      res.send(m.data);
    } catch (e) { next(e); }
  });

  // Provider webhooks (form-encoded for Twilio; adapters parse their own formats).
  app.use("/webhooks", express.urlencoded({ extended: false }), express.json({ limit: "1mb" }), requireProviderSignature(cfg, provider));
  app.use("/webhooks/voice", voiceRouter(cfg, store, provider, events));
  app.use("/webhooks/messaging", messagingRouter(store, provider, events));

  app.use("/api", apiRouter(cfg, store, provider, events, glance));

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[server] unhandled error", err);
    res.status(500).json({ error: "internal_error" });
  });
  return app;
}
