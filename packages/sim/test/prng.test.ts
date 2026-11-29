import { describe, expect, it } from "vitest";
import { Prng, seedPrng } from "../src/index.js";

describe("Prng", () => {
  it("gives the same sequence for the same seed", () => {
    const a = new Prng(seedPrng("alpha"));
    const b = new Prng(seedPrng("alpha"));
    for (let i = 0; i < 1000; i++) expect(a.nextU32()).toBe(b.nextU32());
  });

  it("gives different sequences for different seeds", () => {
    const a = new Prng(seedPrng("alpha"));
    const b = new Prng(seedPrng("beta"));
    const same = Array.from({ length: 20 }, () => a.nextU32() === b.nextU32()).filter(Boolean).length;
    expect(same).toBeLessThan(2);
  });

  it("matches the recorded sequence (catches accidental algorithm changes)", () => {
    const rng = new Prng(seedPrng("scaling-law"));
    const first = Array.from({ length: 4 }, () => rng.nextU32());
    expect(first).toMatchInlineSnapshot(`
      [
        2650136401,
        4159291935,
        2917812776,
        1304368679,
      ]
    `);
  });

  it("resumes exactly from a copied state", () => {
    const a = new Prng(seedPrng("resume"));
    for (let i = 0; i < 50; i++) a.nextU32();
    const b = new Prng(JSON.parse(JSON.stringify(a.state)));
    for (let i = 0; i < 100; i++) expect(b.nextU32()).toBe(a.nextU32());
  });

  it("keeps int() inside its bounds and covers them", () => {
    const rng = new Prng(seedPrng("bounds"));
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = rng.int(-3, 3);
      expect(v).toBeGreaterThanOrEqual(-3);
      expect(v).toBeLessThanOrEqual(3);
      seen.add(v);
    }
    expect(seen.size).toBe(7);
  });

  it("produces floats in [0, 1) with a sane mean", () => {
    const rng = new Prng(seedPrng("mean"));
    let sum = 0;
    for (let i = 0; i < 20000; i++) {
      const f = rng.nextFloat();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      sum += f;
    }
    expect(sum / 20000).toBeCloseTo(0.5, 1);
  });
});
