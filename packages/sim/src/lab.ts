import type { Cents } from "./money.js";

/**
 * State of the player's lab and the field around it (M1 prototype scope,
 * milestone plan). Plain JSON data, part of SimState and every save.
 *
 * Calendar dates inside the lab are month indexes (year * 12 + month), since
 * how many ticks a month lasts depends on the era.
 */

export interface ChipStack {
  chip: string;
  count: number;
}

/** The one cluster of the prototype: owned chips and the train-vs-serve split. */
export interface ClusterState {
  chips: ChipStack[];
  /** Share of the cluster given to training, 0 to 1. The rest serves products. */
  trainShare: number;
}

export interface ResearchItem {
  technique: string;
  points: number;
}

export interface ResearchState {
  /** Researchers work on the first item whose prerequisites are known. */
  queue: ResearchItem[];
}

/** What the player asks for when starting a run. */
export interface RunSpec {
  name: string;
  /** Parameters N. Ignored for post-training runs, which keep the base model's N. */
  params: number;
  /** Training tokens D. */
  tokens: number;
  data: string[];
  /** Checkpoint every this share of the run (0.02 to 0.5). More often costs speed. */
  checkpointEvery: number;
  /** Post-training run on this model, or null for pretraining. */
  baseModelId: number | null;
}

export const RUN_INCIDENTS = [
  "node_failure",
  "loss_spike",
  "data_bug",
  "overheating",
  "power_cap",
  "eval_surprise",
] as const;
export type RunIncident = (typeof RUN_INCIDENTS)[number];

/** The lab's two run slots: one pretraining run and one post-training run at a time. */
export const RUN_SLOTS = ["pretrain", "post"] as const;
export type RunSlot = (typeof RUN_SLOTS)[number];

export function slotFor(spec: Pick<RunSpec, "baseModelId">): RunSlot {
  return spec.baseModelId === null ? "pretrain" : "post";
}

export function runIn(lab: LabState, slot: RunSlot): Run | null {
  return slot === "pretrain" ? lab.run : lab.postRun;
}

export function setRunIn(lab: LabState, slot: RunSlot, run: Run | null): void {
  if (slot === "pretrain") lab.run = run;
  else lab.postRun = run;
}

export interface RunSample {
  /** Share of planned compute done, 0 to 1. */
  progress: number;
  quality: number;
}

export interface Run {
  spec: RunSpec;
  /** Techniques known when the run started: the recipe it trains with. */
  techniques: string[];
  startedMonth: number;
  flopsNeeded: number;
  flopsDone: number;
  /** FLOPs done at the last checkpoint. A loss spike or a rollback returns here. */
  checkpoint: number;
  /** Multiplier on effective D from data bugs. */
  dataPenalty: number;
  /** Quality bonus (or malus) from eval surprises, for capability checks only. */
  surprise: number;
  /** Ticks left before a node failure is repaired. */
  pausedTicks: number;
  /** Speed factor from overheating or power caps, and how long it lasts. */
  throttle: number;
  throttleTicks: number;
  samples: RunSample[];
  incidents: RunIncidentRecord[];
}

export interface RunIncidentRecord {
  kind: RunIncident;
  month: number;
  /** Calendar months of training the incident cost: paused, slowed or rolled back. 0 when it cost none. */
  monthsLost: number;
}

/**
 * What most held a finished run back (prototype round 2, section 3.6). Each
 * gain is how much quality fixing it alone would have added at the same compute.
 */
export type RunLimit =
  | { kind: "split"; tooFew: "tokens" | "params"; gain: number }
  /** `mix` is the best mix of the pretraining sources the lab could use. */
  | { kind: "data"; gain: number; epochs: number; mix: string[] }
  | { kind: "techniques"; gain: number; techniques: string[] };

/** The capability a model came closest to without getting, and what it lacked. */
export interface MissedCapability {
  capability: string;
  /** Quality points short of its floor, 0 if the floor was met. */
  qualityShort: number;
  /** Techniques the lab did not know. */
  techniques: string[];
  /** Pretraining data that was not in the mix. */
  data: string[];
  /** Capabilities it builds on that the model lacked. */
  capabilities: string[];
  /** A base model that would get it from post-training. */
  postTraining: boolean;
}

/** The short report a finished run leaves on its model. */
export interface RunReport {
  /** Share of the planned run that was trained (less than 1 if stopped early). */
  progress: number;
  /** Biggest first; only limits worth at least REPORT_MIN_GAIN quality. Empty for post-training. */
  limits: RunLimit[];
  /** Incidents by kind, in RUN_INCIDENTS order. */
  incidents: { kind: RunIncident; count: number; monthsLost: number }[];
  /** Quality data bugs cost. */
  dataBugQuality: number;
  /** Net points eval surprises moved the capability check. */
  evalSurprise: number;
  /** Capabilities no earlier model of the lab had. */
  gained: string[];
  missed: MissedCapability | null;
}

export interface Model {
  id: number;
  name: string;
  params: number;
  /** Tokens actually trained on (less than planned if stopped early). */
  tokens: number;
  data: string[];
  techniques: string[];
  quality: number;
  capabilities: string[];
  month: number;
  baseModelId: number | null;
  /** What held the run back and what happened during it. Null for models from before reports. */
  report: RunReport | null;
}

export interface ApiState {
  /** Deployed model, or null when the API is offline. */
  modelId: number | null;
  /** Price in whole cents per billion tokens ($1 per million is 100,000). */
  priceCentsPerBillion: Cents;
  /** Demand the API has won, tokens per second. Moves toward the market's offer. */
  users: number;
  /** Last tick's numbers, for the view. Tokens per second. */
  demand: number;
  capacity: number;
  served: number;
  /** Last tick's share of the API market, 0 to 1. */
  share: number;
}

export interface MonthLedger {
  salaries: Cents;
  compute: Cents;
  data: Cents;
  chips: Cents;
  revenue: Cents;
}

/** A funding round: offered when the lab reaches an investor milestone (goals.ts). */
export interface FundingRound {
  /** "seed" or a milestone id. */
  id: string;
  /** Month index the milestone was reached. */
  month: number;
  /** Reached after its target date: a smaller round. */
  late: boolean;
  /** What investors valued the lab at when they made the offer. */
  valuation: Cents;
  /** The offer, fixed when it is made: this much cash for this share of the lab. */
  cents: Cents;
  equity: number;
  /** Whether the player took it. */
  raised: boolean;
}

export interface FinanceState {
  /** Revenue earned this month in fractional cents; paid out at month end. */
  accruedCents: number;
  month: MonthLedger;
  lastMonth: MonthLedger;
  /** Rounds offered so far, in the order they were offered. */
  rounds: FundingRound[];
  /** Share of the lab sold to investors, 0 to 1. */
  equitySold: number;
  /** All revenue banked since the start. */
  revenueTotal: Cents;
  bankrupt: boolean;
}

export interface LabState {
  research: ResearchState;
  /** Techniques the lab found and has not published. They still count as known. */
  secret: string[];
  published: string[];
  reputation: number;
  cluster: ClusterState;
  /** The pretraining run, if one is training. */
  run: Run | null;
  /** The post-training run, if one is training. It can run beside a pretraining run. */
  postRun: Run | null;
  models: Model[];
  nextModelId: number;
  api: ApiState;
  finance: FinanceState;
}

export interface FieldState {
  /** Techniques everyone knows, in the order they went public. */
  public: string[];
}

export interface RivalModel {
  name: string;
  quality: number;
  capabilities: string[];
  params: number;
  month: number;
}

export interface RivalState {
  archetype: string;
  name: string;
  secret: string[];
  model: RivalModel | null;
  modelsReleased: number;
  nextReleaseMonth: number;
  /** Price in whole cents per billion tokens. */
  priceCentsPerBillion: Cents;
  /** Last tick's share of the API market, for the view. */
  share: number;
}

export function emptyLedger(): MonthLedger {
  return { salaries: 0, compute: 0, data: 0, chips: 0, revenue: 0 };
}

export function createLab(): LabState {
  return {
    research: { queue: [] },
    secret: [],
    published: [],
    reputation: 0,
    cluster: { chips: [], trainShare: 1 },
    run: null,
    postRun: null,
    models: [],
    nextModelId: 1,
    api: { modelId: null, priceCentsPerBillion: 2_000_000, users: 0, demand: 0, capacity: 0, served: 0, share: 0 },
    finance: {
      accruedCents: 0,
      month: emptyLedger(),
      lastMonth: emptyLedger(),
      rounds: [],
      equitySold: 0,
      revenueTotal: 0,
      bankrupt: false,
    },
  };
}

export function monthIndex(year: number, month: number): number {
  return year * 12 + month;
}

/** Public techniques plus a lab's own secrets. */
export function knownTechniques(field: FieldState, secret: readonly string[]): string[] {
  const known = [...field.public];
  for (const t of secret) if (!known.includes(t)) known.push(t);
  return known;
}

/** Techniques the player's lab can use. */
export function labKnows(field: FieldState, lab: LabState): string[] {
  return knownTechniques(field, lab.secret);
}
