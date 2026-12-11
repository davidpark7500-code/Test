import { readFileSync } from "node:fs";
import "dotenv/config";

/**
 * All provider credentials live here, on the server, and only here.
 * The iPad app never sees them: it gets short-lived client credentials from /api/token.
 */
export interface Config {
  /** Which cloud telephony provider to use. Only "twilio" is implemented so far. */
  provider: string;
  port: number;
  /** Public HTTPS base URL Twilio uses to reach this server (your ngrok URL in dev). No trailing slash. */
  publicBaseUrl: string;
  householdName: string;
  /** Household size limit (default 6). */
  maxMembers: number;
  /** IANA time zone for quiet hours, e.g. America/Chicago. Changeable in the app. */
  timezone: string;
  /** Initial shared household number, E.164. Once set or bought in the app, the app's value wins. */
  sharedNumber: string;

  /** Twilio settings, used when provider = "twilio". Other providers get their own block. */
  twilio: {
    accountSid: string;
    /** Auth token: only used to validate webhook signatures. */
    authToken: string;
    apiKeySid: string;
    apiKeySecret: string;
    /** TwiML App used for outgoing calls from the iPad (milestone 3). */
    twimlAppSid: string;
    /** Push credential (APNs VoIP certificate) so Twilio can wake the iPad. */
    pushCredentialSid: string;
  };

  /** Client identity every paired iPad registers as. All paired iPads ring together. */
  clientIdentity: string;
  /** How long the iPad rings before the caller goes to voicemail. */
  ringTimeoutSeconds: number;
  voicemailMaxSeconds: number;
  voicemailTranscribe: boolean;
  accessTokenTtlSeconds: number;
  validateWebhookSignatures: boolean;

  databaseUrl: string;
  databaseAuthToken?: string;
  /** Apple Push Notification service, for lock-screen alerts about texts, voicemail and missed calls. Optional. */
  apns: { keyId: string; teamId: string; bundleId: string; key: string };
  /** Contact string sent to api.weather.gov in the User-Agent, as the NWS asks. Optional. */
  nwsContact: string;
}

/** The .p8 key, from a file path (preferred) or inline with literal "\\n" line breaks. */
function readKey(path: string, inline: string): string {
  if (path) {
    try { return readFileSync(path, "utf8"); } catch { console.warn(`⚠️  APNS_KEY_PATH ${path} can't be read`); return ""; }
  }
  return inline.replace(/\\n/g, "\n");
}

function str(name: string, fallback?: string): string {
  const v = process.env[name]?.trim();
  if (v) return v;
  if (fallback !== undefined) return fallback;
  return "";
}

function int(name: string, fallback: number): number {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) throw new Error(`${name} must be an integer, got "${v}"`);
  return n;
}

function bool(name: string, fallback: boolean): boolean {
  const v = process.env[name]?.trim().toLowerCase();
  if (!v) return fallback;
  return v === "1" || v === "true" || v === "yes";
}

export function loadConfig(overrides: Partial<Config> = {}): Config {
  const cfg: Config = {
    provider: str("TELEPHONY_PROVIDER", "twilio").toLowerCase(),
    port: int("PORT", 3000),
    publicBaseUrl: str("PUBLIC_BASE_URL").replace(/\/+$/, ""),
    householdName: str("HOUSEHOLD_NAME", "our"),
    maxMembers: int("MAX_MEMBERS", 6),
    timezone: str("HOUSEHOLD_TIMEZONE", "America/New_York"),
    sharedNumber: str("SHARED_PHONE_NUMBER", str("TWILIO_PHONE_NUMBER")),
    twilio: {
      accountSid: str("TWILIO_ACCOUNT_SID"),
      authToken: str("TWILIO_AUTH_TOKEN"),
      apiKeySid: str("TWILIO_API_KEY_SID"),
      apiKeySecret: str("TWILIO_API_KEY_SECRET"),
      twimlAppSid: str("TWILIO_TWIML_APP_SID"),
      pushCredentialSid: str("TWILIO_PUSH_CREDENTIAL_SID"),
    },
    clientIdentity: str("TWILIO_CLIENT_IDENTITY", "away-household"),
    ringTimeoutSeconds: int("RING_TIMEOUT_SECONDS", 20),
    voicemailMaxSeconds: int("VOICEMAIL_MAX_SECONDS", 120),
    voicemailTranscribe: bool("VOICEMAIL_TRANSCRIBE", true),
    accessTokenTtlSeconds: int("ACCESS_TOKEN_TTL_SECONDS", 12 * 60 * 60),
    validateWebhookSignatures: bool("VALIDATE_WEBHOOK_SIGNATURES", bool("TWILIO_VALIDATE_SIGNATURES", true)),
    databaseUrl: str("DATABASE_URL", "file:./data/away.db"),
    databaseAuthToken: str("DATABASE_AUTH_TOKEN") || undefined,
    apns: {
      keyId: str("APNS_KEY_ID"),
      teamId: str("APNS_TEAM_ID"),
      bundleId: str("APNS_BUNDLE_ID"),
      key: readKey(str("APNS_KEY_PATH"), str("APNS_KEY")),
    },
    nwsContact: str("NWS_CONTACT"),
    ...overrides,
  };
  return cfg;
}

/** Provider-independent problems. Provider-specific checks live in each TelephonyProvider. */
export function configProblems(cfg: Config): string[] {
  const problems: string[] = [];
  if (cfg.sharedNumber && !/^\+1\d{10}$/.test(cfg.sharedNumber)) problems.push("SHARED_PHONE_NUMBER must be a US number in E.164 form, e.g. +15551234567 (or leave it empty and buy one in the app).");
  if (!/^https:\/\//.test(cfg.publicBaseUrl)) problems.push("PUBLIC_BASE_URL must be your public https URL (e.g. your ngrok URL).");
  return problems;
}
