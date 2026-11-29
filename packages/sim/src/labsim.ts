import { ticksPerMonth } from "./clock.js";
import type { Command } from "./commands.js";
import type { Content } from "./content/schema.js";
import type { SimEvent } from "./events.js";
import {
  addChips,
  chipPrice,
  clusterPeakFlops,
  findChip,
  MAX_CHIP_ORDER,
  RESALE_SHARE,
  removeChips,
  TRAINING_UTILIZATION,
} from "./cluster.js";
import { accrueRevenue, closeMonth, FUNDING_EQUITY, spend, valuation } from "./finance.js";
import { labKnows, monthIndex, RUN_SLOTS, runIn, setRunIn, slotFor } from "./lab.js";
import {
  createRun,
  dataCost,
  finishRun,
  rollbackRun,
  runFlops,
  runTick,
  SECONDS_PER_MONTH,
  slotFlops,
  validateRunSpec,
} from "./run.js";
import { addCents, mulCents } from "./money.js";
import {
  API_REQUIRED_CAPABILITY,
  API_UNLOCK_TECHNIQUE,
  apiMarketTokens,
  developerValue,
  goingPrice,
  marketShares,
  servingCapacity,
  TOKENS_PER_PRICE_UNIT,
  updateApiUsers,
  type Offer,
} from "./market.js";
import { createRival, rivalMonth } from "./rival.js";
import type { Prng } from "./prng.js";
import {
  advanceFieldClock,
  canResearch,
  leakSecrets,
  publishTechnique,
  researchPointsPerMonth,
  researchTick,
} from "./research.js";
import type { SimState } from "./sim.js";

/**
 * The lab systems of the M1 prototype: research, the cluster, runs, the API
 * product, the rival and finance. Sim.step() calls into here; nothing else
 * changes lab state.
 */
export interface LabContext {
  state: SimState;
  content: Content;
  rng: Prng;
  emit: (event: SimEvent) => void;
}

export type LabCommand = Extract<
  Command,
  {
    type:
      | "queueResearch"
      | "cancelResearch"
      | "publishTechnique"
      | "buyChips"
      | "sellChips"
      | "setTrainShare"
      | "startRun"
      | "stopRun"
      | "cancelRun"
      | "rollbackRun"
      | "extendRun"
      | "deployModel"
      | "setApiPrice"
      | "raiseFunding";
  }
>;

const LAB_COMMANDS: readonly string[] = [
  "queueResearch",
  "cancelResearch",
  "publishTechnique",
  "buyChips",
  "sellChips",
  "setTrainShare",
  "startRun",
  "stopRun",
  "cancelRun",
  "rollbackRun",
  "extendRun",
  "deployModel",
  "setApiPrice",
  "raiseFunding",
];

/** Fractional calendar month index of the current tick. */
export function currentMonth(ctx: LabContext): number {
  const { state: s, content } = ctx;
  const tpm = ticksPerMonth(content, s.clock.year, s.settings.minGameDaysPerMonth);
  return monthIndex(s.clock.year, s.clock.month) + s.clock.monthTick / tpm;
}

export function isLabCommand(command: Command): command is LabCommand {
  return LAB_COMMANDS.includes(command.type);
}

/** Applies a lab command. Returns a rejection reason, or null if it applied. */
export function applyLabCommand(ctx: LabContext, command: LabCommand): string | null {
  const { state: s, content } = ctx;
  const lab = s.lab;
  switch (command.type) {
    case "queueResearch": {
      const technique = content.techniques.find((t) => t.id === command.technique);
      if (!technique) return `there is no technique called "${command.technique}"`;
      if (labKnows(s.field, lab).includes(technique.id)) return `${technique.name} is already known`;
      if (lab.research.queue.some((q) => q.technique === technique.id)) return `${technique.name} is already queued`;
      lab.research.queue.push({ technique: technique.id, points: 0 });
      return null;
    }
    case "cancelResearch": {
      const index = lab.research.queue.findIndex((q) => q.technique === command.technique);
      if (index < 0) return "that technique is not in the research queue";
      lab.research.queue.splice(index, 1);
      return null;
    }
    case "publishTechnique":
      return publishTechnique(content, s.field, lab, command.technique, ctx.emit);
    case "buyChips": {
      const chip = findChip(content, command.chip);
      if (!chip) return `there is no chip called "${command.chip}"`;
      if (chip.year > s.clock.year) return `${chip.name} is not on sale until ${chip.year}`;
      if (command.count > MAX_CHIP_ORDER) return `orders are limited to ${MAX_CHIP_ORDER} chips`;
      const cost = chipPrice(chip, command.count);
      if (cost > s.cash) return "not enough cash";
      spend(s, "chips", cost);
      addChips(lab.cluster, chip.id, command.count);
      return null;
    }
    case "sellChips": {
      const chip = findChip(content, command.chip);
      if (!chip) return `there is no chip called "${command.chip}"`;
      if (!removeChips(lab.cluster, chip.id, command.count)) return `the cluster has fewer than ${command.count} ${chip.name}`;
      s.cash = addCents(s.cash, mulCents(chipPrice(chip, command.count), RESALE_SHARE));
      return null;
    }
    case "setTrainShare":
      lab.cluster.trainShare = command.share;
      return null;
    case "startRun": {
      const reason = validateRunSpec(s, content, command.spec);
      if (reason) return reason;
      spend(s, "data", dataCost(content, command.spec.data, command.spec.tokens));
      const run = createRun(content, s, command.spec, Math.floor(currentMonth(ctx)));
      setRunIn(lab, slotFor(command.spec), run);
      ctx.emit({ type: "runStarted", name: command.spec.name, flops: run.flopsNeeded });
      return null;
    }
    case "stopRun": {
      const slot = command.slot ?? "pretrain";
      if (!runIn(lab, slot)) return noRun(slot);
      finishRun(content, s, ctx.emit, Math.floor(currentMonth(ctx)), slot);
      return null;
    }
    case "cancelRun": {
      const slot = command.slot ?? "pretrain";
      const run = runIn(lab, slot);
      if (!run) return noRun(slot);
      ctx.emit({ type: "runCancelled", name: run.spec.name });
      setRunIn(lab, slot, null);
      return null;
    }
    case "rollbackRun": {
      const run = runIn(lab, command.slot ?? "pretrain");
      if (!run) return noRun(command.slot ?? "pretrain");
      rollbackRun(run);
      return null;
    }
    case "extendRun": {
      const run = runIn(lab, command.slot ?? "pretrain");
      if (!run) return noRun(command.slot ?? "pretrain");
      const cost = dataCost(content, run.spec.data, command.tokens);
      if (cost > s.cash) return "not enough cash for the data";
      spend(s, "data", cost);
      run.spec.tokens += command.tokens;
      run.flopsNeeded = runFlops(lab, run.spec);
      return null;
    }
    case "deployModel": {
      if (command.modelId === null) {
        lab.api.modelId = null;
        return null;
      }
      const model = lab.models.find((m) => m.id === command.modelId);
      if (!model) return "that model does not exist";
      if (!labKnows(s.field, lab).includes(API_UNLOCK_TECHNIQUE)) return "the API product needs Few-shot prompting at scale";
      if (!model.capabilities.includes(API_REQUIRED_CAPABILITY)) return `${model.name} cannot write fluent text`;
      lab.api.modelId = model.id;
      return null;
    }
    case "setApiPrice":
      lab.api.priceCentsPerBillion = command.priceCentsPerBillion;
      return null;
    case "raiseFunding": {
      if (lab.finance.fundingRaised) return "the lab has already raised its round";
      const worth = valuation(content, lab, s.clock.year, s.clock.month);
      const cents = mulCents(worth, FUNDING_EQUITY);
      s.cash = addCents(s.cash, cents);
      lab.finance.fundingRaised = true;
      lab.finance.equitySold = FUNDING_EQUITY;
      ctx.emit({ type: "fundingRaised", cents, valuation: worth });
      return null;
    }
  }
}

function noRun(slot: "pretrain" | "post"): string {
  return slot === "pretrain" ? "no pretraining run is training" : "no post-training run is training";
}

/** Runs once per tick, after commands and the clock. */
export function labTick(ctx: LabContext, newMonth: boolean): void {
  const { state: s, content } = ctx;
  const tpm = ticksPerMonth(content, s.clock.year, s.settings.minGameDaysPerMonth);
  researchTick(content, s.field, s.lab, researchPointsPerMonth(s.staff) / tpm, ctx.emit);
  const peak = clusterPeakFlops(content, s.lab.cluster);
  const trainFlops = peak * s.lab.cluster.trainShare * TRAINING_UTILIZATION;
  // Shares are fixed before either run ticks, so a run finishing this tick
  // does not hand its compute to the other until the next one.
  const flops = RUN_SLOTS.map((slot) => slotFlops(s.lab, trainFlops, slot));
  RUN_SLOTS.forEach((slot, i) => {
    runTick({
      content,
      state: s,
      rng: ctx.rng,
      emit: ctx.emit,
      slot,
      trainFlops: flops[i] ?? 0,
      secondsPerTick: SECONDS_PER_MONTH / tpm,
      ticksPerMonth: tpm,
      month: currentMonth(ctx),
    });
  });
  marketTick(ctx, peak, tpm);
  if (newMonth) {
    closeMonth(s, content, ctx.emit);
    advanceFieldClock(content, s.field, s.clock.year, ctx.emit);
    leakSecrets(s.field, s.lab, ctx.rng, ctx.emit);
    // Saves from before rivals existed get one the first month after loading.
    if (!s.rival && s.settings.rivals) s.rival = createRival(content, ctx.rng, s.clock.year, s.clock.month);
    if (s.rival) rivalMonth(content, s.field, s.rival, ctx.rng, s.clock.year, s.clock.month, ctx.emit);
  }
}


/** The rival's API offer, if it has a model the market can use. */
export function rivalOffer(ctx: LabContext): Offer | null {
  const { state: s, content } = ctx;
  const rival = s.rival;
  if (!rival?.model) return null;
  const knows = s.field.public.includes(API_UNLOCK_TECHNIQUE) || rival.secret.includes(API_UNLOCK_TECHNIQUE);
  if (!knows || !rival.model.capabilities.includes(API_REQUIRED_CAPABILITY)) return null;
  return {
    quality: rival.model.quality,
    capabilityValue: developerValue(content, rival.model.capabilities),
    priceCentsPerBillion: rival.priceCentsPerBillion,
    goingCentsPerBillion: goingPrice(content, rival.model.quality, s.clock.year, s.clock.month),
  };
}

function marketTick(ctx: LabContext, peakFlops: number, tpm: number): void {
  const { state: s, content } = ctx;
  const api = s.lab.api;
  const year = currentMonth(ctx) / 12;
  const model = api.modelId === null ? undefined : s.lab.models.find((m) => m.id === api.modelId);
  const ours: Offer | null = model
    ? {
        quality: model.quality,
        capabilityValue: developerValue(content, model.capabilities),
        priceCentsPerBillion: api.priceCentsPerBillion,
        goingCentsPerBillion: goingPrice(content, model.quality, s.clock.year, s.clock.month),
      }
    : null;
  const [labShare = 0, rivalShare = 0] = marketShares([ours, rivalOffer(ctx)]);
  if (s.rival) s.rival.share = rivalShare;
  const demand = apiMarketTokens(year) * labShare;
  const capacity = model ? servingCapacity(peakFlops * (1 - s.lab.cluster.trainShare), model.params) : 0;
  const served = updateApiUsers(api, demand, capacity, tpm);
  accrueRevenue(s.lab, (served * (SECONDS_PER_MONTH / tpm) * api.priceCentsPerBillion) / TOKENS_PER_PRICE_UNIT);
}
