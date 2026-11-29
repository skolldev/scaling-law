import type { Content, FrontierPoint } from "./content/schema.js";
import { exp, log, sqrt } from "./dmath.js";
import { CHINCHILLA, computeOptimal, qualityScore, scalingLoss } from "./formulas.js";

/**
 * From a run's recipe to model quality (GDD section 9). The recipe is what the
 * player controls: parameters N, training tokens D, the techniques the lab
 * knows and the data sources in the mix. Techniques and data quality turn N
 * and D into effective N and D, which go into the hidden scaling formula.
 */
export interface Recipe {
  params: number;
  tokens: number;
  techniques: readonly string[];
  data: readonly string[];
}

export interface EffectiveScale {
  params: number;
  tokens: number;
  /** Token-weighted quality of the data mix, 0 to 1. */
  dataQuality: number;
  /** Tokens the mix holds before repeating. */
  uniqueTokens: number;
  /** How many times the run goes over its data (1 or more once it repeats). */
  epochs: number;
}

/**
 * Mix quality that counts as 1x effective D. A filtered web mix is about
 * what the published scaling fit was measured on. Placeholder.
 */
export const BASELINE_DATA_QUALITY = 0.4;
/** Repeated epochs count at this share of fresh tokens, up to MAX_USEFUL_EPOCHS. */
export const REPEAT_VALUE = 0.5;
export const MAX_USEFUL_EPOCHS = 4;

export interface DataMix {
  /** Tokens available across the mix. */
  tokens: number;
  /** Token-weighted quality. */
  quality: number;
}

/** Sources contribute in proportion to the tokens they hold. Unknown ids are skipped. */
export function dataMix(content: Content, data: readonly string[]): DataMix {
  let tokens = 0;
  let weighted = 0;
  for (const source of content.dataSources) {
    if (!data.includes(source.id)) continue;
    tokens += source.tokens;
    weighted += source.tokens * source.quality;
  }
  return { tokens, quality: tokens > 0 ? weighted / tokens : 0 };
}

/** Tokens worth of fresh data after repeats lose value. */
export function usefulTokens(tokens: number, unique: number): number {
  if (unique <= 0) return 0;
  if (tokens <= unique) return tokens;
  const repeats = Math.min(tokens / unique, MAX_USEFUL_EPOCHS) - 1;
  return unique * (1 + REPEAT_VALUE * repeats);
}

export function techniqueMultipliers(
  content: Content,
  techniques: readonly string[],
): { compute: number; params: number; data: number } {
  let compute = 1;
  let params = 1;
  let data = 1;
  for (const t of content.techniques) {
    if (!techniques.includes(t.id)) continue;
    compute *= t.compute_multiplier;
    params *= t.params_multiplier;
    data *= t.data_multiplier;
  }
  return { compute, params, data };
}

export function effectiveScale(content: Content, recipe: Recipe): EffectiveScale {
  const mix = dataMix(content, recipe.data);
  const m = techniqueMultipliers(content, recipe.techniques);
  const half = sqrt(m.compute);
  return {
    params: recipe.params * half * m.params,
    tokens:
      usefulTokens(recipe.tokens, mix.tokens) * half * m.data * (mix.quality / BASELINE_DATA_QUALITY),
    dataQuality: mix.quality,
    uniqueTokens: mix.tokens,
    epochs: mix.tokens > 0 ? recipe.tokens / mix.tokens : 0,
  };
}

/** Hidden loss of a recipe after training on `progress` (0 to 1) of its tokens. */
export function recipeLoss(content: Content, recipe: Recipe, progress = 1): number {
  const e = effectiveScale(content, { ...recipe, tokens: recipe.tokens * progress });
  if (e.tokens <= 0 || e.params <= 0) return Infinity;
  return scalingLoss(e.params, e.tokens, CHINCHILLA);
}

export function recipeQuality(content: Content, recipe: Recipe, progress = 1): number {
  return qualityScore(recipeLoss(content, recipe, progress));
}

export interface CapabilityInput {
  quality: number;
  techniques: readonly string[];
  data: readonly string[];
}

/**
 * Capabilities a model has, in content order. Each needs its techniques
 * known, its data in the mix, its quality floor reached and the capabilities
 * it builds on. Repeats until stable so content order does not matter.
 */
export function capabilitiesFor(content: Content, input: CapabilityInput): string[] {
  const have = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of content.capabilities) {
      if (have.has(c.id) || c.speculative) continue;
      if (c.min_quality !== undefined && input.quality < c.min_quality) continue;
      if (!c.required_techniques.every((t) => input.techniques.includes(t))) continue;
      if (!c.required_data.every((d) => input.data.includes(d))) continue;
      if (!c.required_capabilities.every((r) => have.has(r))) continue;
      have.add(c.id);
      changed = true;
    }
  }
  return content.capabilities.filter((c) => have.has(c.id)).map((c) => c.id);
}

/**
 * Frontier training compute at a calendar date: log-linear between the
 * yearly points, each read as July of its year. Constant outside the table.
 */
export function frontierFlops(content: Content, year: number, month: number): number {
  const points = content.frontier;
  const t = year + month / 12;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return 0;
  if (t <= first.year + 0.5) return first.training_flops;
  if (t >= last.year + 0.5) return last.training_flops;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as FrontierPoint;
    const b = points[i] as FrontierPoint;
    const tb = b.year + 0.5;
    if (t > tb) continue;
    const ta = a.year + 0.5;
    const f = (t - ta) / (tb - ta);
    return exp(log(a.training_flops) + f * (log(b.training_flops) - log(a.training_flops)));
  }
  return last.training_flops;
}

/** Data a frontier lab trains on, where it knows the technique each source needs. */
export const FRONTIER_DATA = ["web_crawl", "code", "books_papers", "human_labeled", "preference"];

/** A compute-optimal recipe for `flops` with the given techniques and the frontier data mix. */
export function frontierRecipe(content: Content, flops: number, techniques: readonly string[]): Recipe {
  const { params, tokens } = computeOptimal(flops);
  const data = FRONTIER_DATA.filter((id) => {
    const source = content.dataSources.find((d) => d.id === id);
    return source !== undefined && (!source.unlock_technique || techniques.includes(source.unlock_technique));
  });
  return { params, tokens, techniques: [...techniques], data };
}

/**
 * Frontier quality: the quality of a compute-optimal model trained on the
 * month's frontier compute with every technique public on the field clock.
 * Prices and valuations compare models with it.
 */
export function frontierQuality(content: Content, year: number, month: number): number {
  const techniques = content.techniques.filter((t) => t.field_year <= year).map((t) => t.id);
  return recipeQuality(content, frontierRecipe(content, frontierFlops(content, year, month), techniques));
}

/** The published rule of about 20 tokens per parameter, where the best-split search starts. */
export const OPTIMAL_TOKENS_PER_PARAM = 20;
/** Tokens-per-parameter ratios the best-split search tries: 2 to about 1,000, 10% apart. */
const SEARCH_RATIO_START = 2;
const SEARCH_RATIO_STEP = 1.1;
const SEARCH_RATIO_END = 1000;

/**
 * The split of `flops` into N and D that scores best with these techniques
 * and data: what a lab that knows Compute-optimal scaling would pick. The
 * published fit puts the optimum well above 20 tokens per parameter at large
 * compute, and the data mix's size limits it (ADR 0014). Searches a fixed
 * ladder of ratios, so it needs no transcendental math and is deterministic.
 */
export function bestSplit(
  content: Content,
  flops: number,
  techniques: readonly string[],
  data: readonly string[],
): { params: number; tokens: number } {
  let best = computeOptimal(flops, OPTIMAL_TOKENS_PER_PARAM);
  if (data.length === 0) return best;
  let bestQ = recipeQuality(content, { ...best, techniques, data });
  for (let ratio = SEARCH_RATIO_START; ratio <= SEARCH_RATIO_END; ratio *= SEARCH_RATIO_STEP) {
    const split = computeOptimal(flops, ratio);
    const q = recipeQuality(content, { ...split, techniques, data });
    if (q > bestQ) {
      best = split;
      bestQ = q;
    }
  }
  return best;
}
