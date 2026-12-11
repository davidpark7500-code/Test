/**
 * Normalizes a US phone number to E.164 (+1XXXXXXXXXX).
 * Returns null for anything we can't confidently normalize (short codes, "anonymous", client: URIs).
 */
export function toE164(input: string | undefined | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^\+[1-9]\d{6,14}$/.test(trimmed)) return trimmed;
  // Strip sip:/tel: wrappers Twilio sometimes passes through in ForwardedFrom.
  const unwrapped = trimmed.replace(/^(tel:|sip:)/i, "").replace(/@.*$/, "");
  const digits = unwrapped.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (unwrapped.startsWith("+") && digits.length >= 7 && digits.length <= 15) return `+${digits}`;
  return null;
}

export function sameNumber(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = toE164(a ?? null);
  const y = toE164(b ?? null);
  return x !== null && x === y;
}
