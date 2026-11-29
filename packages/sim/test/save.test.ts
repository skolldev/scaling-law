import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadGame, migrations, readSaveVersion, SAVE_VERSION, saveGame, SaveError, Sim } from "../src/index.js";
import { baseContent } from "./helpers.js";

const content = baseContent();
const savesDir = resolve(dirname(fileURLToPath(import.meta.url)), "saves");

describe("save format", () => {
  it("round-trips the state exactly", () => {
    const sim = Sim.create({ seed: "roundtrip", content });
    sim.enqueue({ type: "hire", role: "product" }, 50);
    sim.run(500);
    const bytes = saveGame(sim.state);
    expect(readSaveVersion(bytes)).toBe(SAVE_VERSION);
    expect(loadGame(bytes)).toEqual(sim.state);
    expect(Buffer.from(saveGame(loadGame(bytes))).equals(Buffer.from(bytes))).toBe(true);
  });

  it("is compressed", () => {
    const sim = Sim.create({ seed: "size", content });
    const json = JSON.stringify(sim.state).length;
    expect(saveGame(sim.state).length).toBeLessThan(json / 2);
  });

  it("rejects files that are not saves, damaged saves and newer versions", () => {
    expect(() => loadGame(new TextEncoder().encode("hello world"))).toThrow(SaveError);
    const bytes = saveGame(Sim.create({ seed: "x", content }).state);
    const damaged = bytes.slice(0, 40);
    expect(() => loadGame(damaged)).toThrow(/damaged/);
    const newer = bytes.slice();
    newer[4] = 0xff;
    expect(() => loadGame(newer)).toThrow(/newer/);
  });
});

describe("save library", () => {
  const files = readdirSync(savesDir).filter((f) => f.endsWith(".slsave"));

  it("is not empty", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("v1 saves from M0 gain the field clock and a rival", () => {
    const state = loadGame(new Uint8Array(readFileSync(resolve(savesDir, "v1-m0.slsave"))));
    const sim = new Sim(state, content);
    const year = sim.state.clock.year;
    sim.run(1000); // several months in the prologue era
    for (const t of content.techniques.filter((x) => x.field_year <= year)) {
      expect(sim.state.field.public).toContain(t.id);
    }
    expect(sim.state.rival).not.toBeNull();
  });

  it("v2 saves from M1 keep their API price in cents per billion tokens", () => {
    const state = loadGame(new Uint8Array(readFileSync(resolve(savesDir, "v2-m1.slsave"))));
    // The fixture was saved at the M1 default of 2000 cents ($20) per million tokens.
    expect(state.lab.api.priceCentsPerBillion).toBe(2_000_000);
    expect(state.lab.api).not.toHaveProperty("priceCents");
    expect(state.rival).not.toHaveProperty("priceCents");
  });

  it("v3 saves move a post-training run into its own slot", () => {
    const run = { spec: { baseModelId: 4 } };
    const migrated = migrations[3]!({ lab: { run, models: [] } });
    expect(migrated.lab).toEqual({ run: null, postRun: run, models: [] });
    const pretrain = { spec: { baseModelId: null } };
    expect(migrations[3]!({ lab: { run: pretrain } }).lab).toEqual({ run: pretrain, postRun: null });
  });

  it("v5 saves give old models no report and old incidents no cost", () => {
    const run = { spec: { baseModelId: null }, incidents: [{ kind: "node_failure", month: 3 }] };
    const migrated = migrations[5]!({ lab: { run, postRun: null, models: [{ id: 1 }] } });
    expect(migrated.lab).toEqual({
      run: { ...run, incidents: [{ kind: "node_failure", month: 3, monthsLost: 0 }] },
      postRun: null,
      models: [{ id: 1, report: null }],
    });
  });

  it.each(files)("%s loads and keeps running", (file) => {
    const state = loadGame(new Uint8Array(readFileSync(resolve(savesDir, file))));
    const sim = new Sim(state, content);
    const tick = sim.tick;
    sim.run(1000);
    expect(sim.tick).toBe(tick + 1000);
  });
});
