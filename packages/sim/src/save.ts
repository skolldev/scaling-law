import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import type { SimState } from "./sim.js";

/**
 * Save format: an 8-byte header followed by deflated JSON of the sim state.
 *
 *   bytes 0-3  magic "SLAW"
 *   bytes 4-5  save version, uint16 little-endian
 *   bytes 6-7  flags, reserved (0)
 *   bytes 8-   deflate(JSON.stringify(state))
 *
 * JSON.stringify output is fully specified (key order is insertion order,
 * numbers print as the shortest round-trip form) and fflate is plain
 * JavaScript, so the same state gives the same bytes in every engine. That is
 * what lets CI compare saves across machines and browsers.
 *
 * When the state shape changes: bump SAVE_VERSION and add a migration from the
 * previous version. Every save in packages/sim/test/saves must still load.
 */
export const SAVE_VERSION = 1;
const MAGIC = [0x53, 0x4c, 0x41, 0x57]; // "SLAW"
const HEADER_BYTES = 8;

export class SaveError extends Error {
  override name = "SaveError";
}

/** Raw JSON shapes from older versions are not typed; migrations reshape them. */
type RawState = Record<string, unknown>;

/**
 * migrations[n] turns a version-n state into a version-(n+1) state.
 * Example for a future version 2:
 *   1: (s) => ({ ...s, research: { queue: [] } }),
 */
export const migrations: Record<number, (state: RawState) => RawState> = {};

export function saveGame(state: SimState): Uint8Array {
  const json = strToU8(JSON.stringify(state));
  const body = deflateSync(json, { level: 6 });
  const out = new Uint8Array(HEADER_BYTES + body.length);
  out.set(MAGIC, 0);
  out[4] = SAVE_VERSION & 0xff;
  out[5] = (SAVE_VERSION >>> 8) & 0xff;
  out.set(body, HEADER_BYTES);
  return out;
}

export function readSaveVersion(bytes: Uint8Array): number {
  if (bytes.length < HEADER_BYTES || MAGIC.some((b, i) => bytes[i] !== b)) {
    throw new SaveError("not a Scaling Law save file");
  }
  return (bytes[4] as number) | ((bytes[5] as number) << 8);
}

export function loadGame(bytes: Uint8Array): SimState {
  const version = readSaveVersion(bytes);
  if (version > SAVE_VERSION) {
    throw new SaveError(`save version ${version} is newer than this game (${SAVE_VERSION})`);
  }
  let raw: RawState;
  try {
    raw = JSON.parse(strFromU8(inflateSync(bytes.subarray(HEADER_BYTES)))) as RawState;
  } catch (err) {
    throw new SaveError(`save file is damaged: ${String(err)}`);
  }
  for (let v = version; v < SAVE_VERSION; v++) {
    const migrate = migrations[v];
    if (!migrate) throw new SaveError(`no migration from save version ${v}`);
    raw = migrate(raw);
  }
  for (const key of ["seed", "clock", "rng", "cash", "staff", "map", "pending"]) {
    if (!(key in raw)) throw new SaveError(`save is missing "${key}"`);
  }
  return raw as unknown as SimState;
}
