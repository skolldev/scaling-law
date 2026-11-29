/** Display formatting for the prototype interface. Locale formatting is fine here: this is the view. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const dollarsFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function money(cents: number): string {
  const d = cents / 100 || 0; // no "-$0"
  const abs = Math.abs(d);
  if (abs >= 1e9) return `${d < 0 ? "-" : ""}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${d < 0 ? "-" : ""}$${(abs / 1e6).toFixed(1)}M`;
  return dollarsFmt.format(d);
}

/** Price per million tokens, cents in. */
export function pricePerM(cents: number): string {
  const d = cents / 100;
  return `$${d >= 10 ? d.toFixed(0) : d >= 1 ? d.toFixed(2) : d.toFixed(3)}`;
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
  return `${MONTHS[((i % 12) + 12) % 12]} ${Math.floor(i / 12)}`;
}

export function months(m: number): string {
  if (m < 1) return `${Math.max(1, Math.round(m * 30))} days`;
  return `${m.toFixed(1)} months`;
}

export function percent(x: number): string {
  return `${Math.round(x * 100)}%`;
}

export { MONTHS };
