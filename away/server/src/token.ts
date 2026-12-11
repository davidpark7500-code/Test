import twilio from "twilio";
import type { Config } from "./config.js";

const { AccessToken } = twilio.jwt;
const { VoiceGrant } = AccessToken;

/**
 * Mints a short-lived Twilio Access Token for the iPad.
 * Signed with the API key secret, which never leaves the server.
 */
export function createVoiceAccessToken(cfg: Config): { token: string; identity: string; expiresInSeconds: number } {
  const grant = new VoiceGrant({
    incomingAllow: true,
    pushCredentialSid: cfg.twilio.pushCredentialSid || undefined,
    outgoingApplicationSid: cfg.twilio.twimlAppSid || undefined,
  });
  const token = new AccessToken(cfg.twilio.accountSid, cfg.twilio.apiKeySid, cfg.twilio.apiKeySecret, {
    identity: cfg.clientIdentity,
    ttl: cfg.accessTokenTtlSeconds,
  });
  token.addGrant(grant);
  return { token: token.toJwt(), identity: cfg.clientIdentity, expiresInSeconds: cfg.accessTokenTtlSeconds };
}
