import { pow, sqrt } from "./dmath.js";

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

/** Training compute in FLOPs, about 6 N D. */
export function trainingFlops(params: number, tokens: number): number {
  return 6 * params * tokens;
}

/** Compute-optimal split at about 20 tokens per parameter. */
export function computeOptimal(flops: number, tokensPerParam = 20): { params: number; tokens: number } {
  const params = sqrt(flops / (6 * tokensPerParam));
  return { params, tokens: params * tokensPerParam };
}
