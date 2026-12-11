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
import { EventBus } from "../src/events.js";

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
let provider: FakeTwilio;
let events: EventBus;

/** Real TwiML/token/signature code; REST calls (which would cost money) are recorded instead. */
class FakeTwilio extends TwilioProvider {
  sent: { from: string; to: string; body: string; mediaUrls: string[] }[] = [];
  placed: { from: string; to: string }[] = [];
  purchased: string[] = [];
  async sendMessage(o: { from: string; to: string; body: string; mediaUrls: string[] }) {
    this.sent.push(o);
    return { providerId: `SM${this.sent.length}`, status: "queued" };
  }
  async placeCall(o: { from: string; to: string }) {
    this.placed.push(o);
    return { callId: `CAtest${this.placed.length}` };
  }
  async searchNumbers() { return [{ number: "+15557770000", locality: "Springfield", region: "IL" }]; }
  async purchaseNumber(number: string) { this.purchased.push(number); return { number }; }
  async configureNumber(number: string) { return { number }; }
}

beforeEach(async () => {
  store = new Store(await openDatabase("file::memory:"), { maxMembers: 6, defaults: { sharedNumber: cfg.sharedNumber, householdName: "Park" } });
  provider = new FakeTwilio(cfg);
  events = new EventBus();
  app = createApp(cfg, store, provider, events);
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

const authed = async () => ({ Authorization: `Bearer ${await pairedToken()}` });

describe("milestone 3: outgoing calls", () => {
  it("dials US numbers with the house number as caller ID and logs the call", async () => {
    const res = await twilioPost("/webhooks/voice/outbound", { CallSid: "CAout1", To: "(312) 555-0100", From: "client:away-household" });
    expect(res.text).toContain('<Dial callerId="+15550001111"');
    expect(res.text).toContain("<Number>+13125550100</Number>");
    const calls = await store.listCalls();
    expect(calls[0]).toMatchObject({ sid: "CAout1", direction: "outbound", to: "+13125550100", seen: true });
    await twilioPost("/webhooks/voice/outbound-complete", { CallSid: "CAout1", DialCallStatus: "completed", DialCallDuration: "61" });
    expect((await store.listCalls())[0]).toMatchObject({ status: "completed", durationSeconds: 61 });
  });

  it("refuses 911, premium and Caribbean numbers with a spoken explanation", async () => {
    for (const [to, says] of [["911", "can't call 911"], ["+19005551234", "Premium"], ["+18765551234", "outside the US"], ["12345", "isn't a complete"]]) {
      const res = await twilioPost("/webhooks/voice/outbound", { CallSid: `CAx${to}`, To: to });
      expect(res.text).not.toContain("<Dial");
      expect(res.text).toContain(says);
    }
    expect(await store.listCalls()).toHaveLength(0);
  });

  it("offers a dial check for the keypad", async () => {
    const auth = await authed();
    expect((await request(app).get("/api/dial-check?number=3125550100").set(auth)).body).toEqual({ ok: true, number: "+13125550100" });
    expect((await request(app).get("/api/dial-check?number=911").set(auth)).body.reason).toBe("emergency");
  });
});

describe("milestone 4: texts", () => {
  it("receives texts with pictures, threads them, counts unread and proxies media", async () => {
    const res = await twilioPost("/webhooks/messaging/inbound", {
      MessageSid: "SMin1", From: "+13125550100", To: "+15550001111", Body: "Dinner at 7?", NumMedia: "1",
      MediaUrl0: "https://api.twilio.com/media/ME1", MediaContentType0: "image/jpeg",
    });
    expect(res.status).toBe(200);
    expect(res.text).toContain("<Response/>");
    // Twilio retries are ignored
    await twilioPost("/webhooks/messaging/inbound", { MessageSid: "SMin1", From: "+13125550100", To: "+15550001111", Body: "Dinner at 7?" });

    const auth = await authed();
    const threads = (await request(app).get("/api/threads").set(auth)).body.threads;
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({ otherNumber: "+13125550100", unreadCount: 1 });
    expect(threads[0].lastMessage).toMatchObject({ body: "Dinner at 7?", mediaCount: 1 });
    expect((await request(app).get("/api/summary").set(auth)).body.unreadTexts).toBe(1);

    const thread = (await request(app).get("/api/threads/+13125550100").set(auth)).body;
    expect(thread.messages[0].attachments[0].path).toMatch(/^\/api\/messages\/.+\/media\/0$/);
    expect(JSON.stringify(thread)).not.toContain("api.twilio.com");

    await request(app).post("/api/threads/+13125550100/read").set(auth);
    expect((await request(app).get("/api/summary").set(auth)).body.unreadTexts).toBe(0);
  });

  it("sends texts and pictures from the house number and tracks delivery", async () => {
    const auth = await authed();
    const png = Buffer.from("fake-image").toString("base64");
    const res = await request(app).post("/api/threads/3125550100/messages").set(auth)
      .send({ body: "On my way", attachments: [{ contentType: "image/png", dataBase64: png }] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ direction: "outbound", body: "On my way", status: "queued" });
    expect(provider.sent[0]).toMatchObject({ from: "+15550001111", to: "+13125550100", body: "On my way" });
    const publicUrl = provider.sent[0].mediaUrls[0];
    expect(publicUrl).toMatch(new RegExp(`^${BASE}/public/media/`));
    const media = await request(app).get(publicUrl.slice(BASE.length));
    expect(media.status).toBe(200);
    expect(media.type).toBe("image/png");

    await twilioPost("/webhooks/messaging/status", { MessageSid: "SM1", MessageStatus: "delivered" });
    const thread = (await request(app).get("/api/threads/+13125550100").set(auth)).body;
    expect(thread.messages[0].status).toBe("delivered");
  });

  it("validates outgoing texts", async () => {
    const auth = await authed();
    expect((await request(app).post("/api/threads/3125550100/messages").set(auth).send({ body: "  " })).status).toBe(400);
    expect((await request(app).post("/api/threads/911/messages").set(auth).send({ body: "help" })).status).toBe(400);
    const pdf = await request(app).post("/api/threads/3125550100/messages").set(auth)
      .send({ body: "x", attachments: [{ contentType: "application/pdf", dataBase64: "AAAA" }] });
    expect(pdf.status).toBe(400);
  });

  it("pushes live events to the iPad", async () => {
    const seen: string[] = [];
    const off = events.subscribe((e) => seen.push(e.type));
    await twilioPost("/webhooks/messaging/inbound", { MessageSid: "SMin9", From: "+13125550100", To: "+15550001111", Body: "hi" });
    await twilioPost("/webhooks/voice/inbound", { CallSid: "CAev", From: "+13125550100", To: "+15550001111" });
    off();
    expect(seen).toEqual(["message.received", "call.updated"]);
  });
});

describe("milestone 5: onboarding", () => {
  it("buys a house number only with explicit cost confirmation", async () => {
    store = new Store(await openDatabase("file::memory:"), { defaults: {} });
    app = createApp(cfg, store, provider, events);
    const auth = await authed();
    expect((await request(app).get("/api/household").set(auth)).body.sharedNumber).toBeNull();
    expect((await request(app).get("/api/numbers/available?areaCode=217").set(auth)).body.numbers[0].number).toBe("+15557770000");
    expect((await request(app).post("/api/numbers/purchase").set(auth).send({ number: "+15557770000" })).status).toBe(400);
    expect(provider.purchased).toHaveLength(0);
    const ok = await request(app).post("/api/numbers/purchase").set(auth).send({ number: "+15557770000", confirmCost: true });
    expect(ok.status).toBe(201);
    expect(ok.body.sharedNumber).toBe("+15557770000");
    const again = await request(app).post("/api/numbers/purchase").set(auth).send({ number: "+15557770001", confirmCost: true });
    expect(again.status).toBe(409);
  });

  it("forwarding test passes with attribution when the carrier forwards back", async () => {
    const auth = await authed();
    const m = await store.addMember({ name: "David", cellNumber: "+15552220000", carrier: "att" });
    const start = await request(app).post(`/api/members/${m.id}/forwarding-test`).set(auth);
    expect(start.status).toBe(201);
    expect(provider.placed[0]).toEqual(expect.objectContaining({ from: "+15550001111", to: "+15552220000" }));

    const inbound = await twilioPost("/webhooks/voice/inbound", { CallSid: "CAfwd", From: "+15550001111", To: "+15550001111", ForwardedFrom: "+15552220000" });
    expect(inbound.text).toContain("Forwarding is working");
    expect(inbound.text).not.toContain("<Dial");
    expect(await store.listCalls()).toHaveLength(0); // tests don't clutter the call log

    // The forwarded leg connecting fires test-answered; the test has already passed.
    await twilioPost("/webhooks/voice/test-answered", { CallSid: "CAtest1", CallStatus: "in-progress" });
    const t = (await request(app).get(`/api/forwarding-tests/${start.body.id}`).set(auth)).body;
    expect(t).toMatchObject({ status: "passed", attribution: "forwarded" });
  });

  it("forwarding test passes but flags missing attribution", async () => {
    const auth = await authed();
    const m = await store.addMember({ name: "David", cellNumber: "+15552220000", carrier: "verizon" });
    const start = await request(app).post(`/api/members/${m.id}/forwarding-test`).set(auth);
    await twilioPost("/webhooks/voice/inbound", { CallSid: "CAfwd2", From: "+15550001111", To: "+15550001111" });
    const t = (await request(app).get(`/api/forwarding-tests/${start.body.id}`).set(auth)).body;
    expect(t).toMatchObject({ status: "passed", attribution: "unidentified" });
    expect(t.detail).toMatch(/dedicated number/);
  });

  it("forwarding test fails clearly when the member answers or nothing forwards", async () => {
    const auth = await authed();
    const m = await store.addMember({ name: "David", cellNumber: "+15552220000", carrier: "att" });
    const a = await request(app).post(`/api/members/${m.id}/forwarding-test`).set(auth);
    const answered = await twilioPost("/webhooks/voice/test-answered", { CallSid: "CAtest1", CallStatus: "in-progress" });
    expect(answered.text).toContain("Please don't answer");
    expect((await store.getForwardingTest(a.body.id))?.status).toBe("failed");

    const b = await request(app).post(`/api/members/${m.id}/forwarding-test`).set(auth);
    await twilioPost("/webhooks/voice/test-status", { CallSid: "CAtest2", CallStatus: "no-answer" });
    const t = await store.getForwardingTest(b.body.id);
    expect(t).toMatchObject({ status: "failed" });
    expect(t?.detail).toMatch(/forward if no answer/);
  });

  it("sends a test text to a member", async () => {
    const auth = await authed();
    const m = await store.addMember({ name: "David", cellNumber: "+15552220000" });
    expect((await request(app).post(`/api/members/${m.id}/test-text`).set(auth)).status).toBe(201);
    expect(provider.sent[0].to).toBe("+15552220000");
  });

  it("stores member photos and presence", async () => {
    const auth = await authed();
    const m = await store.addMember({ name: "David", cellNumber: "+15552220000" });
    const jpg = Buffer.from("jpegbytes");
    expect((await request(app).put(`/api/members/${m.id}/photo`).set(auth).send({ contentType: "image/jpeg", dataBase64: jpg.toString("base64") })).status).toBe(204);
    const photo = await request(app).get(`/api/members/${m.id}/photo`).set(auth).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = []; res.on("data", (c: Buffer) => chunks.push(c)); res.on("end", () => cb(null, Buffer.concat(chunks)));
    });
    expect(Buffer.compare(photo.body, jpg)).toBe(0);
    const patched = await request(app).patch(`/api/members/${m.id}`).set(auth).send({ isHome: false });
    expect(patched.body).toMatchObject({ isHome: false, hasPhoto: true });
  });

  it("records onboarding completion and household settings", async () => {
    const auth = await authed();
    const res = await request(app).patch("/api/household").set(auth).send({ householdName: "Kim", timezone: "America/Chicago", onboardingComplete: true });
    expect(res.body).toMatchObject({ householdName: "Kim", timezone: "America/Chicago", onboardingComplete: true });
    expect((await request(app).patch("/api/household").set(auth).send({ timezone: "Mars/Base" })).status).toBe(400);
  });
});

describe("milestone 6: Do Not Disturb and Home Mode", async () => {
  const { isQuietNow, DEFAULT_DND } = await import("../src/dnd.js");

  it("computes quiet hours across midnight in the household time zone", () => {
    const dnd = { ...DEFAULT_DND, enabled: true, start: "22:00", end: "07:00" };
    // 23:30 and 06:00 Chicago time (UTC-6 in December) are quiet; noon is not.
    expect(isQuietNow(dnd, "America/Chicago", new Date("2026-12-11T05:30:00Z"))).toBe(true);
    expect(isQuietNow(dnd, "America/Chicago", new Date("2026-12-11T12:00:00Z"))).toBe(true);
    expect(isQuietNow(dnd, "America/Chicago", new Date("2026-12-11T18:00:00Z"))).toBe(false);
    expect(isQuietNow({ ...dnd, enabled: false }, "America/Chicago", new Date("2026-12-11T05:30:00Z"))).toBe(false);
    const until = { ...DEFAULT_DND, quietUntil: "2026-12-11T19:00:00Z" };
    expect(isQuietNow(until, "America/Chicago", new Date("2026-12-11T18:00:00Z"))).toBe(true);
  });

  async function quietAllDay() {
    await store.updateSettings({ dnd: { ...DEFAULT_DND, enabled: true, start: "00:00", end: "00:00" } });
  }

  it("sends calls to voicemail during quiet hours", async () => {
    await quietAllDay();
    const res = await twilioPost("/webhooks/voice/inbound", { CallSid: "CAq1", From: "+13125550100", To: "+15550001111" });
    expect(res.text).not.toContain("<Dial");
    expect(res.text).toContain("<Record");
    expect((await store.listCalls())[0].note).toBe("dnd");
  });

  it("lets favorites and repeated callers through", async () => {
    await quietAllDay();
    const auth = await authed();
    await request(app).put("/api/favorites").set(auth).send({ favorites: [{ number: "(312) 555-0199", name: "Mom" }] });
    const fav = await twilioPost("/webhooks/voice/inbound", { CallSid: "CAq2", From: "+13125550199", To: "+15550001111" });
    expect(fav.text).toContain("<Dial");

    const first = await twilioPost("/webhooks/voice/inbound", { CallSid: "CAq3", From: "+13125550123", To: "+15550001111" });
    expect(first.text).not.toContain("<Dial");
    const second = await twilioPost("/webhooks/voice/inbound", { CallSid: "CAq4", From: "+13125550123", To: "+15550001111" });
    expect(second.text).toContain("<Dial");
  });

  it("summarizes missed calls, unread texts and new voicemail, and clears missed calls when seen", async () => {
    const auth = await authed();
    await twilioPost("/webhooks/voice/inbound", { CallSid: "CAs1", From: "+13125550100", To: "+15550001111" });
    await twilioPost("/webhooks/voice/dial-complete", { CallSid: "CAs1", DialCallStatus: "no-answer" });
    await twilioPost("/webhooks/voice/recording-status", { CallSid: "CAs1", RecordingSid: "REs1", RecordingStatus: "completed", RecordingUrl: "https://x/RE", RecordingDuration: "4" });
    await twilioPost("/webhooks/messaging/inbound", { MessageSid: "SMs1", From: "+13125550100", To: "+15550001111", Body: "hi" });
    expect((await request(app).get("/api/summary").set(auth)).body).toMatchObject({ missedCalls: 1, unreadTexts: 1, newVoicemails: 1, quietNow: false });
    await request(app).post("/api/calls/seen").set(auth);
    await request(app).post("/api/voicemails/REs1/listened").set(auth);
    expect((await request(app).get("/api/summary").set(auth)).body).toMatchObject({ missedCalls: 0, newVoicemails: 0 });
  });
});

describe("database migrations", () => {
  it("upgrades a milestone-2 database in place", async () => {
    const { createClient } = await import("@libsql/client");
    const { mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const path = `${mkdtempSync(`${tmpdir()}/away-`)}/old.db`;
    const old = createClient({ url: `file:${path}` });
    await old.execute("CREATE TABLE members (id TEXT PRIMARY KEY, name TEXT NOT NULL, cell_number TEXT NOT NULL UNIQUE, dedicated_number TEXT UNIQUE, carrier TEXT, rings_ipad INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)");
    await old.execute("INSERT INTO members VALUES ('m1', 'Old', '+15551112222', NULL, NULL, 1, '2026-01-01')");
    await old.execute("CREATE TABLE calls (sid TEXT PRIMARY KEY, direction TEXT NOT NULL, from_number TEXT, to_number TEXT, forwarded_from TEXT, member_id TEXT, attribution TEXT NOT NULL, status TEXT NOT NULL, started_at TEXT NOT NULL, ended_at TEXT, duration_seconds INTEGER)");
    old.close();
    const upgraded = new Store(await openDatabase(`file:${path}`));
    expect((await upgraded.listMembers())[0]).toMatchObject({ name: "Old", isHome: true, hasPhoto: false });
    await upgraded.recordCallStart({ sid: "CA1", direction: "inbound", from: null, to: null, forwardedFrom: null, memberId: null, attribution: "direct", note: "x" });
    expect((await upgraded.listCalls())[0].note).toBe("x");
  });
});

describe("lock-screen alerts (APNs)", () => {
  const TOKEN = "ab".repeat(32);
  async function setup(delay = 30) {
    const sent: { token: string; title: string; body: string; passive: boolean }[] = [];
    const { startNotifier } = await import("../src/notifier.js");
    startNotifier(cfg, store, events, async (t, a) => { sent.push({ token: t.token, title: a.title, body: a.body, passive: a.passive }); return { status: 200 }; }, delay);
    const token = await pairedToken();
    const r = await request(app).post("/api/devices/apns").set("Authorization", `Bearer ${token}`).send({ token: TOKEN, environment: "development" });
    expect(r.status).toBe(200);
    return { sent, token };
  }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("rejects malformed tokens", async () => {
    const token = await pairedToken();
    const r = await request(app).post("/api/devices/apns").set("Authorization", `Bearer ${token}`).send({ token: "nope" });
    expect(r.status).toBe(400);
  });

  it("alerts for a new text without the content by default", async () => {
    const { sent } = await setup();
    await twilioPost("/webhooks/messaging/inbound", { MessageSid: "SMa1", From: "+13125550100", To: "+15550001111", Body: "Secret plans", NumMedia: "0" });
    await wait(50);
    expect(sent).toHaveLength(1);
    expect(sent[0].title).toBe("New text to the house number");
    expect(sent[0].body).not.toContain("Secret");
  });

  it("shows the sender and preview only when the household turns previews on", async () => {
    const { sent, token } = await setup();
    await request(app).patch("/api/household").set("Authorization", `Bearer ${token}`).send({ notifyPreviews: true });
    await twilioPost("/webhooks/messaging/inbound", { MessageSid: "SMa2", From: "+13125550100", To: "+15550001111", Body: "Dinner at 7?", NumMedia: "0" });
    await wait(50);
    expect(sent[0]).toMatchObject({ title: "Text from (312) 555-0100", body: "Dinner at 7?" });
  });

  it("sends one missed-call alert, and none when the caller leaves a voicemail instead", async () => {
    const { sent } = await setup(40);
    await twilioPost("/webhooks/voice/inbound", { CallSid: "CAm1", From: "+15553334444", To: "+15550001111" });
    await twilioPost("/webhooks/voice/dial-complete", { CallSid: "CAm1", DialCallStatus: "no-answer" });
    await twilioPost("/webhooks/voice/inbound", { CallSid: "CAm2", From: "+15553335555", To: "+15550001111" });
    await twilioPost("/webhooks/voice/dial-complete", { CallSid: "CAm2", DialCallStatus: "no-answer" });
    await twilioPost("/webhooks/voice/recording-status", { CallSid: "CAm2", RecordingSid: "REm2", RecordingUrl: "https://api.twilio.com/rec/REm2", RecordingDuration: "9", RecordingStatus: "completed" });
    await twilioPost("/webhooks/voice/transcription", { CallSid: "CAm2", RecordingSid: "REm2", TranscriptionText: "hi", TranscriptionStatus: "completed" });
    await wait(150);
    expect(sent.map((s) => s.title).sort()).toEqual(["Missed call", "New voicemail"]);
  });

  it("delivers quietly during quiet hours and drops dead tokens", async () => {
    const sent: boolean[] = [];
    const { startNotifier } = await import("../src/notifier.js");
    startNotifier(cfg, store, events, async (_t, a) => { sent.push(a.passive); return { status: 410, reason: "Unregistered" }; }, 10);
    const token = await pairedToken();
    await request(app).post("/api/devices/apns").set("Authorization", `Bearer ${token}`).send({ token: TOKEN });
    await request(app).patch("/api/household").set("Authorization", `Bearer ${token}`)
      .send({ dnd: { enabled: true, start: "00:00", end: "00:00", allowFavorites: true, allowRepeatCallers: true, quietUntil: null } });
    await twilioPost("/webhooks/messaging/inbound", { MessageSid: "SMa3", From: "+13125550100", To: "+15550001111", Body: "x", NumMedia: "0" });
    await wait(50);
    expect(sent).toEqual([true]);
    expect(await store.apnsTargets()).toEqual([]);
  });
});

describe("weather and news (Home Mode glance)", async () => {
  const { Glance, parseRss, iconFor } = await import("../src/glance.js");
  const routes: Record<string, unknown> = {
    "https://api.weather.gov/points/41.88,-87.63": { properties: {
      forecast: "https://api.weather.gov/gridpoints/LOT/76,73/forecast",
      forecastHourly: "https://api.weather.gov/gridpoints/LOT/76,73/forecast/hourly",
      relativeLocation: { properties: { city: "Chicago", state: "IL" } } } },
    "https://api.weather.gov/gridpoints/LOT/76,73/forecast": { properties: { periods: [
      { name: "Tonight", temperature: 31, temperatureUnit: "F", shortForecast: "Light Snow", probabilityOfPrecipitation: { value: 60 } },
      { name: "Friday", temperature: 38, temperatureUnit: "F", shortForecast: "Mostly Sunny", probabilityOfPrecipitation: { value: null } } ] } },
    "https://api.weather.gov/gridpoints/LOT/76,73/forecast/hourly": { properties: { periods: [
      { temperature: 34, temperatureUnit: "F", shortForecast: "Cloudy", isDaytime: false } ] } },
    "https://api.weather.gov/alerts/active?point=41.88,-87.63": { features: [
      { properties: { event: "Winter Storm Warning", severity: "Severe", headline: "Winter Storm Warning until 6 AM", ends: "2026-12-12T12:00:00Z" } },
      { properties: { event: "Special Weather Statement", severity: "Minor", headline: "minor" } } ] },
  };
  const rss = `<?xml version="1.0"?><rss><channel><title>NPR</title>
    <item><title><![CDATA[Storm heads east & north]]></title><link>https://www.npr.org/a</link><pubDate>Thu, 11 Dec 2026 18:00:00 GMT</pubDate></item>
    <item><title>Second &amp; story</title><link>https://www.npr.org/b</link></item>
    <item><title>Bad link</title><link>javascript:alert(1)</link></item></channel></rss>`;
  const calls: string[] = [];
  const fakeFetch = async (url: string) => {
    calls.push(url);
    if (url.includes("npr.org")) return { ok: true, status: 200, json: async () => ({}), text: async () => rss };
    const body = routes[url];
    return { ok: Boolean(body), status: body ? 200 : 404, json: async () => body, text: async () => "" };
  };

  it("parses RSS safely", () => {
    const items = parseRss(rss, "NPR");
    expect(items.map((i) => i.title)).toEqual(["Storm heads east & north", "Second & story"]);
    expect(items[0].publishedAt).toBe("2026-12-11T18:00:00.000Z");
  });

  it("maps forecasts to icons", () => {
    expect(iconFor("Chance Rain Showers")).toBe("cloud.rain.fill");
    expect(iconFor("Partly Cloudy")).toBe("cloud.sun.fill");
  });

  it("serves weather, severe alerts and headlines from /api/glance, with caching", async () => {
    const glance = new Glance(cfg, fakeFetch as never);
    app = createApp(cfg, store, provider, events, glance);
    const token = await pairedToken();
    const auth = { Authorization: `Bearer ${token}` };

    let r = await request(app).get("/api/glance").set(auth);
    expect(r.body.weather).toBeNull();
    expect(r.body.weatherError).toMatch(/location/);

    r = await request(app).patch("/api/household").set(auth).send({ location: { latitude: 41.8781, longitude: -87.6298 }, glance: { weather: true, news: true, newsSources: ["npr"] } });
    expect(r.body.location).toEqual({ latitude: 41.88, longitude: -87.63, label: null });

    r = await request(app).get("/api/glance").set(auth);
    expect(r.body.weather.location).toBe("Chicago, IL");
    expect(r.body.weather.now).toMatchObject({ temperatureF: 34, summary: "Cloudy" });
    expect(r.body.weather.periods[0]).toMatchObject({ name: "Tonight", temperatureF: 31, precipitationChance: 60, icon: "cloud.snow.fill" });
    expect(r.body.weather.alerts).toHaveLength(1);
    expect(r.body.news).toHaveLength(2);

    const before = calls.length;
    await request(app).get("/api/glance").set(auth);
    expect(calls.length).toBe(before); // all cached

    r = await request(app).patch("/api/household").set(auth).send({ glance: { newsSources: ["fox-made-up"] } });
    expect(r.status).toBe(400);
  });
});
