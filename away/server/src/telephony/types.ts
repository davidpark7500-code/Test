import type { Request } from "express";

/**
 * Everything Away needs from a cloud telephony provider, in provider-neutral terms.
 * Routes, storage, attribution and the iPad UI only ever see these types.
 *
 * To add a provider (Telnyx, SignalWire, Plivo, Vonage...): implement this interface in
 * src/telephony/<name>.ts, add it to createTelephonyProvider() in ./index.ts, and add a
 * matching VoiceProvider on the iPad (ios/Away/Services/Voice/).
 */
export interface TelephonyProvider {
  readonly name: ProviderName;

  /** Config problems that would stop this provider from working (empty = ready). */
  configProblems(): string[];

  /** True if the webhook request genuinely came from the provider. `publicUrl` is the URL the provider called. */
  verifyWebhook(req: Request, publicUrl: string): boolean;

  /** Credentials the iPad's voice SDK needs to register for incoming calls. Short-lived. */
  issueClientCredentials(): ClientCredentials;

  // ---- parsing provider webhooks into neutral events ----
  parseInboundCall(body: Record<string, string>): InboundCall;
  parseDialResult(body: Record<string, string>): DialResult;
  parseRecording(body: Record<string, string>): RecordingReady | null;
  parseTranscription(body: Record<string, string>): TranscriptionReady | null;

  // ---- building call-control responses ----
  /** Ring every paired iPad. If nobody answers, the provider calls `afterDialUrl`. */
  ringDevices(opts: RingOptions): WebhookResponse;
  /** Spoken greeting + recording notice, then record a voicemail. */
  voicemail(opts: VoicemailOptions): WebhookResponse;
  hangup(): WebhookResponse;
  /** Response to a webhook that needs no call-control instructions. */
  empty(): WebhookResponse;

  /** Fetches voicemail audio using server-side credentials (the iPad never gets provider URLs). */
  fetchRecording(recordingUrl: string): Promise<globalThis.Response>;

  // ---- outgoing calls from the iPad (milestone 3) ----
  /** The iPad's SDK asked to place a call; parse who it wants to call. */
  parseOutboundCall(body: Record<string, string>): OutboundCall;
  /** Connect the iPad's call to `to`, showing the house number as caller ID. */
  dialOut(opts: DialOutOptions): WebhookResponse;
  /** Speak a message and hang up. */
  sayAndHangUp(text: string): WebhookResponse;

  // ---- server-placed calls (forwarding self-test, milestone 5) ----
  placeCall(opts: PlaceCallOptions): Promise<{ callId: string }>;
  parseCallStatus(body: Record<string, string>): CallStatusEvent;

  // ---- texting (milestone 4) ----
  parseInboundMessage(body: Record<string, string>): InboundMessage;
  parseMessageStatus(body: Record<string, string>): MessageStatusEvent;
  sendMessage(opts: SendMessageOptions): Promise<{ providerId: string; status: string }>;
  /** Fetches inbound MMS media using server-side credentials. */
  fetchMedia(url: string): Promise<globalThis.Response>;
  /** Response to an inbound-message webhook (no auto-reply). */
  emptyMessagingResponse(): WebhookResponse;

  // ---- numbers (milestone 5) ----
  searchNumbers(opts: { areaCode?: string; contains?: string; limit?: number }): Promise<AvailableNumber[]>;
  /** Buys a number and points its voice and messaging webhooks at this server. Costs money. */
  purchaseNumber(number: string, hooks: NumberWebhooks): Promise<{ number: string }>;
  /** Points an existing number on the account at this server. */
  configureNumber(number: string, hooks: NumberWebhooks): Promise<{ number: string }>;
}

export interface OutboundCall {
  callId: string;
  /** Number the iPad asked to call, as given (normalize before use). */
  to: string | null;
}

export interface DialOutOptions {
  to: string;
  callerId: string;
  afterDialUrl: string;
  timeoutSeconds: number;
}

export interface PlaceCallOptions {
  from: string;
  to: string;
  /** Webhook that controls the call once the far end answers. */
  answerUrl: string;
  statusUrl: string;
  timeoutSeconds: number;
}

export interface CallStatusEvent {
  callId: string;
  /** queued | ringing | in-progress | completed | busy | no-answer | failed | canceled */
  status: string;
  durationSeconds: number | null;
}

export interface InboundMessage {
  providerId: string;
  from: string | null;
  to: string | null;
  body: string;
  media: { url: string; contentType: string }[];
}

export interface MessageStatusEvent {
  providerId: string;
  /** queued | sent | delivered | undelivered | failed | received ... */
  status: string;
  error: string | null;
}

export interface SendMessageOptions {
  from: string;
  to: string;
  body: string;
  mediaUrls: string[];
  statusUrl: string;
}

export interface AvailableNumber {
  number: string;
  locality: string | null;
  region: string | null;
}

export interface NumberWebhooks {
  voiceUrl: string;
  messagingUrl: string;
}

export type ProviderName = "twilio";

export interface ClientCredentials {
  provider: ProviderName;
  /** Opaque token handed to the provider's mobile SDK. */
  token: string;
  /** The client identity every paired iPad registers as, so they all ring together. */
  identity: string;
  expiresInSeconds: number;
}

export interface InboundCall {
  callId: string;
  from: string | null;
  to: string | null;
  /** The cell number that forwarded the call, when the carrier passed it on. */
  forwardedFrom: string | null;
}

export type DialOutcome = "answered" | "no-answer" | "declined" | "caller-hung-up" | "failed";

export interface DialResult {
  callId: string;
  outcome: DialOutcome;
  durationSeconds: number | null;
}

export interface RecordingReady {
  recordingId: string;
  callId: string;
  url: string;
  durationSeconds: number | null;
}

export interface TranscriptionReady {
  recordingId: string;
  text: string | null;
  status: string;
}

export interface RingOptions {
  callerNumber: string | null;
  timeoutSeconds: number;
  afterDialUrl: string;
  /** Delivered to the iPad with the call invite (member name, attribution...). */
  parameters: Record<string, string>;
}

export interface VoicemailOptions {
  greeting: string;
  maxSeconds: number;
  transcribe: boolean;
  afterRecordUrl: string;
  recordingStatusUrl: string;
  transcriptionUrl: string;
}

export interface WebhookResponse {
  contentType: string;
  body: string;
}
