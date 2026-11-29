import type { Content } from "./content/schema.js";
import {
  labKnows,
  RUN_INCIDENTS,
  type MissedCapability,
  type Model,
  type Run,
  type RunLimit,
  type RunReport,
} from "./lab.js";
import { canResearch } from "./research.js";
import { bestSplit, effectiveScale, recipeQuality, type Recipe } from "./scaling.js";
import type { SimState } from "./sim.js";

/**
 * The report a finished run leaves on its model (prototype round 2, section
 * 3.6), so players can say why a run went well or badly. All of it is
 * computed from the formula, not written by hand: each limit is the quality
 * one fix alone would have added at the same compute.
 */

/** Limits worth less than this much quality are left out. */
export const REPORT_MIN_GAIN = 0.5;

function isPostTraining(content: Content, id: string): boolean {
  return content.techniques.find((t) => t.id === id)?.field === "post_training";
}

/** Techniques with a formula effect a pretraining run could have used: known now, or researchable now. */
function techniqueCandidates(content: Content, s: SimState, used: readonly string[]): string[] {
  const known = labKnows(s.field, s.lab);
  return content.techniques
    .filter(
      (t) =>
        t.field !== "post_training" &&
        !used.includes(t.id) &&
        (known.includes(t.id) || canResearch(t, known)) &&
        (t.compute_multiplier !== 1 || t.params_multiplier !== 1 || t.data_multiplier !== 1),
    )
    .map((t) => t.id);
}

/** Most sources a data-mix search tries every subset of (2^n mixes). */
const MAX_SEARCHED_SOURCES = 8;

/** Every non-empty subset, in a fixed order. Past MAX_SEARCHED_SOURCES, only the whole set. */
function subsets(ids: readonly string[]): string[][] {
  if (ids.length > MAX_SEARCHED_SOURCES) return [[...ids]];
  const out: string[][] = [];
  for (let mask = 1; mask < 1 << ids.length; mask++) out.push(ids.filter((_, i) => (mask >> i) & 1));
  return out;
}

function pretrainingLimits(content: Content, s: SimState, trained: Recipe, quality: number): RunLimit[] {
  const limits: RunLimit[] = [];
  const known = labKnows(s.field, s.lab);

  const flops = 6 * trained.params * trained.tokens;
  const best = bestSplit(content, flops, trained.techniques, trained.data);
  const splitGain = recipeQuality(content, { ...trained, ...best }) - quality;
  limits.push({
    kind: "split",
    tooFew: best.tokens / best.params > trained.tokens / trained.params ? "tokens" : "params",
    gain: splitGain,
  });

  const usable = content.dataSources
    .filter((d) => d.stage === "pretraining" && (!d.unlock_technique || known.includes(d.unlock_technique)))
    .map((d) => d.id);
  let bestData = quality;
  let bestMix: string[] = [...trained.data];
  for (const mix of subsets(usable)) {
    const q = recipeQuality(content, { ...trained, data: mix });
    if (q > bestData) {
      bestData = q;
      bestMix = mix;
    }
  }
  limits.push({ kind: "data", gain: bestData - quality, epochs: effectiveScale(content, trained).epochs, mix: bestMix });

  const candidates = techniqueCandidates(content, s, trained.techniques)
    .map((id) => ({ id, gain: recipeQuality(content, { ...trained, techniques: [...trained.techniques, id] }) - quality }))
    .filter((c) => c.gain > 0)
    .sort((a, b) => b.gain - a.gain);
  if (candidates.length > 0) {
    const all = [...trained.techniques, ...candidates.map((c) => c.id)];
    limits.push({
      kind: "techniques",
      gain: recipeQuality(content, { ...trained, techniques: all }) - quality,
      techniques: candidates.map((c) => c.id),
    });
  }

  return limits.filter((l) => l.gain >= REPORT_MIN_GAIN).sort((a, b) => b.gain - a.gain);
}

/**
 * The capability the model came closest to: fewest missing pieces, content
 * order on ties. A base model lacking only post-training counts one piece.
 */
export function nearestMissed(content: Content, s: SimState, model: Model, checkQuality: number): MissedCapability | null {
  const known = labKnows(s.field, s.lab);
  const base = model.baseModelId === null;
  let nearest: MissedCapability | null = null;
  let nearestScore = Infinity;
  for (const c of content.capabilities) {
    if (c.speculative || model.capabilities.includes(c.id)) continue;
    let postTraining = false;
    const techniques: string[] = [];
    for (const t of c.required_techniques) {
      if (model.techniques.includes(t)) continue;
      if (base && known.includes(t) && isPostTraining(content, t)) postTraining = true;
      else techniques.push(t);
    }
    const data: string[] = [];
    for (const d of c.required_data) {
      if (model.data.includes(d)) continue;
      if (base && content.dataSources.find((x) => x.id === d)?.stage === "post_training") postTraining = true;
      else data.push(d);
    }
    const capabilities = c.required_capabilities.filter((r) => !model.capabilities.includes(r));
    const qualityShort = Math.max(0, (c.min_quality ?? 0) - checkQuality);
    const score = (qualityShort > 0 ? 1 : 0) + techniques.length + data.length + capabilities.length + (postTraining ? 1 : 0);
    if (score > 0 && score < nearestScore) {
      nearest = { capability: c.id, qualityShort, techniques, data, capabilities, postTraining };
      nearestScore = score;
    }
  }
  return nearest;
}

/** Builds the report for a run that is finishing into `model` (not yet in the lab's list). */
export function runReport(content: Content, s: SimState, run: Run, model: Model, progress: number): RunReport {
  const incidents: RunReport["incidents"] = [];
  for (const kind of RUN_INCIDENTS) {
    const of = run.incidents.filter((i) => i.kind === kind);
    if (of.length === 0) continue;
    let monthsLost = 0;
    for (const i of of) monthsLost += i.monthsLost;
    incidents.push({ kind, count: of.length, monthsLost });
  }

  const pretraining = run.spec.baseModelId === null;
  let limits: RunLimit[] = [];
  let dataBugQuality = 0;
  if (pretraining && model.tokens > 0) {
    const trained: Recipe = {
      params: model.params,
      tokens: model.tokens * run.dataPenalty,
      techniques: model.techniques,
      data: model.data,
    };
    limits = pretrainingLimits(content, s, trained, model.quality);
    dataBugQuality = Math.max(0, recipeQuality(content, { ...trained, tokens: model.tokens }) - model.quality);
  }

  const before = new Set<string>();
  for (const m of s.lab.models) for (const c of m.capabilities) before.add(c);

  return {
    progress,
    limits,
    incidents,
    dataBugQuality,
    evalSurprise: run.surprise,
    gained: model.capabilities.filter((c) => !before.has(c)),
    missed: nearestMissed(content, s, model, model.quality + run.surprise),
  };
}
