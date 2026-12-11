/**
 * Points the shared number's voice webhook, and every member's dedicated number if they have one,
 * at this server (PUBLIC_BASE_URL). Re-run whenever your ngrok URL changes or you add a member.
 *   npm run twilio:configure
 * SMS webhook configuration arrives with the SMS inbox (milestone 4).
 */
import twilio from "twilio";
import { loadConfig } from "../config.js";
import { openDatabase } from "../db.js";
import { Store } from "../store.js";

const cfg = loadConfig();
if (!cfg.publicBaseUrl.startsWith("https://")) {
  console.error("Set PUBLIC_BASE_URL to your https ngrok/hosting URL first.");
  process.exit(1);
}
const client = twilio(cfg.twilio.apiKeySid, cfg.twilio.apiKeySecret, { accountSid: cfg.twilio.accountSid });
const voiceUrl = `${cfg.publicBaseUrl}/webhooks/voice/inbound`;
const store = new Store(await openDatabase(cfg.databaseUrl, cfg.databaseAuthToken));
const targets: { number: string; label: string }[] = [{ number: cfg.sharedNumber, label: "house number" }];
for (const m of await store.listMembers()) {
  if (m.dedicatedNumber) targets.push({ number: m.dedicatedNumber, label: `${m.name}'s dedicated number` });
}

let failed = false;
for (const t of targets) {
  const [num] = await client.incomingPhoneNumbers.list({ phoneNumber: t.number, limit: 1 });
  if (!num) {
    console.error(`❌ ${t.number} (${t.label}) is not on this Twilio account.`);
    failed = true;
    continue;
  }
  await client.incomingPhoneNumbers(num.sid).update({ voiceUrl, voiceMethod: "POST" });
  console.log(`✅ ${num.phoneNumber} (${t.label}) → POST ${voiceUrl}`);
}

if (cfg.twilio.twimlAppSid) {
  const outbound = `${cfg.publicBaseUrl}/webhooks/voice/outbound`;
  await client.applications(cfg.twilio.twimlAppSid).update({ voiceUrl: outbound, voiceMethod: "POST" });
  console.log(`TwiML App ${cfg.twilio.twimlAppSid} voice URL → POST ${outbound} (used in milestone 3)`);
}

process.exit(failed ? 1 : 0);
