import type { Attribution, Member } from "./store.js";
import { sameNumber, toE164 } from "./phone.js";

export interface InboundCallParams {
  From?: string;
  To?: string;
  /** Set by Twilio when the carrier passes a diversion header. US mobile carriers do NOT always send it. */
  ForwardedFrom?: string;
}

export interface AttributionResult {
  attribution: Attribution;
  member: Member | null;
  forwardedFrom: string | null;
}

/**
 * Works out whose cell phone forwarded this call to the house number.
 *
 * Order of trust:
 *  1. `To` is a member's dedicated Twilio number: certain (that number only receives that member's forwards).
 *  2. `ForwardedFrom` matches a member's cell: reliable when present.
 *  3. `ForwardedFrom` present but unknown: forwarded from a number we don't know.
 *  4. Nothing: someone dialed the house number directly.
 */
export function attributeCall(params: InboundCallParams, members: Member[]): AttributionResult {
  const forwardedFrom = toE164(params.ForwardedFrom);

  const byDedicated = members.find((m) => m.dedicatedNumber && sameNumber(m.dedicatedNumber, params.To));
  if (byDedicated) return { attribution: "dedicated", member: byDedicated, forwardedFrom };

  if (forwardedFrom) {
    const byCell = members.find((m) => sameNumber(m.cellNumber, forwardedFrom));
    if (byCell) return { attribution: "forwarded", member: byCell, forwardedFrom };
    return { attribution: "unknown-forward", member: null, forwardedFrom };
  }

  return { attribution: "direct", member: null, forwardedFrom: null };
}
