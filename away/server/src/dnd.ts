/**
 * Do Not Disturb: during quiet hours, calls go straight to voicemail without ringing the iPad,
 * except favorites and anyone calling twice within a few minutes (like iOS "Repeated Calls").
 * Evaluated on the server, so it works even if the iPad is asleep or offline.
 */
export interface DndSettings {
  /** Scheduled quiet hours on/off. */
  enabled: boolean;
  /** "HH:MM", 24h, household time zone. May wrap past midnight (22:00 → 07:00). */
  start: string;
  end: string;
  allowFavorites: boolean;
  allowRepeatCallers: boolean;
  /** Manual "quiet until" override (ISO time), independent of the schedule. */
  quietUntil: string | null;
}

export const DEFAULT_DND: DndSettings = {
  enabled: false,
  start: "22:00",
  end: "07:00",
  allowFavorites: true,
  allowRepeatCallers: true,
  quietUntil: null,
};

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function validateDnd(input: unknown): DndSettings {
  const d = { ...DEFAULT_DND, ...(typeof input === "object" && input ? input : {}) } as DndSettings;
  if (!HHMM.test(d.start) || !HHMM.test(d.end)) throw new Error("start and end must be HH:MM (24-hour)");
  if (d.quietUntil !== null && Number.isNaN(Date.parse(d.quietUntil))) throw new Error("quietUntil must be an ISO date or null");
  return {
    enabled: Boolean(d.enabled), start: d.start, end: d.end,
    allowFavorites: Boolean(d.allowFavorites), allowRepeatCallers: Boolean(d.allowRepeatCallers),
    quietUntil: d.quietUntil,
  };
}

/** Minutes since midnight in the given IANA time zone. */
export function localMinutes(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function isQuietNow(dnd: DndSettings, timeZone: string, now = new Date()): boolean {
  if (dnd.quietUntil && Date.parse(dnd.quietUntil) > now.getTime()) return true;
  if (!dnd.enabled) return false;
  const t = localMinutes(now, timeZone);
  const start = toMinutes(dnd.start);
  const end = toMinutes(dnd.end);
  if (start === end) return true; // all day
  return start < end ? t >= start && t < end : t >= start || t < end;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
