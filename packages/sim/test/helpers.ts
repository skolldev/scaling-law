import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContentOrThrow, Sim, type Command, type Content, type ContentFile, type SimEvent } from "../src/index.js";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

export function baseContentFiles(): ContentFile[] {
  const dir = resolve(repoRoot, "data");
  return readdirSync(dir)
    .filter((n) => n.endsWith(".toml"))
    .sort()
    .map((n) => ({ path: `data/${n}`, text: readFileSync(resolve(dir, n), "utf8") }));
}

let cached: Content | undefined;
export function baseContent(): Content {
  cached ??= loadContentOrThrow(baseContentFiles());
  return cached;
}

export function newSim(seed = "lab", startYear = 2017, startingCashDollars = 5_000_000): Sim {
  return Sim.create({ seed, content: baseContent(), startYear, startingCash: startingCashDollars * 100 });
}

/** Runs until the calendar reaches the start of the given month. Returns all events. */
export function runUntil(sim: Sim, year: number, month = 0): SimEvent[] {
  const events: SimEvent[] = [];
  const target = year * 12 + month;
  while (sim.state.clock.year * 12 + sim.state.clock.month < target) events.push(...sim.step());
  return events;
}

/** Sends a command and runs the one tick that applies it. */
export function send(sim: Sim, command: Command): SimEvent[] {
  sim.enqueue(command);
  return sim.step();
}
