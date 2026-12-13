/**
 * Points every Away number on your Twilio account at this server (PUBLIC_BASE_URL):
 * the house number and each member's dedicated number (voice + messaging webhooks),
 * and the TwiML App used for outgoing calls (created if TWILIO_TWIML_APP_SID is empty).
 * Re-run whenever your ngrok URL changes or you add a dedicated number.
 *   npm run twilio:configure
 */
import twilio from "twilio";
import { loadConfig } from "../config.js";
import { openStore } from "../context.js";
import { TwilioProvider } from "../telephony/twilio.js";

const cfg = loadConfig();
if (!cfg.publicBaseUrl.startsWith("https://")) {
  console.error("Set PUBLIC_BASE_URL to your https ngrok/hosting URL first.");
  process.exit(1);
}
const store = await openStore(cfg);
const settings = await store.getSettings();
const provider = new TwilioProvider(cfg);
const hooks = {
  voiceUrl: `${cfg.publicBaseUrl}/webhooks/voice/inbound`,
  messagingUrl: `${cfg.publicBaseUrl}/webhooks/messaging/inbound`,
};

const targets: { number: string; label: string }[] = [];
if (settings.sharedNumber) targets.push({ number: settings.sharedNumber, label: "house number" });
else console.log("ℹ️  No house number yet. Buy or choose one in the app's setup, or set SHARED_PHONE_NUMBER.");
for (const m of await store.listMembers()) {
  if (m.dedicatedNumber) targets.push({ number: m.dedicatedNumber, label: `${m.name}'s dedicated number` });
}

let failed = false;
for (const t of targets) {
  try {
    await provider.configureNumber(t.number, hooks);
    console.log(`✅ ${t.number} (${t.label}) → voice + messaging webhooks`);
  } catch (e) {
    failed = true;
    console.error(`❌ ${t.number} (${t.label}): ${(e as Error).message}`);
  }
}

const client = twilio(cfg.twilio.apiKeySid, cfg.twilio.apiKeySecret, { accountSid: cfg.twilio.accountSid });
const outbound = `${cfg.publicBaseUrl}/webhooks/voice/outbound`;
if (cfg.twilio.twimlAppSid) {
  await client.applications(cfg.twilio.twimlAppSid).update({ voiceUrl: outbound, voiceMethod: "POST" });
  console.log(`✅ TwiML App ${cfg.twilio.twimlAppSid} → POST ${outbound}`);
} else {
  const app = await client.applications.create({ friendlyName: "Away outgoing calls", voiceUrl: outbound, voiceMethod: "POST" });
  console.log(`✅ Created TwiML App ${app.sid} → POST ${outbound}`);
  console.log(`   Add this line to server/.env and restart the server:\n   TWILIO_TWIML_APP_SID=${app.sid}`);
}

process.exit(failed ? 1 : 0);
