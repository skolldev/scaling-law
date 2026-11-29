import { describe, expect, it } from "vitest";
import {
  COMPUTE_OPTIMAL,
  monthIndex,
  planOptions,
  postTrainingOffer,
  researchPayoff,
  Sim,
  type PayoffTag,
  type RunSpec,
} from "../src/index.js";
import { baseContent } from "./helpers.js";

const content = baseContent();
const MIX = ["web_crawl", "code", "books_papers"];

function lab(startYear: number, incidentRate = 0): Sim {
  const sim = Sim.create({ seed: "payoff", content, startYear, startingCash: 5e9, incidentRate, rival: false });
  sim.enqueue({ type: "buyChips", chip: "data_gpu_2", count: 100 });
  sim.run(1);
  return sim;
}

function now(sim: Sim): number {
  return monthIndex(sim.state.clock.year, sim.state.clock.month - 1);
}

function plan(sim: Sim) {
  return { budgetMonths: 3, data: MIX, checkpointEvery: 0.1, year: sim.state.clock.year };
}

function tag<K extends PayoffTag["kind"]>(tags: PayoffTag[], kind: K): Extract<PayoffTag, { kind: K }>[] {
  return tags.filter((t): t is Extract<PayoffTag, { kind: K }> => t.kind === kind);
}

function train(sim: Sim, spec: RunSpec): void {
  const before = sim.state.lab.models.length;
  sim.enqueue({ type: "startRun", spec });
  for (let i = 0; i < 200_000 && sim.state.lab.models.length === before; i++) sim.step();
}

describe("research payoff tags", () => {
  it("the quality tag matches what the planner gains with the technique", () => {
    const sim = lab(2020);
    const tags = researchPayoff(sim.state, content, COMPUTE_OPTIMAL, { plan: plan(sim), nowMonth: now(sim), pointsPerMonth: 10 });
    const gain = planOptions(sim.state, content, { ...plan(sim), name: "" })!.optimalGain;
    const [quality] = tag(tags, "quality");
    expect(quality!.points).toBeGreaterThan(1);
    expect(Math.abs(quality!.points - gain)).toBeLessThan(0.5);
    expect(tag(tags, "planner")).toEqual([{ kind: "planner", what: "best_split" }]);
  });

  it("says the same after research as before", () => {
    const sim = lab(2020);
    const input = { plan: plan(sim), nowMonth: now(sim), pointsPerMonth: 10 };
    const before = researchPayoff(sim.state, content, COMPUTE_OPTIMAL, input);
    sim.state.lab.secret.push(COMPUTE_OPTIMAL);
    const after = researchPayoff(sim.state, content, COMPUTE_OPTIMAL, input);
    expect(tag(after, "quality")[0]!.points).toBeCloseTo(tag(before, "quality")[0]!.points, 9);
    const time = tag(after, "time")[0]!;
    expect(time.researchMonths).toBe(0);
    expect(time.monthsEarly).toBe(monthIndex(2022, 0) - now(sim));
  });

  it("names the API, the time it saves and when research would be too slow", () => {
    const sim = lab(2019);
    const cost = content.techniques.find((t) => t.id === "few_shot_prompting")!.research_cost;
    const tags = researchPayoff(sim.state, content, "few_shot_prompting", { plan: null, nowMonth: now(sim), pointsPerMonth: 10 });
    expect(tag(tags, "api")).toHaveLength(1);
    expect(tag(tags, "quality")).toHaveLength(0);
    const time = tag(tags, "time")[0]!;
    expect(time.publicMonth).toBe(monthIndex(2020, 0));
    expect(time.researchMonths).toBeCloseTo(cost / 10, 9);
    expect(time.monthsEarly).toBeCloseTo(monthIndex(2020, 0) - now(sim) - cost / 10, 9);
    const none = researchPayoff(sim.state, content, "few_shot_prompting", { plan: null, nowMonth: now(sim), pointsPerMonth: 0 });
    expect(tag(none, "time")[0]!.monthsEarly).toBeNull();
  });

  it("lists capabilities, with the other techniques they still need, and data it unlocks", () => {
    const sim = lab(2021);
    const tags = researchPayoff(sim.state, content, "instruction_tuning_rlhf", { plan: plan(sim), nowMonth: now(sim), pointsPerMonth: 10 });
    expect(tag(tags, "capability")).toEqual([
      { kind: "capability", capability: "instruction_following", alsoNeeds: [] },
      { kind: "capability", capability: "chat", alsoNeeds: ["chat_assistant"] },
    ]);
    expect(tag(tags, "data")).toEqual([{ kind: "data", source: "synthetic" }]);
    // Post-training techniques do not change base-model quality.
    expect(tag(tags, "quality")).toHaveLength(0);
  });
});

describe("run report", () => {
  it("blames the split when a run uses too few tokens, and names what it gained", () => {
    const sim = lab(2020);
    train(sim, { name: "Wide", params: 3e10, tokens: 6e10, data: MIX, checkpointEvery: 0.25, baseModelId: null });
    const report = sim.state.lab.models[0]!.report!;
    expect(report.progress).toBe(1);
    expect(report.limits[0]).toMatchObject({ kind: "split", tooFew: "tokens" });
    expect(report.limits[0]!.gain).toBeGreaterThan(1);
    expect(report.gained).toContain("fluent_text");
    expect(report.incidents).toEqual([]);
    expect(report.missed).not.toBeNull();
  });

  it("blames the data when the mix is small and repeats", () => {
    const sim = lab(2020);
    train(sim, { name: "Code only", params: 2e9, tokens: 4e12, data: ["code"], checkpointEvery: 0.25, baseModelId: null });
    const data = sim.state.lab.models[0]!.report!.limits.find((l) => l.kind === "data");
    expect(data).toBeDefined();
    expect(data!.kind === "data" && data!.epochs).toBeGreaterThan(1);
  });

  it("says a base model would get its nearest capability from post-training", () => {
    const sim = lab(2023);
    train(sim, { name: "Base", params: 3e9, tokens: 6e10, data: MIX, checkpointEvery: 0.25, baseModelId: null });
    const base = sim.state.lab.models[0]!;
    expect(base.report!.missed).toMatchObject({ capability: "instruction_following", postTraining: true, techniques: [] });

    train(sim, postTrainingOffer(sim.state, content, base.id).spec);
    const tuned = sim.state.lab.models[1]!.report!;
    expect(tuned.limits).toEqual([]);
    expect(tuned.gained).toContain("instruction_following");
  });

  it("counts incidents and the time they cost", () => {
    const sim = lab(2020, 6);
    train(sim, { name: "Bumpy", params: 3e9, tokens: 6e10, data: MIX, checkpointEvery: 0.25, baseModelId: null });
    const model = sim.state.lab.models[0]!;
    const report = model.report!;
    expect(report.incidents.length).toBeGreaterThan(0);
    for (const i of report.incidents) expect(i.count).toBeGreaterThan(0);
    const failures = report.incidents.find((i) => i.kind === "node_failure");
    if (failures) expect(failures.monthsLost).toBeGreaterThan(0);
    const bugs = report.incidents.find((i) => i.kind === "data_bug");
    if (bugs) expect(report.dataBugQuality).toBeGreaterThan(0);
  });
});
