import { createPrivateKey, sign } from "node:crypto";
import { connect } from "node:http2";
import type { Config } from "./config.js";
import { isQuietNow } from "./dnd.js";
import type { EventBus } from "./events.js";
import type { Store } from "./store.js";

/**
 * Lock-screen alerts. While Away is open on the iPad, live updates come over /api/events and
 * nothing here is needed. When the iPad is locked or Away is in the background, iOS suspends the
 * app, so texts, voicemail and missed calls only show up if the server sends an Apple push
 * notification. (Incoming calls are different: they arrive as VoIP pushes from the telephony
 * provider and ring through CallKit even when locked.)
 *
 * Needs an APNs auth key (.p8) from the Apple Developer account: APNS_KEY_ID, APNS_TEAM_ID,
 * APNS_BUNDLE_ID and APNS_KEY_PATH. Without them, this does nothing.
 */
export interface Alert {
  title: string;
  body: string;
  /** Quiet hours: deliver silently (no sound, no screen wake). */
  passive: boolean;
  threadId: string;
  badge: number;
}

export type ApnsSender = (target: { token: string; env: "development" | "production" }, alert: Alert) => Promise<{ status: number; reason?: string }>;

export function apnsConfigured(cfg: Config): boolean {
  return Boolean(cfg.apns.keyId && cfg.apns.teamId && cfg.apns.bundleId && cfg.apns.key);
}

export function startNotifier(
  cfg: Config, store: Store, events: EventBus,
  send: ApnsSender | null = apnsConfigured(cfg) ? apnsSender(cfg) : null,
  /** A missed call usually turns into a voicemail; wait until the caller could have finished recording. */
  missedCallDelayMs = (cfg.voicemailMaxSeconds + 30) * 1000,
) {
  if (!send) return () => {};
  const notifiedCalls = new Set<string>();
  const pendingCalls = new Set<string>();
  const notifiedVoicemails = new Set<string>();

  const deliver = async (make: (previews: boolean) => Promise<Omit<Alert, "passive" | "badge"> | null>) => {
    const targets = await store.apnsTargets();
    if (!targets.length) return;
    const settings = await store.getSettings();
    const content = await make(settings.notifyPreviews);
    if (!content) return;
    const s = await store.summary();
    const alert: Alert = { ...content, passive: isQuietNow(settings.dnd, settings.timezone), badge: s.missedCalls + s.unreadTexts + s.newVoicemails };
    for (const t of targets) {
      try {
        const r = await send(t, alert);
        if (r.status === 410 || r.reason === "BadDeviceToken" || r.reason === "Unregistered") {
          await store.clearApnsToken(t.token);
          console.warn(`[apns] dropped token for device ${t.deviceId} (${r.reason ?? r.status})`);
        } else if (r.status !== 200) {
          console.warn(`[apns] ${r.status} ${r.reason ?? ""} for device ${t.deviceId}`);
        }
      } catch (e) {
        console.warn("[apns] send failed:", (e as Error).message);
      }
    }
  };

  return events.subscribe((e) => {
    if (e.type === "message.received") {
      void deliver(async (previews) => {
        const m = await store.getMessage(e.messageId);
        if (!m) return null;
        const body = !previews ? "Open Away to read it." : m.body ? truncate(m.body, 120) : m.media.length ? "Photo" : "";
        return { title: previews ? `Text from ${fmt(m.otherNumber)}` : "New text to the house number", body, threadId: "texts" };
      });
    } else if (e.type === "voicemail.new") {
      // Sent again when the transcription arrives; alert once.
      if (notifiedVoicemails.has(e.voicemailId)) return;
      notifiedVoicemails.add(e.voicemailId);
      if (notifiedVoicemails.size > 500) notifiedVoicemails.clear();
      void deliver(async (previews) => {
        const vm = (await store.listVoicemails(20)).find((v) => v.id === e.voicemailId);
        if (!vm) return null;
        const who = vm.memberName ? ` for ${vm.memberName}` : "";
        return { title: `New voicemail${who}`, body: previews && vm.from ? `From ${fmt(vm.from)}` : "Open Away to listen.", threadId: "voicemail" };
      });
    } else if (e.type === "call.updated") {
      if (notifiedCalls.has(e.callId) || pendingCalls.has(e.callId)) return;
      void (async () => {
        const first = (await store.listCalls(20)).find((c) => c.sid === e.callId);
        if (!first || first.direction !== "inbound" || first.status !== "missed") return;
        pendingCalls.add(e.callId);
        setTimeout(() => { pendingCalls.delete(e.callId); void deliverMissed(); }, missedCallDelayMs).unref?.();
      })();
      const deliverMissed = () => deliver(async (previews) => {
        if (notifiedCalls.has(e.callId)) return null;
        const call = (await store.listCalls(20)).find((c) => c.sid === e.callId);
        // Only plain missed calls; a voicemail sends its own alert.
        if (!call || call.direction !== "inbound" || call.status !== "missed") return null;
        notifiedCalls.add(e.callId);
        if (notifiedCalls.size > 500) notifiedCalls.clear();
        const who = call.memberName ? ` for ${call.memberName}` : "";
        return { title: `Missed call${who}`, body: previews && call.from ? `From ${fmt(call.from)}` : "Open Away for details.", threadId: "calls" };
      });
    }
  });
}

/** HTTP/2 sender with a cached ES256 provider token (Apple allows reuse for up to an hour). */
export function apnsSender(cfg: Config): ApnsSender {
  const key = createPrivateKey(cfg.apns.key);
  let jwt = { token: "", at: 0 };
  const providerToken = () => {
    const nowSec = Math.floor(Date.now() / 1000);
    if (jwt.token && nowSec - jwt.at < 45 * 60) return jwt.token;
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const unsigned = `${b64({ alg: "ES256", kid: cfg.apns.keyId })}.${b64({ iss: cfg.apns.teamId, iat: nowSec })}`;
    const sig = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
    jwt = { token: `${unsigned}.${sig}`, at: nowSec };
    return jwt.token;
  };

  return (target, alert) => new Promise((resolve, reject) => {
    const host = target.env === "production" ? "https://api.push.apple.com" : "https://api.sandbox.push.apple.com";
    const client = connect(host);
    client.on("error", reject);
    const payload = JSON.stringify({
      aps: {
        alert: { title: alert.title, body: alert.body },
        badge: alert.badge,
        "thread-id": alert.threadId,
        ...(alert.passive ? { "interruption-level": "passive" } : { sound: "default" }),
      },
    });
    const req = client.request({
      ":method": "POST",
      ":path": `/3/device/${target.token}`,
      authorization: `bearer ${providerToken()}`,
      "apns-topic": cfg.apns.bundleId,
      "apns-push-type": "alert",
      "apns-priority": alert.passive ? "5" : "10",
      "content-type": "application/json",
    });
    let status = 0;
    let body = "";
    req.on("response", (h) => { status = Number(h[":status"]); });
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      client.close();
      let reason: string | undefined;
      try { reason = body ? JSON.parse(body).reason : undefined; } catch { /* empty body on success */ }
      resolve({ status, reason });
    });
    req.on("error", (e) => { client.close(); reject(e); });
    req.end(payload);
  });
}

const fmt = (e164: string) => {
  const d = e164.replace(/\D/g, "");
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  return ten.length === 10 ? `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}` : e164;
};
const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
