import type { Command } from "./commands.js";
import type { Content } from "./content/schema.js";
import { cos, exp, log, pow, sin } from "./dmath.js";
import { scalingLoss } from "./formulas.js";
import { Prng, seedPrng } from "./prng.js";
import { saveGame } from "./save.js";
import { Sim } from "./sim.js";

/**
 * The fixed scenario behind the M0 exit criterion "the same seed and command
 * list produce byte-identical saves on two machines and in two browser
 * engines". Node (tools/determinism) and the browser page
 * (packages/client/determinism.html) both run it and print the fingerprints;
 * CI compares them.
 */
export interface Scenario {
  seed: string;
  startYear: number;
  ticks: number;
  commands: { tick: number; command: Command }[];
}

export const DETERMINISM_SCENARIO: Scenario = {
  seed: "determinism-v2",
  startYear: 2011,
  ticks: 40_000,
  commands: [
    { tick: 5, command: { type: "hire", role: "researcher" } },
    // M1 lab systems: chips, research, runs with incidents, funding.
    { tick: 6, command: { type: "buyChips", chip: "gaming_gpu", count: 400 } },
    { tick: 7, command: { type: "queueResearch", technique: "deep_gpu_networks" } },
    { tick: 8, command: { type: "startRun", spec: { name: "Det 1", params: 5e7, tokens: 1e9, data: ["web_crawl", "books_papers"], checkpointEvery: 0.05, baseModelId: null } } },
    { tick: 9_001, command: { type: "setTrainShare", share: 0.6 } },
    { tick: 19_999, command: { type: "grantCash", cents: 3_000_000_000 } },
    { tick: 20_000, command: { type: "startRun", spec: { name: "Det 2", params: 2e8, tokens: 4e9, data: ["web_crawl", "code"], checkpointEvery: 0.1, baseModelId: null } } },
    { tick: 25_000, command: { type: "raiseFunding" } },
    { tick: 300, command: { type: "hire", role: "infra_engineer" } },
    { tick: 301, command: { type: "hire", role: "go_to_market" } },
    { tick: 2_000, command: { type: "fire", staffId: 2 } },
    { tick: 2_500, command: { type: "grantCash", cents: 12_345_678 } },
    { tick: 4_000, command: { type: "setTimeStretch", minGameDaysPerMonth: 2 } },
    { tick: 9_000, command: { type: "hire", role: "policy_safety" } },
    { tick: 9_000, command: { type: "fire", staffId: 999 } }, // rejected: no such id
    { tick: 15_000, command: { type: "setTimeStretch", minGameDaysPerMonth: 0 } },
    { tick: 22_000, command: { type: "hire", role: "ml_engineer" } },
    { tick: 30_000, command: { type: "fire", staffId: 1 } },
  ],
};

export function runScenario(content: Content, scenario: Scenario = DETERMINISM_SCENARIO): Sim {
  const sim = Sim.create({ seed: scenario.seed, content, startYear: scenario.startYear });
  for (const c of scenario.commands) sim.enqueue(c.command, c.tick);
  sim.run(scenario.ticks);
  return sim;
}

/** Two FNV-1a 32-bit hashes with different offsets, as 16 hex characters. */
export class Fingerprint {
  private h1 = 0x811c9dc5;
  private h2 = 0x01000193 ^ 0x5bd1e995;

  bytes(data: Uint8Array): this {
    for (let i = 0; i < data.length; i++) {
      const b = data[i] as number;
      this.h1 = Math.imul(this.h1 ^ b, 0x01000193) >>> 0;
      this.h2 = Math.imul(this.h2 ^ b, 0x01000193) >>> 0;
      this.h2 = (this.h2 ^ (this.h2 >>> 13)) >>> 0;
    }
    return this;
  }

  private readonly buf = new DataView(new ArrayBuffer(8));
  private readonly bufBytes = new Uint8Array(this.buf.buffer);

  /** Hashes the exact bits of a double. */
  number(n: number): this {
    this.buf.setFloat64(0, n, true);
    return this.bytes(this.bufBytes);
  }

  hex(): string {
    return this.h1.toString(16).padStart(8, "0") + this.h2.toString(16).padStart(8, "0");
  }
}

export function fingerprintBytes(bytes: Uint8Array): string {
  return new Fingerprint().bytes(bytes).hex();
}

/**
 * Hashes the bits of deterministic math over a spread of inputs. If any
 * engine disagrees by a single bit, this differs.
 */
export function mathFingerprint(samples = 20_000): string {
  const rng = new Prng(seedPrng("math-fingerprint"));
  const fp = new Fingerprint();
  for (let i = 0; i < samples; i++) {
    const u = rng.nextFloat();
    const wide = (u - 0.5) * 1400; // exp range
    const pos = exp((u - 0.5) * 100); // log/pow range, 1e-22 to 1e22
    const angle = (rng.nextFloat() - 0.5) * 2000;
    fp.number(rng.nextU32());
    fp.number(exp(wide));
    fp.number(log(pos));
    fp.number(pow(pos, (u - 0.3) * 3));
    fp.number(sin(angle));
    fp.number(cos(angle));
  }
  for (let e = 15; e <= 27; e += 0.25) {
    const flops = pow(10, e);
    const n = pow(flops / 120, 0.5);
    fp.number(scalingLoss(n, 20 * n));
  }
  return fp.hex();
}

export interface DeterminismReport {
  save: string;
  math: string;
  ticks: number;
  staff: number;
  cash: number;
  date: string;
}

export function determinismReport(content: Content): DeterminismReport {
  const sim = runScenario(content);
  const bytes = saveGame(sim.state);
  const c = sim.state.clock;
  return {
    save: fingerprintBytes(bytes),
    math: mathFingerprint(),
    ticks: c.tick,
    staff: sim.state.staff.length,
    cash: sim.state.cash,
    date: `${c.year}-${String(c.month + 1).padStart(2, "0")}`,
  };
}
