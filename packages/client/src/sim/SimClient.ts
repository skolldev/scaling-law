import type { Command, OfficeMap, SimEvent, Speed } from "@scaling-law/sim";
import type { Frame, FromWorker, ToWorker } from "./protocol.js";

type Listener<T> = (value: T) => void;

/** UI-thread handle on the sim worker. */
export class SimClient {
  private readonly worker: Worker;
  private nextRequest = 1;
  private readonly pendingSaves = new Map<number, (bytes: Uint8Array) => void>();
  private readonly frameListeners = new Set<Listener<Frame>>();
  private readonly startListeners = new Set<Listener<{ map: OfficeMap; traitNames: Record<string, string> }>>();
  private readonly eventListeners = new Set<Listener<SimEvent[]>>();
  private readonly errorListeners = new Set<Listener<string>>();
  latest: Frame | null = null;
  map: OfficeMap | null = null;
  traitNames: Record<string, string> = {};

  constructor() {
    this.worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.receive(e.data);
    this.worker.onerror = (e) => this.errorListeners.forEach((l) => l(e.message));
  }

  private send(msg: ToWorker, transfer: Transferable[] = []): void {
    this.worker.postMessage(msg, transfer);
  }

  private receive(msg: FromWorker): void {
    switch (msg.type) {
      case "started":
        this.map = msg.map;
        this.traitNames = msg.traitNames;
        this.startListeners.forEach((l) => l(msg));
        break;
      case "frame":
        this.latest = msg.frame;
        this.frameListeners.forEach((l) => l(msg.frame));
        break;
      case "events":
        this.eventListeners.forEach((l) => l(msg.events));
        break;
      case "saved":
        this.pendingSaves.get(msg.requestId)?.(msg.bytes);
        this.pendingSaves.delete(msg.requestId);
        break;
      case "error":
        this.errorListeners.forEach((l) => l(msg.message));
        break;
    }
  }

  newGame(seed: string, startYear: number, startingCash?: number): void {
    this.send({ type: "newGame", seed, startYear, startingCash });
  }

  load(bytes: Uint8Array): void {
    this.send({ type: "load", bytes });
  }

  save(): Promise<Uint8Array> {
    const requestId = this.nextRequest++;
    return new Promise((resolve) => {
      this.pendingSaves.set(requestId, resolve);
      this.send({ type: "save", requestId });
    });
  }

  setSpeed(speed: Speed): void {
    this.send({ type: "speed", speed });
  }

  command(command: Command): void {
    this.send({ type: "command", command });
  }

  onFrame(l: Listener<Frame>): () => void {
    this.frameListeners.add(l);
    return () => this.frameListeners.delete(l);
  }

  onStart(l: Listener<{ map: OfficeMap; traitNames: Record<string, string> }>): () => void {
    this.startListeners.add(l);
    return () => this.startListeners.delete(l);
  }

  onEvents(l: Listener<SimEvent[]>): () => void {
    this.eventListeners.add(l);
    return () => this.eventListeners.delete(l);
  }

  onError(l: Listener<string>): () => void {
    this.errorListeners.add(l);
    return () => this.errorListeners.delete(l);
  }
}
