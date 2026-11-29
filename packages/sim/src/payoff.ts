import type { Content } from "./content/schema.js";
import { labKnows, monthIndex } from "./lab.js";
import { API_UNLOCK_TECHNIQUE } from "./market.js";
import { COMPUTE_OPTIMAL, planOptions, SCALING_LAWS, type PlanOptions } from "./planner.js";
import type { RunView } from "./run.js";

/**
 * What a technique buys, in the player's terms (prototype round 2, section
 * 3.4). Computed from the sim, not written by hand, by comparing the lab
 * without the technique and with it. Works before research (what it would
 * buy) and after (what it bought). The view turns tags into words.
 */
export type PayoffTag =
  /** Quality the planner's current Best quality option gains. */
  | { kind: "quality"; points: number }
  /** A capability that needs it; `alsoNeeds` are other techniques the lab does not know yet. */
  | { kind: "capability"; capability: string; alsoNeeds: string[] }
  | { kind: "api" }
  | { kind: "data"; source: string }
  | { kind: "planner"; what: "curve" | "best_split" }
  /**
   * When it goes public, and how many months early researching from now gets
   * it (null without research points; zero or less when it goes public first).
   */
  | { kind: "time"; publicMonth: number; researchMonths: number | null; monthsEarly: number | null };

/** Quality gains smaller than this are not worth a tag. */
export const PAYOFF_MIN_QUALITY = 0.5;

export interface PayoffInput {
  /** The planner's current settings, for the quality tag; null to skip it. */
  plan: { budgetMonths: number; data: readonly string[]; checkpointEvery: number; year: number } | null;
  /** Month index of now (year * 12 + month - 1). */
  nowMonth: number;
  pointsPerMonth: number;
}

/** The lab as if it did not know the technique, and as if it did. */
function withAndWithout(view: RunView, id: string): { without: RunView; with: RunView } {
  const lab = {
    ...view.lab,
    secret: view.lab.secret.filter((t) => t !== id),
    published: view.lab.published.filter((t) => t !== id),
  };
  const field = { public: view.field.public.filter((t) => t !== id) };
  return {
    without: { ...view, lab, field },
    with: { ...view, lab, field: { public: [...field.public, id] } },
  };
}

function bestQuality(plan: PlanOptions | null): number | null {
  const best = plan?.options.find((o) => o.kind === "best_quality");
  return best ? best.quality.low : null;
}

export function researchPayoff(view: RunView, content: Content, id: string, input: PayoffInput): PayoffTag[] {
  const technique = content.techniques.find((t) => t.id === id);
  if (!technique) return [];
  const views = withAndWithout(view, id);
  const knownWithout = labKnows(views.without.field, views.without.lab);
  const tags: PayoffTag[] = [];

  if (input.plan) {
    const settings = { ...input.plan, name: "" };
    const before = bestQuality(planOptions(views.without, content, settings));
    const after = bestQuality(planOptions(views.with, content, settings));
    if (before !== null && after !== null && after - before >= PAYOFF_MIN_QUALITY) {
      tags.push({ kind: "quality", points: after - before });
    }
  }

  for (const c of content.capabilities) {
    if (c.speculative || !c.required_techniques.includes(id)) continue;
    const alsoNeeds = c.required_techniques.filter((t) => t !== id && !knownWithout.includes(t));
    tags.push({ kind: "capability", capability: c.id, alsoNeeds });
  }

  if (id === API_UNLOCK_TECHNIQUE) tags.push({ kind: "api" });
  for (const d of content.dataSources) if (d.unlock_technique === id) tags.push({ kind: "data", source: d.id });
  if (id === SCALING_LAWS) tags.push({ kind: "planner", what: "curve" });
  if (id === COMPUTE_OPTIMAL) tags.push({ kind: "planner", what: "best_split" });

  const publicMonth = monthIndex(technique.field_year, 0);
  const queued = view.lab.research.queue.find((q) => q.technique === id);
  const knownNow = labKnows(view.field, view.lab).includes(id);
  const remaining = knownNow ? 0 : Math.max(0, technique.research_cost - (queued?.points ?? 0));
  const researchMonths = knownNow ? 0 : input.pointsPerMonth > 0 ? remaining / input.pointsPerMonth : null;
  tags.push({
    kind: "time",
    publicMonth,
    researchMonths,
    monthsEarly: researchMonths === null ? null : publicMonth - (input.nowMonth + researchMonths),
  });
  return tags;
}
