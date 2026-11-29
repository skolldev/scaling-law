import { clusterPeakFlops, TRAINING_UTILIZATION } from "./cluster.js";
import type { Content } from "./content/schema.js";
import { bestQuality } from "./finance.js";
import { computeOptimal } from "./formulas.js";
import { labKnows, type RunSpec } from "./lab.js";
import type { Cents } from "./money.js";
import {
  checkpointOverhead,
  dataCost,
  MIN_CHECKPOINT_EVERY,
  postTrainingRecipe,
  runFlops,
  SECONDS_PER_MONTH,
  validateRunSpec,
  type RunView,
} from "./run.js";
import { capabilitiesFor, effectiveScale, recipeQuality, type Recipe } from "./scaling.js";

/**
 * The run planner (GDD section 9). What it shows depends on what the lab
 * knows: before Scaling laws only a vague verdict against the lab's best
 * model; after it the predicted quality curve and capabilities; after
 * Compute-optimal scaling also the best N and D for the same compute.
 *
 * Pure: the client calls it on the frames it receives.
 */
export const SCALING_LAWS = "scaling_laws";
export const COMPUTE_OPTIMAL = "compute_optimal_scaling";
/** Quality difference the vague verdict treats as "about the same". */
export const VAGUE_MARGIN = 8;
export const CURVE_POINTS = 11;

export type PlannerKnowledge = "vague" | "curve" | "optimal";
export type Verdict = "unknown" | "better" | "similar" | "worse";

export interface RunPreview {
  flops: number;
  /** Calendar months at the current training share, or null with no training compute. */
  months: number | null;
  dataCost: Cents;
  epochs: number;
  knowledge: PlannerKnowledge;
  /** Against the lab's best model. Always available. */
  verdict: Verdict;
  curve: { progress: number; quality: number }[] | null;
  quality: number | null;
  capabilities: string[] | null;
  /** Compute-optimal N and D for the same compute. */
  suggestion: { params: number; tokens: number } | null;
  /** Why the run cannot start, if it cannot. */
  problem: string | null;
  warnings: string[];
}

function plannedRecipe(view: RunView, content: Content, spec: RunSpec): { recipe: Recipe; baseQuality: number | null } {
  const techniques = labKnows(view.field, view.lab);
  const base = spec.baseModelId === null ? undefined : view.lab.models.find((m) => m.id === spec.baseModelId);
  if (!base) return { recipe: { params: spec.params, tokens: spec.tokens, techniques, data: spec.data }, baseQuality: null };
  return { recipe: postTrainingRecipe(content, base, techniques, spec.data), baseQuality: base.quality };
}

export function previewRun(view: RunView, content: Content, spec: RunSpec): RunPreview {
  const known = labKnows(view.field, view.lab);
  const knowledge: PlannerKnowledge = known.includes(COMPUTE_OPTIMAL)
    ? "optimal"
    : known.includes(SCALING_LAWS)
      ? "curve"
      : "vague";

  const flops = runFlops(view.lab, spec);
  const trainFlops =
    clusterPeakFlops(content, view.lab.cluster) *
    view.lab.cluster.trainShare *
    TRAINING_UTILIZATION *
    (1 - checkpointOverhead(Math.max(spec.checkpointEvery, MIN_CHECKPOINT_EVERY)));
  const { recipe, baseQuality } = plannedRecipe(view, content, spec);
  const quality = baseQuality ?? (spec.data.length > 0 ? recipeQuality(content, recipe) : 0);
  const scale = effectiveScale(content, { ...recipe, tokens: spec.tokens });

  let verdict: Verdict = "unknown";
  if (view.lab.models.length > 0) {
    const diff = quality - bestQuality(view.lab);
    verdict = diff > VAGUE_MARGIN ? "better" : diff < -VAGUE_MARGIN ? "worse" : "similar";
  }

  const warnings: string[] = [];
  if (spec.baseModelId === null && scale.epochs > 1) {
    warnings.push(`The run repeats its data ${scale.epochs.toFixed(1)} times. Repeats are worth less.`);
  }
  if (trainFlops <= 0) warnings.push("No compute is set aside for training.");

  const showCurve = knowledge !== "vague";
  const curve: { progress: number; quality: number }[] = [];
  if (showCurve) {
    for (let i = 0; i < CURVE_POINTS; i++) {
      const progress = i / (CURVE_POINTS - 1);
      curve.push({ progress, quality: baseQuality ?? recipeQuality(content, recipe, progress) });
    }
  }

  return {
    flops,
    months: trainFlops > 0 ? flops / trainFlops / SECONDS_PER_MONTH : null,
    dataCost: dataCost(content, spec.data, spec.tokens),
    epochs: scale.epochs,
    knowledge,
    verdict,
    curve: showCurve ? curve : null,
    quality: showCurve ? quality : null,
    capabilities: showCurve ? capabilitiesFor(content, { quality, techniques: recipe.techniques, data: recipe.data }) : null,
    suggestion: knowledge === "optimal" && spec.baseModelId === null ? computeOptimal(flops) : null,
    problem: validateRunSpec(view, content, spec),
    warnings,
  };
}
