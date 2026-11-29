import { describe, expect, it } from "vitest";
import {
  CHEAP_TO_SERVE_FACTOR,
  COMPUTE_OPTIMAL,
  OPTIMAL_TOKENS_PER_PARAM,
  planOptions,
  pretrainingTechniques,
  previewRun,
  recipeQuality,
  RULE_OF_THUMB_TOKENS_PER_PARAM,
  Sim,
  VAGUE_MARGIN,
  type PlanKind,
  type RunSpec,
} from "../src/index.js";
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
    const sim = lab(2022);
    const sim2022Techniques = () => pretrainingTechniques(content, sim.state.field.public);
    const p = previewRun(sim.state, content, SPEC);
    expect(p.knowledge).toBe("optimal");
    // Same compute, and at least as good as the published 20 tokens per parameter.
    const s = p.suggestion!;
    expect((6 * s.params * s.tokens) / 2.52e21).toBeCloseTo(1, 9);
    expect(s.tokens / s.params).toBeGreaterThanOrEqual(20);
    const techniques = sim2022Techniques();
    const at = (split: { params: number; tokens: number }) => recipeQuality(content, { ...split, techniques, data: MIX });
    expect(at(s)).toBeGreaterThanOrEqual(at({ params: Math.sqrt(2.52e21 / 120), tokens: 20 * Math.sqrt(2.52e21 / 120) }));
  });

  it("warns when the run repeats its data or cannot start", () => {
    const p = previewRun(lab(2017).state, content, { ...SPEC, tokens: 3e12, data: ["code"] });
    expect(p.warnings.some((w) => /repeats/.test(w))).toBe(true);
    const q = previewRun(lab(2017).state, content, { ...SPEC, data: [] });
    expect(q.problem).toMatch(/empty/);
  });
});

describe("plan options", () => {
  const input = (sim: Sim, budgetMonths = 3) => ({
    budgetMonths,
    data: MIX,
    checkpointEvery: 0.1,
    name: "P",
    year: sim.state.clock.year + (sim.state.clock.month - 1) / 12,
  });
  const byKind = (plan: NonNullable<ReturnType<typeof planOptions>>, kind: PlanKind) =>
    plan.options.find((o) => o.kind === kind)!;

  it("offers nothing without training compute", () => {
    const sim = Sim.create({ seed: "planner", content, startYear: 2017, startingCash: 5e8, incidentRate: 0, rival: false });
    expect(planOptions(sim.state, content, input(sim))).toBeNull();
  });

  it("spends the budget: best quality takes the budget, a quick test a quarter of it", () => {
    const sim = lab(2020);
    const plan = planOptions(sim.state, content, input(sim, 4))!;
    expect(plan.options.map((o) => o.kind)).toEqual(["best_quality", "cheap_to_serve", "quick_test"]);
    // Sizes are rounded to two figures, so months land within a few percent.
    expect(byKind(plan, "best_quality").months).toBeCloseTo(4, 0);
    expect(byKind(plan, "cheap_to_serve").months).toBeCloseTo(4, 0);
    expect(byKind(plan, "quick_test").months).toBeCloseTo(1, 0);
    expect(byKind(plan, "quick_test").quality.high).toBeLessThan(byKind(plan, "best_quality").quality.high);
  });

  it("uses the rule of thumb and a quality range before the lab knows more", () => {
    const sim = lab(2017);
    const plan = planOptions(sim.state, content, input(sim))!;
    expect(plan.knowledge).toBe("vague");
    const best = byKind(plan, "best_quality");
    expect(best.ruleOfThumb).toBe(true);
    expect(best.spec.tokens / best.spec.params).toBeCloseTo(RULE_OF_THUMB_TOKENS_PER_PARAM, 0);
    expect(best.quality.high - best.quality.low).toBeCloseTo(2 * VAGUE_MARGIN, 6);
  });

  it("gains quality once Compute-optimal scaling is known", () => {
    const sim = lab(2020);
    const before = planOptions(sim.state, content, input(sim))!;
    const view = { ...sim.state, field: { public: [...sim.state.field.public, COMPUTE_OPTIMAL] } };
    const after = planOptions(view, content, input(sim))!;
    expect(before.knowledge).toBe("curve");
    expect(after.knowledge).toBe("optimal");
    const b = byKind(before, "best_quality");
    const a = byKind(after, "best_quality");
    expect(a.ruleOfThumb).toBe(false);
    expect(a.spec.tokens / a.spec.params).toBeGreaterThanOrEqual(OPTIMAL_TOKENS_PER_PARAM * 0.9);
    expect(a.quality.low).toBeGreaterThan(b.quality.low);
    // The gain the planner reports matches the difference (up to rounding of sizes).
    expect(after.optimalGain).toBeGreaterThan(0);
    expect(Math.abs(a.quality.low - b.quality.low - after.optimalGain)).toBeLessThan(0.5);
    expect(before.optimalGain).toBeCloseTo(after.optimalGain, 6);
  });

  it("cheap to serve has a quarter of the serving cost for a few points of quality", () => {
    const sim = lab(2022);
    const plan = planOptions(sim.state, content, input(sim))!;
    const best = byKind(plan, "best_quality");
    const cheap = byKind(plan, "cheap_to_serve");
    expect(best.spec.params / cheap.spec.params).toBeCloseTo(CHEAP_TO_SERVE_FACTOR, 0);
    expect(cheap.tokensPerSecondPerChip / best.tokensPerSecondPerChip).toBeCloseTo(CHEAP_TO_SERVE_FACTOR, 1);
    expect(cheap.chipsToServe).toBeLessThanOrEqual(Math.ceil(best.chipsToServe / CHEAP_TO_SERVE_FACTOR) + 1);
    const lost = best.quality.low - cheap.quality.low;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThan(10);
    expect(plan.ownDemand).toBe(false);
    expect(plan.servingDemand).toBeGreaterThan(0);
  });
});
