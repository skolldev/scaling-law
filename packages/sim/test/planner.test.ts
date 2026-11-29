import { describe, expect, it } from "vitest";
import { previewRun, recipeQuality, Sim, type RunSpec } from "../src/index.js";
import { baseContent } from "./helpers.js";

const content = baseContent();
const MIX = ["web_crawl", "code", "books_papers"];
// 3e9 params on 1.4e11 tokens: 6ND = 2.52e21 FLOPs.
const SPEC: RunSpec = { name: "P", params: 3e9, tokens: 1.4e11, data: MIX, checkpointEvery: 0.25, baseModelId: null };

function lab(startYear: number): Sim {
  const sim = Sim.create({ seed: "planner", content, startYear, startingCash: 5e8, incidentRate: 0, rival: false });
  sim.enqueue({ type: "buyChips", chip: "data_gpu_2", count: 100 });
  sim.run(1);
  return sim;
}

describe("run planner preview", () => {
  it("estimates compute, duration and data cost", () => {
    // 100 Data GPU 2: 4.8e14 FLOP/s for training, less 1% for checkpoints.
    const p = previewRun(lab(2017).state, content, SPEC);
    expect(p.flops).toBeCloseTo(2.52e21, -17);
    expect(p.months).toBeCloseTo(2.52e21 / (4.8e14 * 0.99) / 2_629_800, 6);
    expect(p.dataCost).toBeGreaterThan(0);
  });

  it("gives only a vague verdict before the lab knows scaling laws", () => {
    const sim = lab(2017);
    const first = previewRun(sim.state, content, SPEC);
    expect(first.knowledge).toBe("vague");
    expect(first.verdict).toBe("unknown");
    expect(first.curve).toBeNull();
    expect(first.quality).toBeNull();
    expect(first.capabilities).toBeNull();

    sim.enqueue({ type: "startRun", spec: SPEC });
    while (sim.state.lab.models.length === 0) sim.step();
    expect(previewRun(sim.state, content, { ...SPEC, params: 3e10, tokens: 1.4e12 }).verdict).toBe("better");
    expect(previewRun(sim.state, content, { ...SPEC, params: 3e9, tokens: 1.3e11 }).verdict).toBe("similar");
    expect(previewRun(sim.state, content, { ...SPEC, params: 3e8, tokens: 1.4e10 }).verdict).toBe("worse");
  });

  it("draws the quality curve and predicted capabilities after scaling laws", () => {
    const sim = lab(2020);
    const p = previewRun(sim.state, content, SPEC);
    expect(p.knowledge).toBe("curve");
    expect(p.curve).toHaveLength(11);
    const final = recipeQuality(content, { ...SPEC, techniques: sim.state.field.public });
    expect(p.quality).toBeCloseTo(final, 9);
    expect(p.curve![10]!.quality).toBeCloseTo(final, 9);
    expect(p.capabilities).toContain("fluent_text");
    expect(p.suggestion).toBeNull();
  });

  it("suggests the compute-optimal N and D after compute-optimal scaling", () => {
    const p = previewRun(lab(2022).state, content, SPEC);
    expect(p.knowledge).toBe("optimal");
    // Same compute at 20 tokens per parameter: N = sqrt(2.52e21 / 120).
    expect(p.suggestion!.params / Math.sqrt(2.52e21 / 120)).toBeCloseTo(1, 9);
    expect(p.suggestion!.tokens / p.suggestion!.params).toBeCloseTo(20, 9);
  });

  it("warns when the run repeats its data or cannot start", () => {
    const p = previewRun(lab(2017).state, content, { ...SPEC, tokens: 3e12, data: ["code"] });
    expect(p.warnings.some((w) => /repeats/.test(w))).toBe(true);
    const q = previewRun(lab(2017).state, content, { ...SPEC, data: [] });
    expect(q.problem).toMatch(/empty/);
  });
});
