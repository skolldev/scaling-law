import type { Content, Technique } from "./content/schema.js";
import type { SimEvent } from "./events.js";
import { labKnows, type FieldState, type LabState } from "./lab.js";
import type { Prng } from "./prng.js";
import type { Staff } from "./staff.js";

/**
 * Research and the field clock (GDD section 11). In Historical mode every
 * technique goes public in January of its field year at the latest.
 * Researchers can get there first; the lab then chooses to publish or keep
 * the technique secret, and secrets can leak.
 */

/** Research points per calendar month by role. Placeholders. */
export const RESEARCH_POINTS_PER_MONTH = { researcher: 8, ml_engineer: 3 } as const;
/** Chance per month that each secret technique leaks. Placeholder. */
export const SECRET_LEAK_PER_MONTH = 0.02;
/** Reputation from publishing: per 100 research points of the technique. Placeholder. */
export const REPUTATION_PER_100_POINTS = 4;

export function researchPointsPerMonth(staff: readonly Pick<Staff, "role">[]): number {
  let points = 0;
  for (const p of staff) {
    if (p.role === "researcher") points += RESEARCH_POINTS_PER_MONTH.researcher;
    else if (p.role === "ml_engineer") points += RESEARCH_POINTS_PER_MONTH.ml_engineer;
  }
  return points;
}

function makePublic(
  field: FieldState,
  id: string,
  how: "field" | "published" | "leaked" | "rival",
  emit: (e: SimEvent) => void,
): void {
  if (field.public.includes(id)) return;
  field.public.push(id);
  emit({ type: "techniquePublic", technique: id, how });
}

/**
 * Makes public every technique whose field year has come. Runs at game start
 * and every month, so saves from before a technique existed catch up.
 */
export function advanceFieldClock(
  content: Content,
  field: FieldState,
  year: number,
  emit: (e: SimEvent) => void,
): void {
  for (const t of content.techniques) {
    if (t.field_year <= year) makePublic(field, t.id, "field", emit);
  }
}

export function canResearch(technique: Technique, known: readonly string[]): boolean {
  return !known.includes(technique.id) && technique.prerequisites.every((p) => known.includes(p));
}

/** Advances the first researchable item in the queue by one tick's points. */
export function researchTick(
  content: Content,
  field: FieldState,
  lab: LabState,
  pointsThisTick: number,
  emit: (e: SimEvent) => void,
): void {
  const queue = lab.research.queue;
  // Drop items that became known some other way (field clock, rivals, leaks).
  const known = labKnows(field, lab);
  for (let i = queue.length - 1; i >= 0; i--) {
    if (known.includes((queue[i] as { technique: string }).technique)) queue.splice(i, 1);
  }
  if (pointsThisTick <= 0) return;
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i] as { technique: string; points: number };
    const technique = content.techniques.find((t) => t.id === item.technique);
    if (!technique || !canResearch(technique, known)) continue;
    item.points += pointsThisTick;
    if (item.points >= technique.research_cost) {
      queue.splice(i, 1);
      lab.secret.push(technique.id);
      emit({ type: "researchCompleted", technique: technique.id });
    }
    return;
  }
}

export function publishTechnique(
  content: Content,
  field: FieldState,
  lab: LabState,
  id: string,
  emit: (e: SimEvent) => void,
): string | null {
  const index = lab.secret.indexOf(id);
  if (index < 0) return "only your lab's own secret techniques can be published";
  lab.secret.splice(index, 1);
  lab.published.push(id);
  const technique = content.techniques.find((t) => t.id === id);
  lab.reputation += ((technique?.research_cost ?? 100) / 100) * REPUTATION_PER_100_POINTS;
  makePublic(field, id, "published", emit);
  return null;
}

/** Monthly: secrets may leak. Secrets that went public anyway are dropped. */
export function leakSecrets(field: FieldState, lab: LabState, rng: Prng, emit: (e: SimEvent) => void): void {
  for (let i = lab.secret.length - 1; i >= 0; i--) {
    const id = lab.secret[i] as string;
    if (field.public.includes(id)) {
      lab.secret.splice(i, 1);
    } else if (rng.chance(SECRET_LEAK_PER_MONTH)) {
      lab.secret.splice(i, 1);
      makePublic(field, id, "leaked", emit);
    }
  }
}

export function rivalPublishes(field: FieldState, id: string, emit: (e: SimEvent) => void): void {
  makePublic(field, id, "rival", emit);
}
