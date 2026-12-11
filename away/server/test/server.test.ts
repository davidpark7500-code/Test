import request from "supertest";
import twilio from "twilio";
import { beforeEach, describe, expect, it } from "vitest";
import { attributeCall } from "../src/attribution.js";
import { createApp } from "../src/app.js";
import { loadConfig, type Config } from "../src/config.js";
import { openDatabase } from "../src/db.js";
import { toE164 } from "../src/phone.js";
import { TwilioProvider } from "../src/telephony/twilio.js";
import { Store } from "../src/store.js";

const BASE = "https://away-test.ngrok.app";
const cfg: Config = loadConfig({
  publicBaseUrl: BASE,
  householdName: "Park",
  sharedNumber: "+15550001111",
  twilio: {
    accountSid: "AC" + "a".repeat(32),
    authToken: "test-auth-token",
    apiKeySid: "SK" + "b".repeat(32),
    apiKeySecret: "test-api-secret",
    twimlAppSid: "AP" + "c".repeat(32),
    pushCredentialSid: "CR" + "d".repeat(32),
  },
  clientIdentity: "away-household",
  ringTimeoutSeconds: 20,
  validateWebhookSignatures: true,
  databaseUrl: ":memory:",
});

let store: Store;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  store = new Store(await openDatabase("file::memory:"), { maxMembers: 6, sharedNumber: cfg.sharedNumber });
  app = createApp(cfg, store, new TwilioProvider(cfg));
});

/** Sends a form POST signed exactly the way Twilio signs it. */
function twilioPost(path: string, params: Record<string, string>) {
  const sig = twilio.getExpectedTwilioSignature(cfg.twilio.authToken, BASE + path, params);
  return request(app).post(path).set("X-Twilio-Signature", sig).type("form").send(params);
}

async function pairedToken() {
  const { code } = await store.createPairingCode();
  const res = await request(app).post("/api/pair").send({ code, deviceName: "Kitchen iPad" });
  expect(res.status).toBe(201);
  return res.body.deviceToken as string;
}

describe("phone normalization", () => {
  it("normalizes US formats", () => {
    expect(toE164("(555) 123-4567")).toBe("+15551234567");
    expect(toE164("1-555-123-4567")).toBe("+15551234567");
    expect(toE164("+15551234567")).toBe("+15551234567");
    expect(toE164("tel:+15551234567")).toBe("+15551234567");
    expect(toE164("anonymous")).toBeNull();
    expect(toE164("client:away")).toBeNull();
  });
});

describe("attribution", () => {
  const members = [
    { id: "1", name: "Samantha", cellNumber: "+15551110000", dedicatedNumber: null, carrier: null, ringsIpad: true },
    { id: "2", name: "David", cellNumber: "+15552220000", dedicatedNumber: "+15559990000", carrier: null, ringsIpad: true },
  ];
  it("matches ForwardedFrom to a member's cell", () => {
    const r = attributeCall({ from: "+15553334444", to: "+15550001111", forwardedFrom: "5551110000" }, members);
    expect(r.attribution).toBe("forwarded");
    expect(r.member?.name).toBe("Samantha");
  });
  it("prefers a dedicated number over ForwardedFrom", () => {
    const r = attributeCall({ from: "+15553334444", to: "+15559990000" }, members);
    expect(r.attribution).toBe("dedicated");
    expect(r.member?.name).toBe("David");
  });
  it("reports an unknown forwarder", () => {
    const r = attributeCall({ from: "+15553334444", to: "+15550001111", forwardedFrom: "+15557777777" }, members);
    expect(r).toMatchObject({ attribution: "unknown-forward", member: null, forwardedFrom: "+15557777777" });
  });
  it("treats no forwarding info as a direct call to the house number", () => {
    expect(attributeCall({ from: "+15553334444", to: "+15550001111" }, members).attribution).toBe("direct");
  });
});

describe("pairing and tokens", () => {
  it("rejects API calls without a device token", async () => {
    expect((await request(app).post("/api/token")).status).toBe(401);
    expect((await request(app).post("/api/token").set("Authorization", "Bearer nope")).status).toBe(401);
  });

  it("pairing codes are single-use", async () => {
    const { code } = await store.createPairingCode();
    expect((await request(app).post("/api/pair").send({ code })).status).toBe(201);
    expect((await request(app).post("/api/pair").send({ code })).status).toBe(401);
  });

  it("issues a Voice access token with the household identity and grants", async () => {
    const token = await pairedToken();
    const res = await request(app).post("/api/token").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.identity).toBe("away-household");
    const payload = JSON.parse(Buffer.from(res.body.token.split(".")[1], "base64url").toString());
    expect(payload.iss).toBe(cfg.twilio.apiKeySid);
    expect(payload.sub).toBe(cfg.twilio.accountSid);
    expect(payload.grants.identity).toBe("away-household");
    expect(payload.grants.voice.incoming.allow).toBe(true);
    expect(payload.grants.voice.push_credential_sid).toBe(cfg.twilio.pushCredentialSid);
    expect(payload.grants.voice.outgoing.application_sid).toBe(cfg.twilio.twimlAppSid);
    expect(res.body.provider).toBe("twilio");
    // The secret itself is never in the response.
    expect(JSON.stringify(res.body)).not.toContain(cfg.twilio.apiKeySecret);
  });

  it("manages members over the API", async () => {
    const token = await pairedToken();
    const auth = { Authorization: `Bearer ${token}` };
    const add = await request(app).post("/api/members").set(auth).send({ name: "Samantha", cellNumber: "(555) 111-0000" });
    expect(add.status).toBe(201);
    expect(add.body.cellNumber).toBe("+15551110000");
    const bad = await request(app).post("/api/members").set(auth).send({ name: "X", cellNumber: "12" });
    expect(bad.status).toBe(400);
    const hh = await request(app).get("/api/household").set(auth);
    expect(hh.body.members).toHaveLength(1);
    expect(hh.body.sharedNumber).toBe("+15550001111");
    expect(hh.body.provider).toBe("twilio");
  });
});

describe("inbound call webhook", () => {
  it("rejects requests without a valid Twilio signature", async () => {
    const res = await request(app).post("/webhooks/voice/inbound").type("form").send({ CallSid: "CA1" });
    expect(res.status).toBe(403);
  });

  it("rings the iPad with member attribution", async () => {
    await store.addMember({ name: "Samantha", cellNumber: "+15551110000" });
    const res = await twilioPost("/webhooks/voice/inbound", {
      CallSid: "CA100", From: "+15553334444", To: "+15550001111", ForwardedFrom: "+15551110000",
    });
    expect(res.status).toBe(200);
    expect(res.type).toBe("text/xml");
    expect(res.text).toContain('<Dial timeout="20" answerOnBridge="true"');
    expect(res.text).toContain(`action="${BASE}/webhooks/voice/dial-complete"`);
    expect(res.text).toContain("<Identity>away-household</Identity>");
    expect(res.text).toContain('<Parameter name="memberName" value="Samantha"/>');
    expect(res.text).toContain('<Parameter name="attribution" value="forwarded"/>');
    expect(res.text).toContain('<Parameter name="callerNumber" value="+15553334444"/>');
    expect(res.text).not.toContain("<Record");

    const calls = await store.listCalls();
    expect(calls[0]).toMatchObject({ sid: "CA100", memberName: "Samantha", status: "ringing", attribution: "forwarded" });
  });

  it("sends a member's calls straight to voicemail when they don't ring the iPad", async () => {
    const m = await store.addMember({ name: "David", cellNumber: "+15552220000" });
    await store.updateMember(m.id, { ringsIpad: false });
    const res = await twilioPost("/webhooks/voice/inbound", { CallSid: "CA101", From: "+15553334444", To: "+15550001111", ForwardedFrom: "+15552220000" });
    expect(res.text).not.toContain("<Dial");
    expect(res.text).toContain("<Record");
    expect(res.text).toContain("David isn't available");
  });

  it("goes to voicemail, with a spoken recording notice, when the iPad doesn't answer", async () => {
    await twilioPost("/webhooks/voice/inbound", { CallSid: "CA102", From: "+15553334444", To: "+15550001111" });
    const res = await twilioPost("/webhooks/voice/dial-complete", { CallSid: "CA102", DialCallStatus: "no-answer" });
    const sayIdx = res.text.indexOf("will be recorded");
    const recIdx = res.text.indexOf("<Record");
    expect(sayIdx).toBeGreaterThan(-1);
    expect(recIdx).toBeGreaterThan(sayIdx); // notice comes BEFORE recording starts
    expect(res.text).toContain('transcribe="true"');
    expect(res.text).toContain(`recordingStatusCallback="${BASE}/webhooks/voice/recording-status"`);
    expect((await store.listCalls())[0].status).toBe("missed");
  });

  it("hangs up cleanly after an answered call and logs duration", async () => {
    await twilioPost("/webhooks/voice/inbound", { CallSid: "CA103", From: "+15553334444", To: "+15550001111" });
    const res = await twilioPost("/webhooks/voice/dial-complete", { CallSid: "CA103", DialCallStatus: "completed", DialCallDuration: "42" });
    expect(res.text).toContain("<Hangup/>");
    expect((await store.listCalls())[0]).toMatchObject({ status: "completed", durationSeconds: 42 });
  });

  it("stores voicemail and transcription", async () => {
    await twilioPost("/webhooks/voice/inbound", { CallSid: "CA104", From: "+15553334444", To: "+15550001111" });
    await twilioPost("/webhooks/voice/dial-complete", { CallSid: "CA104", DialCallStatus: "no-answer" });
    await twilioPost("/webhooks/voice/recording-status", {
      CallSid: "CA104", RecordingSid: "RE1", RecordingStatus: "completed",
      RecordingUrl: "https://api.twilio.com/2010-04-01/Accounts/AC/Recordings/RE1", RecordingDuration: "9",
    });
    await twilioPost("/webhooks/voice/transcription", { RecordingSid: "RE1", TranscriptionText: "Call me back", TranscriptionStatus: "completed" });

    const token = await pairedToken();
    const res = await request(app).get("/api/voicemails").set("Authorization", `Bearer ${token}`);
    expect(res.body.voicemails[0]).toMatchObject({ id: "RE1", from: "+15553334444", transcription: "Call me back", durationSeconds: 9 });
    expect(res.body.voicemails[0].recordingUrl).toBeUndefined();
    const calls = await request(app).get("/api/calls").set("Authorization", `Bearer ${token}`);
    expect(calls.body.calls[0]).toMatchObject({ status: "voicemail", hasVoicemail: true });
  });
});

describe("provider neutrality", () => {
  it("routes and storage only depend on the TelephonyProvider interface", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["src/routes/voice.ts", "src/routes/api.ts", "src/app.ts", "src/store.ts", "src/attribution.ts", "src/auth.ts"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/from "twilio"/);
    }
  });

  it("maps Twilio dial statuses to neutral outcomes", () => {
    const p = new TwilioProvider(cfg);
    expect(p.parseDialResult({ CallSid: "CA1", DialCallStatus: "busy" }).outcome).toBe("declined");
    expect(p.parseDialResult({ CallSid: "CA1", DialCallStatus: "canceled" }).outcome).toBe("caller-hung-up");
    expect(p.parseDialResult({ CallSid: "CA1", DialCallStatus: "completed", DialCallDuration: "5" })).toMatchObject({ outcome: "answered", durationSeconds: 5 });
  });
});

describe("households of 1 to 6 people", () => {
  it("allows up to 6 members, each with their own number, and no more", async () => {
    for (let i = 1; i <= 6; i++) await store.addMember({ name: `Person ${i}`, cellNumber: `+1555200000${i}` });
    await expect(store.addMember({ name: "Seventh", cellNumber: "+15552000007" })).rejects.toThrow(/at most 6/);
  });

  it("rejects numbers that would make attribution ambiguous", async () => {
    await store.addMember({ name: "Samantha", cellNumber: "+15551110000", dedicatedNumber: "+15559990001" });
    await expect(store.addMember({ name: "X", cellNumber: "+15550001111" })).rejects.toThrow(/house number/);
    await expect(store.addMember({ name: "X", cellNumber: "+15551110000" })).rejects.toThrow(/Samantha's cell/);
    await expect(store.addMember({ name: "X", cellNumber: "+15553330000", dedicatedNumber: "+15559990001" })).rejects.toThrow(/Samantha's dedicated/);
    await expect(store.addMember({ name: "X", cellNumber: "+15553330000", dedicatedNumber: "+15553330000" })).rejects.toThrow(/must be different/);
  });

  it("attributes each of 6 members' forwarded calls correctly", async () => {
    const names = ["Ana", "Ben", "Cam", "Dee", "Eli", "Fay"];
    for (const [i, name] of names.entries()) await store.addMember({ name, cellNumber: `+1555300000${i}` });
    for (const [i, name] of names.entries()) {
      const res = await twilioPost("/webhooks/voice/inbound", { CallSid: `CA9${i}`, From: "+15554440000", To: "+15550001111", ForwardedFrom: `+1555300000${i}` });
      expect(res.text).toContain(`<Parameter name="memberName" value="${name}"/>`);
    }
  });

  it("attributes by dedicated number when the carrier sends no forwarding info", async () => {
    await store.addMember({ name: "Ben", cellNumber: "+15553000001", dedicatedNumber: "+15559990002" });
    const res = await twilioPost("/webhooks/voice/inbound", { CallSid: "CA77", From: "+15554440000", To: "+15559990002" });
    expect(res.text).toContain('<Parameter name="memberName" value="Ben"/>');
    expect(res.text).toContain('<Parameter name="attribution" value="dedicated"/>');
  });
});

describe("carrier forwarding guides", async () => {
  const { forwardingGuide, parseCarrier } = await import("../src/carriers.js");

  it("understands common carrier spellings and rejects others", async () => {
    expect(parseCarrier("AT&T")).toBe("att");
    expect(parseCarrier("T-Mobile")).toBe("tmobile");
    expect(parseCarrier("Verizon Wireless")).toBe("verizon");
    expect(parseCarrier("Mint")).toBeNull();
    await expect(store.addMember({ name: "X", cellNumber: "+15556660000", carrier: "Sprint" })).rejects.toThrow(/AT&T, Verizon or T-Mobile/);
    expect((await store.addMember({ name: "Y", cellNumber: "+15556660001", carrier: "AT&T" })).carrier).toBe("att");
  });

  it("builds GSM codes for AT&T and T-Mobile", () => {
    const g = forwardingGuide("att", "(555) 000-1111", { ringDelaySeconds: 10, iPadRingSeconds: 20 });
    expect(g.enable.map((s) => s.dial)).toEqual(["**61*15550001111**10#", "**62*15550001111#", "**67*15550001111#"]);
    expect(g.disable.map((s) => s.dial)).toEqual(["##61#", "##62#", "##67#"]);
    expect(g.estimatedCallerWaitSeconds).toBe(30);
    const t = forwardingGuide("tmobile", "+15550001111", { ringDelaySeconds: 7, iPadRingSeconds: 20 });
    expect(t.ringDelay.seconds).toBe(15); // invalid delay falls back to the default
    expect(t.notes.join(" ")).toMatch(/\*\*004\*/);
  });

  it("builds *71 for Verizon with a fixed ring delay", () => {
    const g = forwardingGuide("verizon", "+15550001111", { iPadRingSeconds: 20 });
    expect(g.enable).toEqual([expect.objectContaining({ dial: "*715550001111" })]);
    expect(g.disable[0].dial).toBe("*73");
    expect(g.ringDelay.configurable).toBe(false);
  });

  it("serves a member's guide, targeting their dedicated number when they have one", async () => {
    const token = await pairedToken();
    const auth = { Authorization: `Bearer ${token}` };
    const a = await store.addMember({ name: "Ana", cellNumber: "+15557770000", carrier: "att" });
    const b = await store.addMember({ name: "Ben", cellNumber: "+15557770001", carrier: "tmobile", dedicatedNumber: "+15559990005" });
    const c = await store.addMember({ name: "Cy", cellNumber: "+15557770002" });
    const ra = await request(app).get(`/api/members/${a.id}/forwarding?ringDelay=20`).set(auth);
    expect(ra.body.enable[0].dial).toBe("**61*15550001111**20#");
    const rb = await request(app).get(`/api/members/${b.id}/forwarding`).set(auth);
    expect(rb.body.houseNumber).toBe("+15559990005");
    expect((await request(app).get(`/api/members/${c.id}/forwarding`).set(auth)).status).toBe(400);
  });
});
