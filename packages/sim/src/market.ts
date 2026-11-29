import { SERVING_UTILIZATION } from "./cluster.js";
import type { Content } from "./content/schema.js";
import { exp, pow } from "./dmath.js";
import type { ApiState } from "./lab.js";
import { frontierQuality } from "./scaling.js";

/**
 * The API market of the prototype (GDD section 12). Developers choose between
 * the labs' APIs and not using one at all (the outside option), by model
 * quality, capabilities and price. Each model has its own going price, set
 * by how far it is behind the frontier: frontier prices fall slowly, older
 * quality gets cheap fast. All constants are placeholders for balancing
 * (prototype round 2, section 3.5).
 *
 * Prices are whole cents per billion tokens, so they can go far below a cent
 * per million.
 */

/** The API product needs this technique (it unlocks "API product"). */
export const API_UNLOCK_TECHNIQUE = "few_shot_prompting";
/** The API needs a model with this capability. */
export const API_REQUIRED_CAPABILITY = "fluent_text";
export const REFERENCE_YEAR = 2020;
/** Tokens in the unit API prices are quoted for. */
export const TOKENS_PER_PRICE_UNIT = 1e9;
/** Going price of frontier quality in the reference year: $20 per million tokens. */
export const FRONTIER_PRICE_CENTS_PER_BILLION = 2_000_000;
/** Each year the frontier price is multiplied by this. */
export const FRONTIER_PRICE_DEFLATION_PER_YEAR = 0.8;
/** The going price falls tenfold for every this many quality points behind the frontier. */
export const QUALITY_POINTS_PER_TENFOLD_PRICE = 20;
/** A lead over the frontier raises the going price up to this many points' worth. */
export const MAX_PRICED_QUALITY_LEAD = 20;
/** Tokens per second the whole market would buy at going prices in the reference year. */
export const MARKET_TOKENS_PER_SECOND = 1e5;
/**
 * Market growth a year until MARKET_SLOWDOWN_YEAR, then
 * LATE_MARKET_GROWTH_PER_YEAR until MARKET_PLATEAU_YEAR, when the historical
 * compute curve ends (data/frontier.toml). After that it holds.
 */
export const MARKET_GROWTH_PER_YEAR = 6;
export const MARKET_SLOWDOWN_YEAR = 2023;
export const LATE_MARKET_GROWTH_PER_YEAR = 2.5;
export const MARKET_PLATEAU_YEAR = 2027;
/** Appeal grows e-fold every this many quality points. */
export const QUALITY_APPEAL_POINTS = 15;
export const PRICE_ELASTICITY = 1.5;
/** Not using an LLM API is as appealing as this offer at the going price. */
export const OUTSIDE_OPTION = { quality: 70, capabilityValue: 0.4 };
/** Share of the gap between users and demand closed per month. */
export const ADOPTION_PER_MONTH = 0.25;
/** When demand outruns capacity, the share of unserved demand that stays. */
export const OVERLOAD_PATIENCE = 0.3;

/** Going price of frontier quality at a fractional year, cents per billion tokens (not rounded). */
export function frontierPrice(year: number): number {
  return FRONTIER_PRICE_CENTS_PER_BILLION * pow(FRONTIER_PRICE_DEFLATION_PER_YEAR, year - REFERENCE_YEAR);
}

/** Going price of a model of this quality in a calendar month, cents per billion tokens (not rounded). */
export function goingPrice(content: Content, quality: number, year: number, month: number): number {
  const lead = Math.min(MAX_PRICED_QUALITY_LEAD, quality - frontierQuality(content, year, month));
  return frontierPrice(year + month / 12) * pow(10, lead / QUALITY_POINTS_PER_TENFOLD_PRICE);
}

/** Tokens per second the market would buy at going prices, at a fractional year. */
export function apiMarketTokens(year: number): number {
  const early = Math.min(year, MARKET_SLOWDOWN_YEAR) - REFERENCE_YEAR;
  const late = Math.max(0, Math.min(year, MARKET_PLATEAU_YEAR) - MARKET_SLOWDOWN_YEAR);
  return MARKET_TOKENS_PER_SECOND * pow(MARKET_GROWTH_PER_YEAR, early) * pow(LATE_MARKET_GROWTH_PER_YEAR, late);
}

/** How much developers value a set of capabilities: sum of developer weights. */
export function developerValue(content: Content, capabilities: readonly string[]): number {
  let value = 0;
  for (const c of content.capabilities) if (capabilities.includes(c.id)) value += c.submarkets.developers;
  return value;
}

/** How strongly developers want an offer. Price counts against the offer's own going price. */
export function appeal(quality: number, capabilityValue: number, price: number, goingPrice: number): number {
  if (capabilityValue <= 0 || price <= 0) return 0;
  return exp(quality / QUALITY_APPEAL_POINTS) * capabilityValue * pow(goingPrice / price, PRICE_ELASTICITY);
}

export function outsideAppeal(): number {
  return appeal(OUTSIDE_OPTION.quality, OUTSIDE_OPTION.capabilityValue, 1, 1);
}

/** Tokens per second a model of `params` can serve from `flops` of serving compute. */
export function servingCapacity(servingPeakFlops: number, params: number): number {
  return params > 0 ? (servingPeakFlops * SERVING_UTILIZATION) / (2 * params) : 0;
}

export interface Offer {
  quality: number;
  capabilityValue: number;
  priceCentsPerBillion: number;
  /** The going price for this offer's quality. */
  goingCentsPerBillion: number;
}

/** Shares of the market for each offer. The rest goes to not using an API. */
export function marketShares(offers: readonly (Offer | null)[]): number[] {
  const appeals = offers.map((o) =>
    o ? appeal(o.quality, o.capabilityValue, o.priceCentsPerBillion, o.goingCentsPerBillion) : 0,
  );
  let total = outsideAppeal();
  for (const a of appeals) total += a;
  return appeals.map((a) => a / total);
}

/**
 * Moves API users toward demand for one tick and returns tokens served per
 * second. Users that cannot be served mostly leave.
 */
export function updateApiUsers(api: ApiState, demand: number, capacity: number, ticksPerMonth: number): number {
  api.demand = demand;
  api.capacity = capacity;
  const target = capacity >= demand ? demand : capacity + OVERLOAD_PATIENCE * (demand - capacity);
  api.users += (target - api.users) * Math.min(1, ADOPTION_PER_MONTH / ticksPerMonth);
  api.served = Math.min(api.users, capacity);
  return api.served;
}
