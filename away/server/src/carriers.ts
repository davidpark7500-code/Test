/**
 * Conditional call forwarding instructions for the major US carriers.
 * Each member dials these on their own phone to send unanswered calls to the house number.
 *
 * Confidence (December 2026):
 *  - T-Mobile: GSM codes listed on T-Mobile's own short-code page.        [Certain]
 *  - AT&T:     same GSM codes; AT&T's wireless pages don't list them.     [Likely]
 *  - Verizon:  *71 / *73 from Verizon's support page. Ring delay is fixed. [Certain]
 * Every guide ends with a live test call, because plans and phones vary.
 */
import { toE164 } from "./phone.js";

export const CARRIERS = ["att", "verizon", "tmobile"] as const;
export type CarrierId = (typeof CARRIERS)[number];

const ALIASES: Record<string, CarrierId> = {
  att: "att", "at&t": "att", "at and t": "att", cingular: "att",
  verizon: "verizon", vzw: "verizon", "verizon wireless": "verizon",
  tmobile: "tmobile", "t-mobile": "tmobile", "t mobile": "tmobile", tmo: "tmobile",
};

/** Normalizes user input ("AT&T", "T-Mobile"...) to a CarrierId, or null if it isn't one we support. */
export function parseCarrier(input: string | null | undefined): CarrierId | null {
  if (!input) return null;
  return ALIASES[input.trim().toLowerCase()] ?? null;
}

export interface DialStep {
  /** What the code does, in plain words. */
  label: string;
  /** Exactly what to type in the Phone app keypad, then press Call. */
  dial: string;
}

export interface ForwardingGuide {
  carrier: CarrierId;
  carrierName: string;
  houseNumber: string;
  enable: DialStep[];
  /** Codes that report whether forwarding is on (empty if the carrier has none). */
  check: DialStep[];
  disable: DialStep[];
  /** How long the member's own phone rings before the call is forwarded. */
  ringDelay: { configurable: boolean; seconds: number; note: string };
  /** Approximate worst case a caller waits before reaching voicemail. */
  estimatedCallerWaitSeconds: number;
  notes: string[];
  confidence: "certain" | "likely";
}

export const RING_DELAY_CHOICES = [5, 10, 15, 20, 25, 30] as const;
const DEFAULT_RING_DELAY = 15;

/**
 * Builds the guide for one member. `ringDelaySeconds` applies to AT&T/T-Mobile (5-30, multiples of 5).
 * `iPadRingSeconds` is the server's RING_TIMEOUT_SECONDS, used for the caller-wait estimate.
 */
export function forwardingGuide(
  carrier: CarrierId,
  houseNumber: string,
  opts: { ringDelaySeconds?: number; iPadRingSeconds: number },
): ForwardingGuide {
  const e164 = toE164(houseNumber);
  if (!e164 || !e164.startsWith("+1") || e164.length !== 12) throw new Error("houseNumber must be a US number");
  const eleven = e164.slice(1); // 1NXXNXXXXXX, the form GSM codes expect
  const ten = e164.slice(2);    // NXXNXXXXXX, the form Verizon expects

  if (carrier === "verizon") {
    // Verizon says forwarding kicks in after roughly 3-6 rings (~6s per ring); assume ~24s.
    const delay = 24;
    return {
      carrier, carrierName: "Verizon", houseNumber: e164,
      enable: [{ label: "Forward calls you don't answer, or when you're on another call", dial: `*71${ten}` }],
      check: [],
      disable: [{ label: "Turn off forwarding (back to Verizon voicemail)", dial: "*73" }],
      ringDelay: { configurable: false, seconds: delay, note: "Verizon forwards after about 3-6 rings. It can't be changed with a code." },
      estimatedCallerWaitSeconds: delay + opts.iPadRingSeconds,
      notes: [
        "Dial the code, press Call, and wait for the confirmation tone or message, then hang up.",
        "*71 covers unanswered and busy calls. Whether it also covers a phone that's off or out of signal isn't documented, so the test step checks it.",
        "While forwarding is on, missed calls go to the house voicemail, not your Verizon voicemail.",
      ],
      confidence: "certain",
    };
  }

  const delay = RING_DELAY_CHOICES.includes(opts.ringDelaySeconds as (typeof RING_DELAY_CHOICES)[number])
    ? (opts.ringDelaySeconds as number)
    : DEFAULT_RING_DELAY;
  const name = carrier === "att" ? "AT&T" : "T-Mobile";
  const notes = [
    "Dial each code and press Call. Wait for the 'Setting activation succeeded' message before the next one.",
    "While forwarding is on, missed calls go to the house voicemail, not your carrier voicemail.",
    "On these carriers your voicemail itself is a forwarding setting. Turning these codes off can leave missed calls with no voicemail at all. To get carrier voicemail back, call the carrier (611) if it doesn't return on its own.",
  ];
  if (carrier === "tmobile") {
    notes.push("Set the three codes separately. Don't use the combined **004* code: there are reports it can show success while not actually working.");
  }
  return {
    carrier, carrierName: name, houseNumber: e164,
    enable: [
      { label: `Forward if you don't answer within ${delay} seconds`, dial: `**61*${eleven}**${delay}#` },
      { label: "Forward if your phone is off or has no signal", dial: `**62*${eleven}#` },
      { label: "Forward if you're on another call", dial: `**67*${eleven}#` },
    ],
    check: [
      { label: "Check no-answer forwarding", dial: "*#61#" },
      { label: "Check no-signal forwarding", dial: "*#62#" },
      { label: "Check busy forwarding", dial: "*#67#" },
    ],
    disable: [
      { label: "Stop forwarding unanswered calls", dial: "##61#" },
      { label: "Stop forwarding when off or no signal", dial: "##62#" },
      { label: "Stop forwarding when busy", dial: "##67#" },
    ],
    ringDelay: {
      configurable: true, seconds: delay,
      note: "Your own phone rings this long first (5-30 seconds). Shorter gets callers to the iPad sooner but gives you less time to grab your phone.",
    },
    estimatedCallerWaitSeconds: delay + opts.iPadRingSeconds,
    notes,
    confidence: carrier === "tmobile" ? "certain" : "likely",
  };
}
