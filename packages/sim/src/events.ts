import type { RunIncident } from "./lab.js";
import type { Role } from "./roles.js";

/**
 * Events describe what happened during a tick. They are outputs only: the
 * view, logs, telemetry and tests listen to them, but they never feed back
 * into the sim, and they are not saved.
 */
export type SimEvent =
  | { type: "dayStarted"; day: number }
  | { type: "monthStarted"; year: number; month: number }
  | { type: "yearStarted"; year: number }
  | { type: "staffHired"; staffId: number; name: string; role: Role }
  | { type: "staffFired"; staffId: number; name: string }
  | { type: "salariesPaid"; cents: number }
  | { type: "cashGranted"; cents: number }
  | { type: "commandRejected"; command: unknown; reason: string }
  | { type: "techniquePublic"; technique: string; how: "field" | "published" | "leaked" | "rival" }
  | { type: "researchCompleted"; technique: string }
  | { type: "bankrupt" }
  | { type: "runStarted"; name: string; flops: number }
  | { type: "runIncident"; kind: RunIncident }
  | { type: "runFinished"; modelId: number; name: string; quality: number; capabilities: string[] }
  | { type: "runCancelled"; name: string }
  | { type: "milestoneReached"; round: string; cents: number; equity: number; late: boolean }
  | { type: "fundingRaised"; round: string; cents: number; valuation: number }
  | { type: "gameEnded"; score: number }
  | { type: "rivalModelReleased"; rival: string; name: string; quality: number; capabilities: string[] };

export type SimEventType = SimEvent["type"];
export type EventOf<T extends SimEventType> = Extract<SimEvent, { type: T }>;

type Handler<E> = (event: E) => void;

export class EventBus {
  private readonly byType = new Map<SimEventType, Set<Handler<SimEvent>>>();
  private readonly any = new Set<Handler<SimEvent>>();

  /** Subscribes to one event type. Returns an unsubscribe function. */
  on<T extends SimEventType>(type: T, handler: Handler<EventOf<T>>): () => void {
    let handlers = this.byType.get(type);
    if (!handlers) {
      handlers = new Set();
      this.byType.set(type, handlers);
    }
    const h = handler as Handler<SimEvent>;
    handlers.add(h);
    return () => {
      handlers.delete(h);
    };
  }

  onAny(handler: Handler<SimEvent>): () => void {
    this.any.add(handler);
    return () => {
      this.any.delete(handler);
    };
  }

  emit(event: SimEvent): void {
    const handlers = this.byType.get(event.type);
    if (handlers) for (const h of handlers) h(event);
    for (const h of this.any) h(event);
  }
}
