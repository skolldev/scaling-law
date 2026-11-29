import { describe, expect, it } from "vitest";
import {
  dollars,
  LATE_ROUND_SHARE,
  migrations,
  MILESTONES,
  monthIndex,
  nextMilestone,
  SANDBOX_END_YEAR,
  SEED_EQUITY,
  Sim,
  stakeValue,
  valuation,
  type FundingRound,
  type SimEvent,
} from "../src/index.js";
import { baseContent, runUntil, send } from "./helpers.js";

const content = baseContent();

/** A lab that trains a small model with Fluent text, done about three months after it starts. */
function fluentLab(startYear: number, seed = "goals"): Sim {
  const sim = Sim.create({ seed, content, startYear, startingCash: dollars(500_000_000), incidentRate: 0, rivalArchetype: "product_shop" });
  sim.enqueue({ type: "buyChips", chip: "tensor_core_gpu", count: 100 });
  sim.enqueue({
    type: "startRun",
    spec: { name: "M", params: 3e9, tokens: 6e10, data: ["web_crawl"], checkpointEvery: 0.25, baseModelId: null },
  });
  return sim;
}

function reached(events: SimEvent[]) {
  return events.flatMap((e) => (e.type === "milestoneReached" ? [e] : []));
}

/** Marks every milestone before `id` as reached and raised, so tests can start further along the chain. */
function skipTo(sim: Sim, id: string): void {
  const month = monthIndex(sim.state.clock.year, sim.state.clock.month);
  for (const m of MILESTONES) {
    if (m.id === id) return;
    const round: FundingRound = { id: m.id, month, late: false, valuation: 0, cents: 0, equity: m.equity, raised: true };
    sim.state.lab.finance.rounds.push(round);
  }
}

describe("investor milestones", () => {
  it("starts with the seed round raised and Series A next", () => {
    const sim = Sim.create({ seed: "seed", content, startYear: 2017, startingCash: dollars(5_000_000) });
    const f = sim.state.lab.finance;
    expect(f.rounds).toEqual([
      { id: "seed", month: monthIndex(2017, 0), late: false, valuation: dollars(5_000_000) / SEED_EQUITY, cents: dollars(5_000_000), equity: SEED_EQUITY, raised: true },
    ]);
    expect(f.equitySold).toBe(SEED_EQUITY);
    expect(nextMilestone(sim.state.lab)?.id).toBe("series_a");
  });

  it("offers a full Series A once, when a model gets Fluent text before mid-2019", () => {
    const sim = fluentLab(2018);
    const events = runUntil(sim, 2018, 6);
    expect(sim.state.lab.models[0]?.capabilities).toContain("fluent_text");
    const offers = reached(events);
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({ round: "series_a", late: false });
    const round = sim.state.lab.finance.rounds[1]!;
    expect(round).toMatchObject({ id: "series_a", late: false, raised: false });
    expect(round.cents).toBe(Math.round(round.valuation * round.equity));
    expect(round.cents).toBeGreaterThan(0);

    // Later months do not offer it again.
    expect(reached(runUntil(sim, 2019, 0)).filter((e) => e.round === "series_a")).toHaveLength(0);
    expect(nextMilestone(sim.state.lab)?.id).toBe("series_b");
  });

  it("pays the offer and sells its share of the lab when the player raises", () => {
    const sim = fluentLab(2018);
    runUntil(sim, 2018, 6);
    const round = sim.state.lab.finance.rounds[1]!;
    const cash = sim.state.cash;
    const events = send(sim, { type: "raiseFunding" });
    expect(events).toContainEqual({ type: "fundingRaised", round: "series_a", cents: round.cents, valuation: round.valuation });
    expect(sim.state.cash).toBeGreaterThanOrEqual(cash + round.cents - dollars(1_000_000)); // less a tick of costs at most
    expect(sim.state.lab.finance.rounds[1]!.raised).toBe(true);
    // Each round sells a share of what the founders still own.
    expect(sim.state.lab.finance.equitySold).toBeCloseTo(1 - (1 - SEED_EQUITY) * (1 - round.equity), 10);
    expect(send(sim, { type: "raiseFunding" }).some((e) => e.type === "commandRejected")).toBe(true);
  });

  it("lets the player take a later offer while an earlier one stays open", () => {
    const sim = fluentLab(2018);
    runUntil(sim, 2018, 6);
    expect(nextMilestone(sim.state.lab)?.id).toBe("series_b");
    // Series A is left open; Series B is reached anyway.
    sim.state.lab.finance.lastMonth.revenue = dollars(1_000_000);
    sim.run(1);
    const [seriesA, seriesB] = [sim.state.lab.finance.rounds[1]!, sim.state.lab.finance.rounds[2]!];
    expect([seriesA.id, seriesB.id]).toEqual(["series_a", "series_b"]);

    const cash = sim.state.cash;
    const events = send(sim, { type: "raiseFunding", round: "series_b" });
    expect(events).toContainEqual({ type: "fundingRaised", round: "series_b", cents: seriesB.cents, valuation: seriesB.valuation });
    expect(sim.state.cash).toBeGreaterThanOrEqual(cash + seriesB.cents - dollars(1_000_000));
    expect(sim.state.lab.finance.rounds[1]!.raised).toBe(false);
    expect(sim.state.lab.finance.rounds[2]!.raised).toBe(true);

    const rejected = (round: string) =>
      send(sim, { type: "raiseFunding", round }).some((e) => e.type === "commandRejected");
    expect(rejected("series_b")).toBe(true); // already raised
    expect(rejected("series_c")).toBe(true); // never offered
    expect(rejected("series_a")).toBe(false); // still open
    expect(sim.state.lab.finance.rounds[1]!.raised).toBe(true);
  });

  it("offers a smaller round after the target date", () => {
    const sim = fluentLab(2020);
    const offers = reached(runUntil(sim, 2020, 6));
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({ round: "series_a", late: true });
    const round = sim.state.lab.finance.rounds[1]!;
    expect(round.cents).toBe(Math.round(round.valuation * round.equity * LATE_ROUND_SHARE));
  });

  it("reaches Series B on $1M of revenue in one month", () => {
    const sim = Sim.create({ seed: "b", content, startYear: 2020 });
    skipTo(sim, "series_b");
    sim.state.lab.finance.lastMonth.revenue = dollars(999_999);
    expect(reached(sim.run(10))).toHaveLength(0);
    sim.state.lab.finance.lastMonth.revenue = dollars(1_000_000);
    expect(reached(sim.run(1))).toMatchObject([{ round: "series_b", late: false }]);
  });

  it("reaches Series C with a chat model and Series D by beating the rival's latest", () => {
    const sim = Sim.create({ seed: "cd", content, startYear: 2022, rivalArchetype: "product_shop" });
    skipTo(sim, "series_c");
    const model = { id: 1, name: "Chatty", params: 1e10, tokens: 1e11, data: [], techniques: [], quality: 50, capabilities: ["fluent_text", "chat"], month: 0, baseModelId: null, report: null };
    sim.state.lab.models.push(model);
    sim.state.rival!.model = { name: "R 1", quality: 60, capabilities: [], params: 1e10, month: 0 };
    expect(reached(sim.run(10)).map((e) => e.round)).toEqual(["series_c"]);
    sim.state.lab.models[0]!.quality = 61;
    expect(reached(sim.run(1)).map((e) => e.round)).toEqual(["series_d"]);
    expect(nextMilestone(sim.state.lab)).toBeUndefined();
  });
});

describe("end of the game", () => {
  it("values the player's stake as valuation times the share they still own", () => {
    const sim = fluentLab(2018);
    runUntil(sim, 2018, 6);
    send(sim, { type: "raiseFunding" });
    const { lab, clock } = sim.state;
    const worth = valuation(content, lab, clock.year, clock.month);
    expect(stakeValue(content, lab, clock.year, clock.month)).toBe(Math.round(worth * (1 - lab.finance.equitySold)));
  });

  it("ends once December 2023 is over, with the stake as the score", () => {
    const sim = Sim.create({ seed: "end", content, startYear: 2023 });
    expect(sim.state.end).toEqual({ month: monthIndex(2024, 0), over: false });
    const before = runUntil(sim, 2023, 11);
    expect(before.some((e) => e.type === "gameEnded")).toBe(false);
    const events = runUntil(sim, 2024, 0);
    const ended = events.filter((e) => e.type === "gameEnded");
    expect(ended).toEqual([{ type: "gameEnded", score: stakeValue(content, sim.state.lab, 2024, 0) }]);
    expect(sim.state.end.over).toBe(true);
    // The sim keeps going if stepped (bots, tests); it does not end twice.
    expect(sim.run(500).some((e) => e.type === "gameEnded")).toBe(false);
  });

  it("can keep playing to December 2027 once, then stops for good", () => {
    const sim = Sim.create({ seed: "keep", content, startYear: 2023 });
    expect(send(sim, { type: "keepPlaying" }).some((e) => e.type === "commandRejected")).toBe(true);
    runUntil(sim, 2024, 0);
    send(sim, { type: "keepPlaying" });
    expect(sim.state.end).toEqual({ month: monthIndex(SANDBOX_END_YEAR, 0), over: false });
    sim.state.clock.year = SANDBOX_END_YEAR - 1; // skip ahead: only the end check matters here
    sim.state.clock.month = 11;
    const events = runUntil(sim, SANDBOX_END_YEAR, 0);
    expect(events.some((e) => e.type === "gameEnded")).toBe(true);
    expect(send(sim, { type: "keepPlaying" }).some((e) => e.type === "commandRejected")).toBe(true);
  });
});

describe("save v4 to v5", () => {
  it("turns the one funding round into the round list and adds the end date", () => {
    const v4 = {
      clock: { year: 2019, month: 3 },
      lab: {
        api: { modelId: null, priceCentsPerBillion: 5, users: 0, demand: 0, capacity: 0, served: 0 },
        finance: { accruedCents: 0, month: {}, lastMonth: {}, fundingRaised: true, equitySold: 0.2, bankrupt: false },
      },
    };
    const v5 = migrations[4]!(v4);
    expect(v5.end).toEqual({ month: monthIndex(2024, 0), over: false });
    const lab = v5.lab as { api: Record<string, unknown>; finance: Record<string, unknown> };
    expect(lab.api.share).toBe(0);
    expect(lab.finance).toEqual({ accruedCents: 0, month: {}, lastMonth: {}, rounds: [], equitySold: 0.2, revenueTotal: 0, bankrupt: false });
  });
});
