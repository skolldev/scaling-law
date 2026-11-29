import type { Content, Model, RunIncident, SimEvent } from "@scaling-law/sim";
import { MILESTONES, postTrainingOffer, ROLE_INFO, SERIES_B_REVENUE } from "@scaling-law/sim";
import type { Frame } from "../sim/protocol.js";
import { money, percent, quality } from "./format.js";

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
