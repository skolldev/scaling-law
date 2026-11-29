/**
 * Debug checks (money overflow, invariant asserts). On by default so tests,
 * tools and dev builds catch problems; release client builds switch them off.
 */
let enabled = true;

export function setDebugChecks(on: boolean): void {
  enabled = on;
}

export function debugChecksEnabled(): boolean {
  return enabled;
}

export class SimInvariantError extends Error {
  override name = "SimInvariantError";
}

export function invariant(condition: unknown, message: string): asserts condition {
  if (!condition) throw new SimInvariantError(message);
}
