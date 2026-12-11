import type { Request } from "express";
import twilio from "twilio";
import type { Config } from "../config.js";
import { toE164 } from "../phone.js";
import type {
  ClientCredentials, DialOutcome, DialResult, InboundCall, RecordingReady, RingOptions,
  TelephonyProvider, TranscriptionReady, VoicemailOptions, WebhookResponse,
} from "./types.js";

const { VoiceResponse } = twilio.twiml;
const { AccessToken } = twilio.jwt;
const { VoiceGrant } = AccessToken;

const xml = (t: InstanceType<typeof VoiceResponse>): WebhookResponse => ({ contentType: "text/xml", body: t.toString() });
const num = (v: string | undefined) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * Twilio implementation. TwiML is also accepted by SignalWire's cXML, so a SignalWire provider
 * could reuse most of this file (its mobile SDK and token format differ).
 */
export class TwilioProvider implements TelephonyProvider {
  readonly name = "twilio" as const;

  constructor(private readonly cfg: Config) {}

  configProblems(): string[] {
    const p: string[] = [];
    const t = this.cfg.twilio;
    if (!/^AC[0-9a-f]{32}$/i.test(t.accountSid)) p.push("TWILIO_ACCOUNT_SID is missing or malformed (starts with AC).");
    if (!t.authToken) p.push("TWILIO_AUTH_TOKEN is missing (needed to verify webhooks really come from Twilio).");
    if (!/^SK[0-9a-f]{32}$/i.test(t.apiKeySid)) p.push("TWILIO_API_KEY_SID is missing or malformed (starts with SK).");
    if (!t.apiKeySecret) p.push("TWILIO_API_KEY_SECRET is missing.");
    if (!/^CR[0-9a-f]{32}$/i.test(t.pushCredentialSid)) p.push("TWILIO_PUSH_CREDENTIAL_SID is missing or malformed (starts with CR). The iPad cannot ring without it.");
    if (t.twimlAppSid && !/^AP[0-9a-f]{32}$/i.test(t.twimlAppSid)) p.push("TWILIO_TWIML_APP_SID is malformed (starts with AP).");
    return p;
  }

  verifyWebhook(req: Request, publicUrl: string): boolean {
    const signature = req.get("x-twilio-signature") ?? "";
    return signature !== "" &&
      twilio.validateRequest(this.cfg.twilio.authToken, signature, publicUrl, (req.body ?? {}) as Record<string, string>);
  }

  issueClientCredentials(): ClientCredentials {
    const grant = new VoiceGrant({
      incomingAllow: true,
      pushCredentialSid: this.cfg.twilio.pushCredentialSid || undefined,
      outgoingApplicationSid: this.cfg.twilio.twimlAppSid || undefined,
    });
    const token = new AccessToken(this.cfg.twilio.accountSid, this.cfg.twilio.apiKeySid, this.cfg.twilio.apiKeySecret, {
      identity: this.cfg.clientIdentity,
      ttl: this.cfg.accessTokenTtlSeconds,
    });
    token.addGrant(grant);
    return { provider: "twilio", token: token.toJwt(), identity: this.cfg.clientIdentity, expiresInSeconds: this.cfg.accessTokenTtlSeconds };
  }

  parseInboundCall(b: Record<string, string>): InboundCall {
    return { callId: b.CallSid, from: toE164(b.From) ?? b.From ?? null, to: toE164(b.To), forwardedFrom: toE164(b.ForwardedFrom) };
  }

  parseDialResult(b: Record<string, string>): DialResult {
    const map: Record<string, DialOutcome> = {
      completed: "answered", answered: "answered", busy: "declined", "no-answer": "no-answer", canceled: "caller-hung-up", failed: "failed",
    };
    return { callId: b.CallSid, outcome: map[b.DialCallStatus] ?? "failed", durationSeconds: num(b.DialCallDuration) };
  }

  parseRecording(b: Record<string, string>): RecordingReady | null {
    if (b.RecordingStatus !== "completed" || !b.RecordingSid || !b.CallSid) return null;
    return { recordingId: b.RecordingSid, callId: b.CallSid, url: b.RecordingUrl, durationSeconds: num(b.RecordingDuration) };
  }

  parseTranscription(b: Record<string, string>): TranscriptionReady | null {
    if (!b.RecordingSid) return null;
    return { recordingId: b.RecordingSid, text: b.TranscriptionText ?? null, status: b.TranscriptionStatus ?? "unknown" };
  }

  ringDevices(o: RingOptions): WebhookResponse {
    const twiml = new VoiceResponse();
    const dial = twiml.dial({
      timeout: o.timeoutSeconds,
      answerOnBridge: true, // caller hears ringback until the iPad actually answers
      action: o.afterDialUrl,
      method: "POST",
      callerId: o.callerNumber?.startsWith("+") ? o.callerNumber : undefined,
    });
    const client = dial.client();
    client.identity(this.cfg.clientIdentity);
    for (const [name, value] of Object.entries(o.parameters)) client.parameter({ name, value });
    return xml(twiml);
  }

  voicemail(o: VoicemailOptions): WebhookResponse {
    const twiml = new VoiceResponse();
    twiml.say({ voice: "Polly.Joanna" }, o.greeting);
    twiml.record({
      maxLength: o.maxSeconds,
      playBeep: true,
      timeout: 5,
      action: o.afterRecordUrl,
      method: "POST",
      recordingStatusCallback: o.recordingStatusUrl,
      recordingStatusCallbackMethod: "POST",
      ...(o.transcribe ? { transcribe: true, transcribeCallback: o.transcriptionUrl } : {}),
    });
    twiml.say({ voice: "Polly.Joanna" }, "No message was recorded. Goodbye.");
    return xml(twiml);
  }

  hangup(): WebhookResponse {
    const twiml = new VoiceResponse();
    twiml.hangup();
    return xml(twiml);
  }

  empty(): WebhookResponse {
    return xml(new VoiceResponse());
  }

  fetchRecording(recordingUrl: string) {
    const auth = Buffer.from(`${this.cfg.twilio.apiKeySid}:${this.cfg.twilio.apiKeySecret}`).toString("base64");
    return fetch(`${recordingUrl}.mp3`, { headers: { Authorization: `Basic ${auth}` } });
  }
}
