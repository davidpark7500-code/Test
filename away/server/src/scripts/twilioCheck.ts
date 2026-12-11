/**
 * Verifies your Twilio setup without placing any calls or spending money:
 * credentials work, the number exists and points at this server, the push credential exists.
 *   npm run twilio:check
 */
import twilio from "twilio";
import { configProblems, loadConfig } from "../config.js";
import { TwilioProvider } from "../telephony/twilio.js";
import { openStore } from "../context.js";

const cfg = loadConfig();
const house = (await (await openStore(cfg)).getSettings()).sharedNumber ?? "";
let failed = false;
const ok = (m: string) => console.log(`  ✅ ${m}`);
const bad = (m: string) => { failed = true; console.log(`  ❌ ${m}`); };

console.log("\nConfig");
const problems = [...configProblems(cfg), ...new TwilioProvider(cfg).configProblems()];
if (problems.length) problems.forEach(bad); else ok("All required environment variables present");

const client = twilio(cfg.twilio.apiKeySid, cfg.twilio.apiKeySecret, { accountSid: cfg.twilio.accountSid });

console.log("\nTwilio account");
try {
  const acct = await client.api.v2010.accounts(cfg.twilio.accountSid).fetch();
  ok(`API key works for account "${acct.friendlyName}" (${acct.type})`);
  if (acct.type === "Trial") console.log("     ℹ️  Trial account: callers hear a trial message first and you can only call/text verified numbers.");
} catch (e) { bad(`Could not authenticate with the API key: ${(e as Error).message}`); }

console.log("\nShared number");
try {
  const nums = await client.incomingPhoneNumbers.list({ phoneNumber: house, limit: 1 });
  const num = nums[0];
  if (!num) bad(`${house} is not a number on this account`);
  else {
    ok(`${num.phoneNumber} found (voice: ${num.capabilities.voice}, sms: ${num.capabilities.sms})`);
    const want = `${cfg.publicBaseUrl}/webhooks/voice/inbound`;
    if (num.voiceUrl === want && num.voiceMethod === "POST") ok(`Voice webhook → ${want}`);
    else bad(`Voice webhook is "${num.voiceUrl}" (${num.voiceMethod}); expected POST ${want}. Run: npm run twilio:configure`);
    const wantSms = `${cfg.publicBaseUrl}/webhooks/messaging/inbound`;
    if (num.smsUrl === wantSms) ok(`Messaging webhook → ${wantSms}`);
    else bad(`Messaging webhook is "${num.smsUrl}"; expected POST ${wantSms}. Run: npm run twilio:configure`);
  }
} catch (e) { bad(`Could not look up number: ${(e as Error).message}`); }

console.log("\nPush credential (VoIP)");
try {
  const cred = await client.chat.v2.credentials(cfg.twilio.pushCredentialSid).fetch();
  ok(`${cred.sid} "${cred.friendlyName}" type=${cred.type} sandbox=${cred.sandbox}`);
  console.log("     ℹ️  sandbox=true is required for builds run from Xcode; false for TestFlight/App Store builds.");
} catch {
  console.log("  ⚠️  Could not read the push credential via the API (it may still be valid). Check Console → Voice → Credentials.");
}

console.log("\nOutgoing calls (TwiML App)");
if (!cfg.twilio.twimlAppSid) bad("TWILIO_TWIML_APP_SID is not set. Run npm run twilio:configure to create one.");
else {
  try {
    const app = await client.applications(cfg.twilio.twimlAppSid).fetch();
    const want = `${cfg.publicBaseUrl}/webhooks/voice/outbound`;
    if (app.voiceUrl === want) ok(`TwiML App voice URL → ${want}`);
    else bad(`TwiML App voice URL is "${app.voiceUrl}"; expected ${want}. Run: npm run twilio:configure`);
  } catch (e) { bad(`TwiML App ${cfg.twilio.twimlAppSid}: ${(e as Error).message}`); }
}

console.log("\nAccess token");
try { new TwilioProvider(cfg).issueClientCredentials(); ok("Can mint Voice access tokens"); } catch (e) { bad((e as Error).message); }

console.log(failed ? "\nSome checks failed.\n" : "\nAll checks passed.\n");
process.exit(failed ? 1 : 0);
