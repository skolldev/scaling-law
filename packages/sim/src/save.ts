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
export const SAVE_VERSION = 6;
const MAGIC = [0x53, 0x4c, 0x41, 0x57]; // "SLAW"
const HEADER_BYTES = 8;

export class SaveError extends Error {
  override name = "SaveError";
}

/** Raw JSON shapes from older versions are not typed; migrations reshape them. */
type RawState = Record<string, unknown>;

/**
 * migrations[n] turns a version-n state into a version-(n+1) state. Each one
 * writes literal values, never calls today's constructors, so it keeps
 * producing exactly the version it was written for.
 */
export const migrations: Record<number, (state: RawState) => RawState> = {
  // v2 (M1): the field clock, the lab and the rival. The field clock catches
  // up and the rival appears on the first new month after loading.
  1: (s) => ({
    ...s,
    settings: { ...(s.settings as RawState), incidentRate: 1, rivals: true },
    field: { public: [] },
    lab: {
      research: { queue: [] },
      secret: [],
      published: [],
      reputation: 0,
      cluster: { chips: [], trainShare: 1 },
      run: null,
      models: [],
      nextModelId: 1,
      api: { modelId: null, priceCents: 2000, users: 0, demand: 0, capacity: 0, served: 0 },
      finance: {
        accruedCents: 0,
        month: { salaries: 0, compute: 0, data: 0, chips: 0, revenue: 0 },
        lastMonth: { salaries: 0, compute: 0, data: 0, chips: 0, revenue: 0 },
        fundingRaised: false,
        equitySold: 0,
        bankrupt: false,
      },
    },
    rival: null,
  }),
  // v3 (prototype round 2): API prices move from cents per million tokens to
  // cents per billion, so they can go below a cent per million.
  2: (s) => {
    const lab = s.lab as RawState;
    const { priceCents, ...api } = lab.api as RawState;
    const rival = s.rival as RawState | null;
    let newRival: RawState | null = null;
    if (rival) {
      const { priceCents: rivalCents, ...rest } = rival;
      newRival = { ...rest, priceCentsPerBillion: (rivalCents as number) * 1000 };
    }
    return {
      ...s,
      lab: { ...lab, api: { ...api, priceCentsPerBillion: (priceCents as number) * 1000 } },
      rival: newRival,
    };
  },
  // v4 (prototype round 2): post-training gets its own run slot. A
  // post-training run in the old single slot moves there.
  3: (s) => {
    const lab = s.lab as RawState;
    const run = lab.run as { spec: { baseModelId: number | null } } | null;
    const post = run !== null && run !== undefined && run.spec.baseModelId !== null;
    return { ...s, lab: { ...lab, run: post ? null : run, postRun: post ? run : null } };
  },
  // v5 (prototype round 2): investor milestones replace the one funding round,
  // and the game ends after December 2023. Equity already sold stays sold;
  // the milestone chain starts from Series A.
  4: (s) => {
    const lab = s.lab as RawState;
    const { fundingRaised: _raised, bankrupt, ...finance } = lab.finance as RawState;
    return {
      ...s,
      lab: {
        ...lab,
        api: { ...(lab.api as RawState), share: 0 },
        finance: { ...finance, rounds: [], equitySold: finance.equitySold, revenueTotal: 0, bankrupt },
      },
      end: { month: 2024 * 12, over: false },
    };
  },
  // v6 (prototype round 2): finished runs leave a report on their model, and
  // run incidents record the time they cost. Older models have no report;
  // incidents of a run in progress count as costing nothing.
  5: (s) => {
    const lab = s.lab as RawState;
    const withCosts = (run: RawState | null) =>
      run
        ? { ...run, incidents: (run.incidents as RawState[]).map((i) => ({ ...i, monthsLost: 0 })) }
        : null;
    return {
      ...s,
      lab: {
        ...lab,
        models: (lab.models as RawState[]).map((m) => ({ ...m, report: null })),
        run: withCosts(lab.run as RawState | null),
        postRun: withCosts(lab.postRun as RawState | null),
      },
    };
  },
};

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
  for (const key of ["seed", "clock", "rng", "cash", "staff", "map", "field", "lab", "pending"]) {
    if (!(key in raw)) throw new SaveError(`save is missing "${key}"`);
  }
  return raw as unknown as SimState;
}
