import type { ChipStack } from "@scaling-law/sim";

/**
 * Which racks on the fixed M0 map show the lab's chips. The sim's cluster is
 * still abstract (racks arrive in M2 step 4), so this is a view of it: one
 * rack lights for the first chips and one more each time the chip count
 * doubles. Lit racks are split between chip types by count, newest first,
 * and every type keeps one rack while there are racks to go round.
 */
export const CHIPS_FOR_SECOND_RACK = 16;

export function litRackCount(chips: number, racks: number): number {
  if (chips <= 0) return 0;
  let lit = 1;
  for (let need = CHIPS_FOR_SECOND_RACK; chips >= need && lit < racks; need *= 2) lit++;
  return Math.min(lit, racks);
}

/**
 * One entry per rack, left to right: the chip id it shows, or null for an
 * empty rack. `order` lists chip ids oldest to newest.
 */
export function rackLights(stacks: readonly ChipStack[], order: readonly string[], racks: number): (string | null)[] {
  const owned = stacks
    .filter((s) => s.count > 0)
    .map((s) => ({ chip: s.chip, count: s.count, age: order.indexOf(s.chip) }))
    .sort((a, b) => b.age - a.age);
  const total = owned.reduce((n, s) => n + s.count, 0);
  const lit = litRackCount(total, racks);

  // Largest remainder: whole racks by share, then the leftovers to the
  // biggest remainders (newest first on ties).
  const shares = owned.map((s) => (s.count / total) * lit);
  const given = shares.map((x) => Math.floor(x));
  let left = lit - given.reduce((a, b) => a + b, 0);
  const byRemainder = owned.map((_, i) => i).sort((a, b) => shares[b]! - given[b]! - (shares[a]! - given[a]!) || a - b);
  for (const i of byRemainder) {
    if (left <= 0) break;
    given[i]!++;
    left--;
  }
  // Every type with chips keeps a rack, taken from the type with the most racks.
  for (let i = 0; i < owned.length; i++) {
    if (given[i]! > 0) continue;
    let donor = -1;
    for (let j = 0; j < owned.length; j++) if (given[j]! > 1 && (donor < 0 || given[j]! > given[donor]!)) donor = j;
    if (donor < 0) break;
    given[donor]!--;
    given[i]!++;
  }

  const out: (string | null)[] = [];
  owned.forEach((s, i) => {
    for (let k = 0; k < given[i]!; k++) out.push(s.chip);
  });
  while (out.length < racks) out.push(null);
  return out;
}
