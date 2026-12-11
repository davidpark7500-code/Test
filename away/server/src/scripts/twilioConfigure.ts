/**
 * Points the shared number's voice webhook at this server (PUBLIC_BASE_URL).
 * Re-run whenever your ngrok URL changes.  npm run twilio:configure
 * SMS webhook configuration arrives with the SMS inbox (milestone 4).
 */
import twilio from "twilio";
import { loadConfig } from "../config.js";

const cfg = loadConfig();
if (!cfg.publicBaseUrl.startsWith("https://")) {
  console.error("Set PUBLIC_BASE_URL to your https ngrok/hosting URL first.");
  process.exit(1);
}
const client = twilio(cfg.twilio.apiKeySid, cfg.twilio.apiKeySecret, { accountSid: cfg.twilio.accountSid });
const [num] = await client.incomingPhoneNumbers.list({ phoneNumber: cfg.twilio.phoneNumber, limit: 1 });
if (!num) {
  console.error(`${cfg.twilio.phoneNumber} is not on this Twilio account.`);
  process.exit(1);
}
const voiceUrl = `${cfg.publicBaseUrl}/twilio/voice/inbound`;
await client.incomingPhoneNumbers(num.sid).update({ voiceUrl, voiceMethod: "POST" });
console.log(`Voice webhook for ${num.phoneNumber} → POST ${voiceUrl}`);

if (cfg.twilio.twimlAppSid) {
  const outbound = `${cfg.publicBaseUrl}/twilio/voice/outbound`;
  await client.applications(cfg.twilio.twimlAppSid).update({ voiceUrl: outbound, voiceMethod: "POST" });
  console.log(`TwiML App ${cfg.twilio.twimlAppSid} voice URL → POST ${outbound} (used in milestone 3)`);
}
