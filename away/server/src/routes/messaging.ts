import { Router } from "express";
import type { EventBus } from "../events.js";
import type { Store } from "../store.js";
import type { TelephonyProvider } from "../telephony/index.js";

/**
 * Provider-neutral messaging webhooks. Point the house number's incoming-message webhook at:
 *   POST {PUBLIC_BASE_URL}/webhooks/messaging/inbound
 * Only texts sent to the house number arrive here. Texts to members' own cell numbers
 * stay on their phones; no app can receive those.
 */
export function messagingRouter(store: Store, provider: TelephonyProvider, events: EventBus): Router {
  const r = Router();

  r.post("/inbound", async (req, res) => {
    const m = provider.parseInboundMessage(req.body);
    if (m.providerId && m.from) {
      const saved = await store.saveInboundMessage({ providerId: m.providerId, from: m.from, to: m.to, body: m.body, media: m.media });
      console.log(`[messaging] inbound ${m.providerId} from ${m.from} (${m.media.length} attachments)`);
      events.emit({ type: "message.received", messageId: saved.id, from: m.from });
    }
    const w = provider.emptyMessagingResponse();
    res.type(w.contentType).send(w.body);
  });

  r.post("/status", async (req, res) => {
    const s = provider.parseMessageStatus(req.body);
    if (s.providerId) {
      const id = await store.updateMessageStatus(s.providerId, s.status, s.error);
      if (id) events.emit({ type: "message.updated", messageId: id });
    }
    res.sendStatus(204);
  });

  return r;
}
