import { Router } from "express";
import twilio from "twilio";
import { attributeCall } from "../attribution.js";
import type { Config } from "../config.js";
import { toE164 } from "../phone.js";
import type { Store } from "../store.js";

const { VoiceResponse } = twilio.twiml;

/**
 * Twilio voice webhooks. Configure on the shared number:
 *   A call comes in  → POST {PUBLIC_BASE_URL}/twilio/voice/inbound
 */
export function voiceRouter(cfg: Config, store: Store): Router {
  const r = Router();
  const url = (path: string) => `${cfg.publicBaseUrl}/twilio/voice${path}`;

  // 1. A call reaches the shared number (directly, or forwarded from a member's cell).
  r.post("/inbound", async (req, res) => {
    const p = req.body as Record<string, string>;
    const members = await store.listMembers();
    const { attribution, member, forwardedFrom } = attributeCall(p, members);
    const from = toE164(p.From) ?? p.From ?? null;

    await store.recordCallStart({
      sid: p.CallSid, direction: "inbound", from, to: toE164(p.To), forwardedFrom,
      memberId: member?.id ?? null, attribution,
    });
    console.log(`[voice] inbound ${p.CallSid} from=${from} forwardedFrom=${forwardedFrom ?? "-"} → ${member?.name ?? attribution}`);

    // Per-member toggle: this member's forwarded calls don't ring the iPad, go straight to voicemail.
    if (member && !member.ringsIpad) {
      return sendTwiml(res, voicemailTwiml(cfg, member.name));
    }

    const twiml = new VoiceResponse();
    const dial = twiml.dial({
      timeout: cfg.ringTimeoutSeconds,
      // Caller keeps hearing ringback until the iPad actually answers.
      answerOnBridge: true,
      action: url("/dial-complete"),
      method: "POST",
      // Show the original caller's number on the iPad, not the house number.
      callerId: from && from.startsWith("+") ? from : undefined,
    });
    const client = dial.client();
    client.identity(cfg.clientIdentity);
    // Custom parameters arrive on the iPad in TVOCallInvite.customParameters.
    client.parameter({ name: "attribution", value: attribution });
    if (member) {
      client.parameter({ name: "memberId", value: member.id });
      client.parameter({ name: "memberName", value: member.name });
    }
    if (forwardedFrom) client.parameter({ name: "forwardedFrom", value: forwardedFrom });
    if (from) client.parameter({ name: "callerNumber", value: from });
    sendTwiml(res, twiml);
  });

  // 2. The <Dial> to the iPad finished: answered and hung up, or nobody picked up.
  r.post("/dial-complete", async (req, res) => {
    const p = req.body as Record<string, string>;
    const dialStatus = p.DialCallStatus; // completed | answered | busy | no-answer | failed | canceled
    if (dialStatus === "completed" || dialStatus === "answered") {
      await store.updateCallStatus(p.CallSid, "completed", numOrNull(p.DialCallDuration));
      const twiml = new VoiceResponse();
      twiml.hangup();
      return sendTwiml(res, twiml);
    }
    if (dialStatus === "canceled") {
      // The caller hung up while the iPad was ringing.
      await store.updateCallStatus(p.CallSid, "missed");
      return sendTwiml(res, new VoiceResponse());
    }
    // busy = declined on the iPad; no-answer / failed = not picked up or no iPad registered.
    await store.updateCallStatus(p.CallSid, dialStatus === "busy" ? "declined" : "missed");
    const call = await store.getCall(p.CallSid);
    const member = call?.member_id ? await store.getMember(String(call.member_id)) : null;
    sendTwiml(res, voicemailTwiml(cfg, member?.name ?? null));
  });

  // 3. <Record> finished (caller hung up or hit max length).
  r.post("/voicemail-complete", (_req, res) => {
    const twiml = new VoiceResponse();
    twiml.hangup();
    sendTwiml(res, twiml);
  });

  // 4. Recording file is ready.
  r.post("/recording-status", async (req, res) => {
    const p = req.body as Record<string, string>;
    if (p.RecordingStatus === "completed" && p.RecordingSid && p.CallSid) {
      await store.saveVoicemail({
        id: p.RecordingSid,
        callSid: p.CallSid,
        recordingUrl: p.RecordingUrl,
        durationSeconds: numOrNull(p.RecordingDuration),
      });
      console.log(`[voice] voicemail ${p.RecordingSid} saved for call ${p.CallSid}`);
    }
    res.sendStatus(204);
  });

  // 5. Transcription is ready (or failed).
  r.post("/transcription", async (req, res) => {
    const p = req.body as Record<string, string>;
    if (p.RecordingSid) {
      await store.saveTranscription(p.RecordingSid, p.TranscriptionText ?? null, p.TranscriptionStatus ?? "unknown");
    }
    res.sendStatus(204);
  });

  return r;
}

/**
 * Voicemail only starts after the ring timeout, and only after a spoken notice that the
 * message will be recorded. Nothing else about a call is ever recorded.
 */
export function voicemailTwiml(cfg: Config, memberName: string | null) {
  const twiml = new VoiceResponse();
  const who = memberName ? `${memberName} isn't available right now.` : `You've reached the ${cfg.householdName} household. Nobody is available right now.`;
  twiml.say({ voice: "Polly.Joanna" }, `${who} Please leave a message after the tone. Your message will be recorded and can be heard by anyone in the household.`);
  twiml.record({
    maxLength: cfg.voicemailMaxSeconds,
    playBeep: true,
    timeout: 5,
    action: `${cfg.publicBaseUrl}/twilio/voice/voicemail-complete`,
    method: "POST",
    recordingStatusCallback: `${cfg.publicBaseUrl}/twilio/voice/recording-status`,
    recordingStatusCallbackMethod: "POST",
    ...(cfg.voicemailTranscribe
      ? { transcribe: true, transcribeCallback: `${cfg.publicBaseUrl}/twilio/voice/transcription` }
      : {}),
  });
  twiml.say({ voice: "Polly.Joanna" }, "No message was recorded. Goodbye.");
  return twiml;
}

function sendTwiml(res: import("express").Response, twiml: InstanceType<typeof VoiceResponse>) {
  res.type("text/xml").send(twiml.toString());
}

function numOrNull(v: string | undefined): number | null {
  if (v == null || v === "") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

