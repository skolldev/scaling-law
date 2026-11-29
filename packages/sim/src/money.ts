import { debugChecksEnabled } from "./debug.js";

/**
 * Money is integer cents stored in a plain number. Doubles hold integers
 * exactly up to 2^53 - 1 cents (about $90 trillion). Debug builds check every
 * operation for overflow and stray fractions.
 */
export type Cents = number;

export const MAX_CENTS = Number.MAX_SAFE_INTEGER;

export class MoneyError extends Error {
  override name = "MoneyError";
}

export function checkCents(value: number, what = "money"): Cents {
  if (debugChecksEnabled() && !Number.isSafeInteger(value)) {
    throw new MoneyError(`${what} is not a safe integer number of cents: ${value}`);
  }
  return value;
}

export function dollars(amount: number): Cents {
  return checkCents(Math.round(amount * 100), "dollars()");
}

export function addCents(a: Cents, b: Cents): Cents {
  return checkCents(a + b, "addCents");
}

export function subCents(a: Cents, b: Cents): Cents {
  return checkCents(a - b, "subCents");
}

/** Multiplies by a factor and rounds to the nearest cent (halves round up). */
export function mulCents(a: Cents, factor: number): Cents {
  return checkCents(Math.round(a * factor), "mulCents");
}

/** Divides and rounds to the nearest cent (halves round up). */
export function divCents(a: Cents, n: number): Cents {
  return checkCents(Math.round(a / n), "divCents");
}

/** Locale-independent "$1,234.56" / "-$12.00". UI code may use Intl instead. */
export function formatCents(value: Cents): string {
  const negative = value < 0;
  const abs = Math.abs(value);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}$${grouped}.${frac < 10 ? "0" : ""}${frac}`;
}
