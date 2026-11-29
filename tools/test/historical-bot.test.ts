import { describe, expect, it } from "vitest";
import { loadContentOrThrow } from "@scaling-law/sim";
import { runHistoricalBot } from "../src/bots/historical.js";
import { readContentDirs } from "../src/repo.js";

/**
 * The main balance regression test (milestone plan M1): a bot that follows
 * the real history must unlock capabilities near their real years.
 */
describe("historical bot", () => {
  const report = runHistoricalBot(loadContentOrThrow(readContentDirs()));

  it("unlocks code in 2021, give or take a year", () => {
    expect(report.unlocks.code?.year).toBeGreaterThanOrEqual(2020);
    expect(report.unlocks.code?.year).toBeLessThanOrEqual(2022);
  });

  it("unlocks chat in 2022, give or take a year", () => {
    expect(report.unlocks.chat?.year).toBeGreaterThanOrEqual(2021);
    expect(report.unlocks.chat?.year).toBeLessThanOrEqual(2023);
  });

  it("unlocks fluent text once generative pretraining is public", () => {
    expect(report.unlocks.fluent_text?.year).toBe(2018);
  });

  it("misses chat and code when it trains far below the frontier", () => {
    // Quality floors still bind: 10,000x less compute than history never gets there.
    const starved = runHistoricalBot(loadContentOrThrow(readContentDirs()), { computeScale: 1e-4 });
    expect(starved.unlocks.chat).toBeUndefined();
    expect(starved.unlocks.code).toBeUndefined();
    expect(starved.unlocks.fluent_text).toBeDefined();
  });

  it("raises its rounds by reaching the investor milestones on the historical schedule", () => {
    expect(report.milestones.map((m) => m.round)).toEqual(["series_a", "series_b", "series_c", "series_d"]);
    expect(report.milestones.every((m) => !m.late)).toBe(true);
    expect(report.score).toBeGreaterThan(0);
  });

  it("trains a better model every year", () => {
    const base = report.models.filter((m) => m.kind === "pretrain");
    expect(base.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < base.length; i++) expect(base[i]!.quality).toBeGreaterThan(base[i - 1]!.quality);
  });
});
