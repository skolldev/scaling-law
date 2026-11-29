/**
 * Runs the sim without a client. The base for balance bots (M1) and the
 * nightly long-save run (M3).
 *
 *   pnpm headless --ticks 10000 [--seed abc] [--start-year 2017]
 *                 [--commands replay.json] [--load in.slsave] [--save out.slsave]
 *
 * replay.json is a list of { "tick": number, "command": { ... } }.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  Sim,
  calendarDate,
  fingerprintBytes,
  formatCents,
  loadContentOrThrow,
  loadGame,
  saveGame,
  validateCommand,
  type Command,
  type SimEventType,
} from "@scaling-law/sim";
import { arg, parseArgs, readContentDirs, userPath } from "./repo.js";

const args = parseArgs(process.argv.slice(2));
const content = loadContentOrThrow(readContentDirs());
const ticks = Number(arg(args, "ticks") ?? 2880);

const load = arg(args, "load");
const sim = load
  ? new Sim(loadGame(new Uint8Array(readFileSync(userPath(load)))), content)
  : Sim.create({
      seed: arg(args, "seed") ?? "headless",
      content,
      startYear: Number(arg(args, "start-year") ?? 2011),
    });

const commandsFile = arg(args, "commands");
if (commandsFile) {
  const list = JSON.parse(readFileSync(userPath(commandsFile), "utf8")) as { tick: number; command: Command }[];
  for (const entry of list) {
    const error = validateCommand(entry.command);
    if (error) throw new Error(`bad command at tick ${entry.tick}: ${error}`);
    sim.enqueue(entry.command, entry.tick);
  }
}

const counts = new Map<SimEventType, number>();
sim.events.onAny((e) => counts.set(e.type, (counts.get(e.type) ?? 0) + 1));

const started = performance.now();
sim.run(ticks);
const ms = performance.now() - started;

const s = sim.state;
const d = calendarDate(s.clock, content, s.settings.minGameDaysPerMonth);
const bytes = saveGame(s);
console.log(`ticks      ${s.clock.tick} (${ticks} this run, ${(ms / Math.max(ticks, 1) * 1000).toFixed(1)} µs/tick)`);
console.log(`date       ${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")} day ${s.clock.day}`);
console.log(`cash       ${formatCents(s.cash)}`);
console.log(`staff      ${s.staff.length}`);
console.log(`events     ${[...counts].map(([k, v]) => `${k}=${v}`).join(" ") || "none"}`);
console.log(`save       ${bytes.length} bytes, fingerprint ${fingerprintBytes(bytes)}`);

const save = arg(args, "save");
if (save) {
  const path = userPath(save);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
  console.log(`saved to   ${path}`);
}
