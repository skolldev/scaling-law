import { isRole, type Role } from "./roles.js";

/**
 * Commands are the only way to change sim state from outside. The UI, bots,
 * tests, replays and (later) multiplayer all send the same commands. Each is
 * scheduled for a tick and applied at the start of that tick.
 */
export type Command =
  | { type: "hire"; role: Role }
  | { type: "fire"; staffId: number }
  | { type: "grantCash"; cents: number }
  | { type: "setTimeStretch"; minGameDaysPerMonth: number };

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
    default:
      return `unknown command type ${String(c.type)}`;
  }
}
