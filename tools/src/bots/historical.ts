import {
  API_REQUIRED_CAPABILITY,
  capabilitiesFor,
  clusterPeakFlops,
  computeOptimal,
  frontierFlops,
  labKnows,
  postTrainingRecipe,
  SECONDS_PER_MONTH,
  Sim,
  TRAINING_UTILIZATION,
  checkpointOverhead,
  type Chip,
  type Content,
  type Model,
  type RunSpec,
} from "@scaling-law/sim";

/**
 * The historical bot (milestone plan M1): a headless player that follows the
 * real history. It never researches (techniques arrive at their field years),
 * trains one frontier-sized base model a year on the historical compute
 * curve, post-trains its best base model whenever new techniques would add
 * capabilities, and sells it on the API. When it cannot pay for the compute
 * it is granted the cash and the gap is reported, so balance is measured on
 * the capabilities, not on the bot's luck with money.
 */
export interface BotOptions {
  seed?: string;
  startYear?: number;
  /** Runs until January of this year. */
  endYear?: number;
  /** Months a pretraining run should take; the bot buys chips to match. */
  runMonths?: number;
  /** Months between base-model runs. */
  cadenceMonths?: number;
  /** Share of the frontier's compute the bot trains with. 1 follows history. */
  computeScale?: number;
}

export interface BotModel {
  name: string;
  kind: "pretrain" | "post-train";
  year: number;
  month: number;
  params: number;
  tokens: number;
  quality: number;
  capabilities: string[];
}

export interface BotReport {
  /** First year and month (1-12) each capability appeared on one of the bot's models. */
  unlocks: Record<string, { year: number; month: number }>;
  models: BotModel[];
  /** Cash the bot was granted to keep up with the frontier, in cents. */
  grantedCents: number;
  finalCashCents: number;
  apiRevenueCents: number;
  rivalModels: { name: string; year: number; quality: number; capabilities: string[] }[];
}

const PRETRAIN_DATA = ["web_crawl", "code", "books_papers"];
const POST_TRAIN_DATA = ["human_labeled", "preference"];
const POST_TRAIN_TOKENS = 1e9;
const CHECKPOINT_EVERY = 0.1;

function newestChip(content: Content, year: number): Chip {
  let best: Chip | undefined;
  for (const chip of content.chips) if (chip.year <= year && (!best || chip.year > best.year)) best = chip;
  if (!best) throw new Error(`no chip on sale in ${year}`);
  return best;
}

export function runHistoricalBot(content: Content, opts: BotOptions = {}): BotReport {
  const startYear = opts.startYear ?? 2017;
  const endYear = opts.endYear ?? 2024;
  const runMonths = opts.runMonths ?? 3;
  const cadence = opts.cadenceMonths ?? 12;
  const computeScale = opts.computeScale ?? 1;
  const sim = Sim.create({ seed: opts.seed ?? "historical-bot", content, startYear });
  const s = sim.state;

  const report: BotReport = { unlocks: {}, models: [], grantedCents: 0, finalCashCents: 0, apiRevenueCents: 0, rivalModels: [] };
  let lastPretrainMonth = -Infinity;

  /** Applies a command now (as a player clicking during this tick). */
  const now = (command: Parameters<Sim["enqueue"]>[0]) => {
    sim.enqueue(command);
  };

  const ensureCash = (cents: number) => {
    const short = cents - s.cash;
    if (short > 0) {
      const grant = Math.ceil(short) + 100_000_00; // and a $100k cushion
      now({ type: "grantCash", cents: grant });
      report.grantedCents += grant;
    }
  };

  const bestBase = (): Model | undefined => {
    let best: Model | undefined;
    for (const m of s.lab.models) if (m.baseModelId === null && (!best || m.quality > best.quality)) best = m;
    return best;
  };

  const usableData = (ids: string[]) => {
    const known = labKnows(s.field, s.lab);
    return ids.filter((id) => {
      const source = content.dataSources.find((d) => d.id === id);
      return source && (!source.unlock_technique || known.includes(source.unlock_technique));
    });
  };

  const decide = () => {
    if (s.lab.run) return;
    const year = s.clock.year;
    const monthIdx = year * 12 + s.clock.month;
    const known = labKnows(s.field, s.lab);

    // 1. Post-train the best base model if today's techniques add capabilities.
    const base = bestBase();
    if (base) {
      const data = usableData(POST_TRAIN_DATA);
      const recipe = postTrainingRecipe(content, base, known, data);
      const tuned = capabilitiesFor(content, { quality: base.quality, techniques: recipe.techniques, data: recipe.data });
      const best = s.lab.models.filter((m) => m.baseModelId === base.id || m.id === base.id);
      const has = new Set(best.flatMap((m) => m.capabilities));
      if (data.length > 0 && tuned.some((c) => !has.has(c))) {
        const spec: RunSpec = {
          name: `${base.name} chat`,
          params: base.params,
          tokens: POST_TRAIN_TOKENS,
          data,
          checkpointEvery: CHECKPOINT_EVERY,
          baseModelId: base.id,
        };
        ensureCash(5_000_000_00);
        now({ type: "setTrainShare", share: 1 });
        now({ type: "startRun", spec });
        return;
      }
    }

    // 2. A frontier-sized base model once a year.
    if (monthIdx - lastPretrainMonth < cadence) return;
    const finish = monthIdx + runMonths;
    const flops = frontierFlops(content, Math.floor(finish / 12), finish % 12) * computeScale;
    const { params, tokens } = computeOptimal(flops);
    const chip = newestChip(content, year);
    const needed = flops / (runMonths * SECONDS_PER_MONTH) / (TRAINING_UTILIZATION * (1 - checkpointOverhead(CHECKPOINT_EVERY)));
    const have = clusterPeakFlops(content, s.lab.cluster);
    const count = Math.max(0, Math.ceil((needed - have) / (chip.tflops * 1e12)));
    ensureCash(count * chip.price * 100 + 20_000_000_00);
    if (count > 0) now({ type: "buyChips", chip: chip.id, count });
    now({ type: "setTrainShare", share: 1 });
    now({
      type: "startRun",
      spec: {
        name: `Base ${year}`,
        params,
        tokens,
        data: usableData(PRETRAIN_DATA),
        checkpointEvery: CHECKPOINT_EVERY,
        baseModelId: null,
      },
    });
    lastPretrainMonth = monthIdx;
  };

  const afterRun = (modelId: number) => {
    const model = s.lab.models.find((m) => m.id === modelId);
    if (!model) return;
    report.models.push({
      name: model.name,
      kind: model.baseModelId === null ? "pretrain" : "post-train",
      year: s.clock.year,
      month: s.clock.month + 1,
      params: model.params,
      tokens: model.tokens,
      quality: model.quality,
      capabilities: model.capabilities,
    });
    for (const c of model.capabilities) report.unlocks[c] ??= { year: s.clock.year, month: s.clock.month + 1 };
    // Serve the best model with fluent text on the API, sharing the cluster.
    const deployable = s.lab.models.filter((m) => m.capabilities.includes(API_REQUIRED_CAPABILITY));
    const best = deployable.sort((a, b) => b.quality - a.quality || b.capabilities.length - a.capabilities.length)[0];
    if (best) now({ type: "deployModel", modelId: best.id });
    now({ type: "setTrainShare", share: 0.3 });
  };

  sim.events.on("runFinished", (e) => afterRun(e.modelId));
  sim.events.on("rivalModelReleased", (e) =>
    report.rivalModels.push({ name: `${e.rival} ${e.name}`, year: s.clock.year, quality: e.quality, capabilities: e.capabilities }),
  );
  sim.events.on("salariesPaid", () => {
    // Monthly: keep the lab solvent so balance is judged on capabilities.
    ensureCash(0);
  });

  decide();
  while (s.clock.year < endYear) {
    const events = sim.step();
    if (events.some((e) => e.type === "monthStarted" || e.type === "runFinished")) decide();
    for (const e of events) if (e.type === "salariesPaid") report.apiRevenueCents += s.lab.finance.lastMonth.revenue;
  }
  report.finalCashCents = s.cash;
  return report;
}
