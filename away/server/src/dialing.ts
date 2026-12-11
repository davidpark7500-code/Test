/**
 * Which numbers the iPad may call or text. A wall-mounted iPad is easy to walk up to,
 * so outgoing calls are limited to ordinary US and Canadian numbers to prevent toll fraud.
 */
import { toE164 } from "./phone.js";

/** +1 area codes that are NOT the US or Canada (Caribbean etc.): international rates, common in fraud. */
const NON_US_CA_NANP = new Set([
  "242", "246", "264", "268", "284", "345", "441", "473", "649", "658", "664",
  "721", "758", "767", "784", "809", "829", "849", "868", "869", "876",
]);
/** Premium-rate and special prefixes. */
const PREMIUM = new Set(["900", "976"]);

export type DestinationCheck =
  | { ok: true; number: string }
  | { ok: false; reason: "emergency" | "invalid" | "not-us-canada" | "premium"; message: string };

export function checkDestination(input: string | null | undefined): DestinationCheck {
  const raw = (input ?? "").replace(/[^\d+]/g, "");
  if (/^(\+?1)?911$/.test(raw) || raw === "112") {
    return { ok: false, reason: "emergency", message: "This iPad can't call 911. Use a cell phone or landline for emergencies." };
  }
  const e164 = toE164(input);
  if (!e164 || !/^\+1[2-9]\d{2}[2-9]\d{6}$/.test(e164)) {
    return { ok: false, reason: "invalid", message: "That isn't a complete US or Canadian phone number." };
  }
  const area = e164.slice(2, 5);
  const exchange = e164.slice(5, 8);
  if (NON_US_CA_NANP.has(area)) {
    return { ok: false, reason: "not-us-canada", message: "Calls outside the US and Canada aren't allowed from this iPad." };
  }
  if (PREMIUM.has(area) || exchange === "976") {
    return { ok: false, reason: "premium", message: "Premium-rate numbers aren't allowed from this iPad." };
  }
  return { ok: true, number: e164 };
}
