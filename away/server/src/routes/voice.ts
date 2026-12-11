import { Router, type Response } from "express";
import { attributeCall } from "../attribution.js";
import type { Config } from "../config.js";
import { checkDestination } from "../dialing.js";
import { isQuietNow } from "../dnd.js";
import type { EventBus } from "../events.js";
import type { Store } from "../store.js";
import type { TelephonyProvider } from "../telephony/index.js";
import type { WebhookResponse } from "../telephony/types.js";

const REPEAT_CALL_MINUTES = 3;

/**
 * Provider-neutral voice webhooks.
 *   Incoming calls (house number + dedicated numbers): POST {PUBLIC_BASE_URL}/webhooks/voice/inbound
 *   Outgoing calls from the iPad (TwiML App):          POST {PUBLIC_BASE_URL}/webhooks/voice/outbound
 */
export function voiceRouter(cfg: Config, store: Store, provider: TelephonyProvider, events: EventBus): Router {
  const r = Router();
  const url = (path: string) => `${cfg.publicBaseUrl}/webhooks/voice${path}`;
  const send = (res: Response, w: WebhookResponse) => res.type(w.contentType).send(w.body);

  // ---------- incoming ----------

  r.post("/inbound", async (req, res) => {
    const call = provider.parseInboundCall(req.body);
    const [settings, members] = await Promise.all([store.getSettings(), store.listMembers()]);
    const { attribution, member, forwardedFrom } = attributeCall(call, members);

    // Forwarding self-test: the server called a member's cell from the house number, the member
    // didn't answer, and their carrier forwarded it back here. Report and hang up; don't ring.
    const houseNumbers = [settings.sharedNumber, ...members.map((m) => m.dedicatedNumber)].filter(Boolean);
    if (call.from && houseNumbers.includes(call.from)) {
      const test = await store.pendingForwardingTest();
      if (test) {
        const identified = member?.id === test.memberId;
        const detail = identified
          ? "Forwarding works, and the iPad can tell whose phone forwarded the call."
          : "Forwarding works, but the carrier didn't say whose phone forwarded the call. Calls will show as \"House number\". A dedicated number for this person fixes that.";
        if (await store.finishForwardingTest(test.id, "passed", identified ? attribution : "unidentified", detail)) {
          events.emit({ type: "forwarding.test", testId: test.id, memberId: test.memberId, status: "passed" });
        }
        console.log(`[voice] forwarding test ${test.id} passed (attribution: ${identified ? attribution : "unidentified"})`);
        return send(res, provider.sayAndHangUp("Away forwarding test. Forwarding is working. You can hang up now."));
      }
    }

    await store.recordCallStart({
      sid: call.callId, direction: "inbound", from: call.from, to: call.to, forwardedFrom,
      memberId: member?.id ?? null, attribution,
    });
    console.log(`[voice] inbound ${call.callId} from=${call.from} forwardedFrom=${forwardedFrom ?? "-"} → ${member?.name ?? attribution}`);
    events.emit({ type: "call.updated", callId: call.callId });

    // Per-member toggle: this member's forwarded calls don't ring the iPad.
    if (member && !member.ringsIpad) {
      await store.updateCallStatus(call.callId, "missed", null, "member-off");
      return send(res, voicemail(settings.householdName, member.name));
    }

    // Quiet hours: straight to voicemail unless the caller is a favorite or is calling again.
    if (isQuietNow(settings.dnd, settings.timezone)) {
      const favorite = settings.dnd.allowFavorites && (await store.isFavorite(call.from));
      const repeat = settings.dnd.allowRepeatCallers && call.from != null &&
        (await store.calledRecently(call.from, REPEAT_CALL_MINUTES, call.callId));
      if (!favorite && !repeat) {
        await store.updateCallStatus(call.callId, "missed", null, "dnd");
        console.log(`[voice] ${call.callId} quiet hours → voicemail`);
        return send(res, voicemail(settings.householdName, member?.name ?? null));
      }
    }

    const parameters: Record<string, string> = { attribution };
    if (member) { parameters.memberId = member.id; parameters.memberName = member.name; }
    if (forwardedFrom) parameters.forwardedFrom = forwardedFrom;
    if (call.from) parameters.callerNumber = call.from;

    send(res, provider.ringDevices({
      callerNumber: call.from,
      timeoutSeconds: cfg.ringTimeoutSeconds,
      afterDialUrl: url("/dial-complete"),
      parameters,
    }));
  });

  // Ringing the iPad finished: answered and hung up, declined, or nobody picked up.
  r.post("/dial-complete", async (req, res) => {
    const result = provider.parseDialResult(req.body);
    const updated = () => events.emit({ type: "call.updated", callId: result.callId });
    switch (result.outcome) {
      case "answered":
        await store.updateCallStatus(result.callId, "completed", result.durationSeconds);
        updated();
        return send(res, provider.hangup());
      case "caller-hung-up":
        await store.updateCallStatus(result.callId, "missed");
        updated();
        return send(res, provider.empty());
      default: {
        await store.updateCallStatus(result.callId, result.outcome === "declined" ? "declined" : "missed");
        updated();
        const row = await store.getCall(result.callId);
        const member = row?.member_id ? await store.getMember(String(row.member_id)) : null;
        const settings = await store.getSettings();
        return send(res, voicemail(settings.householdName, member?.name ?? null));
      }
    }
  });

  r.post("/voicemail-complete", (_req, res) => { send(res, provider.hangup()); });

  r.post("/recording-status", async (req, res) => {
    const rec = provider.parseRecording(req.body);
    if (rec) {
      await store.saveVoicemail({ id: rec.recordingId, callSid: rec.callId, recordingUrl: rec.url, durationSeconds: rec.durationSeconds });
      console.log(`[voice] voicemail ${rec.recordingId} saved for call ${rec.callId}`);
      events.emit({ type: "voicemail.new", voicemailId: rec.recordingId });
      events.emit({ type: "call.updated", callId: rec.callId });
    }
    res.sendStatus(204);
  });

  r.post("/transcription", async (req, res) => {
    const t = provider.parseTranscription(req.body);
    if (t) {
      await store.saveTranscription(t.recordingId, t.text, t.status);
      events.emit({ type: "voicemail.new", voicemailId: t.recordingId });
    }
    res.sendStatus(204);
  });

  // ---------- outgoing (milestone 3) ----------

  r.post("/outbound", async (req, res) => {
    const out = provider.parseOutboundCall(req.body);
    const settings = await store.getSettings();
    if (!settings.sharedNumber) {
      return send(res, provider.sayAndHangUp("This iPad doesn't have a house number yet. Finish setup first."));
    }
    const dest = checkDestination(out.to);
    if (!dest.ok) {
      console.log(`[voice] blocked outgoing call to ${out.to}: ${dest.reason}`);
      return send(res, provider.sayAndHangUp(dest.message));
    }
    await store.recordCallStart({
      sid: out.callId, direction: "outbound", from: settings.sharedNumber, to: dest.number,
      forwardedFrom: null, memberId: null, attribution: "outbound",
    });
    events.emit({ type: "call.updated", callId: out.callId });
    send(res, provider.dialOut({
      to: dest.number, callerId: settings.sharedNumber, timeoutSeconds: 45, afterDialUrl: url("/outbound-complete"),
    }));
  });

  r.post("/outbound-complete", async (req, res) => {
    const result = provider.parseDialResult(req.body);
    if (result.outcome === "answered") await store.updateCallStatus(result.callId, "completed", result.durationSeconds);
    else await store.updateCallStatus(result.callId, "failed", null, result.outcome);
    events.emit({ type: "call.updated", callId: result.callId });
    send(res, provider.hangup());
  });

  // ---------- forwarding self-test (milestone 5) ----------

  // The test call to the member's cell was answered. If the inbound side already passed the test,
  // this is just the forwarded leg connecting; otherwise the member picked up their own phone.
  r.post("/test-answered", async (req, res) => {
    const status = provider.parseCallStatus(req.body);
    const test = await store.getForwardingTestByCall(status.callId);
    if (test && test.status === "pending") {
      if (await store.finishForwardingTest(test.id, "failed", null, "The phone was answered, so forwarding wasn't tested. Run the test again and let it ring.")) {
        events.emit({ type: "forwarding.test", testId: test.id, memberId: test.memberId, status: "failed" });
      }
      return send(res, provider.sayAndHangUp("This is the Away forwarding test. Please don't answer next time. Let it ring so it can forward to the house."));
    }
    send(res, provider.hangup());
  });

  r.post("/test-status", async (req, res) => {
    const status = provider.parseCallStatus(req.body);
    const test = await store.getForwardingTestByCall(status.callId);
    if (test && test.status === "pending") {
      const detail: Record<string, string> = {
        "no-answer": "The phone rang but the call was never forwarded. Check the \"forward if no answer\" code on this phone.",
        busy: "The phone reported busy and didn't forward. Check the \"forward if busy\" code.",
        failed: "The test call couldn't be placed. Check the cell number.",
        canceled: "The test was cancelled.",
        completed: "The call ended without reaching the house number. Check the forwarding codes on this phone.",
      };
      if (await store.finishForwardingTest(test.id, "failed", null, detail[status.status] ?? `The test call ended (${status.status}) without forwarding.`)) {
        events.emit({ type: "forwarding.test", testId: test.id, memberId: test.memberId, status: "failed" });
      }
    }
    res.sendStatus(204);
  });

  /**
   * Voicemail only starts after a spoken notice that the message will be recorded.
   * Nothing else about a call is ever recorded.
   */
  function voicemail(householdName: string, memberName: string | null) {
    const who = memberName
      ? `${memberName} isn't available right now.`
      : `You've reached the ${householdName} household. Nobody is available right now.`;
    return provider.voicemail({
      greeting: `${who} Please leave a message after the tone. Your message will be recorded and can be heard by anyone in the household.`,
      maxSeconds: cfg.voicemailMaxSeconds,
      transcribe: cfg.voicemailTranscribe,
      afterRecordUrl: url("/voicemail-complete"),
      recordingStatusUrl: url("/recording-status"),
      transcriptionUrl: url("/transcription"),
    });
  }

  return r;
}
