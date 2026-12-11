import "dotenv/config";

/**
 * All Twilio credentials live here, on the server, and only here.
 * The iPad app never sees them: it gets short-lived access tokens from /api/token.
 */
export interface Config {
  port: number;
  /** Public HTTPS base URL Twilio uses to reach this server (your ngrok URL in dev). No trailing slash. */
  publicBaseUrl: string;
  householdName: string;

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
    /** The shared household number, E.164, e.g. +15551234567. */
    phoneNumber: string;
  };

  /** Twilio Client identity every paired iPad registers as. All paired iPads ring together. */
  clientIdentity: string;
  /** How long the iPad rings before the caller goes to voicemail. */
  ringTimeoutSeconds: number;
  voicemailMaxSeconds: number;
  voicemailTranscribe: boolean;
  accessTokenTtlSeconds: number;
  validateTwilioSignatures: boolean;

  databaseUrl: string;
  databaseAuthToken?: string;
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
    port: int("PORT", 3000),
    publicBaseUrl: str("PUBLIC_BASE_URL").replace(/\/+$/, ""),
    householdName: str("HOUSEHOLD_NAME", "our"),
    twilio: {
      accountSid: str("TWILIO_ACCOUNT_SID"),
      authToken: str("TWILIO_AUTH_TOKEN"),
      apiKeySid: str("TWILIO_API_KEY_SID"),
      apiKeySecret: str("TWILIO_API_KEY_SECRET"),
      twimlAppSid: str("TWILIO_TWIML_APP_SID"),
      pushCredentialSid: str("TWILIO_PUSH_CREDENTIAL_SID"),
      phoneNumber: str("TWILIO_PHONE_NUMBER"),
    },
    clientIdentity: str("TWILIO_CLIENT_IDENTITY", "away-household"),
    ringTimeoutSeconds: int("RING_TIMEOUT_SECONDS", 20),
    voicemailMaxSeconds: int("VOICEMAIL_MAX_SECONDS", 120),
    voicemailTranscribe: bool("VOICEMAIL_TRANSCRIBE", true),
    accessTokenTtlSeconds: int("ACCESS_TOKEN_TTL_SECONDS", 12 * 60 * 60),
    validateTwilioSignatures: bool("TWILIO_VALIDATE_SIGNATURES", true),
    databaseUrl: str("DATABASE_URL", "file:./data/away.db"),
    databaseAuthToken: str("DATABASE_AUTH_TOKEN") || undefined,
    ...overrides,
  };
  return cfg;
}

/** Returns human-readable problems; empty when the config can serve real traffic. */
export function configProblems(cfg: Config): string[] {
  const problems: string[] = [];
  const t = cfg.twilio;
  if (!/^AC[0-9a-f]{32}$/i.test(t.accountSid)) problems.push("TWILIO_ACCOUNT_SID is missing or malformed (starts with AC).");
  if (!t.authToken) problems.push("TWILIO_AUTH_TOKEN is missing (needed to verify webhooks really come from Twilio).");
  if (!/^SK[0-9a-f]{32}$/i.test(t.apiKeySid)) problems.push("TWILIO_API_KEY_SID is missing or malformed (starts with SK).");
  if (!t.apiKeySecret) problems.push("TWILIO_API_KEY_SECRET is missing.");
  if (!/^CR[0-9a-f]{32}$/i.test(t.pushCredentialSid)) problems.push("TWILIO_PUSH_CREDENTIAL_SID is missing or malformed (starts with CR). The iPad cannot ring without it.");
  if (!/^\+1\d{10}$/.test(t.phoneNumber)) problems.push("TWILIO_PHONE_NUMBER must be a US number in E.164 form, e.g. +15551234567.");
  if (!/^https:\/\//.test(cfg.publicBaseUrl)) problems.push("PUBLIC_BASE_URL must be your public https URL (e.g. your ngrok URL).");
  if (t.twimlAppSid && !/^AP[0-9a-f]{32}$/i.test(t.twimlAppSid)) problems.push("TWILIO_TWIML_APP_SID is malformed (starts with AP).");
  return problems;
}
