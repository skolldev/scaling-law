import {
  calendarDate,
  eraFor,
  loadContentOrThrow,
  loadGame,
  saveGame,
  setDebugChecks,
  Sim,
  TICKS_PER_SECOND_AT_1X,
  validateCommand,
  type SimEvent,
  type Speed,
} from "@scaling-law/sim";
import { baseContentFiles } from "../content.js";
import type { Frame, FromWorker, ToWorker } from "./protocol.js";

/**
 * Runs the sim off the UI thread. Owns real time: converts elapsed
 * milliseconds into fixed ticks at the chosen speed. The sim itself never
 * sees real time, which keeps it deterministic.
 */
// The client tsconfig uses DOM types; this is the worker's view of `self`.
const ctx = self as unknown as {
  postMessage(message: unknown, transfer: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
};

setDebugChecks(import.meta.env.DEV);

const content = loadContentOrThrow(baseContentFiles);
const traitNames = Object.fromEntries(content.traits.map((t) => [t.id, t.name]));

let sim: Sim | null = null;
let speed: Speed = 1;
let carry = 0;
let last = performance.now();
const MAX_TICKS_PER_LOOP = 240;

function post(msg: FromWorker, transfer: Transferable[] = []): void {
  ctx.postMessage(msg, transfer);
}

function frame(): Frame {
  const s = (sim as Sim).state;
  return {
    tick: s.clock.tick,
    speed,
    date: calendarDate(s.clock, content, s.settings.minGameDaysPerMonth),
    era: eraFor(content, s.clock.year).name,
    cash: s.cash,
    staff: s.staff.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      traits: p.traits,
      look: p.look,
      x: p.x,
      y: p.y,
      face: p.face,
      activity: p.activity,
    })),
  };
}

function start(next: Sim): void {
  sim = next;
  carry = 0;
  post({ type: "started", map: next.state.map, traitNames });
  post({ type: "frame", frame: frame() });
}

function loop(): void {
  const now = performance.now();
  const dt = Math.min(now - last, 250); // do not fast-forward after the tab sleeps
  last = now;
  if (sim && speed > 0) {
    carry += (dt / 1000) * TICKS_PER_SECOND_AT_1X * speed;
    const n = Math.min(Math.floor(carry), MAX_TICKS_PER_LOOP);
    carry -= Math.floor(carry);
    if (n > 0) {
      const events: SimEvent[] = [];
      for (let i = 0; i < n; i++) events.push(...sim.step());
      post({ type: "frame", frame: frame() });
      if (events.length > 0) post({ type: "events", events });
    }
  }
  setTimeout(loop, 1000 / 60);
}

ctx.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  try {
    switch (msg.type) {
      case "newGame":
        start(Sim.create({ seed: msg.seed, content, startYear: msg.startYear }));
        break;
      case "load":
        start(new Sim(loadGame(msg.bytes), content));
        break;
      case "save": {
        if (!sim) return;
        const bytes = saveGame(sim.state);
        post({ type: "saved", requestId: msg.requestId, bytes }, [bytes.buffer]);
        break;
      }
      case "speed":
        speed = msg.speed;
        if (sim) post({ type: "frame", frame: frame() });
        break;
      case "command": {
        const error = validateCommand(msg.command);
        if (error) throw new Error(error);
        sim?.enqueue(msg.command);
        break;
      }
    }
  } catch (err) {
    post({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};

loop();
