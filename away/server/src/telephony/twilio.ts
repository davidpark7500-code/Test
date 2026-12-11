import type { Request } from "express";
import twilio from "twilio";
import type { Config } from "../config.js";
import { toE164 } from "../phone.js";
import type {
  AvailableNumber, CallStatusEvent, ClientCredentials, DialOutcome, DialOutOptions, DialResult, InboundCall,
  InboundMessage, MessageStatusEvent, NumberWebhooks, OutboundCall, PlaceCallOptions, RecordingReady, RingOptions,
  SendMessageOptions, TelephonyProvider, TranscriptionReady, VoicemailOptions, WebhookResponse,
} from "./types.js";

const { VoiceResponse, MessagingResponse } = twilio.twiml;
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

  private restClient: ReturnType<typeof twilio> | null = null;

  constructor(private readonly cfg: Config) {}

  /** REST client, created on first use so tests and token-only setups never need it. */
  protected rest() {
    this.restClient ??= twilio(this.cfg.twilio.apiKeySid, this.cfg.twilio.apiKeySecret, { accountSid: this.cfg.twilio.accountSid });
    return this.restClient;
  }

  private basicAuth() {
    return `Basic ${Buffer.from(`${this.cfg.twilio.apiKeySid}:${this.cfg.twilio.apiKeySecret}`).toString("base64")}`;
  }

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
    return fetch(`${recordingUrl}.mp3`, { headers: { Authorization: this.basicAuth() } });
  }

  // ---- outgoing calls ----

  parseOutboundCall(b: Record<string, string>): OutboundCall {
    return { callId: b.CallSid, to: b.To ?? null };
  }

  dialOut(o: DialOutOptions): WebhookResponse {
    const twiml = new VoiceResponse();
    const dial = twiml.dial({ callerId: o.callerId, timeout: o.timeoutSeconds, action: o.afterDialUrl, method: "POST", answerOnBridge: true });
    dial.number(o.to);
    return xml(twiml);
  }

  sayAndHangUp(text: string): WebhookResponse {
    const twiml = new VoiceResponse();
    twiml.say({ voice: "Polly.Joanna" }, text);
    twiml.hangup();
    return xml(twiml);
  }

  // ---- server-placed calls ----

  async placeCall(o: PlaceCallOptions) {
    const call = await this.rest().calls.create({
      from: o.from, to: o.to, url: o.answerUrl, method: "POST",
      statusCallback: o.statusUrl, statusCallbackMethod: "POST",
      statusCallbackEvent: ["completed"], timeout: o.timeoutSeconds,
    });
    return { callId: call.sid };
  }

  parseCallStatus(b: Record<string, string>): CallStatusEvent {
    return { callId: b.CallSid, status: b.CallStatus ?? "unknown", durationSeconds: num(b.CallDuration) };
  }

  // ---- texting ----

  parseInboundMessage(b: Record<string, string>): InboundMessage {
    const count = Math.min(Number(b.NumMedia ?? 0) || 0, 10);
    const media = Array.from({ length: count }, (_, i) => ({ url: b[`MediaUrl${i}`], contentType: b[`MediaContentType${i}`] ?? "application/octet-stream" }))
      .filter((m) => m.url);
    return { providerId: b.MessageSid ?? b.SmsSid, from: toE164(b.From) ?? b.From ?? null, to: toE164(b.To), body: b.Body ?? "", media };
  }

  parseMessageStatus(b: Record<string, string>): MessageStatusEvent {
    const error = b.ErrorCode ? `Error ${b.ErrorCode}${b.ErrorMessage ? `: ${b.ErrorMessage}` : ""}` : null;
    return { providerId: b.MessageSid ?? b.SmsSid, status: b.MessageStatus ?? b.SmsStatus ?? "unknown", error };
  }

  async sendMessage(o: SendMessageOptions) {
    const msg = await this.rest().messages.create({
      from: o.from, to: o.to,
      ...(o.body ? { body: o.body } : {}),
      ...(o.mediaUrls.length ? { mediaUrl: o.mediaUrls } : {}),
      statusCallback: o.statusUrl,
    });
    return { providerId: msg.sid, status: msg.status };
  }

  fetchMedia(url: string) {
    return fetch(url, { headers: { Authorization: this.basicAuth() }, redirect: "follow" });
  }

  emptyMessagingResponse(): WebhookResponse {
    return { contentType: "text/xml", body: new MessagingResponse().toString() };
  }

  // ---- numbers ----

  async searchNumbers(o: { areaCode?: string; contains?: string; limit?: number }): Promise<AvailableNumber[]> {
    const list = await this.rest().availablePhoneNumbers("US").local.list({
      ...(o.areaCode ? { areaCode: Number(o.areaCode) } : {}),
      ...(o.contains ? { contains: o.contains } : {}),
      voiceEnabled: true, smsEnabled: true, mmsEnabled: true,
      limit: Math.min(o.limit ?? 20, 30),
    });
    return list.map((x) => ({ number: x.phoneNumber, locality: x.locality ?? null, region: x.region ?? null }));
  }

  async purchaseNumber(number: string, hooks: NumberWebhooks) {
    const n = await this.rest().incomingPhoneNumbers.create({
      phoneNumber: number, friendlyName: "Away house number",
      voiceUrl: hooks.voiceUrl, voiceMethod: "POST", smsUrl: hooks.messagingUrl, smsMethod: "POST",
    });
    return { number: n.phoneNumber };
  }

  async configureNumber(number: string, hooks: NumberWebhooks) {
    const [n] = await this.rest().incomingPhoneNumbers.list({ phoneNumber: number, limit: 1 });
    if (!n) throw new Error(`${number} is not on this Twilio account`);
    await this.rest().incomingPhoneNumbers(n.sid).update({ voiceUrl: hooks.voiceUrl, voiceMethod: "POST", smsUrl: hooks.messagingUrl, smsMethod: "POST" });
    return { number: n.phoneNumber };
  }
}
