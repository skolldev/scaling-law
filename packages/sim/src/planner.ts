import { clusterPeakFlops, TRAINING_UTILIZATION } from "./cluster.js";
import type { Content } from "./content/schema.js";
import { bestQuality } from "./finance.js";
import { computeOptimal } from "./formulas.js";
import { labKnows, slotFor, type RunSpec } from "./lab.js";
import type { Cents } from "./money.js";
import {
  checkpointOverhead,
  dataCost,
  MIN_CHECKPOINT_EVERY,
  postTrainingRecipe,
  pretrainingTechniques,
  runFlops,
  SECONDS_PER_MONTH,
  startingShare,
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
  const known = labKnows(view.field, view.lab);
  const base = spec.baseModelId === null ? undefined : view.lab.models.find((m) => m.id === spec.baseModelId);
  if (!base) {
    const techniques = pretrainingTechniques(content, known);
    return { recipe: { params: spec.params, tokens: spec.tokens, techniques, data: spec.data }, baseQuality: null };
  }
  return { recipe: postTrainingRecipe(content, base, known, spec.data), baseQuality: base.quality };
}

/** Training FLOP/s a run would get if it started now, after checkpoint overhead. */
function plannedTrainFlops(view: RunView, content: Content, spec: RunSpec): number {
  return (
    clusterPeakFlops(content, view.lab.cluster) *
    view.lab.cluster.trainShare *
    TRAINING_UTILIZATION *
    startingShare(view.lab, slotFor(spec)) *
    (1 - checkpointOverhead(Math.max(spec.checkpointEvery, MIN_CHECKPOINT_EVERY)))
  );
}

export function previewRun(view: RunView, content: Content, spec: RunSpec): RunPreview {
  const known = labKnows(view.field, view.lab);
  const knowledge: PlannerKnowledge = known.includes(COMPUTE_OPTIMAL)
    ? "optimal"
    : known.includes(SCALING_LAWS)
      ? "curve"
      : "vague";

  const flops = runFlops(view.lab, spec);
  const trainFlops = plannedTrainFlops(view, content, spec);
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

/** Tokens in the default post-training run: a small, expensive mix. Placeholder. */
export const POST_TRAINING_TOKENS = 2e8;
export const POST_TRAINING_CHECKPOINT_EVERY = 0.25;

export interface PostTrainingOffer {
  /** A ready-to-start post-training run on the base model. */
  spec: RunSpec;
  /** Capabilities the tuned model would have that the base does not. */
  adds: string[];
  /** When post-training can add nothing yet: the next capability within reach and the technique it waits for. */
  next: { capability: string; technique: string } | null;
  /** Calendar months at the compute the run would get, or null with no training compute. */
  months: number | null;
  dataCost: Cents;
  /** Why the run cannot start, if it cannot. */
  problem: string | null;
}

/**
 * What post-training a base model can do now. The run uses the post-training
 * data sources the new capabilities need (every usable one if none is
 * needed). The interface shows this on the model and starts `spec` as is.
 */
export function postTrainingOffer(view: RunView, content: Content, baseModelId: number): PostTrainingOffer {
  const base = view.lab.models.find((m) => m.id === baseModelId);
  const known = labKnows(view.field, view.lab);
  const usable = content.dataSources
    .filter((d) => d.stage === "post_training" && (!d.unlock_technique || known.includes(d.unlock_technique)))
    .map((d) => d.id);
  const empty: PostTrainingOffer = {
    spec: { name: "", params: 0, tokens: POST_TRAINING_TOKENS, data: usable, checkpointEvery: POST_TRAINING_CHECKPOINT_EVERY, baseModelId },
    adds: [],
    next: null,
    months: null,
    dataCost: 0,
    problem: "that model does not exist",
  };
  if (!base) return empty;
  if (base.baseModelId !== null) return { ...empty, problem: "only base models can be post-trained" };

  const recipe = postTrainingRecipe(content, base, known, usable);
  const capabilities = capabilitiesFor(content, { quality: base.quality, techniques: recipe.techniques, data: recipe.data });
  const adds = capabilities.filter((c) => !base.capabilities.includes(c));
  const needed = usable.filter((id) => adds.some((c) => content.capabilities.find((x) => x.id === c)?.required_data.includes(id)));
  const data = needed.length > 0 ? needed : usable;
  const name = `${base.name} ${adds.includes("chat") ? "Chat" : "Tuned"}`.slice(0, 40);
  const spec: RunSpec = { ...empty.spec, name, params: base.params, data };

  let next: PostTrainingOffer["next"] = null;
  if (adds.length === 0) {
    for (const c of content.capabilities) {
      if (c.speculative || capabilities.includes(c.id) || (c.min_quality ?? 0) > base.quality) continue;
      const missing = c.required_techniques.find(
        (t) => !known.includes(t) && content.techniques.find((x) => x.id === t)?.field === "post_training",
      );
      if (missing) {
        next = { capability: c.id, technique: missing };
        break;
      }
    }
  }

  const trainFlops = plannedTrainFlops(view, content, spec);
  let problem: string | null = null;
  if (adds.length === 0) {
    const technique = next && content.techniques.find((t) => t.id === next.technique);
    problem = technique
      ? `post-training needs ${technique.name} first`
      : "post-training cannot add anything to this model; train a better base model";
  } else {
    problem = validateRunSpec(view, content, spec);
  }
  return {
    spec,
    adds,
    next,
    months: trainFlops > 0 ? runFlops(view.lab, spec) / trainFlops / SECONDS_PER_MONTH : null,
    dataCost: dataCost(content, data, spec.tokens),
    problem,
  };
}
