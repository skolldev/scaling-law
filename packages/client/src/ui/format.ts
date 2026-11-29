import { t, type StringKey } from "../strings/index.js";

/**
 * Display formatting for the game interface. Locale formatting is fine here:
 * this is the view. Words come from the string table; the number suffixes
 * (K, M, B, T) are a number format and move to Intl compact notation when the
 * game is translated.
 */

const MONTH_KEYS: StringKey[] = [
  "month.jan", "month.feb", "month.mar", "month.apr", "month.may", "month.jun",
  "month.jul", "month.aug", "month.sep", "month.oct", "month.nov", "month.dec",
];

/** Short month name, 1-based month in. */
export function shortMonth(month: number): string {
  return t(MONTH_KEYS[(((month - 1) % 12) + 12) % 12] as StringKey);
}

const dollarsFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function money(cents: number): string {
  const d = cents / 100 || 0; // no "-$0"
  const abs = Math.abs(d);
  if (abs >= 1e12) return `${d < 0 ? "-" : ""}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${d < 0 ? "-" : ""}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${d < 0 ? "-" : ""}$${(abs / 1e6).toFixed(1)}M`;
  return dollarsFmt.format(d);
}

/** Cents per billion tokens to dollars per million tokens. */
export function dollarsPerMillion(centsPerBillion: number): number {
  return centsPerBillion / 100_000;
}

/** Dollars per million tokens to whole cents per billion, at least 1. */
export function centsPerBillion(dollarsPerMillion: number): number {
  return Math.max(1, Math.round(dollarsPerMillion * 100_000));
}

/** Price per million tokens for display, cents per billion tokens in. */
export function pricePerM(centsPerBillionTokens: number): string {
  const d = dollarsPerMillion(centsPerBillionTokens);
  if (d >= 10) return `$${d.toFixed(0)}`;
  if (d >= 1) return `$${d.toFixed(2)}`;
  return `$${d.toPrecision(2)}`;
}

/** 3e9 -> "3.0B". For parameters, tokens and tokens per second. */
export function count(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e15) return `${(n / 1e15).toFixed(1)}Q`;
  if (abs >= 1e12) return `${(n / 1e12).toFixed(1)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toFixed(0);
}

/** 2.52e21 -> "2.5e21". */
export function sci(n: number): string {
  return n.toExponential(1).replace("e+", "e");
}

export function quality(q: number): string {
  return q.toFixed(0);
}

/** Month index (year * 12 + month) to "Mar 2018". */
export function monthName(index: number): string {
  const i = Math.floor(index);
  return t("format.monthYear", { month: shortMonth((i % 12) + 1), year: Math.floor(i / 12) });
}

export function months(m: number): string {
  if (m < 1) {
    const days = Math.max(1, Math.round(m * 30));
    return t("format.days", { count: days });
  }
  return t("format.months", { n: m.toFixed(1) });
}

export function percent(x: number): string {
  return `${Math.round(x * 100)}%`;
}

/** Like percent, with decimals for small shares: 0.004 -> "0.40%". */
export function share(x: number): string {
  if (x > 0 && x < 0.01) return `${(x * 100).toFixed(2)}%`;
  if (x > 0 && x < 0.1) return `${(x * 100).toFixed(1)}%`;
  return percent(x);
}

