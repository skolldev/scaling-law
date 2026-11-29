import { clusterMonthlyCost } from "./cluster.js";
import type { Content } from "./content/schema.js";
import type { SimEvent } from "./events.js";
import { pow } from "./dmath.js";
import { emptyLedger, type LabState, type MonthLedger } from "./lab.js";
import { addCents, dollars, subCents, type Cents } from "./money.js";
import { frontierQuality } from "./scaling.js";
import type { SimState } from "./sim.js";

/**
 * Cash for the prototype: one monthly burn (salaries and compute, less
 * revenue) and spending as it happens (chips, data). Revenue accrues in
 * fractional cents each tick and is paid out at the end of the month.
 */

export function spend(s: SimState, kind: "chips" | "data", cents: Cents): void {
  s.cash = subCents(s.cash, cents);
  const month = s.lab.finance.month;
  month[kind] = addCents(month[kind], cents);
}

export function accrueRevenue(lab: LabState, cents: number): void {
  lab.finance.accruedCents += cents;
}

/** The prototype's one funding round sells this share of the lab. */
export const FUNDING_EQUITY = 0.2;
/**
 * Valuation inputs, dollars. Placeholders. A lab at the frontier is worth
 * `base` times 10 for every `qualityPerTenfold` points of frontier quality,
 * so it grows with the field. Each `leadPointsPerDoubling` points ahead of
 * the frontier doubles that (up to `maxLead` points); each behind halves it.
 */
export const VALUATION = {
  base: 5_000_000,
  qualityPerTenfold: 30,
  leadPointsPerDoubling: 10,
  maxLead: 30,
  reputationPerDoubling: 50,
  revenueMultiple: 15,
};
/** No lab is valued above $10 trillion, well inside what money values can hold. */
export const VALUATION_CAP_CENTS: Cents = 1e15;

export function bestQuality(lab: LabState): number {
  let best = 0;
  for (const m of lab.models) best = Math.max(best, m.quality);
  return best;
}

/**
 * What investors think the lab is worth in a calendar month: its best model
 * against frontier quality, its reputation and a multiple of annual revenue
 * (from last month's). Capped at VALUATION_CAP_CENTS.
 */
export function valuation(content: Content, lab: LabState, year: number, month: number): Cents {
  const v = VALUATION;
  const frontier = frontierQuality(content, year, month);
  const lead = Math.min(v.maxLead, bestQuality(lab) - frontier);
  const fromModels =
    v.base *
    pow(10, frontier / v.qualityPerTenfold) *
    pow(2, lead / v.leadPointsPerDoubling) *
    (1 + lab.reputation / v.reputationPerDoubling);
  const fromRevenue = v.revenueMultiple * 12 * (lab.finance.lastMonth.revenue / 100);
  return dollars(Math.min(VALUATION_CAP_CENTS / 100, fromModels + fromRevenue));
}

/** Net change in cash from the monthly items of a ledger. Negative is burn. */
export function monthlyNet(ledger: MonthLedger): Cents {
  return subCents(subCents(ledger.revenue, ledger.salaries), ledger.compute);
}

/** Closes the month that just ended: pays salaries and compute, banks revenue. */
export function closeMonth(s: SimState, content: Content, emit: (e: SimEvent) => void): void {
  const f = s.lab.finance;

  let salaries = 0;
  for (const person of s.staff) salaries = addCents(salaries, Math.round(person.annualSalary / 12));
  s.cash = subCents(s.cash, salaries);
  emit({ type: "salariesPaid", cents: salaries });

  const compute = clusterMonthlyCost(content, s.lab.cluster);
  s.cash = subCents(s.cash, compute);

  const revenue = Math.floor(f.accruedCents);
  f.accruedCents -= revenue;
  s.cash = addCents(s.cash, revenue);

  f.month.salaries = salaries;
  f.month.compute = compute;
  f.month.revenue = revenue;
  f.lastMonth = f.month;
  f.month = emptyLedger();

  if (s.cash < 0 && !f.bankrupt) {
    f.bankrupt = true;
    emit({ type: "bankrupt" });
  }
}
