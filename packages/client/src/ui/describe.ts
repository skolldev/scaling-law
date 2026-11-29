import type { Content, Model, PayoffTag, RunIncident, RunLimit, RunReport, SimEvent } from "@scaling-law/sim";
import { MILESTONES, postTrainingOffer, ROLE_INFO, SERIES_B_REVENUE } from "@scaling-law/sim";
import type { Frame } from "../sim/protocol.js";
import { t, type StringKey } from "../strings/index.js";
import { money, monthName, percent, quality } from "./format.js";

/** Lines for the event log, the run report and the research tags. */
export type Tone = "info" | "good" | "bad";

const INCIDENT_KEY: Record<RunIncident, StringKey> = {
  node_failure: "incident.node_failure",
  loss_spike: "incident.loss_spike",
  data_bug: "incident.data_bug",
  overheating: "incident.overheating",
  power_cap: "incident.power_cap",
  eval_surprise: "incident.eval_surprise",
};

export function incidentText(kind: RunIncident): string {
  return t(INCIDENT_KEY[kind]);
}

const MILESTONE_KEY: Record<string, StringKey> = {
  series_a: "milestone.series_a.needs",
  series_b: "milestone.series_b.needs",
  series_c: "milestone.series_c.needs",
  series_d: "milestone.series_d.needs",
};

/** What each milestone asks for, in the player's words. */
export function milestoneNeeds(id: string): string {
  const key = MILESTONE_KEY[id];
  return key ? t(key, { revenue: money(SERIES_B_REVENUE) }) : "";
}

export function roundName(id: string): string {
  if (id === "seed") return t("round.seed");
  return MILESTONES.find((m) => m.id === id)?.name ?? id;
}

/** Names joined for a sentence: "Fluent text, Code". */
export function list(items: readonly string[]): string {
  return items.join(t("format.listSeparator"));
}

export function describeEvent(e: SimEvent, content: Content): { text: string; tone: Tone } | null {
  const technique = (id: string) => content.techniques.find((x) => x.id === id)?.name ?? id;
  const capability = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const caps = (ids: string[]) => (ids.length ? list(ids.map(capability)) : t("event.capsNone"));
  switch (e.type) {
    case "yearStarted":
      return { text: t("event.yearStarted", { year: e.year }), tone: "info" };
    case "techniquePublic":
      switch (e.how) {
        case "field":
          return { text: t("event.techniquePublic.field", { technique: technique(e.technique) }), tone: "info" };
        case "published":
          return { text: t("event.techniquePublic.published", { technique: technique(e.technique) }), tone: "good" };
        case "leaked":
          return { text: t("event.techniquePublic.leaked", { technique: technique(e.technique) }), tone: "bad" };
        case "rival":
          return { text: t("event.techniquePublic.rival", { technique: technique(e.technique) }), tone: "info" };
      }
    // falls through: the inner switch covers every case
    case "researchCompleted":
      return { text: t("event.researchCompleted", { technique: technique(e.technique) }), tone: "good" };
    case "runStarted":
      return { text: t("event.runStarted", { name: e.name }), tone: "info" };
    case "runIncident":
      return { text: incidentText(e.kind), tone: e.kind === "eval_surprise" ? "info" : "bad" };
    case "runFinished":
      return { text: t("event.runFinished", { name: e.name, quality: quality(e.quality), caps: caps(e.capabilities) }), tone: "good" };
    case "runCancelled":
      return { text: t("event.runCancelled", { name: e.name }), tone: "bad" };
    case "rivalModelReleased":
      return { text: t("event.rivalModelReleased", { rival: e.rival, name: e.name, quality: quality(e.quality) }), tone: "info" };
    case "milestoneReached": {
      const next = MILESTONES[MILESTONES.findIndex((m) => m.id === e.round) + 1];
      const vars = { round: roundName(e.round), cents: money(e.cents), equity: percent(e.equity), next: next ? milestoneNeeds(next.id) : "" };
      const key: StringKey = e.late
        ? next
          ? "event.milestoneReached.late"
          : "event.milestoneReached.lateLast"
        : next
          ? "event.milestoneReached"
          : "event.milestoneReached.last";
      return { text: t(key, vars), tone: "good" };
    }
    case "fundingRaised":
      return { text: t("event.fundingRaised", { cents: money(e.cents), round: roundName(e.round) }), tone: "good" };
    case "gameEnded":
      return { text: t("event.gameEnded", { score: money(e.score) }), tone: "info" };
    case "bankrupt":
      return { text: t("event.bankrupt"), tone: "bad" };
    case "staffHired":
      return { text: t("event.staffHired", { name: e.name, role: ROLE_INFO[e.role].name }), tone: "good" };
    case "staffFired":
      return { text: t("event.staffFired", { name: e.name }), tone: "bad" };
    case "commandRejected":
      // The reason is English text from the sim: a known gap (ADR 0016).
      return { text: t("event.commandRejected", { reason: e.reason }), tone: "bad" };
    default:
      return null;
  }
}

/**
 * After a post-training technique arrives: which base model it could
 * improve, if any. Looks at the best base model only, to keep the log short.
 */
export function postTrainingNote(frame: Frame, content: Content): string | null {
  const lab = frame.lab;
  let base: Model | undefined;
  for (const m of lab.models) if (m.baseModelId === null && (!base || m.quality > base.quality)) base = m;
  if (!base || lab.postRun?.spec.baseModelId === base.id) return null;
  const offer = postTrainingOffer({ field: frame.field, lab, cash: frame.cash }, content, base.id);
  const tuned = new Set(lab.models.filter((m) => m.baseModelId === base.id).flatMap((m) => m.capabilities));
  const fresh = offer.adds.filter((c) => !tuned.has(c));
  if (fresh.length === 0) return null;
  const names = list(fresh.map((id) => content.capabilities.find((c) => c.id === id)?.name ?? id));
  return t("event.postTrainingNote", { model: base.name, caps: names });
}

// ---------------------------------------------------------------- research payoff

/** Short tag text for the Research panel. The time tag is a sentence of its own: see `payoffTime`. */
export function payoffText(tag: PayoffTag, content: Content): string | null {
  const capability = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const technique = (id: string) => content.techniques.find((x) => x.id === id)?.name ?? id;
  switch (tag.kind) {
    case "quality":
      return t("payoff.quality", { points: quality(tag.points) });
    case "capability":
      return tag.alsoNeeds.length === 0
        ? t("payoff.capability", { capability: capability(tag.capability) })
        : t("payoff.capabilityWith", { capability: capability(tag.capability), with: list(tag.alsoNeeds.map(technique)) });
    case "api":
      return t("payoff.api");
    case "data":
      return t("payoff.data", { source: content.dataSources.find((d) => d.id === tag.source)?.name ?? tag.source });
    case "planner":
      return tag.what === "curve" ? t("payoff.plannerCurve") : t("payoff.plannerOptimal");
    case "time":
      return null;
  }
}

export function payoffTime(tags: readonly PayoffTag[]): string | null {
  const time = tags.find((x): x is Extract<PayoffTag, { kind: "time" }> => x.kind === "time");
  if (!time) return null;
  const when = monthName(time.publicMonth);
  if (time.monthsEarly === null) return t("payoff.time.noResearchers", { when });
  if (time.monthsEarly < 1) return t("payoff.time.tooLate", { when });
  return t("payoff.time.early", { when, count: Math.round(time.monthsEarly) });
}

/** The log note when your researchers finish a technique: what changed, and the head start. */
export function researchDoneNote(tags: readonly PayoffTag[], name: string, content: Content): string {
  const capability = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const parts: string[] = [];
  for (const tag of tags) {
    switch (tag.kind) {
      case "api":
        parts.push(t("researchDone.api"));
        break;
      case "quality":
        parts.push(t("researchDone.quality", { points: quality(tag.points) }));
        break;
      case "capability":
        if (tag.alsoNeeds.length === 0) parts.push(t("researchDone.capability", { capability: capability(tag.capability) }));
        break;
      case "data":
        parts.push(t("researchDone.data", { source: content.dataSources.find((d) => d.id === tag.source)?.name ?? tag.source }));
        break;
      case "planner":
        parts.push(tag.what === "curve" ? t("researchDone.plannerCurve") : t("researchDone.plannerOptimal"));
        break;
      case "time":
        break;
    }
  }
  const time = tags.find((x): x is Extract<PayoffTag, { kind: "time" }> => x.kind === "time");
  const early = time && time.monthsEarly !== null && time.monthsEarly >= 1 ? Math.round(time.monthsEarly) : 0;
  const effects = parts.join(t("researchDone.separator"));
  if (parts.length > 0 && early > 0) return t("researchDone.effectsEarly", { name, effects, count: early });
  if (parts.length > 0) return t("researchDone.effects", { name, effects });
  if (early > 0) return t("researchDone.early", { name, count: early });
  return t("researchDone.plain", { name });
}

// ---------------------------------------------------------------- run report

const INCIDENT_COUNT_KEY: Record<RunIncident, StringKey> = {
  node_failure: "report.incident.node_failure",
  loss_spike: "report.incident.loss_spike",
  data_bug: "report.incident.data_bug",
  overheating: "report.incident.overheating",
  power_cap: "report.incident.power_cap",
  eval_surprise: "report.incident.eval_surprise",
};

/** A limit as a short phrase, plus a tip on how to fix it when there is one. */
function limitText(limit: RunLimit, content: Content): { phrase: string; tip: string | null } {
  const technique = (id: string) => content.techniques.find((x) => x.id === id)?.name ?? id;
  const source = (id: string) => content.dataSources.find((d) => d.id === id)?.name ?? id;
  switch (limit.kind) {
    case "split":
      return limit.tooFew === "tokens"
        ? { phrase: t("report.limit.tooFewTokens"), tip: t("report.limit.tooFewTokensTip") }
        : { phrase: t("report.limit.tooFewParams"), tip: t("report.limit.tooFewParamsTip") };
    case "data":
      return {
        phrase: limit.epochs > 1 ? t("report.limit.repeats", { epochs: limit.epochs.toFixed(1) }) : t("report.limit.mix"),
        tip: t("report.limit.mixTip", { sources: list(limit.mix.map(source)) }),
      };
    case "techniques":
      return { phrase: t("report.limit.techniques", { techniques: list(limit.techniques.map(technique)) }), tip: null };
  }
}

/** Plain-English lines for a model's run report. */
export function reportLines(report: RunReport, pretraining: boolean, content: Content): { text: string; tone: Tone }[] {
  const capability = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const technique = (id: string) => content.techniques.find((x) => x.id === id)?.name ?? id;
  const source = (id: string) => content.dataSources.find((d) => d.id === id)?.name ?? id;
  const withTip = (text: string, tip: string | null) => (tip ? t("report.withTip", { text, tip }) : text);
  const lines: { text: string; tone: Tone }[] = [];
  if (report.progress < 0.999) lines.push({ text: t("report.stopped", { progress: percent(report.progress) }), tone: "bad" });

  const [main, ...rest] = report.limits;
  if (main) {
    const m = limitText(main, content);
    lines.push({ text: withTip(t("report.mainLimit", { phrase: m.phrase, gain: quality(main.gain) }), m.tip), tone: "info" });
    for (const l of rest) {
      const x = limitText(l, content);
      lines.push({ text: withTip(t("report.alsoLimit", { phrase: x.phrase, gain: quality(l.gain) }), x.tip), tone: "info" });
    }
  } else if (pretraining) {
    lines.push({ text: t("report.noLimit"), tone: "good" });
  }

  if (report.incidents.length > 0) {
    const parts = report.incidents.map((i) => {
      const what = t(INCIDENT_COUNT_KEY[i.kind], { count: i.count });
      return i.monthsLost >= 0.05 ? t("report.incidentLost", { what, months: i.monthsLost.toFixed(1) }) : what;
    });
    lines.push({ text: t("report.incidents", { list: list(parts) }), tone: "bad" });
  }
  if (report.dataBugQuality >= 0.5) lines.push({ text: t("report.dataBugs", { quality: quality(report.dataBugQuality) }), tone: "bad" });
  if (report.evalSurprise !== 0) {
    const sign = report.evalSurprise > 0 ? "+" : "";
    lines.push({ text: t("report.evalSurprise", { delta: `${sign}${report.evalSurprise}` }), tone: "info" });
  }

  if (report.gained.length > 0) lines.push({ text: t("report.gained", { caps: list(report.gained.map(capability)) }), tone: "good" });
  const m = report.missed;
  if (m) {
    const needs: string[] = [];
    if (m.qualityShort > 0) needs.push(t("report.needs.quality", { count: Math.ceil(m.qualityShort) }));
    for (const x of m.techniques) needs.push(technique(x));
    for (const d of m.data) needs.push(t("report.needs.data", { source: source(d) }));
    for (const c of m.capabilities) needs.push(t("report.needs.capability", { capability: capability(c) }));
    if (m.postTraining) needs.push(t("report.needs.postTraining"));
    lines.push({ text: t("report.nearestMiss", { capability: capability(m.capability), needs: list(needs) }), tone: "info" });
  }
  return lines;
}
