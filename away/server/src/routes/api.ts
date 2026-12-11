import express, { Router, type NextFunction, type Request, type Response } from "express";
import { rateLimit, requireDevice } from "../auth.js";
import { forwardingGuide, parseCarrier } from "../carriers.js";
import type { Config } from "../config.js";
import { checkDestination } from "../dialing.js";
import { isQuietNow } from "../dnd.js";
import type { EventBus } from "../events.js";
import { Glance, NEWS_SOURCES } from "../glance.js";
import { apnsConfigured } from "../notifier.js";
import { toE164 } from "../phone.js";
import { ValidationError, type Message, type Store } from "../store.js";
import type { TelephonyProvider } from "../telephony/index.js";

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
const wrap = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res, next).catch(next);

const MAX_ATTACHMENTS = 3;
const MAX_MMS_BYTES = 4_500_000; // providers cap MMS around 5 MB in total
const MAX_PHOTO_BYTES = 512_000;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/heic"]);

/** What the iPad gets for a message: attachments as our own authenticated URLs, never provider URLs. */
function publicMessage(m: Message) {
  const { media, providerId: _p, houseNumber: _h, ...rest } = m;
  return { ...rest, attachments: media.map((x, i) => ({ contentType: x.contentType, path: `/api/messages/${m.id}/media/${i}` })) };
}

function decodeBase64(data: unknown, label: string, max: number): Buffer {
  if (typeof data !== "string" || !data) throw new ValidationError(`${label} is missing`);
  const buf = Buffer.from(data, "base64");
  if (!buf.length) throw new ValidationError(`${label} is not valid base64`);
  if (buf.length > max) throw new ValidationError(`${label} is too large (max ${Math.round(max / 1000)} KB)`);
  return buf;
}

/** JSON API used by the iPad app. Everything except /pair requires a paired device token. */
export function apiRouter(cfg: Config, store: Store, provider: TelephonyProvider, events: EventBus, glance = new Glance(cfg)): Router {
  const r = Router();
  const hooks = () => ({
    voiceUrl: `${cfg.publicBaseUrl}/webhooks/voice/inbound`,
    messagingUrl: `${cfg.publicBaseUrl}/webhooks/messaging/inbound`,
  });
  const requireHttps = (res: Response) => {
    if (cfg.publicBaseUrl.startsWith("https://")) return true;
    res.status(409).json({ error: "PUBLIC_BASE_URL must be set to your https URL before using phone numbers" });
    return false;
  };

  r.use(express.json({ limit: "8mb" }));

  // ---------- pairing ----------

  r.post("/pair", rateLimit(10, 15 * 60_000), wrap(async (req, res) => {
    const { code, deviceName } = (req.body ?? {}) as { code?: string; deviceName?: string };
    if (!code || !/^\d{6}$/.test(String(code).trim())) return res.status(400).json({ error: "code must be 6 digits" });
    const result = await store.redeemPairingCode(String(code), String(deviceName ?? "iPad"));
    if (!result) return res.status(401).json({ error: "invalid_or_expired_code" });
    res.status(201).json(result);
  }));

  r.use(wrap(async (req, res, next) => requireDevice(store)(req, res, next)));

  r.get("/me", (req, res) => { res.json({ device: req.device }); });
  // Apple push token for lock-screen alerts (texts, voicemail, missed calls). null turns them off for this iPad.
  r.post("/devices/apns", wrap(async (req, res) => {
    const token = req.body?.token;
    if (token !== null && !(typeof token === "string" && /^[0-9a-f]{64,200}$/i.test(token))) throw new ValidationError("token must be a hex APNs device token or null");
    const env = req.body?.environment === "production" ? "production" : "development";
    await store.setDeviceApns(req.device!.id, token, env);
    res.json({ ok: true, lockScreenAlerts: apnsConfigured(cfg) });
  }));

  // Weather and headlines for Home Mode. Each part fails on its own.
  r.get("/glance", wrap(async (_req, res) => {
    const s = await store.getSettings();
    const [weather, news] = await Promise.all([
      s.glance.weather && s.location
        ? glance.weather(s.location).then((w) => ({ ok: true as const, data: w }), (e) => ({ ok: false as const, error: (e as Error).message }))
        : null,
      s.glance.news ? glance.news(s.glance) : null,
    ]);
    res.json({
      weather: weather?.ok ? weather.data : null,
      weatherError: weather && !weather.ok ? weather.error : s.glance.weather && !s.location ? "Set the household location in Settings to show weather." : null,
      news,
    });
  }));

  r.get("/devices", wrap(async (_req, res) => { res.json({ devices: await store.listDevices() }); }));
  r.delete("/devices/:id", wrap(async (req, res) => { res.sendStatus((await store.revokeDevice(String(req.params.id))) ? 204 : 404); }));

  // Short-lived credentials for the provider's voice SDK on the iPad.
  r.post("/token", (_req, res) => { res.json(provider.issueClientCredentials()); });

  // ---------- live updates (Server-Sent Events) ----------

  r.get("/events", (req, res) => {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.write(": connected\n\n");
    const unsubscribe = events.subscribe((e) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`));
    const heartbeat = setInterval(() => res.write(": ping\n\n"), 25_000);
    req.on("close", () => { clearInterval(heartbeat); unsubscribe(); });
  });

  // ---------- household ----------

  const household = async () => {
    const settings = await store.getSettings();
    return {
      householdName: settings.householdName,
      provider: provider.name,
      sharedNumber: settings.sharedNumber,
      timezone: settings.timezone,
      dnd: settings.dnd,
      quietNow: isQuietNow(settings.dnd, settings.timezone),
      onboardingComplete: settings.onboardingComplete,
      location: settings.location,
      glance: settings.glance,
      newsSources: Object.entries(NEWS_SOURCES).map(([id, s]) => ({ id, name: s.name })),
      notifyPreviews: settings.notifyPreviews,
      lockScreenAlerts: apnsConfigured(cfg),
      ringTimeoutSeconds: cfg.ringTimeoutSeconds,
      maxMembers: store.maxMembers,
      members: await store.listMembers(),
    };
  };

  r.get("/household", wrap(async (_req, res) => { res.json(await household()); }));

  r.patch("/household", wrap(async (req, res) => {
    const { householdName, timezone, dnd, onboardingComplete, location, glance: glanceSettings, notifyPreviews } = req.body ?? {};
    await store.updateSettings({ householdName, timezone, dnd, onboardingComplete, location, glance: glanceSettings, notifyPreviews });
    events.emit({ type: "household.updated" });
    res.json(await household());
  }));

  r.get("/summary", wrap(async (_req, res) => {
    const settings = await store.getSettings();
    res.json({ ...(await store.summary()), quietNow: isQuietNow(settings.dnd, settings.timezone) });
  }));

  // ---------- the house number ----------

  r.get("/numbers/available", wrap(async (req, res) => {
    const areaCode = String(req.query.areaCode ?? "").trim();
    if (areaCode && !/^[2-9]\d{2}$/.test(areaCode)) return res.status(400).json({ error: "areaCode must be 3 digits" });
    const contains = String(req.query.contains ?? "").replace(/[^\d]/g, "").slice(0, 7);
    res.json({ numbers: await provider.searchNumbers({ areaCode: areaCode || undefined, contains: contains || undefined }) });
  }));

  // Buying a number costs money every month, so the app must send confirmCost: true after showing the price.
  r.post("/numbers/purchase", wrap(async (req, res) => {
    if (!requireHttps(res)) return;
    const { number, confirmCost, replaceExisting } = req.body ?? {};
    const e164 = toE164(number);
    if (!e164) return res.status(400).json({ error: "number is not valid" });
    if (confirmCost !== true) return res.status(400).json({ error: "confirmCost must be true: buying a number has a monthly cost" });
    const current = (await store.getSettings()).sharedNumber;
    if (current && replaceExisting !== true) {
      return res.status(409).json({ error: `The household already has ${current}. Send replaceExisting: true to buy another.` });
    }
    const bought = await provider.purchaseNumber(e164, hooks());
    await store.updateSettings({ sharedNumber: bought.number });
    console.log(`[numbers] purchased ${bought.number} as the house number`);
    events.emit({ type: "household.updated" });
    res.status(201).json(await household());
  }));

  // Use a number already on the provider account (e.g. bought in the provider's console).
  r.post("/numbers/use-existing", wrap(async (req, res) => {
    if (!requireHttps(res)) return;
    const e164 = toE164(req.body?.number);
    if (!e164) return res.status(400).json({ error: "number is not valid" });
    const configured = await provider.configureNumber(e164, hooks());
    await store.updateSettings({ sharedNumber: configured.number });
    events.emit({ type: "household.updated" });
    res.json(await household());
  }));

  // ---------- members ----------

  r.get("/members", wrap(async (_req, res) => { res.json({ members: await store.listMembers() }); }));
  r.post("/members", wrap(async (req, res) => {
    const m = await store.addMember(req.body ?? {});
    events.emit({ type: "household.updated" });
    res.status(201).json(m);
  }));
  r.patch("/members/:id", wrap(async (req, res) => {
    const { name, cellNumber, dedicatedNumber, carrier, ringsIpad, isHome } = req.body ?? {};
    const m = await store.updateMember(String(req.params.id), { name, cellNumber, dedicatedNumber, carrier, ringsIpad, isHome });
    if (!m) return res.status(404).json({ error: "not_found" });
    events.emit({ type: "household.updated" });
    res.json(m);
  }));
  r.delete("/members/:id", wrap(async (req, res) => {
    const ok = await store.removeMember(String(req.params.id));
    if (ok) events.emit({ type: "household.updated" });
    res.sendStatus(ok ? 204 : 404);
  }));

  r.put("/members/:id/photo", wrap(async (req, res) => {
    const { contentType, dataBase64 } = req.body ?? {};
    if (!IMAGE_TYPES.has(contentType)) return res.status(400).json({ error: "contentType must be an image type" });
    const ok = await store.setMemberPhoto(String(req.params.id), decodeBase64(dataBase64, "photo", MAX_PHOTO_BYTES), contentType);
    if (ok) events.emit({ type: "household.updated" });
    res.sendStatus(ok ? 204 : 404);
  }));
  r.get("/members/:id/photo", wrap(async (req, res) => {
    const p = await store.getMemberPhoto(String(req.params.id));
    if (!p) return res.sendStatus(404);
    res.type(p.contentType).setHeader("Cache-Control", "private, max-age=60");
    res.send(p.data);
  }));
  r.delete("/members/:id/photo", wrap(async (req, res) => {
    const ok = await store.setMemberPhoto(String(req.params.id), null, null);
    if (ok) events.emit({ type: "household.updated" });
    res.sendStatus(ok ? 204 : 404);
  }));

  // Exact codes this member dials on their own phone to forward unanswered calls to the house.
  r.get("/members/:id/forwarding", wrap(async (req, res) => {
    const m = await store.getMember(String(req.params.id));
    if (!m) return res.status(404).json({ error: "not_found" });
    const carrier = parseCarrier(String(req.query.carrier ?? "")) ?? parseCarrier(m.carrier);
    if (!carrier) return res.status(400).json({ error: "Set this member's carrier (AT&T, Verizon or T-Mobile) first" });
    // A member with a dedicated number forwards to that number, which identifies them reliably.
    const target = m.dedicatedNumber ?? (await store.getSettings()).sharedNumber;
    if (!target) return res.status(409).json({ error: "Set up the house number first" });
    res.json(forwardingGuide(carrier, target, {
      ringDelaySeconds: req.query.ringDelay ? Number(req.query.ringDelay) : undefined,
      iPadRingSeconds: cfg.ringTimeoutSeconds,
    }));
  }));

  // Calls the member's cell from the house number. They let it ring; if their carrier forwards it
  // back to the house number, the test passes and tells us whether attribution works.
  r.post("/members/:id/forwarding-test", rateLimit(6, 10 * 60_000), wrap(async (req, res) => {
    if (!requireHttps(res)) return;
    const m = await store.getMember(String(req.params.id));
    if (!m) return res.status(404).json({ error: "not_found" });
    const house = (await store.getSettings()).sharedNumber;
    if (!house) return res.status(409).json({ error: "Set up the house number first" });
    const test = await store.createForwardingTest(m.id);
    try {
      const { callId } = await provider.placeCall({
        from: house, to: m.cellNumber, timeoutSeconds: 55,
        answerUrl: `${cfg.publicBaseUrl}/webhooks/voice/test-answered`,
        statusUrl: `${cfg.publicBaseUrl}/webhooks/voice/test-status`,
      });
      await store.setForwardingTestCall(test.id, callId);
    } catch (e) {
      await store.finishForwardingTest(test.id, "failed", null, `Couldn't place the test call: ${(e as Error).message}`);
    }
    res.status(201).json(await store.getForwardingTest(test.id));
  }));

  r.get("/forwarding-tests/:id", wrap(async (req, res) => {
    const t = await store.getForwardingTest(String(req.params.id));
    if (!t) return res.status(404).json({ error: "not_found" });
    res.json(t);
  }));

  // Sends a text from the house number to the member's cell; their reply should show up in the inbox.
  r.post("/members/:id/test-text", rateLimit(6, 10 * 60_000), wrap(async (req, res) => {
    const m = await store.getMember(String(req.params.id));
    if (!m) return res.status(404).json({ error: "not_found" });
    const msg = await sendText(m.cellNumber, `Away test for ${m.name}: reply to this text to check that texts to the house number reach the kitchen iPad.`, []);
    res.status(201).json(publicMessage(msg));
  }));

  // ---------- calls & voicemail ----------

  r.get("/calls", wrap(async (req, res) => { res.json({ calls: await store.listCalls(Number(req.query.limit ?? 50)) }); }));
  r.post("/calls/seen", wrap(async (_req, res) => {
    await store.markCallsSeen();
    events.emit({ type: "household.updated" });
    res.sendStatus(204);
  }));

  // Lets the app check a number before starting an outgoing call, to show a clear message.
  r.get("/dial-check", (req, res) => {
    const c = checkDestination(String(req.query.number ?? ""));
    res.json(c.ok ? { ok: true, number: c.number } : c);
  });

  r.get("/voicemails", wrap(async (req, res) => {
    const vms = await store.listVoicemails(Number(req.query.limit ?? 50));
    // Never hand provider media URLs to the app: it plays through our authenticated proxy below.
    res.json({ voicemails: vms.map(({ recordingUrl: _omit, ...v }) => ({ ...v, audioPath: `/api/voicemails/${v.id}/audio` })) });
  }));
  r.post("/voicemails/:id/listened", wrap(async (req, res) => {
    await store.markVoicemailListened(String(req.params.id));
    events.emit({ type: "household.updated" });
    res.sendStatus(204);
  }));
  r.delete("/voicemails/:id", wrap(async (req, res) => {
    res.sendStatus((await store.deleteVoicemail(String(req.params.id))) ? 204 : 404);
  }));
  r.get("/voicemails/:id/audio", wrap(async (req, res) => {
    const vm = await store.getVoicemail(String(req.params.id));
    if (!vm) return res.status(404).json({ error: "not_found" });
    const upstream = await provider.fetchRecording(vm.recordingUrl);
    if (!upstream.ok) return res.status(502).json({ error: "recording_unavailable" });
    res.type("audio/mpeg").send(Buffer.from(await upstream.arrayBuffer()));
  }));

  // ---------- texts (milestone 4) ----------

  async function sendText(to: string, body: string, attachments: { contentType: string; data: Buffer }[]) {
    const house = (await store.getSettings()).sharedNumber;
    if (!house) throw new ValidationError("Set up the house number first");
    const dest = checkDestination(to);
    if (!dest.ok) throw new ValidationError(dest.reason === "emergency" ? "Texts can't be sent to 911 from this iPad." : dest.message.replace("Calls", "Texts"));
    const media = [];
    for (const a of attachments) {
      const { token } = await store.saveMedia(a.data, a.contentType);
      media.push({ contentType: a.contentType, url: `${cfg.publicBaseUrl}/public/media/${token}` });
    }
    const msg = await store.createOutboundMessage({ to: dest.number, from: house, body, media });
    try {
      const sent = await provider.sendMessage({
        from: house, to: dest.number, body, mediaUrls: media.map((x) => x.url),
        statusUrl: `${cfg.publicBaseUrl}/webhooks/messaging/status`,
      });
      await store.setMessageSent(msg.id, sent.providerId, sent.status);
    } catch (e) {
      await store.setMessageFailed(msg.id, (e as Error).message);
    }
    events.emit({ type: "message.updated", messageId: msg.id });
    return (await store.getMessage(msg.id))!;
  }

  r.get("/threads", wrap(async (_req, res) => {
    const threads = await store.listThreads();
    res.json({ threads: threads.map((t) => ({ ...t, lastMessage: { ...t.lastMessage, providerId: undefined, houseNumber: undefined } })) });
  }));

  r.get("/threads/:number", wrap(async (req, res) => {
    const num = toE164(String(req.params.number));
    if (!num) return res.status(400).json({ error: "invalid number" });
    res.json({ otherNumber: num, messages: (await store.threadMessages(num)).map(publicMessage) });
  }));

  r.post("/threads/:number/messages", rateLimit(60, 10 * 60_000), wrap(async (req, res) => {
    const { body, attachments } = (req.body ?? {}) as { body?: string; attachments?: { contentType: string; dataBase64: string }[] };
    const text = String(body ?? "").slice(0, 1600);
    const files = (attachments ?? []).slice(0, MAX_ATTACHMENTS + 1);
    if (files.length > MAX_ATTACHMENTS) throw new ValidationError(`At most ${MAX_ATTACHMENTS} attachments`);
    const decoded = files.map((f, i) => {
      if (!IMAGE_TYPES.has(f.contentType)) throw new ValidationError("Only images can be attached");
      return { contentType: f.contentType, data: decodeBase64(f.dataBase64, `attachment ${i + 1}`, MAX_MMS_BYTES) };
    });
    if (decoded.reduce((sum, f) => sum + f.data.length, 0) > MAX_MMS_BYTES) throw new ValidationError("Attachments are too large in total (max 4.5 MB)");
    if (!text.trim() && !decoded.length) throw new ValidationError("Message is empty");
    if (decoded.length && !cfg.publicBaseUrl.startsWith("https://")) throw new ValidationError("PUBLIC_BASE_URL must be https to send pictures");
    const msg = await sendText(String(req.params.number), text, decoded);
    res.status(201).json(publicMessage(msg));
  }));

  r.post("/threads/:number/read", wrap(async (req, res) => {
    const num = toE164(String(req.params.number));
    if (!num) return res.status(400).json({ error: "invalid number" });
    await store.markThreadRead(num);
    events.emit({ type: "household.updated" });
    res.sendStatus(204);
  }));

  r.get("/messages/:id/media/:index", wrap(async (req, res) => {
    const msg = await store.getMessage(String(req.params.id));
    const item = msg?.media[Number(req.params.index)];
    if (!msg || !item) return res.sendStatus(404);
    if (msg.direction === "outbound") {
      const token = item.url.split("/public/media/")[1] ?? "";
      const local = await store.getMediaByToken(token);
      if (!local) return res.sendStatus(404);
      return res.type(local.contentType).send(local.data);
    }
    const upstream = await provider.fetchMedia(item.url);
    if (!upstream.ok) return res.status(502).json({ error: "media_unavailable" });
    res.type(upstream.headers.get("content-type") ?? item.contentType).send(Buffer.from(await upstream.arrayBuffer()));
  }));

  // ---------- favorites (bypass quiet hours) ----------

  r.get("/favorites", wrap(async (_req, res) => { res.json({ favorites: await store.listFavorites() }); }));
  r.put("/favorites", wrap(async (req, res) => {
    const favorites = await store.replaceFavorites(req.body?.favorites ?? []);
    events.emit({ type: "household.updated" });
    res.json({ favorites });
  }));

  r.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof ValidationError) return res.status(400).json({ error: err.message });
    next(err);
  });

  return r;
}
