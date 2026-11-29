import { afterEach, describe, expect, it } from "vitest";
import {
  addCents,
  dollars,
  formatCents,
  MAX_CENTS,
  MoneyError,
  mulCents,
  setDebugChecks,
} from "../src/index.js";

describe("money", () => {
  afterEach(() => setDebugChecks(true));

  it("converts dollars to integer cents", () => {
    expect(dollars(1234.56)).toBe(123456);
    expect(dollars(0.1 + 0.2)).toBe(30);
  });

  it("is exact up to about $90 trillion", () => {
    expect(addCents(MAX_CENTS - 1, 1)).toBe(MAX_CENTS);
    expect(MAX_CENTS / 100).toBeGreaterThan(90e12);
  });

  it("throws on overflow in debug builds", () => {
    expect(() => addCents(MAX_CENTS, 1)).toThrow(MoneyError);
    expect(() => mulCents(MAX_CENTS, 2)).toThrow(MoneyError);
  });

  it("skips the check when debug checks are off", () => {
    setDebugChecks(false);
    expect(() => addCents(MAX_CENTS, 1)).not.toThrow();
  });

  it("formats without locale", () => {
    expect(formatCents(123456789)).toBe("$1,234,567.89");
    expect(formatCents(-5)).toBe("-$0.05");
    expect(formatCents(0)).toBe("$0.00");
  });
});
