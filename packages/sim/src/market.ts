import { SERVING_UTILIZATION } from "./cluster.js";
import type { Content } from "./content/schema.js";
import { exp, pow } from "./dmath.js";
import type { ApiState } from "./lab.js";

/**
 * The API market of the prototype (GDD section 12). Developers choose between
 * the labs' APIs and not using one at all (the outside option), by model
 * quality, capabilities and price. Prices deflate every year while the market
 * grows. All constants are placeholders for balancing.
 */

/** The API product needs this technique (it unlocks "API product"). */
export const API_UNLOCK_TECHNIQUE = "few_shot_prompting";
/** The API needs a model with this capability. */
export const API_REQUIRED_CAPABILITY = "fluent_text";
export const REFERENCE_YEAR = 2020;
/** Going price per million tokens in the reference year, cents. */
export const REFERENCE_PRICE_CENTS = 2000;
/** Each year the going price is multiplied by this. */
export const PRICE_DEFLATION_PER_YEAR = 0.4;
/** Tokens per second the whole market would buy at the going price in the reference year. */
export const MARKET_TOKENS_PER_SECOND = 1e5;
export const MARKET_GROWTH_PER_YEAR = 6;
/** Appeal grows e-fold every this many quality points. */
export const QUALITY_APPEAL_POINTS = 15;
export const PRICE_ELASTICITY = 1.5;
/** Not using an LLM API is as appealing as this offer at the going price. */
export const OUTSIDE_OPTION = { quality: 70, capabilityValue: 0.4 };
/** Share of the gap between users and demand closed per month. */
export const ADOPTION_PER_MONTH = 0.25;
/** When demand outruns capacity, the share of unserved demand that stays. */
export const OVERLOAD_PATIENCE = 0.3;

/** Going price per million tokens at a fractional year, cents (not rounded). */
export function apiReferencePrice(year: number): number {
  return REFERENCE_PRICE_CENTS * pow(PRICE_DEFLATION_PER_YEAR, year - REFERENCE_YEAR);
}

export function apiMarketTokens(year: number): number {
  return MARKET_TOKENS_PER_SECOND * pow(MARKET_GROWTH_PER_YEAR, year - REFERENCE_YEAR);
}

/** How much developers value a set of capabilities: sum of developer weights. */
export function developerValue(content: Content, capabilities: readonly string[]): number {
  let value = 0;
  for (const c of content.capabilities) if (capabilities.includes(c.id)) value += c.submarkets.developers;
  return value;
}

export function appeal(quality: number, capabilityValue: number, priceCents: number, referenceCents: number): number {
  if (capabilityValue <= 0 || priceCents <= 0) return 0;
  return exp(quality / QUALITY_APPEAL_POINTS) * capabilityValue * pow(referenceCents / priceCents, PRICE_ELASTICITY);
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
  priceCents: number;
}

/** Shares of the market for each offer, given the going price. */
export function marketShares(offers: readonly (Offer | null)[], referenceCents: number): number[] {
  const appeals = offers.map((o) => (o ? appeal(o.quality, o.capabilityValue, o.priceCents, referenceCents) : 0));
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
