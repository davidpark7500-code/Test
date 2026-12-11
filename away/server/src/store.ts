import type { Client, Row } from "@libsql/client";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { parseCarrier } from "./carriers.js";
import { toE164 } from "./phone.js";

export interface Member {
  id: string;
  name: string;
  cellNumber: string;
  /** Optional per-member Twilio number. Gives reliable attribution when the carrier drops ForwardedFrom. */
  dedicatedNumber: string | null;
  carrier: string | null;
  ringsIpad: boolean;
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
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  hasVoicemail: boolean;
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

const now = () => new Date().toISOString();
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

function toMember(r: Row): Member {
  return {
    id: String(r.id),
    name: String(r.name),
    cellNumber: String(r.cell_number),
    dedicatedNumber: r.dedicated_number == null ? null : String(r.dedicated_number),
    carrier: r.carrier == null ? null : String(r.carrier),
    ringsIpad: Number(r.rings_ipad) === 1,
  };
}

const s = (v: unknown) => (v == null ? null : String(v));
const n = (v: unknown) => (v == null ? null : Number(v));

export interface StoreOptions {
  /** Household size limit. Away is designed for 1-6 people, each with their own Apple ID and number. */
  maxMembers?: number;
  /** The shared house number. A member's cell or dedicated number can't be the same number. */
  sharedNumber?: string | null;
}

export const DEFAULT_MAX_MEMBERS = 6;

export class Store {
  readonly maxMembers: number;
  private readonly sharedNumber: string | null;

  constructor(readonly db: Client, opts: StoreOptions = {}) {
    this.maxMembers = opts.maxMembers ?? DEFAULT_MAX_MEMBERS;
    this.sharedNumber = toE164(opts.sharedNumber ?? null);
  }

  /**
   * Every number in the household must be distinct: the house number, each member's cell,
   * and each member's optional dedicated number. Otherwise attribution would be ambiguous.
   */
  private async assertNumbersFree(numbers: (string | null)[], exceptMemberId: string | null) {
    const others = (await this.listMembers()).filter((m) => m.id !== exceptMemberId);
    const taken = new Map<string, string>();
    if (this.sharedNumber) taken.set(this.sharedNumber, "the house number");
    for (const m of others) {
      taken.set(m.cellNumber, `${m.name}'s cell`);
      if (m.dedicatedNumber) taken.set(m.dedicatedNumber, `${m.name}'s dedicated number`);
    }
    const seen = new Set<string>();
    for (const n of numbers) {
      if (!n) continue;
      if (taken.has(n)) throw new ValidationError(`${n} is already used as ${taken.get(n)}`);
      if (seen.has(n)) throw new ValidationError("A member's cell and dedicated number must be different");
      seen.add(n);
    }
  }

  // ---------- members ----------

  async listMembers(): Promise<Member[]> {
    const r = await this.db.execute("SELECT * FROM members ORDER BY created_at");
    return r.rows.map(toMember);
  }

  async getMember(id: string): Promise<Member | null> {
    const r = await this.db.execute({ sql: "SELECT * FROM members WHERE id = ?", args: [id] });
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
    try {
      await this.db.execute({
        sql: `INSERT INTO members (id, name, cell_number, dedicated_number, carrier, rings_ipad, created_at)
              VALUES (?, ?, ?, ?, ?, 1, ?)`,
        args: [id, name, cell, dedicated, carrier, now()],
      });
    } catch (e) {
      if (String(e).includes("UNIQUE")) throw new ValidationError("A member with that number already exists");
      throw e;
    }
    return (await this.getMember(id))!;
  }

  async updateMember(id: string, patch: Partial<Pick<Member, "name" | "cellNumber" | "dedicatedNumber" | "carrier" | "ringsIpad">>): Promise<Member | null> {
    const m = await this.getMember(id);
    if (!m) return null;
    const cell = patch.cellNumber !== undefined ? toE164(patch.cellNumber) : m.cellNumber;
    if (!cell) throw new ValidationError("cellNumber must be a valid US phone number");
    const dedicated = patch.dedicatedNumber !== undefined ? (patch.dedicatedNumber ? toE164(patch.dedicatedNumber) : null) : m.dedicatedNumber;
    if (patch.dedicatedNumber && !dedicated) throw new ValidationError("dedicatedNumber is not a valid phone number");
    await this.assertNumbersFree([cell, dedicated], id);
    await this.db.execute({
      sql: "UPDATE members SET name = ?, cell_number = ?, dedicated_number = ?, carrier = ?, rings_ipad = ? WHERE id = ?",
      args: [patch.name?.trim() || m.name, cell, dedicated, patch.carrier !== undefined ? normalizeCarrier(patch.carrier) : m.carrier, (patch.ringsIpad ?? m.ringsIpad) ? 1 : 0, id],
    });
    return this.getMember(id);
  }

  async removeMember(id: string): Promise<boolean> {
    const r = await this.db.execute({ sql: "DELETE FROM members WHERE id = ?", args: [id] });
    return r.rowsAffected > 0;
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
    const hash = sha256(code.trim());
    const r = await this.db.execute({
      sql: "UPDATE pairing_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?",
      args: [now(), hash, now()],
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
    forwardedFrom: string | null; memberId: string | null; attribution: Attribution;
  }) {
    await this.db.execute({
      sql: `INSERT OR IGNORE INTO calls (sid, direction, from_number, to_number, forwarded_from, member_id, attribution, status, started_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'ringing', ?)`,
      args: [c.sid, c.direction, c.from, c.to, c.forwardedFrom, c.memberId, c.attribution, now()],
    });
  }

  async updateCallStatus(sid: string, status: CallStatus, durationSeconds?: number | null) {
    const ended = status === "ringing" || status === "answered" ? null : now();
    await this.db.execute({
      sql: `UPDATE calls SET status = ?, ended_at = COALESCE(?, ended_at), duration_seconds = COALESCE(?, duration_seconds) WHERE sid = ?`,
      args: [status, ended, durationSeconds ?? null, sid],
    });
  }

  async getCall(sid: string) {
    const r = await this.db.execute({ sql: "SELECT * FROM calls WHERE sid = ?", args: [sid] });
    return r.rows[0] ?? null;
  }

  async listCalls(limit = 50): Promise<CallLogEntry[]> {
    const r = await this.db.execute({
      sql: `SELECT c.*, m.name AS member_name,
                   EXISTS(SELECT 1 FROM voicemails v WHERE v.call_sid = c.sid) AS has_voicemail
            FROM calls c LEFT JOIN members m ON m.id = c.member_id
            ORDER BY c.started_at DESC LIMIT ?`,
      args: [Math.min(Math.max(limit, 1), 200)],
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
      startedAt: String(x.started_at),
      endedAt: s(x.ended_at),
      durationSeconds: n(x.duration_seconds),
      hasVoicemail: Number(x.has_voicemail) === 1,
    }));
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
      args: [Math.min(Math.max(limit, 1), 200)],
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
}

export class ValidationError extends Error {}

/** Carrier is optional; when given it must be one we have forwarding instructions for. */
function normalizeCarrier(input: string | null | undefined): string | null {
  if (input == null || input === "") return null;
  const c = parseCarrier(input);
  if (!c) throw new ValidationError("carrier must be AT&T, Verizon or T-Mobile");
  return c;
}
