import { describe, expect, it } from "vitest";
import { capabilitiesFor, effectiveScale, frontierFlops, qualityScore, recipeQuality } from "../src/index.js";
import { baseContent } from "./helpers.js";

describe("quality score (gate G0)", () => {
  it("is 80 points per factor of 10 in reducible loss, zero at 2 above the floor", () => {
    // Reducible loss R = loss - E, with E = 1.69. Quality = 80 * log10(2 / R).
    expect(qualityScore(1.69 + 2)).toBeCloseTo(0, 9);
    expect(qualityScore(1.69 + 0.2)).toBeCloseTo(80, 9);
    expect(qualityScore(1.69 + 0.02)).toBeCloseTo(160, 9);
  });

  it("never goes below zero for very weak models", () => {
    expect(qualityScore(9)).toBe(0);
  });
});

describe("effective scale", () => {
  const content = baseContent();
  // web 1e13 tokens at 0.35, code 1e12 at 0.8, books 5e11 at 0.9, drawn in
  // proportion to what each source holds: mix quality 4.75e12 / 1.15e13.
  const MIX = ["web_crawl", "code", "books_papers"];
  const MIX_BONUS = 4.75e12 / 1.15e13 / 0.4;

  it("scales D by mix quality against a 0.4 baseline and leaves N alone with no techniques", () => {
    const e = effectiveScale(content, { params: 1e9, tokens: 2e10, techniques: [], data: MIX });
    expect(e.params).toBeCloseTo(1e9, -1);
    expect(e.tokens / (2e10 * MIX_BONUS)).toBeCloseTo(1, 12);
  });

  it("splits a compute multiplier evenly between N and D", () => {
    // The Transformer has compute_multiplier 2: N and D each gain sqrt(2).
    const e = effectiveScale(content, { params: 1e9, tokens: 2e10, techniques: ["transformer"], data: MIX });
    expect(e.params / (1e9 * Math.SQRT2)).toBeCloseTo(1, 12);
    expect(e.tokens / (2e10 * Math.SQRT2 * MIX_BONUS)).toBeCloseTo(1, 12);
  });

  it("raises only N for mixture of experts", () => {
    const e = effectiveScale(content, { params: 1e9, tokens: 2e10, techniques: ["mixture_of_experts"], data: MIX });
    expect(e.params / 1.6e9).toBeCloseTo(1, 12);
    expect(e.tokens / (2e10 * MIX_BONUS)).toBeCloseTo(1, 12);
  });

  it("counts repeated data at half value, and nothing past four epochs", () => {
    // Code alone: 1e12 tokens at quality 0.8, a 2x bonus over the baseline.
    const three = effectiveScale(content, { params: 1e9, tokens: 3e12, techniques: [], data: ["code"] });
    expect(three.tokens / (2e12 * 2)).toBeCloseTo(1, 12);
    expect(three.epochs).toBeCloseTo(3, 12);
    const six = effectiveScale(content, { params: 1e9, tokens: 6e12, techniques: [], data: ["code"] });
    expect(six.tokens / (2.5e12 * 2)).toBeCloseTo(1, 12);
  });

  it("gives a 2020-scale compute-optimal model the Chinchilla loss", () => {
    // N 5e10, D 1e12 with a baseline-quality mix: loss 1.963 (worked out by hand
    // from E + A/N^a + B/D^b), quality about 69.
    const quality = recipeQuality(content, {
      params: 5e10,
      tokens: 1e12 / MIX_BONUS,
      techniques: [],
      data: MIX,
    });
    expect(quality).toBeCloseTo(69.2, 1);
  });
});

describe("capabilities", () => {
  const content = baseContent();
  const BASE = { techniques: ["generative_pretraining"], data: ["web_crawl"] };

  it("needs the technique, the data and the quality floor for fluent text", () => {
    expect(capabilitiesFor(content, { ...BASE, quality: 30 })).toEqual(["fluent_text"]);
    expect(capabilitiesFor(content, { ...BASE, quality: 15 })).toEqual([]);
    expect(capabilitiesFor(content, { ...BASE, data: ["code"], quality: 30 })).toEqual([]);
    expect(capabilitiesFor(content, { ...BASE, techniques: [], quality: 30 })).toEqual([]);
  });

  it("gates code on code models, code data and a higher floor", () => {
    const recipe = { techniques: ["generative_pretraining", "code_models"], data: ["web_crawl", "code"] };
    expect(capabilitiesFor(content, { ...recipe, quality: 65 })).toEqual(["fluent_text", "code"]);
    expect(capabilitiesFor(content, { ...recipe, quality: 50 })).toEqual(["fluent_text"]);
  });

  it("builds chat on instruction following, which builds on fluent text", () => {
    const recipe = {
      techniques: ["generative_pretraining", "instruction_tuning_rlhf", "chat_assistant"],
      data: ["web_crawl", "human_labeled", "preference"],
    };
    expect(capabilitiesFor(content, { ...recipe, quality: 65 })).toEqual([
      "fluent_text",
      "instruction_following",
      "chat",
    ]);
    // Without fluent text nothing built on it appears.
    expect(capabilitiesFor(content, { ...recipe, data: ["human_labeled", "preference"], quality: 65 })).toEqual([]);
  });
});

describe("frontier compute curve", () => {
  const content = baseContent();

  it("hits the data point in July of its year", () => {
    expect(frontierFlops(content, 2020, 6) / 3e23).toBeCloseTo(1, 9);
  });

  it("interpolates on a log scale between points", () => {
    // January 2021 is halfway between July 2020 (3e23) and July 2021 (1e24).
    expect(frontierFlops(content, 2021, 0) / Math.sqrt(3e23 * 1e24)).toBeCloseTo(1, 9);
  });

  it("holds the end values outside the table", () => {
    expect(frontierFlops(content, 1990, 0)).toBe(1e17);
  });
});
