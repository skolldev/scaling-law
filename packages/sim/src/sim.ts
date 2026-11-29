import { advanceClock, createClock, type ClockState } from "./clock.js";
import { validateCommand, type Command, type ScheduledCommand } from "./commands.js";
import type { Content } from "./content/schema.js";
import { invariant } from "./debug.js";
import { EventBus, type SimEvent } from "./events.js";
import { createTestMap, type OfficeMap } from "./map.js";
import { addCents, checkCents, dollars, type Cents } from "./money.js";
import { Prng, seedPrng, type PrngState } from "./prng.js";
import type { Role } from "./roles.js";
import { createStaff, updateStaff, type Staff } from "./staff.js";
import { createLab, monthIndex, type FieldState, type LabState, type RivalState } from "./lab.js";
import { GAME_END_YEAR, SEED_EQUITY } from "./goals.js";
import { advanceFieldClock } from "./research.js";
import { createRival } from "./rival.js";
import { applyLabCommand, isLabCommand, labTick, type LabContext } from "./labsim.js";

/**
 * The whole simulation state. Plain data only (no classes, Maps or functions),
 * so it serializes to JSON exactly and a save is a snapshot of this object.
 * Anything not in here (event handlers, caches, the view) is rebuilt on load.
 */
export interface SimState {
  seed: string;
  clock: ClockState;
  rng: PrngState;
  cash: Cents;
  settings: {
    /** Player's time stretch: months last at least this many game days. */
    minGameDaysPerMonth: number;
    /** Difficulty: multiplier on run incident rates (0 turns them off). */
    incidentRate: number;
    /** Whether rival labs take part. */
    rivals: boolean;
  };
  staff: Staff[];
  nextStaffId: number;
  map: OfficeMap;
  /** Techniques everyone knows (the field clock and published research). */
  field: FieldState;
  /** The player's lab: research, cluster, runs, models, products, finance. */
  lab: LabState;
  /** When the game ends (a month index: it ends as that month starts) and whether it has. */
  end: { month: number; over: boolean };
  /** The prototype's one rival lab, or null before it appears. */
  rival: RivalState | null;
  /** Commands scheduled for future ticks, in (tick, seq) order. */
  pending: ScheduledCommand[];
  nextSeq: number;
}

export interface CreateSimOptions {
  seed: string;
  content: Content;
  startYear?: number;
  startingCash?: Cents;
  /** Roles of the starting staff. Defaults to five mixed roles. */
  startingStaff?: Role[];
  /** Difficulty: multiplier on run incident rates. Defaults to 1. */
  incidentRate?: number;
  /** Whether a rival lab takes part. Defaults to true. */
  rival?: boolean;
  /** Rival archetype id. Defaults to a random one available in the start year. */
  rivalArchetype?: string;
  /** The game ends as this year starts. Defaults to GAME_END_YEAR. */
  endYear?: number;
}

export const DEFAULT_START_YEAR = 2011;
export const DEFAULT_STARTING_STAFF: Role[] = [
  "researcher",
  "ml_engineer",
  "infra_engineer",
  "data_specialist",
  "product",
];

export function createInitialState(opts: CreateSimOptions): SimState {
  const rngState = seedPrng(opts.seed);
  const rng = new Prng(rngState);
  const map = createTestMap();
  const staff: Staff[] = [];
  let nextStaffId = 1;
  for (const role of opts.startingStaff ?? DEFAULT_STARTING_STAFF) {
    staff.push(createStaff(rng, opts.content, map, staff, { id: nextStaffId++, role, seated: true }));
  }
  const startYear = opts.startYear ?? DEFAULT_START_YEAR;
  const field: FieldState = { public: [] };
  advanceFieldClock(opts.content, field, startYear, () => {});
  const cash = checkCents(opts.startingCash ?? dollars(500_000));
  const lab = createLab();
  // The starting cash is the seed round.
  lab.finance.rounds.push({
    id: "seed",
    month: monthIndex(startYear, 0),
    late: false,
    valuation: Math.round(cash / SEED_EQUITY),
    cents: cash,
    equity: SEED_EQUITY,
    raised: true,
  });
  lab.finance.equitySold = SEED_EQUITY;
  return {
    seed: opts.seed,
    clock: createClock(startYear),
    rng: rngState,
    cash,
    settings: { minGameDaysPerMonth: 0, incidentRate: opts.incidentRate ?? 1, rivals: opts.rival ?? true },
    staff,
    nextStaffId,
    map,
    field,
    lab,
    end: { month: monthIndex(opts.endYear ?? GAME_END_YEAR, 0), over: false },
    rival: opts.rival === false ? null : createRival(opts.content, rng, startYear, 0, opts.rivalArchetype),
    pending: [],
    nextSeq: 0,
  };
}

/**
 * Runs the simulation one fixed tick at a time. The sim never reads the clock,
 * the network or Math.random, so the same state and the same commands always
 * produce the same result on every machine and engine.
 */
export class Sim {
  readonly events = new EventBus();
  private readonly rng: Prng;
  private tickEvents: SimEvent[] = [];

  constructor(
    readonly state: SimState,
    readonly content: Content,
  ) {
    this.rng = new Prng(state.rng);
  }

  static create(opts: CreateSimOptions): Sim {
    return new Sim(createInitialState(opts), opts.content);
  }

  get tick(): number {
    return this.state.clock.tick;
  }

  /**
   * Schedules a command. By default it applies at the start of the next tick.
   * Commands for a past tick are moved to the next tick.
   */
  enqueue(command: Command, tick = this.tick + 1): ScheduledCommand {
    const scheduled: ScheduledCommand = {
      tick: Math.max(tick, this.tick + 1),
      seq: this.state.nextSeq++,
      command,
    };
    const pending = this.state.pending;
    let i = pending.length;
    while (i > 0 && (pending[i - 1] as ScheduledCommand).tick > scheduled.tick) i--;
    pending.splice(i, 0, scheduled);
    return scheduled;
  }

  /**
   * Applies the commands due at the start of the next tick, without advancing
   * time, and returns the events they produced. This is the first phase of
   * step() on its own: a step() afterwards finds nothing left to apply and
   * ends in exactly the state a plain step() would have. The worker uses it
   * while paused, so changing a setting shows at once without time passing.
   */
  applyCommands(): SimEvent[] {
    this.tickEvents = [];
    this.applyDue(this.state.clock.tick + 1);
    return this.tickEvents;
  }

  /** Advances one tick and returns the events it produced. */
  step(): SimEvent[] {
    this.tickEvents = [];
    const s = this.state;
    const tick = s.clock.tick + 1;

    this.applyDue(tick);

    const { newMonth } = advanceClock(s.clock, this.content, s.settings.minGameDaysPerMonth, this.emit);
    labTick(this.labContext(), newMonth);
    updateStaff(s.staff, s.map, this.rng);

    invariant(s.clock.tick === tick, "clock did not advance exactly one tick");
    return this.tickEvents;
  }

  /** Advances several ticks and returns all their events. */
  run(ticks: number): SimEvent[] {
    const all: SimEvent[] = [];
    for (let i = 0; i < ticks; i++) all.push(...this.step());
    return all;
  }

  private applyDue(tick: number): void {
    const s = this.state;
    while (s.pending.length > 0 && (s.pending[0] as ScheduledCommand).tick <= tick) {
      const next = s.pending.shift() as ScheduledCommand;
      this.apply(next.command);
    }
  }

  private readonly emit = (event: SimEvent): void => {
    this.tickEvents.push(event);
    this.events.emit(event);
  };

  private labContext(): LabContext {
    return { state: this.state, content: this.content, rng: this.rng, emit: this.emit };
  }

  private reject(command: unknown, reason: string): void {
    this.emit({ type: "commandRejected", command, reason });
  }

  private apply(command: Command): void {
    const error = validateCommand(command);
    if (error) {
      this.reject(command, error);
      return;
    }
    const s = this.state;
    if (isLabCommand(command)) {
      const reason = applyLabCommand(this.labContext(), command);
      if (reason) this.reject(command, reason);
      return;
    }
    switch (command.type) {
      case "hire": {
        const person = createStaff(this.rng, this.content, s.map, s.staff, {
          id: s.nextStaffId++,
          role: command.role,
          seated: false,
        });
        s.staff.push(person);
        this.emit({ type: "staffHired", staffId: person.id, name: person.name, role: person.role });
        break;
      }
      case "fire": {
        const index = s.staff.findIndex((p) => p.id === command.staffId);
        if (index < 0) {
          this.reject(command, `no staff member with id ${command.staffId}`);
          return;
        }
        const [person] = s.staff.splice(index, 1) as [Staff];
        this.emit({ type: "staffFired", staffId: person.id, name: person.name });
        break;
      }
      case "grantCash":
        s.cash = addCents(s.cash, command.cents);
        this.emit({ type: "cashGranted", cents: command.cents });
        break;
      case "setTimeStretch":
        s.settings.minGameDaysPerMonth = command.minGameDaysPerMonth;
        break;
    }
  }
}
