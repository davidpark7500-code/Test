import { Router, type NextFunction, type Request, type Response } from "express";
import { rateLimit, requireDevice } from "../auth.js";
import type { Config } from "../config.js";
import { forwardingGuide, parseCarrier } from "../carriers.js";
import { ValidationError, type Store } from "../store.js";
import type { TelephonyProvider } from "../telephony/index.js";

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res, next).catch(next);

/** JSON API used by the iPad app. Everything except /pair requires a paired device token. */
export function apiRouter(cfg: Config, store: Store, provider: TelephonyProvider): Router {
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

  // Short-lived credentials for the provider's voice SDK on the iPad.
  r.post("/token", (_req, res) => { res.json(provider.issueClientCredentials()); });

  r.get("/household", wrap(async (_req, res) => {
    res.json({
      householdName: cfg.householdName,
      provider: provider.name,
      sharedNumber: cfg.sharedNumber || null,
      ringTimeoutSeconds: cfg.ringTimeoutSeconds,
      maxMembers: store.maxMembers,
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
  // Exact codes this member dials on their own phone to forward unanswered calls to the house.
  r.get("/members/:id/forwarding", wrap(async (req, res) => {
    const m = await store.getMember(String(req.params.id));
    if (!m) return res.status(404).json({ error: "not_found" });
    const carrier = parseCarrier(String(req.query.carrier ?? "")) ?? parseCarrier(m.carrier);
    if (!carrier) return res.status(400).json({ error: "Set this member's carrier (AT&T, Verizon or T-Mobile) first" });
    // A member with a dedicated number forwards to that number, which identifies them reliably.
    const target = m.dedicatedNumber ?? cfg.sharedNumber;
    res.json(forwardingGuide(carrier, target, {
      ringDelaySeconds: req.query.ringDelay ? Number(req.query.ringDelay) : undefined,
      iPadRingSeconds: cfg.ringTimeoutSeconds,
    }));
  }));

  r.delete("/members/:id", wrap(async (req, res) => {
    res.sendStatus((await store.removeMember(String(req.params.id))) ? 204 : 404);
  }));

  r.get("/calls", wrap(async (req, res) => {
    res.json({ calls: await store.listCalls(Number(req.query.limit ?? 50)) });
  }));

  r.get("/voicemails", wrap(async (req, res) => {
    const vms = await store.listVoicemails(Number(req.query.limit ?? 50));
    // Never hand provider media URLs to the app: it plays through our authenticated proxy below.
    res.json({ voicemails: vms.map(({ recordingUrl: _omit, ...v }) => ({ ...v, audioPath: `/api/voicemails/${v.id}/audio` })) });
  }));

  r.post("/voicemails/:id/listened", wrap(async (req, res) => {
    await store.markVoicemailListened(String(req.params.id));
    res.sendStatus(204);
  }));

  // Streams the recording from the provider using server-side credentials.
  r.get("/voicemails/:id/audio", wrap(async (req, res) => {
    const vm = await store.getVoicemail(String(req.params.id));
    if (!vm) return res.status(404).json({ error: "not_found" });
    const upstream = await provider.fetchRecording(vm.recordingUrl);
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
