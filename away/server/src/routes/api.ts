import { Router, type NextFunction, type Request, type Response } from "express";
import { rateLimit, requireDevice } from "../auth.js";
import type { Config } from "../config.js";
import { ValidationError, type Store } from "../store.js";
import { createVoiceAccessToken } from "../token.js";

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res, next).catch(next);

/** JSON API used by the iPad app. Everything except /pair requires a paired device token. */
export function apiRouter(cfg: Config, store: Store): Router {
  const r = Router();

  // Pair a new iPad with a one-time code printed by `npm run pair`.
  r.post("/pair", rateLimit(10, 15 * 60_000), wrap(async (req, res) => {
    const { code, deviceName } = (req.body ?? {}) as { code?: string; deviceName?: string };
    if (!code || !/^\d{6}$/.test(String(code).trim())) return res.status(400).json({ error: "code must be 6 digits" });
    const result = await store.redeemPairingCode(String(code), String(deviceName ?? "iPad"));
    if (!result) return res.status(401).json({ error: "invalid_or_expired_code" });
    res.status(201).json(result);
  }));

  r.use(wrap(async (req, res, next) => requireDevice(store)(req, res, next)));

  r.get("/me", (req, res) => { res.json({ device: req.device }); });

  // Twilio Access Token for the Voice SDK (incoming calls now, outgoing in milestone 3).
  r.post("/token", (_req, res) => { res.json(createVoiceAccessToken(cfg)); });

  r.get("/household", wrap(async (_req, res) => {
    res.json({
      householdName: cfg.householdName,
      sharedNumber: cfg.twilio.phoneNumber || null,
      ringTimeoutSeconds: cfg.ringTimeoutSeconds,
      members: await store.listMembers(),
    });
  }));

  r.get("/members", wrap(async (_req, res) => { res.json({ members: await store.listMembers() }); }));
  r.post("/members", wrap(async (req, res) => { res.status(201).json(await store.addMember(req.body ?? {})); }));
  r.patch("/members/:id", wrap(async (req, res) => {
    const m = await store.updateMember(String(req.params.id), req.body ?? {});
    if (!m) return res.status(404).json({ error: "not_found" });
    res.json(m);
  }));
  r.delete("/members/:id", wrap(async (req, res) => {
    res.sendStatus((await store.removeMember(String(req.params.id))) ? 204 : 404);
  }));

  r.get("/calls", wrap(async (req, res) => {
    res.json({ calls: await store.listCalls(Number(req.query.limit ?? 50)) });
  }));

  r.get("/voicemails", wrap(async (req, res) => {
    const vms = await store.listVoicemails(Number(req.query.limit ?? 50));
    // Never hand Twilio media URLs to the app: it plays through our authenticated proxy below.
    res.json({ voicemails: vms.map(({ recordingUrl: _omit, ...v }) => ({ ...v, audioPath: `/api/voicemails/${v.id}/audio` })) });
  }));

  r.post("/voicemails/:id/listened", wrap(async (req, res) => {
    await store.markVoicemailListened(String(req.params.id));
    res.sendStatus(204);
  }));

  // Streams the recording from Twilio using server-side credentials.
  r.get("/voicemails/:id/audio", wrap(async (req, res) => {
    const vm = await store.getVoicemail(String(req.params.id));
    if (!vm) return res.status(404).json({ error: "not_found" });
    const auth = Buffer.from(`${cfg.twilio.apiKeySid}:${cfg.twilio.apiKeySecret}`).toString("base64");
    const upstream = await fetch(`${vm.recordingUrl}.mp3`, { headers: { Authorization: `Basic ${auth}` } });
    if (!upstream.ok || !upstream.body) return res.status(502).json({ error: "recording_unavailable" });
    res.type("audio/mpeg");
    const len = upstream.headers.get("content-length");
    if (len) res.setHeader("Content-Length", len);
    const reader = upstream.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
    res.end();
  }));

  r.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
    next(err);
  });

  return r;
}
