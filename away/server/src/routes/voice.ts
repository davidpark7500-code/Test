import { Router, type Response } from "express";
import { attributeCall } from "../attribution.js";
import type { Config } from "../config.js";
import type { Store } from "../store.js";
import type { TelephonyProvider } from "../telephony/index.js";
import type { WebhookResponse } from "../telephony/types.js";

/**
 * Provider-neutral voice webhooks. Point the shared number's incoming-call webhook at:
 *   POST {PUBLIC_BASE_URL}/webhooks/voice/inbound
 * The provider adapter translates its own webhook format and call-control language.
 */
export function voiceRouter(cfg: Config, store: Store, provider: TelephonyProvider): Router {
  const r = Router();
  const url = (path: string) => `${cfg.publicBaseUrl}/webhooks/voice${path}`;
  const send = (res: Response, w: WebhookResponse) => res.type(w.contentType).send(w.body);

  // 1. A call reaches the shared number (directly, or forwarded from a member's cell).
  r.post("/inbound", async (req, res) => {
    const call = provider.parseInboundCall(req.body);
    const members = await store.listMembers();
    const { attribution, member, forwardedFrom } = attributeCall(call, members);

    await store.recordCallStart({
      sid: call.callId, direction: "inbound", from: call.from, to: call.to, forwardedFrom,
      memberId: member?.id ?? null, attribution,
    });
    console.log(`[voice] inbound ${call.callId} from=${call.from} forwardedFrom=${forwardedFrom ?? "-"} → ${member?.name ?? attribution}`);

    // Per-member toggle: this member's forwarded calls don't ring the iPad, go straight to voicemail.
    if (member && !member.ringsIpad) return send(res, voicemail(member.name));

    const parameters: Record<string, string> = { attribution };
    if (member) { parameters.memberId = member.id; parameters.memberName = member.name; }
    if (forwardedFrom) parameters.forwardedFrom = forwardedFrom;
    if (call.from) parameters.callerNumber = call.from;

    send(res, provider.ringDevices({
      callerNumber: call.from,
      timeoutSeconds: cfg.ringTimeoutSeconds,
      afterDialUrl: url("/dial-complete"),
      parameters,
    }));
  });

  // 2. Ringing the iPad finished: answered and hung up, declined, or nobody picked up.
  r.post("/dial-complete", async (req, res) => {
    const result = provider.parseDialResult(req.body);
    switch (result.outcome) {
      case "answered":
        await store.updateCallStatus(result.callId, "completed", result.durationSeconds);
        return send(res, provider.hangup());
      case "caller-hung-up":
        await store.updateCallStatus(result.callId, "missed");
        return send(res, provider.empty());
      default: {
        await store.updateCallStatus(result.callId, result.outcome === "declined" ? "declined" : "missed");
        const row = await store.getCall(result.callId);
        const member = row?.member_id ? await store.getMember(String(row.member_id)) : null;
        return send(res, voicemail(member?.name ?? null));
      }
    }
  });

  // 3. Recording finished (caller hung up or hit max length).
  r.post("/voicemail-complete", (_req, res) => { send(res, provider.hangup()); });

  // 4. Recording file is ready.
  r.post("/recording-status", async (req, res) => {
    const rec = provider.parseRecording(req.body);
    if (rec) {
      await store.saveVoicemail({ id: rec.recordingId, callSid: rec.callId, recordingUrl: rec.url, durationSeconds: rec.durationSeconds });
      console.log(`[voice] voicemail ${rec.recordingId} saved for call ${rec.callId}`);
    }
    res.sendStatus(204);
  });

  // 5. Transcription is ready (or failed).
  r.post("/transcription", async (req, res) => {
    const t = provider.parseTranscription(req.body);
    if (t) await store.saveTranscription(t.recordingId, t.text, t.status);
    res.sendStatus(204);
  });

  /**
   * Voicemail only starts after the ring timeout, and only after a spoken notice that the
   * message will be recorded. Nothing else about a call is ever recorded.
   */
  function voicemail(memberName: string | null) {
    const who = memberName
      ? `${memberName} isn't available right now.`
      : `You've reached the ${cfg.householdName} household. Nobody is available right now.`;
    return provider.voicemail({
      greeting: `${who} Please leave a message after the tone. Your message will be recorded and can be heard by anyone in the household.`,
      maxSeconds: cfg.voicemailMaxSeconds,
      transcribe: cfg.voicemailTranscribe,
      afterRecordUrl: url("/voicemail-complete"),
      recordingStatusUrl: url("/recording-status"),
      transcriptionUrl: url("/transcription"),
    });
  }

  return r;
}
