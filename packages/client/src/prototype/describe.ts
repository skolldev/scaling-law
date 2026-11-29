import type { Content, Model, PayoffTag, RunIncident, RunLimit, RunReport, SimEvent } from "@scaling-law/sim";
import { MILESTONES, postTrainingOffer, ROLE_INFO, SERIES_B_REVENUE } from "@scaling-law/sim";
import type { Frame } from "../sim/protocol.js";
import { money, monthName, percent, quality } from "./format.js";

/** Plain-English lines for the event log. */
export type Tone = "info" | "good" | "bad";

export const INCIDENT_TEXT: Record<RunIncident, string> = {
  node_failure: "A node failed. The run is paused until it is repaired.",
  loss_spike: "Loss spike. The run rolled back to its last checkpoint.",
  data_bug: "A data bug spoiled some of the training data.",
  overheating: "The racks are overheating. The run slows down for a while.",
  power_cap: "The run hit the power cap and slows down for a while.",
  eval_surprise: "Eval surprise: the model is doing things nobody planned for.",
};

/** What each milestone asks for, in the player's words. */
export const MILESTONE_NEEDS: Record<string, string> = {
  series_a: "Train a model that writes Fluent text.",
  series_b: `Serve a model on the API and earn ${money(SERIES_B_REVENUE)} in one month.`,
  series_c: "Release a chat model. Post-train a base model to get Chat.",
  series_d: "Release a model better than the rival's latest.",
};

export function roundName(id: string): string {
  if (id === "seed") return "Seed";
  return MILESTONES.find((m) => m.id === id)?.name ?? id;
}

export function describeEvent(e: SimEvent, content: Content): { text: string; tone: Tone } | null {
  const technique = (id: string) => content.techniques.find((t) => t.id === id)?.name ?? id;
  const capability = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const caps = (ids: string[]) => (ids.length ? ids.map(capability).join(", ") : "nothing useful yet");
  switch (e.type) {
    case "yearStarted":
      return { text: `It is ${e.year}.`, tone: "info" };
    case "techniquePublic":
      switch (e.how) {
        case "field":
          return { text: `${technique(e.technique)} is now public. Every lab can use it.`, tone: "info" };
        case "published":
          return { text: `You published ${technique(e.technique)}. Researchers everywhere are reading it.`, tone: "good" };
        case "leaked":
          return { text: `${technique(e.technique)} leaked. Every lab has it now.`, tone: "bad" };
        case "rival":
          return { text: `A rival published ${technique(e.technique)}. Every lab can use it.`, tone: "info" };
      }
    // falls through: the inner switch covers every case
    case "researchCompleted":
      return { text: `Your researchers found ${technique(e.technique)}. Only your lab knows it.`, tone: "good" };
    case "runStarted":
      return { text: `Training run "${e.name}" started.`, tone: "info" };
    case "runIncident":
      return { text: INCIDENT_TEXT[e.kind], tone: e.kind === "eval_surprise" ? "info" : "bad" };
    case "runFinished":
      return { text: `${e.name} is done. Quality ${quality(e.quality)}. It can do: ${caps(e.capabilities)}.`, tone: "good" };
    case "runCancelled":
      return { text: `Training run "${e.name}" was cancelled.`, tone: "bad" };
    case "rivalModelReleased":
      return { text: `${e.rival} released ${e.name}. Quality ${quality(e.quality)}.`, tone: "info" };
    case "milestoneReached": {
      const next = MILESTONES[MILESTONES.findIndex((m) => m.id === e.round) + 1];
      const offer = `${roundName(e.round)} reached. Investors offer ${money(e.cents)} for ${percent(e.equity)} of the lab`;
      const late = e.late ? " (a smaller round: it came after the target date)" : "";
      const then = next ? ` Next goal: ${MILESTONE_NEEDS[next.id]}` : " That was the last milestone.";
      return { text: `${offer}${late}. Take it in Goals.${then}`, tone: "good" };
    }
    case "fundingRaised":
      return { text: `You raised ${money(e.cents)} in your ${roundName(e.round)} round.`, tone: "good" };
    case "gameEnded":
      return { text: `The game is over. Your stake is worth ${money(e.score)}.`, tone: "info" };
    case "bankrupt":
      return { text: "Your lab ran out of money.", tone: "bad" };
    case "staffHired":
      return { text: `${e.name} joined as ${ROLE_INFO[e.role].name}.`, tone: "good" };
    case "staffFired":
      return { text: `${e.name} left the lab.`, tone: "bad" };
    case "commandRejected":
      return { text: `Could not do that: ${e.reason}.`, tone: "bad" };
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
  const names = fresh.map((id) => content.capabilities.find((c) => c.id === id)?.name ?? id).join(", ");
  return `${base.name} could gain ${names} with post-training. Use Post-train in the Models list.`;
}

// ---------------------------------------------------------------- research payoff

/** Short tag text for the Research panel. The time tag is a sentence of its own: see `payoffTime`. */
export function payoffText(tag: PayoffTag, content: Content): string | null {
  const capability = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const technique = (id: string) => content.techniques.find((t) => t.id === id)?.name ?? id;
  switch (tag.kind) {
    case "quality":
      return `+${quality(tag.points)} quality on your planned run`;
    case "capability":
      return tag.alsoNeeds.length === 0
        ? `Unlocks ${capability(tag.capability)}`
        : `Unlocks ${capability(tag.capability)} (with ${tag.alsoNeeds.map(technique).join(", ")})`;
    case "api":
      return "Opens the API";
    case "data":
      return `Unlocks ${content.dataSources.find((d) => d.id === tag.source)?.name ?? tag.source}`;
    case "planner":
      return tag.what === "curve" ? "Shows the quality curve" : "Finds the best size for a budget";
    case "time":
      return null;
  }
}

export function payoffTime(tags: readonly PayoffTag[]): string | null {
  const time = tags.find((t): t is Extract<PayoffTag, { kind: "time" }> => t.kind === "time");
  if (!time) return null;
  const when = `Public in ${monthName(time.publicMonth)}.`;
  if (time.monthsEarly === null) return `${when} Hire researchers to get it sooner.`;
  if (time.monthsEarly < 1) return `${when} It goes public before research would finish.`;
  return `${when} Researching now gets it about ${Math.round(time.monthsEarly)} months early.`;
}

/** The log note when your researchers finish a technique: what changed, and the head start. */
export function researchDoneNote(tags: readonly PayoffTag[], name: string, content: Content): string {
  const capability = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const parts: string[] = [];
  for (const tag of tags) {
    switch (tag.kind) {
      case "api":
        parts.push("You can open the API now");
        break;
      case "quality":
        parts.push(`Your planned run gains ${quality(tag.points)} quality`);
        break;
      case "capability":
        if (tag.alsoNeeds.length === 0) parts.push(`Models can now get ${capability(tag.capability)}`);
        break;
      case "data":
        parts.push(`${content.dataSources.find((d) => d.id === tag.source)?.name ?? tag.source} is available`);
        break;
      case "planner":
        parts.push(tag.what === "curve" ? "The planner shows the quality curve" : "The planner finds the best size");
        break;
      case "time":
        break;
    }
  }
  const time = tags.find((t): t is Extract<PayoffTag, { kind: "time" }> => t.kind === "time");
  const early = time && time.monthsEarly !== null && time.monthsEarly >= 1 ? Math.round(time.monthsEarly) : 0;
  const lead = early > 0 ? `${early} months before anyone else` : "";
  const effects = parts.length > 0 ? ` ${parts.join(". ")}${lead ? `, ${lead}` : ""}.` : lead ? ` You have it ${lead}.` : "";
  return `${name} done.${effects} Only your lab knows it.`;
}

// ---------------------------------------------------------------- run report

const INCIDENT_NAMES: Record<RunIncident, [string, string]> = {
  node_failure: ["node failure", "node failures"],
  loss_spike: ["loss spike", "loss spikes"],
  data_bug: ["data bug", "data bugs"],
  overheating: ["overheating", "overheatings"],
  power_cap: ["power cap", "power caps"],
  eval_surprise: ["eval surprise", "eval surprises"],
};

/** A limit as a short phrase, plus a tip on how to fix it when there is one. */
function limitText(limit: RunLimit, content: Content): { phrase: string; tip: string | null } {
  const technique = (id: string) => content.techniques.find((t) => t.id === id)?.name ?? id;
  const source = (id: string) => content.dataSources.find((d) => d.id === id)?.name ?? id;
  switch (limit.kind) {
    case "split":
      return limit.tooFew === "tokens"
        ? { phrase: "too few tokens for its size", tip: "Train a smaller model on more tokens." }
        : { phrase: "too few parameters for its compute", tip: "Train a bigger model on fewer tokens." };
    case "data":
      return {
        phrase: limit.epochs > 1 ? `repeating its data ${limit.epochs.toFixed(1)} times` : "its data mix",
        tip: `Try ${limit.mix.map(source).join(", ")}.`,
      };
    case "techniques":
      return { phrase: `missing ${limit.techniques.map(technique).join(", ")}`, tip: null };
  }
}

/** Plain-English lines for a model's run report. */
export function reportLines(report: RunReport, pretraining: boolean, content: Content): { text: string; tone: Tone }[] {
  const capability = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const technique = (id: string) => content.techniques.find((t) => t.id === id)?.name ?? id;
  const source = (id: string) => content.dataSources.find((d) => d.id === id)?.name ?? id;
  const lines: { text: string; tone: Tone }[] = [];
  if (report.progress < 0.999) lines.push({ text: `Stopped at ${percent(report.progress)} of the plan.`, tone: "bad" });

  const [main, ...rest] = report.limits;
  if (main) {
    const m = limitText(main, content);
    lines.push({
      text: `Held back most by ${m.phrase}: about +${quality(main.gain)} quality if fixed.${m.tip ? ` ${m.tip}` : ""}`,
      tone: "info",
    });
    for (const l of rest) {
      const t = limitText(l, content);
      lines.push({ text: `Also ${t.phrase} (+${quality(l.gain)}).${t.tip ? ` ${t.tip}` : ""}`, tone: "info" });
    }
  } else if (pretraining) {
    lines.push({ text: "Nothing obvious held it back. More compute is the way up.", tone: "good" });
  }

  if (report.incidents.length > 0) {
    const parts = report.incidents.map((i) => {
      const name = INCIDENT_NAMES[i.kind][i.count === 1 ? 0 : 1];
      const lost = i.monthsLost >= 0.05 ? ` (${i.monthsLost.toFixed(1)} months lost)` : "";
      return `${i.count} ${name}${lost}`;
    });
    lines.push({ text: `Incidents: ${parts.join(", ")}.`, tone: "bad" });
  }
  if (report.dataBugQuality >= 0.5) lines.push({ text: `Data bugs cost ${quality(report.dataBugQuality)} quality.`, tone: "bad" });
  if (report.evalSurprise !== 0) {
    const sign = report.evalSurprise > 0 ? "+" : "";
    lines.push({ text: `Eval surprises judged its skills as if quality were ${sign}${report.evalSurprise}.`, tone: "info" });
  }

  if (report.gained.length > 0) lines.push({ text: `New for your lab: ${report.gained.map(capability).join(", ")}.`, tone: "good" });
  const m = report.missed;
  if (m) {
    const needs: string[] = [];
    if (m.qualityShort > 0) needs.push(`${Math.ceil(m.qualityShort)} more quality`);
    for (const t of m.techniques) needs.push(technique(t));
    for (const d of m.data) needs.push(`${source(d)} in the mix`);
    for (const c of m.capabilities) needs.push(`${capability(c)} first`);
    if (m.postTraining) needs.push("post-training");
    lines.push({ text: `Nearest miss: ${capability(m.capability)}. Needs ${needs.join(", ")}.`, tone: "info" });
  }
  return lines;
}
