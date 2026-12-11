import type { Client, Row } from "@libsql/client";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { parseCarrier } from "./carriers.js";
import { DEFAULT_DND, type DndSettings, isValidTimeZone, validateDnd } from "./dnd.js";
import { toE164 } from "./phone.js";

// ---------- types ----------

export interface Member {
  id: string;
  name: string;
  cellNumber: string;
  /** Optional per-member cloud number. Gives reliable attribution when the carrier drops ForwardedFrom. */
  dedicatedNumber: string | null;
  carrier: string | null;
  ringsIpad: boolean;
  /** Shown on Home Mode. Set by tapping the member's photo. */
  isHome: boolean;
  hasPhoto: boolean;
}

export type Attribution = "forwarded" | "dedicated" | "unknown-forward" | "direct" | "outbound";
export type CallStatus = "ringing" | "answered" | "missed" | "voicemail" | "declined" | "completed" | "failed";

export interface CallLogEntry {
  sid: string;
  direction: "inbound" | "outbound";
  from: string | null;
  to: string | null;
  forwardedFrom: string | null;
  memberId: string | null;
  memberName: string | null;
  attribution: Attribution;
  status: CallStatus;
  /** Why it didn't ring, e.g. "dnd", "member-off", "busy". */
  note: string | null;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  hasVoicemail: boolean;
  seen: boolean;
}

export interface Voicemail {
  id: string;
  callSid: string;
  from: string | null;
  memberId: string | null;
  memberName: string | null;
  recordingUrl: string;
  durationSeconds: number | null;
  transcription: string | null;
  transcriptionStatus: string | null;
  createdAt: string;
  listenedAt: string | null;
}

export interface MessageMedia {
  contentType: string;
  /** Provider URL (inbound) or our public media URL (outbound). Never sent to the iPad. */
  url: string;
}

export interface Message {
  id: string;
  providerId: string | null;
  direction: "inbound" | "outbound";
  otherNumber: string;
  houseNumber: string | null;
  body: string;
  media: MessageMedia[];
  status: string;
  error: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface Thread {
  otherNumber: string;
  lastMessage: Omit<Message, "media"> & { mediaCount: number };
  unreadCount: number;
}

export interface Favorite { number: string; name: string }

export interface HouseholdSettings {
  householdName: string;
  sharedNumber: string | null;
  timezone: string;
  dnd: DndSettings;
  onboardingComplete: boolean;
  /** For weather. Set from the iPad's location (rounded to ~1 km) or by hand. */
  location: Location | null;
  glance: GlanceSettings;
  /** Show who texted / the first words on the lock screen. Off: "New text to the house number". */
  notifyPreviews: boolean;
}

export interface Location { latitude: number; longitude: number; label: string | null }
export interface GlanceSettings { weather: boolean; news: boolean; newsSources: string[] }
export const DEFAULT_GLANCE: GlanceSettings = { weather: true, news: false, newsSources: ["npr"] };

export interface ForwardingTest {
  id: string;
  memberId: string;
  callId: string | null;
  /** pending → passed | failed */
  status: "pending" | "passed" | "failed";
  /** For passed tests: forwarded | dedicated | unknown-forward | direct (direct = forwarding works, attribution doesn't) */
  attribution: string | null;
  detail: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export class ValidationError extends Error {}

export interface StoreOptions {
  /** Household size limit. Away is designed for 1-6 people, each with their own Apple ID and number. */
  maxMembers?: number;
  /** Defaults used until the household changes them in the app. */
  defaults?: Partial<Pick<HouseholdSettings, "householdName" | "sharedNumber" | "timezone">>;
}

export const DEFAULT_MAX_MEMBERS = 6;

// ---------- helpers ----------

const now = () => new Date().toISOString();
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const s = (v: unknown) => (v == null ? null : String(v));
const n = (v: unknown) => (v == null ? null : Number(v));

function toMember(r: Row): Member {
  return {
    id: String(r.id),
    name: String(r.name),
    cellNumber: String(r.cell_number),
    dedicatedNumber: s(r.dedicated_number),
    carrier: s(r.carrier),
    ringsIpad: Number(r.rings_ipad) === 1,
    isHome: Number(r.is_home) === 1,
    hasPhoto: r.has_photo == null ? false : Number(r.has_photo) === 1,
  };
}

const MEMBER_COLUMNS = "id, name, cell_number, dedicated_number, carrier, rings_ipad, is_home, photo IS NOT NULL AS has_photo, created_at";

function toMessage(x: Row): Message {
  return {
    id: String(x.id),
    providerId: s(x.provider_id),
    direction: x.direction === "outbound" ? "outbound" : "inbound",
    otherNumber: String(x.other_number),
    houseNumber: s(x.house_number),
    body: String(x.body ?? ""),
    media: JSON.parse(String(x.media_json ?? "[]")) as MessageMedia[],
    status: String(x.status),
    error: s(x.error),
    createdAt: String(x.created_at),
    readAt: s(x.read_at),
  };
}

function normalizeCarrier(input: string | null | undefined): string | null {
  if (input == null || input === "") return null;
  const c = parseCarrier(input);
  if (!c) throw new ValidationError("carrier must be AT&T, Verizon or T-Mobile");
  return c;
}

// ---------- store ----------

export class Store {
  readonly maxMembers: number;
  private readonly defaults: { householdName: string; sharedNumber: string | null; timezone: string };

  constructor(readonly db: Client, opts: StoreOptions = {}) {
    this.maxMembers = opts.maxMembers ?? DEFAULT_MAX_MEMBERS;
    this.defaults = {
      householdName: opts.defaults?.householdName || "our",
      sharedNumber: toE164(opts.defaults?.sharedNumber ?? null),
      timezone: opts.defaults?.timezone && isValidTimeZone(opts.defaults.timezone) ? opts.defaults.timezone : "America/New_York",
    };
  }

  // ---------- settings ----------

  private async getSetting(key: string): Promise<string | null> {
    const r = await this.db.execute({ sql: "SELECT value FROM settings WHERE key = ?", args: [key] });
    return r.rows[0] ? String(r.rows[0].value) : null;
  }

  private async setSetting(key: string, value: string | null) {
    if (value === null) await this.db.execute({ sql: "DELETE FROM settings WHERE key = ?", args: [key] });
    else await this.db.execute({ sql: "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", args: [key, value] });
  }

  async getSettings(): Promise<HouseholdSettings> {
    const [name, number, tz, dnd, done, loc, glance, previews] = await Promise.all(
      ["householdName", "sharedNumber", "timezone", "dnd", "onboardingComplete", "location", "glance", "notifyPreviews"].map((k) => this.getSetting(k)),
    );
    return {
      householdName: name ?? this.defaults.householdName,
      sharedNumber: number ?? this.defaults.sharedNumber,
      timezone: tz ?? this.defaults.timezone,
      dnd: dnd ? validateDnd(JSON.parse(dnd)) : { ...DEFAULT_DND },
      onboardingComplete: done === "true",
      location: loc ? (JSON.parse(loc) as Location) : null,
      glance: glance ? { ...DEFAULT_GLANCE, ...(JSON.parse(glance) as GlanceSettings) } : { ...DEFAULT_GLANCE },
      notifyPreviews: previews === "true",
    };
  }

  async updateSettings(patch: Partial<HouseholdSettings>): Promise<HouseholdSettings> {
    if (patch.householdName !== undefined) {
      const name = String(patch.householdName).trim().slice(0, 40);
      if (!name) throw new ValidationError("householdName can't be empty");
      await this.setSetting("householdName", name);
    }
    if (patch.sharedNumber !== undefined) {
      const num = patch.sharedNumber ? toE164(patch.sharedNumber) : null;
      if (patch.sharedNumber && !num) throw new ValidationError("sharedNumber is not a valid phone number");
      if (num && (await this.listMembers()).some((m) => m.cellNumber === num || m.dedicatedNumber === num)) {
        throw new ValidationError("That number already belongs to a member");
      }
      await this.setSetting("sharedNumber", num);
    }
    if (patch.timezone !== undefined) {
      if (!isValidTimeZone(patch.timezone)) throw new ValidationError("timezone must be an IANA name like America/Chicago");
      await this.setSetting("timezone", patch.timezone);
    }
    if (patch.dnd !== undefined) {
      try {
        await this.setSetting("dnd", JSON.stringify(validateDnd(patch.dnd)));
      } catch (e) {
        throw new ValidationError((e as Error).message);
      }
    }
    if (patch.onboardingComplete !== undefined) await this.setSetting("onboardingComplete", String(Boolean(patch.onboardingComplete)));
    if (patch.location !== undefined) await this.setSetting("location", patch.location === null ? null : JSON.stringify(validateLocation(patch.location)));
    if (patch.glance !== undefined) await this.setSetting("glance", JSON.stringify(validateGlance(patch.glance)));
    if (patch.notifyPreviews !== undefined) await this.setSetting("notifyPreviews", String(Boolean(patch.notifyPreviews)));
    return this.getSettings();
  }

  // ---------- members ----------

  /**
   * Every number in the household must be distinct: the house number, each member's cell,
   * and each member's optional dedicated number. Otherwise attribution would be ambiguous.
   */
  private async assertNumbersFree(numbers: (string | null)[], exceptMemberId: string | null) {
    const others = (await this.listMembers()).filter((m) => m.id !== exceptMemberId);
    const taken = new Map<string, string>();
    const shared = (await this.getSettings()).sharedNumber;
    if (shared) taken.set(shared, "the house number");
    for (const m of others) {
      taken.set(m.cellNumber, `${m.name}'s cell`);
      if (m.dedicatedNumber) taken.set(m.dedicatedNumber, `${m.name}'s dedicated number`);
    }
    const seen = new Set<string>();
    for (const num of numbers) {
      if (!num) continue;
      if (taken.has(num)) throw new ValidationError(`${num} is already used as ${taken.get(num)}`);
      if (seen.has(num)) throw new ValidationError("A member's cell and dedicated number must be different");
      seen.add(num);
    }
  }

  async listMembers(): Promise<Member[]> {
    const r = await this.db.execute(`SELECT ${MEMBER_COLUMNS} FROM members ORDER BY created_at`);
    return r.rows.map(toMember);
  }

  async getMember(id: string): Promise<Member | null> {
    const r = await this.db.execute({ sql: `SELECT ${MEMBER_COLUMNS} FROM members WHERE id = ?`, args: [id] });
    return r.rows[0] ? toMember(r.rows[0]) : null;
  }

  async addMember(input: { name: string; cellNumber: string; dedicatedNumber?: string | null; carrier?: string | null }): Promise<Member> {
    const cell = toE164(input.cellNumber);
    if (!cell) throw new ValidationError("cellNumber must be a valid US phone number");
    const dedicated = input.dedicatedNumber ? toE164(input.dedicatedNumber) : null;
    if (input.dedicatedNumber && !dedicated) throw new ValidationError("dedicatedNumber is not a valid phone number");
    const name = input.name?.trim();
    if (!name) throw new ValidationError("name is required");
    if ((await this.listMembers()).length >= this.maxMembers) {
      throw new ValidationError(`A household can have at most ${this.maxMembers} members`);
    }
    await this.assertNumbersFree([cell, dedicated], null);
    const carrier = normalizeCarrier(input.carrier);
    const id = randomUUID();
    await this.db.execute({
      sql: `INSERT INTO members (id, name, cell_number, dedicated_number, carrier, rings_ipad, is_home, created_at)
            VALUES (?, ?, ?, ?, ?, 1, 1, ?)`,
      args: [id, name.slice(0, 40), cell, dedicated, carrier, now()],
    });
    return (await this.getMember(id))!;
  }

  async updateMember(
    id: string,
    patch: Partial<Pick<Member, "name" | "cellNumber" | "dedicatedNumber" | "carrier" | "ringsIpad" | "isHome">>,
  ): Promise<Member | null> {
    const m = await this.getMember(id);
    if (!m) return null;
    const cell = patch.cellNumber !== undefined ? toE164(patch.cellNumber) : m.cellNumber;
    if (!cell) throw new ValidationError("cellNumber must be a valid US phone number");
    const dedicated = patch.dedicatedNumber !== undefined ? (patch.dedicatedNumber ? toE164(patch.dedicatedNumber) : null) : m.dedicatedNumber;
    if (patch.dedicatedNumber && !dedicated) throw new ValidationError("dedicatedNumber is not a valid phone number");
    await this.assertNumbersFree([cell, dedicated], id);
    await this.db.execute({
      sql: "UPDATE members SET name = ?, cell_number = ?, dedicated_number = ?, carrier = ?, rings_ipad = ?, is_home = ? WHERE id = ?",
      args: [
        patch.name?.trim().slice(0, 40) || m.name, cell, dedicated,
        patch.carrier !== undefined ? normalizeCarrier(patch.carrier) : m.carrier,
        (patch.ringsIpad ?? m.ringsIpad) ? 1 : 0, (patch.isHome ?? m.isHome) ? 1 : 0, id,
      ],
    });
    return this.getMember(id);
  }

  async removeMember(id: string): Promise<boolean> {
    const r = await this.db.execute({ sql: "DELETE FROM members WHERE id = ?", args: [id] });
    return r.rowsAffected > 0;
  }

  async setMemberPhoto(id: string, data: Buffer | null, contentType: string | null): Promise<boolean> {
    const r = await this.db.execute({ sql: "UPDATE members SET photo = ?, photo_type = ? WHERE id = ?", args: [data, contentType, id] });
    return r.rowsAffected > 0;
  }

  async getMemberPhoto(id: string): Promise<{ data: Buffer; contentType: string } | null> {
    const r = await this.db.execute({ sql: "SELECT photo, photo_type FROM members WHERE id = ? AND photo IS NOT NULL", args: [id] });
    const x = r.rows[0];
    return x ? { data: Buffer.from(x.photo as ArrayBuffer), contentType: String(x.photo_type ?? "image/jpeg") } : null;
  }

  // ---------- pairing & devices ----------

  /** Creates a 6-digit one-time code, valid for `ttlMinutes`. Only the hash is stored. */
  async createPairingCode(ttlMinutes = 10): Promise<{ code: string; expiresAt: string }> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000).toISOString();
    await this.db.execute({
      sql: "INSERT OR REPLACE INTO pairing_codes (code_hash, expires_at, used_at) VALUES (?, ?, NULL)",
      args: [sha256(code), expiresAt],
    });
    return { code, expiresAt };
  }

  /** Exchanges a pairing code for a long-lived device token. Returns null if the code is invalid, used or expired. */
  async redeemPairingCode(code: string, deviceName: string): Promise<{ deviceId: string; deviceToken: string } | null> {
    const r = await this.db.execute({
      sql: "UPDATE pairing_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?",
      args: [now(), sha256(code.trim()), now()],
    });
    if (r.rowsAffected !== 1) return null;
    const deviceId = randomUUID();
    const deviceToken = randomBytes(32).toString("base64url");
    await this.db.execute({
      sql: "INSERT INTO devices (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)",
      args: [deviceId, deviceName.trim().slice(0, 80) || "iPad", sha256(deviceToken), now()],
    });
    return { deviceId, deviceToken };
  }

  async deviceForToken(token: string): Promise<{ id: string; name: string } | null> {
    const r = await this.db.execute({ sql: "SELECT id, name FROM devices WHERE token_hash = ?", args: [sha256(token)] });
    const row = r.rows[0];
    if (!row) return null;
    await this.db.execute({ sql: "UPDATE devices SET last_seen_at = ? WHERE id = ?", args: [now(), row.id] });
    return { id: String(row.id), name: String(row.name) };
  }

  /** The iPad's Apple push token for lock-screen alerts. `env` is "development" (Xcode builds) or "production". */
  async setDeviceApns(deviceId: string, token: string | null, env: "development" | "production") {
    await this.db.execute({ sql: "UPDATE devices SET apns_token = ?, apns_env = ? WHERE id = ?", args: [token, token ? env : null, deviceId] });
  }

  async apnsTargets(): Promise<{ deviceId: string; token: string; env: "development" | "production" }[]> {
    const r = await this.db.execute("SELECT id, apns_token, apns_env FROM devices WHERE apns_token IS NOT NULL");
    return r.rows.map((x) => ({ deviceId: String(x.id), token: String(x.apns_token), env: x.apns_env === "production" ? "production" : "development" }));
  }

  async clearApnsToken(token: string) {
    await this.db.execute({ sql: "UPDATE devices SET apns_token = NULL, apns_env = NULL WHERE apns_token = ?", args: [token] });
  }

  async listDevices() {
    const r = await this.db.execute("SELECT id, name, created_at, last_seen_at FROM devices ORDER BY created_at");
    return r.rows.map((x) => ({ id: String(x.id), name: String(x.name), createdAt: String(x.created_at), lastSeenAt: s(x.last_seen_at) }));
  }

  async revokeDevice(id: string): Promise<boolean> {
    const r = await this.db.execute({ sql: "DELETE FROM devices WHERE id = ?", args: [id] });
    return r.rowsAffected > 0;
  }

  // ---------- calls ----------

  async recordCallStart(c: {
    sid: string; direction: "inbound" | "outbound"; from: string | null; to: string | null;
    forwardedFrom: string | null; memberId: string | null; attribution: Attribution; note?: string | null;
  }) {
    await this.db.execute({
      sql: `INSERT OR IGNORE INTO calls (sid, direction, from_number, to_number, forwarded_from, member_id, attribution, status, note, started_at, seen_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'ringing', ?, ?, ?)`,
      // Outgoing calls were placed from the iPad, so they're already "seen".
      args: [c.sid, c.direction, c.from, c.to, c.forwardedFrom, c.memberId, c.attribution, c.note ?? null, now(), c.direction === "outbound" ? now() : null],
    });
  }

  async updateCallStatus(sid: string, status: CallStatus, durationSeconds?: number | null, note?: string | null) {
    const ended = status === "ringing" || status === "answered" ? null : now();
    await this.db.execute({
      sql: `UPDATE calls SET status = ?, ended_at = COALESCE(?, ended_at), duration_seconds = COALESCE(?, duration_seconds),
                             note = COALESCE(?, note),
                             seen_at = CASE WHEN ? IN ('completed', 'answered') THEN COALESCE(seen_at, ?) ELSE seen_at END
            WHERE sid = ?`,
      args: [status, ended, durationSeconds ?? null, note ?? null, status, now(), sid],
    });
  }

  async getCall(sid: string) {
    const r = await this.db.execute({ sql: "SELECT * FROM calls WHERE sid = ?", args: [sid] });
    return r.rows[0] ?? null;
  }

  /** True if this number called the house within the last `minutes` (DND "repeated calls" bypass). */
  async calledRecently(number: string, minutes: number, exceptSid: string): Promise<boolean> {
    const since = new Date(Date.now() - minutes * 60_000).toISOString();
    const r = await this.db.execute({
      sql: "SELECT 1 FROM calls WHERE direction = 'inbound' AND from_number = ? AND started_at >= ? AND sid != ? LIMIT 1",
      args: [number, since, exceptSid],
    });
    return r.rows.length > 0;
  }

  async listCalls(limit = 50): Promise<CallLogEntry[]> {
    const r = await this.db.execute({
      sql: `SELECT c.*, m.name AS member_name,
                   EXISTS(SELECT 1 FROM voicemails v WHERE v.call_sid = c.sid) AS has_voicemail
            FROM calls c LEFT JOIN members m ON m.id = c.member_id
            ORDER BY c.started_at DESC LIMIT ?`,
      args: [Math.min(Math.max(limit || 50, 1), 200)],
    });
    return r.rows.map((x) => ({
      sid: String(x.sid),
      direction: x.direction === "outbound" ? "outbound" : "inbound",
      from: s(x.from_number),
      to: s(x.to_number),
      forwardedFrom: s(x.forwarded_from),
      memberId: s(x.member_id),
      memberName: s(x.member_name),
      attribution: String(x.attribution) as Attribution,
      status: String(x.status) as CallStatus,
      note: s(x.note),
      startedAt: String(x.started_at),
      endedAt: s(x.ended_at),
      durationSeconds: n(x.duration_seconds),
      hasVoicemail: Number(x.has_voicemail) === 1,
      seen: x.seen_at != null,
    }));
  }

  async markCallsSeen() {
    await this.db.execute({ sql: "UPDATE calls SET seen_at = ? WHERE seen_at IS NULL AND status != 'ringing'", args: [now()] });
  }

  // ---------- voicemail ----------

  async saveVoicemail(v: { id: string; callSid: string; recordingUrl: string; durationSeconds: number | null }) {
    const call = await this.getCall(v.callSid);
    await this.db.execute({
      sql: `INSERT INTO voicemails (id, call_sid, from_number, member_id, recording_url, duration_seconds, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET recording_url = excluded.recording_url, duration_seconds = excluded.duration_seconds`,
      args: [v.id, v.callSid, call ? s(call.from_number) : null, call ? s(call.member_id) : null, v.recordingUrl, v.durationSeconds, now()],
    });
    await this.updateCallStatus(v.callSid, "voicemail", null);
  }

  async saveTranscription(recordingSid: string, text: string | null, status: string) {
    await this.db.execute({
      sql: "UPDATE voicemails SET transcription = ?, transcription_status = ? WHERE id = ?",
      args: [text, status, recordingSid],
    });
  }

  async listVoicemails(limit = 50): Promise<Voicemail[]> {
    const r = await this.db.execute({
      sql: `SELECT v.*, m.name AS member_name FROM voicemails v LEFT JOIN members m ON m.id = v.member_id
            ORDER BY v.created_at DESC LIMIT ?`,
      args: [Math.min(Math.max(limit || 50, 1), 200)],
    });
    return r.rows.map((x) => ({
      id: String(x.id),
      callSid: String(x.call_sid),
      from: s(x.from_number),
      memberId: s(x.member_id),
      memberName: s(x.member_name),
      recordingUrl: String(x.recording_url),
      durationSeconds: n(x.duration_seconds),
      transcription: s(x.transcription),
      transcriptionStatus: s(x.transcription_status),
      createdAt: String(x.created_at),
      listenedAt: s(x.listened_at),
    }));
  }

  async getVoicemail(id: string): Promise<{ id: string; recordingUrl: string } | null> {
    const r = await this.db.execute({ sql: "SELECT id, recording_url FROM voicemails WHERE id = ?", args: [id] });
    const x = r.rows[0];
    return x ? { id: String(x.id), recordingUrl: String(x.recording_url) } : null;
  }

  async markVoicemailListened(id: string) {
    await this.db.execute({ sql: "UPDATE voicemails SET listened_at = COALESCE(listened_at, ?) WHERE id = ?", args: [now(), id] });
  }

  async deleteVoicemail(id: string): Promise<boolean> {
    const r = await this.db.execute({ sql: "DELETE FROM voicemails WHERE id = ?", args: [id] });
    return r.rowsAffected > 0;
  }

  // ---------- messages ----------

  async saveInboundMessage(m: { providerId: string; from: string; to: string | null; body: string; media: MessageMedia[] }): Promise<Message> {
    const id = randomUUID();
    await this.db.execute({
      sql: `INSERT INTO messages (id, provider_id, direction, other_number, house_number, body, media_json, status, created_at)
            VALUES (?, ?, 'inbound', ?, ?, ?, ?, 'received', ?) ON CONFLICT(provider_id) DO NOTHING`,
      args: [id, m.providerId, m.from, m.to, m.body, JSON.stringify(m.media), now()],
    });
    const r = await this.db.execute({ sql: "SELECT * FROM messages WHERE provider_id = ?", args: [m.providerId] });
    return toMessage(r.rows[0]);
  }

  async createOutboundMessage(m: { to: string; from: string; body: string; media: MessageMedia[] }): Promise<Message> {
    const id = randomUUID();
    await this.db.execute({
      sql: `INSERT INTO messages (id, direction, other_number, house_number, body, media_json, status, created_at, read_at)
            VALUES (?, 'outbound', ?, ?, ?, ?, 'sending', ?, ?)`,
      args: [id, m.to, m.from, m.body, JSON.stringify(m.media), now(), now()],
    });
    return (await this.getMessage(id))!;
  }

  async setMessageSent(id: string, providerId: string, status: string) {
    await this.db.execute({ sql: "UPDATE messages SET provider_id = ?, status = ? WHERE id = ?", args: [providerId, status, id] });
  }

  async setMessageFailed(id: string, error: string) {
    await this.db.execute({ sql: "UPDATE messages SET status = 'failed', error = ? WHERE id = ?", args: [error.slice(0, 300), id] });
  }

  /** Delivery updates from the provider. Returns the message id, if we know the message. */
  async updateMessageStatus(providerId: string, status: string, error: string | null): Promise<string | null> {
    const r = await this.db.execute({ sql: "UPDATE messages SET status = ?, error = COALESCE(?, error) WHERE provider_id = ? RETURNING id", args: [status, error, providerId] });
    return r.rows[0] ? String(r.rows[0].id) : null;
  }

  async getMessage(id: string): Promise<Message | null> {
    const r = await this.db.execute({ sql: "SELECT * FROM messages WHERE id = ?", args: [id] });
    return r.rows[0] ? toMessage(r.rows[0]) : null;
  }

  async listThreads(limit = 100): Promise<Thread[]> {
    const r = await this.db.execute({
      sql: `SELECT m.*,
                   (SELECT COUNT(*) FROM messages u WHERE u.other_number = m.other_number AND u.direction = 'inbound' AND u.read_at IS NULL) AS unread
            FROM messages m
            WHERE m.created_at = (SELECT MAX(created_at) FROM messages x WHERE x.other_number = m.other_number)
            GROUP BY m.other_number
            ORDER BY m.created_at DESC LIMIT ?`,
      args: [limit],
    });
    return r.rows.map((x) => {
      const { media, ...msg } = toMessage(x);
      return { otherNumber: msg.otherNumber, lastMessage: { ...msg, mediaCount: media.length }, unreadCount: Number(x.unread) };
    });
  }

  async threadMessages(otherNumber: string, limit = 200): Promise<Message[]> {
    const r = await this.db.execute({
      sql: "SELECT * FROM (SELECT * FROM messages WHERE other_number = ? ORDER BY created_at DESC LIMIT ?) ORDER BY created_at ASC",
      args: [otherNumber, limit],
    });
    return r.rows.map(toMessage);
  }

  async markThreadRead(otherNumber: string) {
    await this.db.execute({
      sql: "UPDATE messages SET read_at = ? WHERE other_number = ? AND direction = 'inbound' AND read_at IS NULL",
      args: [now(), otherNumber],
    });
  }

  // ---------- outbound MMS media (served publicly by unguessable token so the provider can fetch it) ----------

  async saveMedia(data: Buffer, contentType: string): Promise<{ id: string; token: string }> {
    const id = randomUUID();
    const token = randomBytes(24).toString("base64url");
    await this.db.execute({
      sql: "INSERT INTO media (id, token, content_type, data, created_at) VALUES (?, ?, ?, ?, ?)",
      args: [id, token, contentType, data, now()],
    });
    return { id, token };
  }

  async getMediaByToken(token: string): Promise<{ data: Buffer; contentType: string } | null> {
    const r = await this.db.execute({ sql: "SELECT data, content_type FROM media WHERE token = ?", args: [token] });
    const x = r.rows[0];
    return x ? { data: Buffer.from(x.data as ArrayBuffer), contentType: String(x.content_type) } : null;
  }

  // ---------- favorites (DND bypass) ----------

  async listFavorites(): Promise<Favorite[]> {
    const r = await this.db.execute("SELECT number, name FROM favorites ORDER BY name");
    return r.rows.map((x) => ({ number: String(x.number), name: String(x.name) }));
  }

  async replaceFavorites(list: Favorite[]): Promise<Favorite[]> {
    const clean = new Map<string, string>();
    for (const f of list ?? []) {
      const num = toE164(f?.number);
      if (!num) throw new ValidationError(`Not a valid phone number: ${f?.number}`);
      clean.set(num, String(f.name ?? "").trim().slice(0, 60) || num);
    }
    if (clean.size > 200) throw new ValidationError("At most 200 favorites");
    await this.db.batch([
      "DELETE FROM favorites",
      ...[...clean].map(([number, name]) => ({ sql: "INSERT INTO favorites (number, name, created_at) VALUES (?, ?, ?)", args: [number, name, now()] })),
    ], "write");
    return this.listFavorites();
  }

  async isFavorite(number: string | null): Promise<boolean> {
    if (!number) return false;
    const r = await this.db.execute({ sql: "SELECT 1 FROM favorites WHERE number = ?", args: [number] });
    return r.rows.length > 0;
  }

  // ---------- forwarding tests ----------

  async createForwardingTest(memberId: string): Promise<ForwardingTest> {
    const id = randomUUID();
    await this.db.execute({
      sql: "INSERT INTO forwarding_tests (id, member_id, status, started_at) VALUES (?, ?, 'pending', ?)",
      args: [id, memberId, now()],
    });
    return (await this.getForwardingTest(id))!;
  }

  async setForwardingTestCall(id: string, callId: string) {
    await this.db.execute({ sql: "UPDATE forwarding_tests SET call_id = ? WHERE id = ?", args: [callId, id] });
  }

  async getForwardingTest(id: string): Promise<ForwardingTest | null> {
    const r = await this.db.execute({ sql: "SELECT * FROM forwarding_tests WHERE id = ?", args: [id] });
    const x = r.rows[0];
    if (!x) return null;
    return {
      id: String(x.id), memberId: String(x.member_id), callId: s(x.call_id),
      status: String(x.status) as ForwardingTest["status"], attribution: s(x.attribution), detail: s(x.detail),
      startedAt: String(x.started_at), finishedAt: s(x.finished_at),
    };
  }

  async getForwardingTestByCall(callId: string): Promise<ForwardingTest | null> {
    const r = await this.db.execute({ sql: "SELECT id FROM forwarding_tests WHERE call_id = ?", args: [callId] });
    return r.rows[0] ? this.getForwardingTest(String(r.rows[0].id)) : null;
  }

  /** The most recent pending test started within `seconds`. */
  async pendingForwardingTest(seconds = 120): Promise<ForwardingTest | null> {
    const since = new Date(Date.now() - seconds * 1000).toISOString();
    const r = await this.db.execute({
      sql: "SELECT id FROM forwarding_tests WHERE status = 'pending' AND started_at >= ? ORDER BY started_at DESC LIMIT 1",
      args: [since],
    });
    return r.rows[0] ? this.getForwardingTest(String(r.rows[0].id)) : null;
  }

  /** Finishes a pending test. Returns false if it had already finished. */
  async finishForwardingTest(id: string, status: "passed" | "failed", attribution: string | null, detail: string): Promise<boolean> {
    const r = await this.db.execute({
      sql: "UPDATE forwarding_tests SET status = ?, attribution = ?, detail = ?, finished_at = ? WHERE id = ? AND status = 'pending'",
      args: [status, attribution, detail, now(), id],
    });
    return r.rowsAffected === 1;
  }

  // ---------- Home Mode summary ----------

  async summary() {
    const [calls, texts, vms] = await Promise.all([
      this.db.execute("SELECT COUNT(*) AS c FROM calls WHERE direction = 'inbound' AND status IN ('missed', 'voicemail', 'declined') AND seen_at IS NULL"),
      this.db.execute("SELECT COUNT(*) AS c FROM messages WHERE direction = 'inbound' AND read_at IS NULL"),
      this.db.execute("SELECT COUNT(*) AS c FROM voicemails WHERE listened_at IS NULL"),
    ]);
    return {
      missedCalls: Number(calls.rows[0].c),
      unreadTexts: Number(texts.rows[0].c),
      newVoicemails: Number(vms.rows[0].c),
    };
  }
}

export const NEWS_SOURCE_IDS = ["npr", "bbc-world", "bbc-us", "nyt"] as const;

function validateLocation(l: unknown): Location {
  const x = (l ?? {}) as Record<string, unknown>;
  const lat = Number(x.latitude), lon = Number(x.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new ValidationError("location needs latitude and longitude");
  }
  // ~1 km precision is plenty for weather and keeps the exact address out of the database.
  const round = (n: number) => Math.round(n * 100) / 100;
  const label = typeof x.label === "string" ? x.label.trim().slice(0, 60) || null : null;
  return { latitude: round(lat), longitude: round(lon), label };
}

function validateGlance(g: unknown): GlanceSettings {
  const x = (g ?? {}) as Record<string, unknown>;
  const sources = Array.isArray(x.newsSources) ? x.newsSources.map(String) : DEFAULT_GLANCE.newsSources;
  const bad = sources.filter((s) => !(NEWS_SOURCE_IDS as readonly string[]).includes(s));
  if (bad.length) throw new ValidationError(`Unknown news source: ${bad.join(", ")}. Choose from ${NEWS_SOURCE_IDS.join(", ")}.`);
  return {
    weather: x.weather === undefined ? DEFAULT_GLANCE.weather : Boolean(x.weather),
    news: x.news === undefined ? DEFAULT_GLANCE.news : Boolean(x.news),
    newsSources: [...new Set(sources)],
  };
}
