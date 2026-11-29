import type { Content, Rival } from "./content/schema.js";
import type { SimEvent } from "./events.js";
import { knownTechniques, type FieldState, type RivalState } from "./lab.js";
import { goingPrice } from "./market.js";
import type { Prng } from "./prng.js";
import { rivalPublishes } from "./research.js";
import { capabilitiesFor, frontierFlops, frontierQuality, frontierRecipe, recipeQuality } from "./scaling.js";

/**
 * The prototype's one rival (milestone plan M1): a fictional lab from an
 * archetype that trains on the historical compute curve, researches a little
 * ahead of the field clock and sells an API. Rates are placeholders.
 */

/** Monthly chance, per point of research weight, to find a technique due next year. */
export const RIVAL_RESEARCH_PER_MONTH = 0.04;
/** Months between releases: base, less this times the product weight. */
export const RIVAL_RELEASE_MONTHS = { base: 12, productDiscount: 4 };

export function rivalArchetype(content: Content, rival: RivalState): Rival | undefined {
  return content.rivals.find((r) => r.id === rival.archetype);
}

export function createRival(
  content: Content,
  rng: Prng,
  year: number,
  month: number,
  archetypeId?: string,
): RivalState | null {
  const eligible = content.rivals.filter((r) => r.start_year <= year);
  const archetype = archetypeId ? content.rivals.find((r) => r.id === archetypeId) : eligible.length > 0 ? rng.pick(eligible) : undefined;
  if (!archetype) return null;
  const name = content.names.labs.length > 0 ? rng.pick(content.names.labs) : archetype.name;
  return {
    archetype: archetype.id,
    name,
    secret: [],
    model: null,
    modelsReleased: 0,
    nextReleaseMonth: year * 12 + month + rng.int(2, 9),
    priceCentsPerBillion: rivalPrice(content, archetype, frontierQuality(content, year, month), year, month),
    share: 0,
  };
}

/**
 * Cents per billion tokens for a model of this quality. Product-minded rivals
 * undercut the going price; purists charge more.
 */
export function rivalPrice(content: Content, archetype: Rival, quality: number, year: number, month: number): number {
  return Math.max(1, Math.round(goingPrice(content, quality, year, month) * (1.3 - 0.6 * archetype.weights.product)));
}

export function rivalKnows(field: FieldState, rival: RivalState): string[] {
  return knownTechniques(field, rival.secret);
}

/** Monthly rival turn: research, publishing and model releases. */
export function rivalMonth(
  content: Content,
  field: FieldState,
  rival: RivalState,
  rng: Prng,
  year: number,
  month: number,
  emit: (e: SimEvent) => void,
): void {
  const archetype = rivalArchetype(content, rival);
  if (!archetype) return;
  rival.secret = rival.secret.filter((t) => !field.public.includes(t));

  for (const t of content.techniques) {
    const known = rivalKnows(field, rival);
    if (known.includes(t.id) || t.field_year > year + 1) continue;
    if (!t.prerequisites.every((p) => known.includes(p))) continue;
    if (!rng.chance(archetype.weights.research * RIVAL_RESEARCH_PER_MONTH)) continue;
    if (t.publishable && rng.chance(archetype.weights.openness)) rivalPublishes(field, t.id, emit);
    else rival.secret.push(t.id);
  }

  const now = year * 12 + month;
  const priceFor = (quality: number) => rivalPrice(content, archetype, quality, year, month);
  rival.priceCentsPerBillion = priceFor(rival.model?.quality ?? frontierQuality(content, year, month));
  if (now < rival.nextReleaseMonth) return;

  const flops = frontierFlops(content, year, month) * (0.5 + 0.5 * archetype.weights.compute);
  const recipe = frontierRecipe(content, flops, rivalKnows(field, rival));
  const { params, techniques, data } = recipe;
  const quality = recipeQuality(content, recipe);
  const capabilities = capabilitiesFor(content, { quality, techniques, data });
  rival.priceCentsPerBillion = priceFor(quality);
  rival.modelsReleased++;
  rival.model = { name: `${rival.name.split(" ")[0]} ${rival.modelsReleased}`, quality, capabilities, params, month: now };
  const gap = RIVAL_RELEASE_MONTHS.base - RIVAL_RELEASE_MONTHS.productDiscount * archetype.weights.product;
  rival.nextReleaseMonth = now + Math.max(1, Math.round(gap));
  emit({ type: "rivalModelReleased", rival: rival.name, name: rival.model.name, quality, capabilities });
}
