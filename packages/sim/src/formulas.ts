import { log10, pow, sqrt } from "./dmath.js";

/**
 * The hidden scaling formula (GDD section 9), Chinchilla form:
 *   Loss(N, D) = E + A / N^alpha + B / D^beta
 * Starting constants from Hoffmann et al. 2022. They are balance inputs, and
 * gate G0 decides how loss maps to what players see.
 */
export interface ScalingConstants {
  E: number;
  A: number;
  B: number;
  alpha: number;
  beta: number;
}

export const CHINCHILLA: ScalingConstants = { E: 1.69, A: 406.4, B: 410.7, alpha: 0.34, beta: 0.28 };

export function scalingLoss(params: number, tokens: number, k: ScalingConstants = CHINCHILLA): number {
  return k.E + k.A / pow(params, k.alpha) + k.B / pow(tokens, k.beta);
}

/**
 * The quality score players see instead of raw loss (gate G0, ADR 0010).
 * Built on reducible loss R = loss - E on a log scale, so each 10x drop in R
 * is worth 80 points. Near the compute-optimal frontier that is about 12
 * points per 10x of effective compute; the 2025 frontier lands near 100.
 */
export const QUALITY_POINTS_PER_DECADE = 80;
export const QUALITY_ZERO_REDUCIBLE_LOSS = 2;

export function qualityScore(loss: number, k: ScalingConstants = CHINCHILLA): number {
  const reducible = loss - k.E;
  if (reducible >= QUALITY_ZERO_REDUCIBLE_LOSS) return 0;
  return QUALITY_POINTS_PER_DECADE * log10(QUALITY_ZERO_REDUCIBLE_LOSS / reducible);
}

/** Training compute in FLOPs, about 6 N D. */
export function trainingFlops(params: number, tokens: number): number {
  return 6 * params * tokens;
}

/** Compute-optimal split at about 20 tokens per parameter. */
export function computeOptimal(flops: number, tokensPerParam = 20): { params: number; tokens: number } {
  const params = sqrt(flops / (6 * tokensPerParam));
  return { params, tokens: params * tokensPerParam };
}
