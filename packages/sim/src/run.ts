import { chipCount } from "./cluster.js";
import type { Content } from "./content/schema.js";
import type { SimEvent } from "./events.js";
import {
  labKnows,
  RUN_INCIDENTS,
  runIn,
  setRunIn,
  slotFor,
  type LabState,
  type Model,
  type Run,
  type RunIncident,
  type RunIncidentRecord,
  type RunSlot,
  type RunSpec,
} from "./lab.js";
import { mulCents, dollars, type Cents } from "./money.js";
import type { Prng } from "./prng.js";
import { capabilitiesFor, dataMix, recipeQuality, type Recipe } from "./scaling.js";
import { log10 } from "./dmath.js";
import { runReport } from "./report.js";
import type { SimState } from "./sim.js";

/**
 * Training runs (GDD section 9) on the prototype's one cluster. A lab has two
 * run slots: pretraining builds a base model from pretraining data and
 * techniques; post-training turns a base model into a tuned one with the
 * post-training techniques and data. The two can train at once, sharing the
 * training compute. Progress is compute done over 6ND. Run incidents are
 * rolled each tick from monthly rates; all rates are placeholders.
 */

/** Calendar seconds in a month (365.25 / 12 days). */
export const SECONDS_PER_MONTH = 2_629_800;
/** Speed lost to checkpoints: this divided by the checkpoint interval. */
export const CHECKPOINT_COST = 0.0025;
export const MIN_CHECKPOINT_EVERY = 0.02;
export const MAX_CHECKPOINT_EVERY = 0.5;
/** A curve sample is taken every this share of progress. */
export const SAMPLE_STEP = 0.02;
export const MAX_SAMPLES = 400;
export const MIN_PARAMS = 1e6;
export const MAX_PARAMS = 1e14;
export const MIN_TOKENS = 1e6;
export const MAX_TOKENS = 1e16;

/** Incidents per calendar month of training at incident rate 1. */
export const INCIDENT_RATES: Record<RunIncident, number> = {
  node_failure: 0.3,
  loss_spike: 0.25,
  data_bug: 0.15,
  overheating: 0.12,
  power_cap: 0.08,
  eval_surprise: 0.08,
};
/** Months a node failure pauses the run, before infra engineers speed repairs. */
export const NODE_REPAIR_MONTHS = 0.15;
export const DATA_BUG_PENALTY = 0.95;
export const OVERHEAT = { throttle: 0.6, months: 0.2 };
export const POWER_CAP = { throttle: 0.75, months: 0.4 };
/**
 * A post-training run costs at least this share of its base model's
 * pretraining compute: most of it is the model generating and scoring its
 * own answers, which scales with the model, not with the labeled data.
 * Placeholder.
 */
export const POST_TRAINING_COMPUTE_SHARE = 0.05;
/** Share of training compute a post-training run gets while a pretraining run also trains. Placeholder. */
export const POST_TRAINING_SHARE = 0.1;
/** Quality points an eval surprise moves the capability check, up or down. */
export const EVAL_SURPRISE_POINTS = 10;
/** Node failures are this much more likely while the racks overheat. */
export const OVERHEAT_FAILURE_FACTOR = 3;

export function checkpointOverhead(every: number): number {
  return CHECKPOINT_COST / every;
}

export function runProgress(run: Run): number {
  return run.flopsNeeded > 0 ? Math.min(1, run.flopsDone / run.flopsNeeded) : 1;
}

/** Cost of drawing tokens from a mix, sources in proportion to their size. */
export function dataCost(content: Content, data: readonly string[], tokens: number): Cents {
  const mix = dataMix(content, data);
  if (mix.tokens <= 0) return 0;
  let dollarsPerMillion = 0;
  for (const source of content.dataSources) {
    if (data.includes(source.id)) dollarsPerMillion += (source.tokens / mix.tokens) * source.cost_per_million_tokens;
  }
  return mulCents(dollars(dollarsPerMillion), tokens / 1e6);
}

function findModel(lab: LabState, id: number | null): Model | undefined {
  return id === null ? undefined : lab.models.find((m) => m.id === id);
}

function isPostTrainingTechnique(content: Content, id: string): boolean {
  return content.techniques.find((t) => t.id === id)?.field === "post_training";
}

/** The known techniques a pretraining run uses: everything except post-training. */
export function pretrainingTechniques(content: Content, known: readonly string[]): string[] {
  return known.filter((id) => !isPostTrainingTechnique(content, id));
}

/** Share of training compute a new run in `slot` would get, given what already trains. */
export function startingShare(lab: LabState, slot: RunSlot): number {
  const other = slot === "pretrain" ? lab.postRun : lab.run;
  if (!other) return 1;
  return slot === "post" ? POST_TRAINING_SHARE : 1 - POST_TRAINING_SHARE;
}

/**
 * Training compute each slot gets this tick: all of it for a run training
 * alone, split by POST_TRAINING_SHARE when both slots train.
 */
export function slotFlops(lab: LabState, trainFlops: number, slot: RunSlot): number {
  const both = lab.run !== null && lab.postRun !== null;
  if (!both) return trainFlops;
  return trainFlops * (slot === "post" ? POST_TRAINING_SHARE : 1 - POST_TRAINING_SHARE);
}

/**
 * What a post-training run makes of a base model: the base's own recipe plus
 * the post-training techniques known now and the new data. Pretraining
 * techniques found since the base was trained do not carry over (GDD section
 * 9: post-training is instruction tuning, preference training and RL).
 */
export function postTrainingRecipe(
  content: Content,
  base: Model,
  known: readonly string[],
  data: readonly string[],
): Recipe {
  const postTraining = known.filter((id) => isPostTrainingTechnique(content, id));
  return {
    params: base.params,
    tokens: base.tokens,
    techniques: union(base.techniques, postTraining),
    data: union(base.data, data),
  };
}

/** The recipe a run trains. */
export function runRecipe(content: Content, lab: LabState, run: Run): Recipe {
  const base = findModel(lab, run.spec.baseModelId);
  if (base) return postTrainingRecipe(content, base, run.techniques, run.spec.data);
  return {
    params: run.spec.params,
    tokens: run.spec.tokens * run.dataPenalty,
    techniques: run.techniques,
    data: run.spec.data,
  };
}

function union(a: readonly string[], b: readonly string[]): string[] {
  const out = [...a];
  for (const x of b) if (!out.includes(x)) out.push(x);
  return out;
}

/** Quality the run would have if it ended at `progress`. */
export function runQualityAt(content: Content, lab: LabState, run: Run, progress: number): number {
  const base = findModel(lab, run.spec.baseModelId);
  if (base) return base.quality;
  return recipeQuality(content, runRecipe(content, lab, run), progress);
}

/** The parts of the sim state the planner and run checks read. */
export type RunView = Pick<SimState, "field" | "lab" | "cash">;

export function validateRunSpec(s: RunView, content: Content, spec: RunSpec): string | null {
  const lab = s.lab;
  const post = slotFor(spec) === "post";
  if (runIn(lab, slotFor(spec))) return post ? "a post-training run is already training" : "a pretraining run is already training";
  if (typeof spec.name !== "string" || spec.name.length > 40) return "name must be a string of up to 40 characters";
  if (!(spec.tokens >= MIN_TOKENS && spec.tokens <= MAX_TOKENS)) return "the token budget must be between a million and 10 quadrillion";
  if (spec.baseModelId !== null && !findModel(lab, spec.baseModelId)) return "that base model does not exist";
  if (spec.baseModelId === null && !(spec.params >= MIN_PARAMS && spec.params <= MAX_PARAMS)) {
    return "the model must have between a million and 100 trillion parameters";
  }
  if (!(spec.checkpointEvery >= MIN_CHECKPOINT_EVERY && spec.checkpointEvery <= MAX_CHECKPOINT_EVERY)) {
    return `checkpoints must come every ${MIN_CHECKPOINT_EVERY * 100}% to ${MAX_CHECKPOINT_EVERY * 100}% of the run`;
  }
  if (spec.data.length === 0) return "the data mix is empty";
  const known = labKnows(s.field, lab);
  for (const id of spec.data) {
    const source = content.dataSources.find((d) => d.id === id);
    if (!source) return `there is no data source called "${id}"`;
    if (!post && source.stage === "post_training") return `${source.name} is for post-training, not pretraining`;
    if (post && source.stage === "pretraining") return `${source.name} is for pretraining, not post-training`;
    if (source.unlock_technique && !known.includes(source.unlock_technique)) {
      return `${source.name} needs a technique the lab does not know`;
    }
  }
  if (chipCount(lab.cluster) === 0) return "the cluster has no chips";
  if (dataCost(content, spec.data, spec.tokens) > s.cash) return "not enough cash for the data";
  return null;
}

/** Compute a run needs: 6ND, and for post-training at least POST_TRAINING_COMPUTE_SHARE of the base's. */
export function runFlops(lab: LabState, spec: RunSpec): number {
  const base = findModel(lab, spec.baseModelId);
  if (!base) return 6 * spec.params * spec.tokens;
  return Math.max(6 * base.params * spec.tokens, POST_TRAINING_COMPUTE_SHARE * 6 * base.params * base.tokens);
}

export function createRun(content: Content, s: SimState, spec: RunSpec, month: number): Run {
  const known = labKnows(s.field, s.lab);
  return {
    spec: { ...spec, data: [...spec.data] },
    techniques: slotFor(spec) === "pretrain" ? pretrainingTechniques(content, known) : known,
    startedMonth: month,
    flopsNeeded: runFlops(s.lab, spec),
    flopsDone: 0,
    checkpoint: 0,
    dataPenalty: 1,
    surprise: 0,
    pausedTicks: 0,
    throttle: 1,
    throttleTicks: 0,
    samples: [],
    incidents: [],
  };
}

export interface RunTickInput {
  content: Content;
  state: SimState;
  rng: Prng;
  emit: (e: SimEvent) => void;
  slot: RunSlot;
  /** Training FLOP/s available to the run this tick. */
  trainFlops: number;
  secondsPerTick: number;
  ticksPerMonth: number;
  /** Fractional month index, for incident log and curve. */
  month: number;
}

function sample(input: RunTickInput, run: Run): void {
  const progress = runProgress(run);
  if (run.samples.length >= MAX_SAMPLES) run.samples.splice(1, 1);
  run.samples.push({ progress, quality: runQualityAt(input.content, input.state.lab, run, progress) });
}

function incident(input: RunTickInput, run: Run, kind: RunIncident): void {
  const { state: s, rng, ticksPerMonth: tpm } = input;
  const record: RunIncidentRecord = { kind, month: Math.floor(input.month), monthsLost: 0 };
  run.incidents.push(record);
  switch (kind) {
    case "node_failure": {
      const infra = s.staff.filter((p) => p.role === "infra_engineer").length;
      run.pausedTicks = Math.max(1, Math.round((tpm * NODE_REPAIR_MONTHS) / (1 + 0.5 * infra)));
      record.monthsLost = run.pausedTicks / tpm;
      break;
    }
    case "loss_spike": {
      // Time to redo the lost work at full speed.
      const perMonth = input.trainFlops * (1 - checkpointOverhead(run.spec.checkpointEvery)) * input.secondsPerTick * tpm;
      if (perMonth > 0) record.monthsLost = (run.flopsDone - run.checkpoint) / perMonth;
      run.flopsDone = run.checkpoint;
      run.samples.push({ progress: runProgress(run), quality: runQualityAt(input.content, s.lab, run, runProgress(run)) });
      break;
    }
    case "data_bug":
      run.dataPenalty *= DATA_BUG_PENALTY;
      break;
    case "overheating":
      run.throttle = OVERHEAT.throttle;
      run.throttleTicks = Math.round(tpm * OVERHEAT.months);
      record.monthsLost = OVERHEAT.months * (1 - OVERHEAT.throttle);
      break;
    case "power_cap":
      run.throttle = Math.min(run.throttle, POWER_CAP.throttle);
      run.throttleTicks = Math.max(run.throttleTicks, Math.round(tpm * POWER_CAP.months));
      record.monthsLost = POWER_CAP.months * (1 - POWER_CAP.throttle);
      break;
    case "eval_surprise":
      run.surprise += rng.chance(0.6) ? EVAL_SURPRISE_POINTS : -EVAL_SURPRISE_POINTS;
      break;
  }
  input.emit({ type: "runIncident", kind });
}

function incidentRate(input: RunTickInput, run: Run, kind: RunIncident): number {
  const s = input.state;
  let rate = INCIDENT_RATES[kind] * s.settings.incidentRate;
  if (kind === "node_failure") {
    // Bigger clusters fail more often: 1x at 1,000 chips. Hot racks fail more.
    rate *= Math.min(2, Math.max(0.2, log10(chipCount(s.lab.cluster) + 1) / 3));
    if (run.throttleTicks > 0 && run.throttle === OVERHEAT.throttle) rate *= OVERHEAT_FAILURE_FACTOR;
  } else if (kind === "data_bug") {
    rate /= 1 + s.staff.filter((p) => p.role === "data_specialist").length;
  }
  return rate;
}

/** Advances the run in `input.slot` by one tick. */
export function runTick(input: RunTickInput): void {
  const run = runIn(input.state.lab, input.slot);
  if (!run) return;
  if (run.pausedTicks > 0) {
    run.pausedTicks--;
    return;
  }
  if (input.state.settings.incidentRate > 0) {
    for (const kind of RUN_INCIDENTS) {
      if (input.rng.chance(incidentRate(input, run, kind) / input.ticksPerMonth)) incident(input, run, kind);
    }
    if (run.pausedTicks > 0) return;
  }

  const before = runProgress(run);
  const speed = input.trainFlops * run.throttle * (1 - checkpointOverhead(run.spec.checkpointEvery));
  run.flopsDone = Math.min(run.flopsNeeded, run.flopsDone + speed * input.secondsPerTick);
  if (run.throttleTicks > 0 && --run.throttleTicks === 0) run.throttle = 1;

  const interval = run.spec.checkpointEvery * run.flopsNeeded;
  run.checkpoint = Math.max(run.checkpoint, Math.floor(run.flopsDone / interval) * interval);

  const progress = runProgress(run);
  if (run.samples.length === 0 || Math.floor(progress / SAMPLE_STEP) > Math.floor(before / SAMPLE_STEP)) {
    sample(input, run);
  }
  if (run.flopsDone >= run.flopsNeeded) finishRun(input.content, input.state, input.emit, Math.floor(input.month), input.slot);
}

/** Ends the run in a slot and adds its model. Stopping early trains on fewer tokens. */
export function finishRun(
  content: Content,
  s: SimState,
  emit: (e: SimEvent) => void,
  month: number,
  slot: RunSlot,
): Model | null {
  const lab = s.lab;
  const run = runIn(lab, slot);
  if (!run) return null;
  const progress = runProgress(run);
  const recipe = runRecipe(content, lab, run);
  const base = findModel(lab, run.spec.baseModelId);
  const quality = runQualityAt(content, lab, run, progress);
  const model: Model = {
    id: lab.nextModelId++,
    name: run.spec.name || `Model ${lab.nextModelId - 1}`,
    params: recipe.params,
    tokens: base ? base.tokens : run.spec.tokens * progress,
    data: [...recipe.data],
    techniques: [...recipe.techniques],
    quality,
    capabilities: capabilitiesFor(content, {
      quality: quality + run.surprise,
      techniques: recipe.techniques,
      data: recipe.data,
    }),
    month,
    baseModelId: run.spec.baseModelId,
    report: null,
  };
  model.report = runReport(content, s, run, model, progress);
  lab.models.push(model);
  setRunIn(lab, slot, null);
  emit({ type: "runFinished", modelId: model.id, name: model.name, quality, capabilities: model.capabilities });
  return model;
}

export function rollbackRun(run: Run): void {
  run.flopsDone = run.checkpoint;
}
