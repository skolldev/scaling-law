import type { Chip, Content } from "./content/schema.js";
import type { ClusterState } from "./lab.js";
import { dollars, mulCents, type Cents } from "./money.js";

/**
 * The prototype's one cluster (GDD section 13, abstract numbers instead of a
 * real datacenter). Chips are bought outright and cost power and upkeep each
 * month. All rates are placeholders for balancing.
 */

/** Share of peak FLOP/s a training run achieves (model FLOPs utilization). */
export const TRAINING_UTILIZATION = 0.4;
/** Share of peak FLOP/s turned into served tokens. */
export const SERVING_UTILIZATION = 0.3;
export const HOURS_PER_MONTH = 730;
export const POWER_USAGE_EFFECTIVENESS = 1.4;
export const DOLLARS_PER_KWH = 0.08;
/** Monthly upkeep as a share of the chip's price. */
export const UPKEEP_PER_MONTH = 0.015;
export const RESALE_SHARE = 0.3;
export const MAX_CHIP_ORDER = 1_000_000;

export function findChip(content: Content, id: string): Chip | undefined {
  return content.chips.find((c) => c.id === id);
}

/** Peak FLOP/s of the whole cluster. */
export function clusterPeakFlops(content: Content, cluster: ClusterState): number {
  let flops = 0;
  for (const stack of cluster.chips) {
    const chip = findChip(content, stack.chip);
    if (chip) flops += stack.count * chip.tflops * 1e12;
  }
  return flops;
}

export function chipCount(cluster: ClusterState): number {
  let n = 0;
  for (const stack of cluster.chips) n += stack.count;
  return n;
}

/** Power and upkeep of one chip for a month, in dollars. */
export function chipMonthlyDollars(chip: Chip): number {
  const power = (chip.watts * HOURS_PER_MONTH * POWER_USAGE_EFFECTIVENESS * DOLLARS_PER_KWH) / 1000;
  return power + chip.price * UPKEEP_PER_MONTH;
}

export function clusterMonthlyCost(content: Content, cluster: ClusterState): Cents {
  let dollarsPerMonth = 0;
  for (const stack of cluster.chips) {
    const chip = findChip(content, stack.chip);
    if (chip) dollarsPerMonth += stack.count * chipMonthlyDollars(chip);
  }
  return dollars(dollarsPerMonth);
}

export function chipPrice(chip: Chip, count: number): Cents {
  return mulCents(dollars(chip.price), count);
}

export function addChips(cluster: ClusterState, id: string, count: number): void {
  const stack = cluster.chips.find((s) => s.chip === id);
  if (stack) stack.count += count;
  else cluster.chips.push({ chip: id, count });
}

/** Removes chips. Returns false if the cluster does not hold that many. */
export function removeChips(cluster: ClusterState, id: string, count: number): boolean {
  const index = cluster.chips.findIndex((s) => s.chip === id);
  const stack = cluster.chips[index];
  if (!stack || stack.count < count) return false;
  stack.count -= count;
  if (stack.count === 0) cluster.chips.splice(index, 1);
  return true;
}
