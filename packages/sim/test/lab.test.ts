import { describe, expect, it } from "vitest";
import {
  apiMarketTokens,
  createLab,
  developerValue,
  frontierQuality,
  goingPrice,
  marketShares,
  postTrainingOffer,
  recipeQuality,
  Sim,
  valuation,
  VALUATION_CAP_CENTS,
  type Command,
  type SimEvent,
} from "../src/index.js";
import { baseContent } from "./helpers.js";

const content = baseContent();

function newSim(seed = "lab", startYear = 2017, startingCashDollars = 5_000_000): Sim {
  return Sim.create({ seed, content, startYear, startingCash: startingCashDollars * 100 });
}

/** Runs until the calendar reaches the start of the given month. Returns all events. */
function runUntil(sim: Sim, year: number, month = 0): SimEvent[] {
  const events: SimEvent[] = [];
  const target = year * 12 + month;
  while (sim.state.clock.year * 12 + sim.state.clock.month < target) events.push(...sim.step());
  return events;
}

function send(sim: Sim, command: Command): SimEvent[] {
  sim.enqueue(command);
  return sim.step();
}

describe("field clock", () => {
  it("starts with every technique up to the start year public", () => {
    const sim = newSim();
    expect(sim.state.field.public).toContain("transformer");
    expect(sim.state.field.public).toContain("lstm");
    expect(sim.state.field.public).not.toContain("generative_pretraining");
  });

  it("makes a technique public in January of its field year", () => {
    const sim = newSim();
    runUntil(sim, 2017, 11);
    expect(sim.state.field.public).not.toContain("generative_pretraining");
    const events = runUntil(sim, 2018, 0);
    expect(sim.state.field.public).toContain("generative_pretraining");
    expect(events).toContainEqual({ type: "techniquePublic", technique: "generative_pretraining", how: "field" });
  });
});

describe("research", () => {
  function researchLab(): Sim {
    const sim = newSim();
    // Default staff give 11 points a month; four more researchers make 43.
    for (let i = 0; i < 4; i++) sim.enqueue({ type: "hire", role: "researcher" });
    return sim;
  }

  it("finds a technique before its field year and keeps it secret", () => {
    const sim = researchLab();
    sim.enqueue({ type: "queueResearch", technique: "generative_pretraining" });
    // 140 points at 43 a month: a little over three months.
    const early = runUntil(sim, 2017, 3);
    expect(early.some((e) => e.type === "researchCompleted")).toBe(false);
    const events = runUntil(sim, 2017, 5);
    expect(events).toContainEqual({ type: "researchCompleted", technique: "generative_pretraining" });
    expect(sim.state.lab.secret).toEqual(["generative_pretraining"]);
    expect(sim.state.field.public).not.toContain("generative_pretraining");
  });

  it("works past items whose prerequisites are not known yet", () => {
    const sim = researchLab();
    sim.enqueue({ type: "queueResearch", technique: "scaling_laws" });
    sim.enqueue({ type: "queueResearch", technique: "generative_pretraining" });
    const events = runUntil(sim, 2018, 0);
    const done = events.filter((e) => e.type === "researchCompleted").map((e) => e.technique);
    expect(done).toEqual(["generative_pretraining", "scaling_laws"]);
  });

  it("publishing makes the technique public and earns reputation", () => {
    const sim = researchLab();
    sim.enqueue({ type: "queueResearch", technique: "generative_pretraining" });
    runUntil(sim, 2017, 5);
    const events = send(sim, { type: "publishTechnique", technique: "generative_pretraining" });
    expect(events).toContainEqual({ type: "techniquePublic", technique: "generative_pretraining", how: "published" });
    expect(sim.state.lab.secret).toEqual([]);
    expect(sim.state.lab.reputation).toBeGreaterThan(0);
  });

  it("rejects research the lab cannot queue", () => {
    const sim = newSim();
    const known = send(sim, { type: "queueResearch", technique: "transformer" });
    expect(known.some((e) => e.type === "commandRejected")).toBe(true);
    const unknown = send(sim, { type: "queueResearch", technique: "warp_drive" });
    expect(unknown.some((e) => e.type === "commandRejected")).toBe(true);
  });
});

describe("cluster", () => {
  it("buys chips available this year for cash", () => {
    const sim = newSim();
    send(sim, { type: "buyChips", chip: "data_gpu_2", count: 100 });
    expect(sim.state.lab.cluster.chips).toEqual([{ chip: "data_gpu_2", count: 100 }]);
    expect(sim.state.cash).toBe((5_000_000 - 900_000) * 100);
  });

  it("refuses chips from the future and orders it cannot pay for", () => {
    const sim = newSim();
    expect(send(sim, { type: "buyChips", chip: "gen6", count: 1 }).some((e) => e.type === "commandRejected")).toBe(true);
    expect(send(sim, { type: "buyChips", chip: "data_gpu_2", count: 1000 }).some((e) => e.type === "commandRejected")).toBe(true);
    expect(sim.state.lab.cluster.chips).toEqual([]);
  });

  it("charges power and upkeep every month", () => {
    const sim = newSim();
    send(sim, { type: "buyChips", chip: "data_gpu_2", count: 100 });
    runUntil(sim, 2017, 1);
    // 300 W * 730 h * 1.4 PUE * $0.08/kWh = $24.528, plus 1.5% of $9,000 upkeep = $159.528 a chip.
    expect(sim.state.lab.finance.lastMonth.compute).toBe(1_595_280);
    expect(sim.state.lab.finance.lastMonth.chips).toBe(90_000_000);
  });

  it("sells chips back at 30% of the price", () => {
    const sim = newSim();
    send(sim, { type: "buyChips", chip: "data_gpu_2", count: 10 });
    send(sim, { type: "sellChips", chip: "data_gpu_2", count: 4 });
    expect(sim.state.lab.cluster.chips).toEqual([{ chip: "data_gpu_2", count: 6 }]);
    expect(sim.state.cash).toBe((5_000_000 - 90_000 + 4 * 2_700) * 100);
  });

  it("sets the train-vs-serve split", () => {
    const sim = newSim();
    send(sim, { type: "setTrainShare", share: 0.25 });
    expect(sim.state.lab.cluster.trainShare).toBe(0.25);
    expect(send(sim, { type: "setTrainShare", share: 2 }).some((e) => e.type === "commandRejected")).toBe(true);
  });
});

describe("training runs", () => {
  const MIX = ["web_crawl", "code", "books_papers"];
  // 3e9 params on 1.4e11 tokens: 6ND = 2.52e21 FLOPs.
  const SPEC = { name: "Test", params: 3e9, tokens: 1.4e11, data: MIX, checkpointEvery: 0.25, baseModelId: null };

  function calmSim(startYear = 2017, cash = 5_000_000): Sim {
    const sim = Sim.create({ seed: "runs", content, startYear, startingCash: cash * 100, incidentRate: 0 });
    sim.enqueue({ type: "buyChips", chip: "data_gpu_2", count: 100 });
    return sim;
  }

  it("trains at the cluster's speed in calendar time", () => {
    // 100 chips * 12 TFLOP/s * 40% = 4.8e14 FLOP/s, less 1% for checkpoints
    // every 25%: 5.30e6 seconds, a little over two months.
    const sim = calmSim();
    sim.enqueue({ type: "startRun", spec: SPEC });
    const before = runUntil(sim, 2017, 2);
    expect(before.some((e) => e.type === "runFinished")).toBe(false);
    expect(sim.state.lab.run).not.toBeNull();
    const after = runUntil(sim, 2017, 3);
    expect(after.some((e) => e.type === "runFinished")).toBe(true);
    expect(sim.state.lab.run).toBeNull();
    expect(sim.state.lab.models).toHaveLength(1);
  });

  it("produces the model the recipe predicts when nothing goes wrong", () => {
    const sim = calmSim(2018);
    sim.enqueue({ type: "startRun", spec: SPEC });
    runUntil(sim, 2018, 4);
    const model = sim.state.lab.models[0]!;
    const expected = recipeQuality(content, { ...SPEC, techniques: sim.state.field.public });
    expect(model.quality).toBeCloseTo(expected, 9);
    expect(model.capabilities).toEqual(["fluent_text"]);
    expect(model.tokens).toBeCloseTo(SPEC.tokens, -3);
  });

  it("draws a rising quality curve while it trains", () => {
    const sim = calmSim();
    sim.enqueue({ type: "startRun", spec: SPEC });
    runUntil(sim, 2017, 2);
    const samples = sim.state.lab.run!.samples;
    expect(samples.length).toBeGreaterThan(10);
    for (let i = 1; i < samples.length; i++) expect(samples[i]!.quality).toBeGreaterThanOrEqual(samples[i - 1]!.quality);
  });

  it("pays for the data mix when the run starts", () => {
    const sim = calmSim();
    const cash = sim.state.cash;
    runUntil(sim, 2017, 0);
    sim.run(1);
    const afterChips = sim.state.cash;
    send(sim, { type: "startRun", spec: SPEC });
    expect(afterChips).toBeLessThan(cash);
    // 1.4e11 tokens at a token-weighted $0.10 per million: about $14,000.
    const paid = (afterChips - sim.state.cash) / 100;
    expect(paid).toBeGreaterThan(13_000);
    expect(paid).toBeLessThan(15_000);
  });

  it("stops early into a weaker model trained on fewer tokens", () => {
    const sim = calmSim(2018);
    sim.enqueue({ type: "startRun", spec: SPEC });
    runUntil(sim, 2018, 1);
    send(sim, { type: "stopRun" });
    const model = sim.state.lab.models[0]!;
    expect(model.tokens).toBeLessThan(SPEC.tokens * 0.6);
    expect(model.quality).toBeLessThan(recipeQuality(content, { ...SPEC, techniques: sim.state.field.public }));
  });

  it("rolls back to the last checkpoint", () => {
    const sim = calmSim();
    sim.enqueue({ type: "startRun", spec: { ...SPEC, checkpointEvery: 0.25 } });
    runUntil(sim, 2017, 1); // about 49% done: last checkpoint at 25%
    send(sim, { type: "rollbackRun" });
    expect(sim.state.lab.run!.flopsDone / sim.state.lab.run!.flopsNeeded).toBeCloseTo(0.25, 2);
  });

  it("extends a run with more tokens, paying for the extra data", () => {
    const sim = calmSim();
    sim.enqueue({ type: "startRun", spec: SPEC });
    sim.run(5);
    const run = sim.state.lab.run!;
    const flops = run.flopsNeeded;
    const cash = sim.state.cash;
    send(sim, { type: "extendRun", tokens: SPEC.tokens / 2 });
    expect(sim.state.lab.run!.spec.tokens).toBe(SPEC.tokens * 1.5);
    expect(sim.state.lab.run!.flopsNeeded).toBeCloseTo(flops * 1.5, -10);
    expect(sim.state.cash).toBeLessThan(cash);
  });

  it("cancels without a model, and runs one at a time", () => {
    const sim = calmSim();
    sim.enqueue({ type: "startRun", spec: SPEC });
    sim.run(2);
    expect(send(sim, { type: "startRun", spec: SPEC }).some((e) => e.type === "commandRejected")).toBe(true);
    send(sim, { type: "cancelRun" });
    expect(sim.state.lab.run).toBeNull();
    expect(sim.state.lab.models).toEqual([]);
  });

  it("rejects specs it cannot train", () => {
    const sim = calmSim();
    sim.run(1);
    const bad = [
      { ...SPEC, data: [] },
      { ...SPEC, data: ["synthetic"] }, // needs Instruction tuning + RLHF
      { ...SPEC, data: ["moon_rocks"] },
      { ...SPEC, params: 0 },
      { ...SPEC, checkpointEvery: 0.9 },
      { ...SPEC, baseModelId: 42 },
    ];
    for (const spec of bad) {
      expect(send(sim, { type: "startRun", spec }).some((e) => e.type === "commandRejected")).toBe(true);
    }
  });

  it("post-trains a base model into a chat model once the techniques exist", () => {
    // 1,000 Gen 6 chips: 1.6e17 FLOP/s for training.
    const sim = Sim.create({ seed: "chat", content, startYear: 2022, startingCash: 60_000_000 * 100, incidentRate: 0 });
    sim.enqueue({ type: "buyChips", chip: "gen6", count: 1000 });
    sim.enqueue({ type: "startRun", spec: { ...SPEC, params: 5e10, tokens: 1e12 } });
    runUntil(sim, 2022, 3);
    const base = sim.state.lab.models[0]!;
    expect(base.capabilities).toContain("fluent_text");
    expect(base.capabilities).not.toContain("chat");
    send(sim, {
      type: "startRun",
      spec: { ...SPEC, name: "Chat", tokens: 2e8, data: ["human_labeled", "preference"], baseModelId: base.id },
    });
    runUntil(sim, 2022, 5);
    const chat = sim.state.lab.models[1]!;
    expect(chat.baseModelId).toBe(base.id);
    expect(chat.quality).toBe(base.quality);
    expect(chat.capabilities).toEqual(expect.arrayContaining([...base.capabilities, "instruction_following", "chat"]));
  });
});

describe("post-training as its own step", () => {
  const MIX = ["web_crawl", "code", "books_papers"];
  const BASE = { name: "Base", params: 5e10, tokens: 1e12, data: MIX, checkpointEvery: 0.25, baseModelId: null };

  /** A 2023 lab with 1,000 Gen 6 chips: 1.6e17 FLOP/s for training. */
  function lab2023(seed = "post"): Sim {
    const sim = Sim.create({ seed, content, startYear: 2023, startingCash: 500_000_000 * 100, incidentRate: 0, rival: false });
    sim.enqueue({ type: "buyChips", chip: "gen6", count: 1000 });
    return sim;
  }

  function trainBase(sim: Sim): number {
    send(sim, { type: "startRun", spec: BASE });
    while (sim.state.lab.run) sim.step();
    return sim.state.lab.models[sim.state.lab.models.length - 1]!.id;
  }

  it("keeps instruction and preference data out of pretraining", () => {
    const sim = lab2023();
    const events = send(sim, { type: "startRun", spec: { ...BASE, data: [...MIX, "human_labeled", "preference"] } });
    const rejected = events.find((e) => e.type === "commandRejected");
    expect(rejected && rejected.type === "commandRejected" && rejected.reason).toMatch(/post-training/);
  });

  it("gives a base model only base capabilities, however much the lab knows", () => {
    const sim = lab2023();
    const baseId = trainBase(sim);
    const base = sim.state.lab.models.find((m) => m.id === baseId)!;
    expect(base.capabilities).toEqual(expect.arrayContaining(["fluent_text", "code", "long_context"]));
    for (const c of ["instruction_following", "chat", "tool_use"]) expect(base.capabilities).not.toContain(c);
  });

  it("offers a post-training run that adds the post-training capabilities", () => {
    const sim = lab2023();
    const baseId = trainBase(sim);
    const offer = postTrainingOffer(sim.state, content, baseId);
    expect(offer.adds).toEqual(expect.arrayContaining(["instruction_following", "chat", "tool_use"]));
    expect(offer.problem).toBeNull();
    expect(offer.dataCost).toBeGreaterThan(0);
    send(sim, { type: "startRun", spec: offer.spec });
    while (sim.state.lab.postRun) sim.step();
    const tuned = sim.state.lab.models[sim.state.lab.models.length - 1]!;
    expect(tuned.baseModelId).toBe(baseId);
    expect(tuned.capabilities).toEqual(expect.arrayContaining(offer.adds));
  });

  it("says what a base model is waiting for before post-training can add anything", () => {
    const sim = Sim.create({ seed: "early-post", content, startYear: 2021, startingCash: 500_000_000 * 100, incidentRate: 0, rival: false });
    sim.enqueue({ type: "buyChips", chip: "gen5", count: 1000 });
    const baseId = trainBase(sim);
    const offer = postTrainingOffer(sim.state, content, baseId);
    expect(offer.adds).toEqual([]);
    expect(offer.next).toEqual({ capability: "instruction_following", technique: "instruction_tuning_rlhf" });
    expect(offer.problem).not.toBeNull();
  });

  it("post-trains alongside a pretraining run on a tenth of the training compute", () => {
    const sim = lab2023("side");
    const baseId = trainBase(sim);
    send(sim, { type: "startRun", spec: { ...BASE, name: "Next", tokens: 1e13 } });
    const pretrain = sim.state.lab.run!;
    const alone = pretrain.flopsDone;
    sim.step();
    const perTickAlone = pretrain.flopsDone - alone;

    send(sim, { type: "startRun", spec: postTrainingOffer(sim.state, content, baseId).spec });
    expect(sim.state.lab.postRun).not.toBeNull();
    const before = { pre: pretrain.flopsDone, post: sim.state.lab.postRun!.flopsDone };
    sim.step();
    expect(pretrain.flopsDone - before.pre).toBeCloseTo(perTickAlone * 0.9, -10);
    expect(sim.state.lab.postRun!.flopsDone - before.post).toBeCloseTo(perTickAlone * 0.1, -10);

    while (sim.state.lab.postRun) sim.step();
    expect(sim.state.lab.run).toBe(pretrain);
    expect(sim.state.lab.models[sim.state.lab.models.length - 1]!.baseModelId).toBe(baseId);
  });

  it("stops and cancels each run by its slot", () => {
    const sim = lab2023("slots");
    const baseId = trainBase(sim);
    send(sim, { type: "startRun", spec: { ...BASE, name: "Next", tokens: 1e13 } });
    send(sim, { type: "startRun", spec: postTrainingOffer(sim.state, content, baseId).spec });
    send(sim, { type: "cancelRun", slot: "post" });
    expect(sim.state.lab.postRun).toBeNull();
    expect(sim.state.lab.run).not.toBeNull();
    expect(send(sim, { type: "stopRun", slot: "post" }).some((e) => e.type === "commandRejected")).toBe(true);
    send(sim, { type: "stopRun", slot: "pretrain" });
    expect(sim.state.lab.run).toBeNull();
  });
});

describe("post-training", () => {
  it("adds post-training techniques only, not pretraining ones learned since", () => {
    // A 2017 base knows no Generative pretraining, so it never writes fluent text,
    // however it is tuned after that technique goes public.
    const sim = Sim.create({ seed: "tune", content, startYear: 2017, startingCash: 5e8, incidentRate: 0 });
    sim.enqueue({ type: "buyChips", chip: "data_gpu_2", count: 100 });
    sim.enqueue({
      type: "startRun",
      spec: { name: "Old", params: 3e9, tokens: 1.4e11, data: ["web_crawl"], checkpointEvery: 0.25, baseModelId: null },
    });
    runUntil(sim, 2018, 1);
    expect(sim.state.field.public).toContain("generative_pretraining");
    send(sim, {
      type: "startRun",
      spec: { name: "Tuned", params: 0, tokens: 1e8, data: ["human_labeled"], checkpointEvery: 0.25, baseModelId: 1 },
    });
    runUntil(sim, 2018, 2);
    const tuned = sim.state.lab.models[1]!;
    expect(tuned.baseModelId).toBe(1);
    expect(tuned.techniques).not.toContain("generative_pretraining");
    expect(tuned.capabilities).not.toContain("fluent_text");
  });
});

describe("run incidents", () => {
  it("slow a run down and are logged", () => {
    const spec = { name: "Busy", params: 3e9, tokens: 1.4e11, data: ["web_crawl"], checkpointEvery: 0.1, baseModelId: null };
    const finishTick = (incidentRate: number) => {
      const sim = Sim.create({ seed: "incidents", content, startYear: 2017, startingCash: 5e8, incidentRate });
      sim.enqueue({ type: "buyChips", chip: "data_gpu_2", count: 100 });
      sim.enqueue({ type: "startRun", spec });
      const kinds = new Set<string>();
      for (let i = 0; i < 20_000; i++) {
        for (const e of sim.step()) {
          if (e.type === "runIncident") kinds.add(e.kind);
          if (e.type === "runFinished") return { tick: sim.tick, kinds };
        }
      }
      throw new Error("run never finished");
    };
    const calm = finishTick(0);
    const busy = finishTick(8);
    expect(calm.kinds.size).toBe(0);
    expect(busy.kinds.size).toBeGreaterThanOrEqual(4);
    expect(busy.tick).toBeGreaterThan(calm.tick * 1.2);
  });
});

describe("API product", () => {
  const SMALL = { name: "Small", params: 1e9, tokens: 2e10, data: ["web_crawl", "code", "books_papers"], checkpointEvery: 0.25, baseModelId: null };

  /** A 2020 lab with 100 Gen 5 chips and a finished 1e9-parameter model. */
  function apiLab(): Sim {
    const sim = Sim.create({ seed: "api", content, startYear: 2020, startingCash: 50_000_000 * 100, incidentRate: 0, rival: false });
    sim.enqueue({ type: "buyChips", chip: "gen5", count: 100 });
    sim.enqueue({ type: "startRun", spec: SMALL });
    runUntil(sim, 2020, 1);
    expect(sim.state.lab.models).toHaveLength(1);
    return sim;
  }

  it("deploys a model with fluent text once few-shot prompting is known", () => {
    const sim = apiLab();
    send(sim, { type: "deployModel", modelId: 1 });
    expect(sim.state.lab.api.modelId).toBe(1);
    expect(send(sim, { type: "deployModel", modelId: 9 }).some((e) => e.type === "commandRejected")).toBe(true);
  });

  it("is not available before few-shot prompting", () => {
    const sim = Sim.create({ seed: "early", content, startYear: 2018, startingCash: 5e8, incidentRate: 0, rival: false });
    sim.enqueue({ type: "buyChips", chip: "tensor_core_gpu", count: 100 });
    sim.enqueue({ type: "startRun", spec: SMALL });
    runUntil(sim, 2018, 2);
    expect(sim.state.lab.models[0]!.capabilities).toContain("fluent_text");
    expect(send(sim, { type: "deployModel", modelId: 1 }).some((e) => e.type === "commandRejected")).toBe(true);
  });

  it("serves from the share of the cluster not training", () => {
    // 100 Gen 5 at 150 TFLOP/s, half serving at 30% use, 2N = 2e9 FLOPs a
    // token: 1.5e16 * 0.5 * 0.3 / 2e9 = 1.125e6 tokens a second.
    const sim = apiLab();
    sim.enqueue({ type: "setTrainShare", share: 0.5 });
    send(sim, { type: "deployModel", modelId: 1 });
    sim.run(1);
    expect(sim.state.lab.api.capacity).toBeCloseTo(1.125e6, -2);
  });

  it("wins users over months and earns revenue on what it serves", () => {
    const sim = apiLab();
    sim.enqueue({ type: "setTrainShare", share: 0 });
    send(sim, { type: "deployModel", modelId: 1 });
    sim.run(2);
    const early = sim.state.lab.api.users;
    runUntil(sim, 2020, 6);
    const api = sim.state.lab.api;
    expect(api.users).toBeGreaterThan(early * 5);
    expect(api.served).toBeLessThanOrEqual(api.capacity);
    expect(sim.state.lab.finance.lastMonth.revenue).toBeGreaterThan(0);
  });

  it("caps what it serves at capacity when users outgrow it", () => {
    const sim = apiLab();
    sim.enqueue({ type: "setTrainShare", share: 0.999999 });
    send(sim, { type: "deployModel", modelId: 1 });
    runUntil(sim, 2020, 6);
    const api = sim.state.lab.api;
    expect(api.demand).toBeGreaterThan(api.capacity);
    expect(api.served).toBeCloseTo(api.capacity, 6);
  });

  it("sells more tokens at a lower price", () => {
    const demandAt = (priceCentsPerBillion: number) => {
      const sim = apiLab();
      send(sim, { type: "deployModel", modelId: 1 });
      send(sim, { type: "setApiPrice", priceCentsPerBillion });
      return sim.state.lab.api.demand;
    };
    expect(demandAt(500_000)).toBeGreaterThan(demandAt(2_000_000));
  });

  it("earns less at 100 times the going price than at the going price", () => {
    const revenueAt = (factor: number) => {
      const sim = apiLab();
      sim.enqueue({ type: "setTrainShare", share: 0 });
      const model = sim.state.lab.models[0]!;
      const going = goingPrice(content, model.quality, 2020, 1);
      send(sim, { type: "setApiPrice", priceCentsPerBillion: Math.round(going * factor) });
      send(sim, { type: "deployModel", modelId: 1 });
      runUntil(sim, 2020, 4);
      return sim.state.lab.finance.lastMonth.revenue;
    };
    const fair = revenueAt(1);
    expect(fair).toBeGreaterThan(0);
    expect(revenueAt(100)).toBeLessThan(fair);
  });

  it("accepts prices below a cent per million tokens", () => {
    const sim = apiLab();
    // 10 cents per billion tokens is $0.0001 per million.
    expect(send(sim, { type: "setApiPrice", priceCentsPerBillion: 10 }).some((e) => e.type === "commandRejected")).toBe(false);
    expect(sim.state.lab.api.priceCentsPerBillion).toBe(10);
  });
});

describe("API prices and market size", () => {
  const CAPS = ["fluent_text", "instruction_following", "chat", "code", "tool_use", "long_context"];

  it("prices frontier quality near $20 per million in 2020, falling 0.8x a year", () => {
    const q2020 = frontierQuality(content, 2020, 0);
    const q2023 = frontierQuality(content, 2023, 0);
    expect(goingPrice(content, q2020, 2020, 0)).toBeCloseTo(2_000_000, -2);
    expect(goingPrice(content, q2023, 2023, 0) / goingPrice(content, q2020, 2020, 0)).toBeCloseTo(0.512, 6);
  });

  it("prices a model 20 quality points behind the frontier at a tenth", () => {
    const q = frontierQuality(content, 2023, 6);
    expect(goingPrice(content, q - 20, 2023, 6) / goingPrice(content, q, 2023, 6)).toBeCloseTo(0.1, 9);
  });

  it("grows the market 6x a year until 2023, 2.5x until 2027, then holds", () => {
    expect(apiMarketTokens(2021) / apiMarketTokens(2020)).toBeCloseTo(6, 9);
    expect(apiMarketTokens(2023) / apiMarketTokens(2022)).toBeCloseTo(6, 9);
    expect(apiMarketTokens(2025) / apiMarketTokens(2024)).toBeCloseTo(2.5, 9);
    expect(apiMarketTokens(2030)).toBe(apiMarketTokens(2027));
  });

  it("earns less at 100x the going price even when capacity is short (first playtest)", () => {
    // March 2030 in the first playtest: a quality-110 model, 445M tokens/s of
    // capacity, a quality-115 rival at its own going price. The lab charged
    // 10,000x the going rate and still sold out.
    const year = 2030;
    const month = 2;
    const value = developerValue(content, CAPS);
    const offer = (quality: number, priceFactor: number) => {
      const going = goingPrice(content, quality, year, month);
      return { quality, capabilityValue: value, priceCentsPerBillion: going * priceFactor, goingCentsPerBillion: going };
    };
    const revenueAt = (priceFactor: number) => {
      const ours = offer(110, priceFactor);
      const [share = 0] = marketShares([ours, offer(115, 1)]);
      const served = Math.min(apiMarketTokens(year + month / 12) * share, 445e6);
      return served * ours.priceCentsPerBillion;
    };
    expect(revenueAt(100)).toBeLessThan(revenueAt(1));
  });
});

describe("rival", () => {
  it("is drawn from an archetype that exists in the start year, with a fictional lab name", () => {
    const sim = newSim("rival-a", 2017);
    const rival = sim.state.rival!;
    const archetype = content.rivals.find((r) => r.id === rival.archetype)!;
    expect(archetype.start_year).toBeLessThanOrEqual(2017);
    expect(content.names.labs).toContain(rival.name);
  });

  it("releases about one model a year that tracks the historical frontier", () => {
    const sim = newSim("rival-b", 2017);
    const releases: { year: number; quality: number }[] = [];
    sim.events.on("rivalModelReleased", (e) => releases.push({ year: sim.state.clock.year, quality: e.quality }));
    runUntil(sim, 2023, 0);
    expect(releases.length).toBeGreaterThanOrEqual(5);
    expect(releases.length).toBeLessThanOrEqual(10);
    for (let i = 1; i < releases.length; i++) expect(releases[i]!.quality).toBeGreaterThan(releases[i - 1]!.quality);
    // The 2020 frontier (3e23 FLOPs) sits near quality 70 before technique bonuses.
    const in2021 = releases.find((r) => r.year === 2021)!;
    expect(in2021.quality).toBeGreaterThan(60);
    expect(in2021.quality).toBeLessThan(95);
  });

  it("a research purist publishes some techniques before their field year", () => {
    const sim = Sim.create({ seed: "purist", content, startYear: 2017, rivalArchetype: "research_purist" });
    const early: string[] = [];
    sim.events.on("techniquePublic", (e) => {
      if (e.how === "rival") early.push(e.technique);
    });
    runUntil(sim, 2023, 0);
    expect(early.length).toBeGreaterThan(0);
    for (const id of early) {
      const t = content.techniques.find((x) => x.id === id)!;
      expect(t.field_year).toBeGreaterThan(2017);
    }
  });

  it("takes API demand from the lab once it sells a model", () => {
    const demandIn2021 = (rival: boolean) => {
      const sim = Sim.create({ seed: "share", content, startYear: 2020, startingCash: 5e9, incidentRate: 0, rival, rivalArchetype: "product_shop" });
      sim.enqueue({ type: "buyChips", chip: "gen5", count: 100 });
      sim.enqueue({ type: "startRun", spec: { name: "M", params: 1e9, tokens: 2e10, data: ["web_crawl"], checkpointEvery: 0.25, baseModelId: null } });
      runUntil(sim, 2020, 1);
      send(sim, { type: "deployModel", modelId: 1 });
      runUntil(sim, 2021, 6);
      return sim.state.lab.api.demand;
    };
    expect(demandIn2021(true)).toBeLessThan(demandIn2021(false) * 0.9);
  });
});

describe("funding and cash", () => {
  function raised(sim: Sim): number {
    const e = send(sim, { type: "raiseFunding" }).find((x) => x.type === "fundingRaised");
    if (!e || e.type !== "fundingRaised") throw new Error("no funding");
    return e.cents;
  }

  it("raises one round for a fifth of the lab", () => {
    const sim = newSim();
    const cash = sim.state.cash;
    const cents = raised(sim);
    expect(cents).toBeGreaterThan(0);
    expect(sim.state.cash).toBe(cash + cents);
    expect(sim.state.lab.finance.equitySold).toBe(0.2);
    expect(send(sim, { type: "raiseFunding" }).some((e) => e.type === "commandRejected")).toBe(true);
  });

  it("is worth more with a better model", () => {
    const bare = newSim("fund");
    const trained = Sim.create({ seed: "fund", content, startYear: 2018, startingCash: 5e8, incidentRate: 0 });
    trained.enqueue({ type: "buyChips", chip: "tensor_core_gpu", count: 100 });
    trained.enqueue({ type: "startRun", spec: { name: "M", params: 3e9, tokens: 6e10, data: ["web_crawl"], checkpointEvery: 0.25, baseModelId: null } });
    runUntil(trained, 2018, 3);
    expect(trained.state.lab.models).toHaveLength(1);
    expect(raised(trained)).toBeGreaterThan(raised(bare) * 3);
  });

  it("values even an absurd lab below the cap instead of overflowing", () => {
    const lab = createLab();
    lab.models.push({ id: 1, name: "Huge", params: 1e13, tokens: 1e15, data: [], techniques: [], quality: 400, capabilities: [], month: 2030 * 12, baseModelId: null });
    lab.reputation = 1e6;
    lab.finance.lastMonth.revenue = 4e15;
    expect(valuation(content, lab, 2030, 0)).toBe(VALUATION_CAP_CENTS);
  });

  it("goes bankrupt when a month ends in debt", () => {
    const sim = newSim("broke", 2017, 1_000);
    const events = runUntil(sim, 2017, 1);
    expect(events).toContainEqual({ type: "bankrupt" });
    expect(sim.state.lab.finance.bankrupt).toBe(true);
  });
});
