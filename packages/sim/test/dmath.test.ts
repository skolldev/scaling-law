import { describe, expect, it } from "vitest";
import { dmath, mathFingerprint, Prng, seedPrng } from "../src/index.js";

const { exp, log, log2, log10, pow, sin, cos } = dmath;

function relErr(a: number, b: number): number {
  if (a === b) return 0;
  return Math.abs(a - b) / Math.max(Math.abs(b), Number.MIN_VALUE);
}

function samples(n: number, seed: string): number[] {
  const rng = new Prng(seedPrng(seed));
  return Array.from({ length: n }, () => rng.nextFloat());
}

describe("dmath accuracy against the platform Math", () => {
  it("exp", () => {
    for (const u of samples(20000, "exp")) {
      const x = (u - 0.5) * 1400;
      expect(relErr(exp(x), Math.exp(x))).toBeLessThan(1e-14);
    }
  });

  it("log", () => {
    for (const u of samples(20000, "log")) {
      const x = Math.exp((u - 0.5) * 1400);
      const err = Math.abs(log(x) - Math.log(x));
      expect(err).toBeLessThan(1e-13 * Math.max(1, Math.abs(Math.log(x))));
    }
  });

  it("log handles subnormals and powers of two", () => {
    expect(log(Number.MIN_VALUE)).toBeCloseTo(Math.log(Number.MIN_VALUE), 10);
    expect(log(1)).toBe(0);
    expect(log2(1024)).toBeCloseTo(10, 14);
    expect(log10(1e6)).toBeCloseTo(6, 13);
  });

  it("pow", () => {
    const us = samples(20000, "pow");
    for (let i = 0; i < us.length; i += 2) {
      const x = Math.exp(((us[i] as number) - 0.5) * 60);
      const y = ((us[i + 1] as number) - 0.5) * 8;
      expect(relErr(pow(x, y), Math.pow(x, y))).toBeLessThan(1e-12);
    }
  });

  it("sin and cos", () => {
    for (const u of samples(20000, "trig")) {
      const x = (u - 0.5) * 2000;
      expect(Math.abs(sin(x) - Math.sin(x))).toBeLessThan(1e-14);
      expect(Math.abs(cos(x) - Math.cos(x))).toBeLessThan(1e-14);
    }
  });
});

describe("dmath special values", () => {
  it("follows IEEE conventions at the edges", () => {
    expect(exp(0)).toBe(1);
    expect(exp(1000)).toBe(Infinity);
    expect(exp(-1000)).toBe(0);
    expect(Number.isNaN(exp(NaN))).toBe(true);
    expect(log(0)).toBe(-Infinity);
    expect(Number.isNaN(log(-1))).toBe(true);
    expect(log(Infinity)).toBe(Infinity);
    expect(pow(2, 10)).toBe(1024);
    expect(pow(-2, 3)).toBe(-8);
    expect(pow(-8, 1 / 3)).toBeNaN();
    expect(pow(0, 2)).toBe(0);
    expect(pow(0, -1)).toBe(Infinity);
    expect(pow(5, 0)).toBe(1);
    expect(sin(0)).toBe(0);
    expect(cos(0)).toBe(1);
    expect(Number.isNaN(sin(Infinity))).toBe(true);
  });
});

describe("dmath fingerprint", () => {
  // If this changes, either dmath changed on purpose (update the value and
  // note it in the PR, since old replays may diverge) or something broke.
  it("matches the recorded value", () => {
    expect(mathFingerprint()).toMatchInlineSnapshot(`"7bcb347912fe310a"`);
  });
});
