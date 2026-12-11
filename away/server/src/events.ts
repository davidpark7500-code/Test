import { EventEmitter } from "node:events";

/** Live updates pushed to paired iPads over Server-Sent Events (GET /api/events). */
export type HouseholdEvent =
  | { type: "call.updated"; callId: string }
  | { type: "message.received"; messageId: string; from: string }
  | { type: "message.updated"; messageId: string }
  | { type: "voicemail.new"; voicemailId: string }
  | { type: "forwarding.test"; testId: string; memberId: string; status: string }
  | { type: "household.updated" };

export class EventBus {
  private readonly emitter = new EventEmitter();
  constructor() { this.emitter.setMaxListeners(50); }
  emit(e: HouseholdEvent) { this.emitter.emit("event", e); }
  subscribe(fn: (e: HouseholdEvent) => void): () => void {
    this.emitter.on("event", fn);
    return () => this.emitter.off("event", fn);
  }
}
