import { advanceClock, createClock, type ClockState } from "./clock.js";
import { validateCommand, type Command, type ScheduledCommand } from "./commands.js";
import type { Content } from "./content/schema.js";
import { invariant } from "./debug.js";
import { EventBus, type SimEvent } from "./events.js";
import { createTestMap, type OfficeMap } from "./map.js";
import { addCents, checkCents, dollars, subCents, type Cents } from "./money.js";
import { Prng, seedPrng, type PrngState } from "./prng.js";
import type { Role } from "./roles.js";
import { createStaff, updateStaff, type Staff } from "./staff.js";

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
  };
  staff: Staff[];
  nextStaffId: number;
  map: OfficeMap;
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
  return {
    seed: opts.seed,
    clock: createClock(opts.startYear ?? DEFAULT_START_YEAR),
    rng: rngState,
    cash: checkCents(opts.startingCash ?? dollars(500_000)),
    settings: { minGameDaysPerMonth: 0 },
    staff,
    nextStaffId,
    map,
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

  /** Advances one tick and returns the events it produced. */
  step(): SimEvent[] {
    this.tickEvents = [];
    const s = this.state;
    const tick = s.clock.tick + 1;

    while (s.pending.length > 0 && (s.pending[0] as ScheduledCommand).tick <= tick) {
      const next = s.pending.shift() as ScheduledCommand;
      this.apply(next.command);
    }

    const { newMonth } = advanceClock(s.clock, this.content, s.settings.minGameDaysPerMonth, this.emit);
    if (newMonth) this.payMonthlyCosts();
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

  private readonly emit = (event: SimEvent): void => {
    this.tickEvents.push(event);
    this.events.emit(event);
  };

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

  private payMonthlyCosts(): void {
    const s = this.state;
    let total = 0;
    for (const person of s.staff) total = addCents(total, Math.round(person.annualSalary / 12));
    s.cash = subCents(s.cash, total);
    this.emit({ type: "salariesPaid", cents: total });
  }
}
