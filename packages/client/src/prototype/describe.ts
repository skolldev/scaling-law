import type { Content, RunIncident, SimEvent } from "@scaling-law/sim";
import { ROLE_INFO } from "@scaling-law/sim";
import { money, quality } from "./format.js";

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
    case "fundingRaised":
      return { text: `You raised ${money(e.cents)} at a ${money(e.valuation)} valuation.`, tone: "good" };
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
