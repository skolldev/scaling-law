import { RUN_SLOTS, type RunSlot, type RunSpec } from "./lab.js";
import { isRole, type Role } from "./roles.js";

function validateSlot(slot: unknown): string | null {
  return slot === undefined || RUN_SLOTS.includes(slot as RunSlot) ? null : `slot must be one of ${RUN_SLOTS.join(", ")}`;
}

/** Highest API price a command may set: $10,000 per million tokens. */
export const MAX_API_PRICE_CENTS_PER_BILLION = 1e12;

/**
 * Commands are the only way to change sim state from outside. The UI, bots,
 * tests, replays and (later) multiplayer all send the same commands. Each is
 * scheduled for a tick and applied at the start of that tick.
 */
export type Command =
  | { type: "hire"; role: Role }
  | { type: "fire"; staffId: number }
  | { type: "grantCash"; cents: number }
  | { type: "setTimeStretch"; minGameDaysPerMonth: number }
  | { type: "queueResearch"; technique: string }
  | { type: "cancelResearch"; technique: string }
  | { type: "publishTechnique"; technique: string }
  | { type: "buyChips"; chip: string; count: number }
  | { type: "sellChips"; chip: string; count: number }
  | { type: "setTrainShare"; share: number }
  | { type: "startRun"; spec: RunSpec }
  // Run controls act on one slot; without `slot` they act on the pretraining run.
  | { type: "stopRun"; slot?: RunSlot }
  | { type: "cancelRun"; slot?: RunSlot }
  | { type: "rollbackRun"; slot?: RunSlot }
  | { type: "extendRun"; tokens: number; slot?: RunSlot }
  | { type: "deployModel"; modelId: number | null }
  | { type: "setApiPrice"; priceCentsPerBillion: number }
  // Takes an open round investors have offered: `round` names it ("series_b"),
  // without it the oldest open one.
  | { type: "raiseFunding"; round?: string }
  // After the game ends: continue as a sandbox to December 2027, once.
  | { type: "keepPlaying" };

export type CommandType = Command["type"];

export interface ScheduledCommand {
  tick: number;
  seq: number;
  command: Command;
}

/**
 * Checks the shape of a command that came from outside TypeScript (worker
 * messages, replay files, mods). Returns an error message, or null if valid.
 */
export function validateCommand(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return "command must be an object";
  const c = value as Record<string, unknown>;
  switch (c.type) {
    case "hire":
      return isRole(c.role) ? null : `unknown role ${String(c.role)}`;
    case "fire":
      return Number.isSafeInteger(c.staffId) ? null : "staffId must be an integer";
    case "grantCash":
      return Number.isSafeInteger(c.cents) ? null : "cents must be an integer";
    case "setTimeStretch": {
      const v = c.minGameDaysPerMonth;
      return typeof v === "number" && v >= 0 && v <= 4
        ? null
        : "minGameDaysPerMonth must be between 0 and 4";
    }
    case "queueResearch":
    case "cancelResearch":
    case "publishTechnique":
      return typeof c.technique === "string" ? null : "technique must be a string";
    case "buyChips":
    case "sellChips":
      if (typeof c.chip !== "string") return "chip must be a string";
      return Number.isSafeInteger(c.count) && (c.count as number) > 0 ? null : "count must be a positive integer";
    case "setTrainShare":
      return typeof c.share === "number" && c.share >= 0 && c.share <= 1 ? null : "share must be between 0 and 1";
    case "startRun":
      return validateRunSpecShape(c.spec);
    case "stopRun":
    case "cancelRun":
    case "rollbackRun":
      return validateSlot(c.slot);
    case "raiseFunding":
      return c.round === undefined || typeof c.round === "string" ? null : "round must be a round id";
    case "keepPlaying":
      return null;
    case "extendRun":
      if (!(typeof c.tokens === "number" && c.tokens > 0 && Number.isFinite(c.tokens))) return "tokens must be positive";
      return validateSlot(c.slot);
    case "deployModel":
      return c.modelId === null || Number.isSafeInteger(c.modelId) ? null : "modelId must be an integer or null";
    case "setApiPrice":
      return Number.isSafeInteger(c.priceCentsPerBillion) &&
        (c.priceCentsPerBillion as number) > 0 &&
        (c.priceCentsPerBillion as number) <= MAX_API_PRICE_CENTS_PER_BILLION
        ? null
        : "priceCentsPerBillion must be a positive whole number of cents, at most $10,000 per million tokens";
    default:
      return `unknown command type ${String(c.type)}`;
  }
}

function validateRunSpecShape(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return "spec must be an object";
  const v = value as Record<string, unknown>;
  if (typeof v.name !== "string") return "spec.name must be a string";
  for (const key of ["params", "tokens", "checkpointEvery"]) {
    if (typeof v[key] !== "number" || !Number.isFinite(v[key])) return `spec.${key} must be a number`;
  }
  if (!Array.isArray(v.data) || !v.data.every((d) => typeof d === "string")) return "spec.data must be a list of ids";
  if (v.baseModelId !== null && !Number.isSafeInteger(v.baseModelId)) return "spec.baseModelId must be an integer or null";
  return null;
}
