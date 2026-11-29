import { describe, expect, it } from "vitest";
import {
  DETERMINISM_SCENARIO,
  loadGame,
  runScenario,
  saveGame,
  Sim,
  TICKS_PER_DAY,
  type SimEvent,
} from "../src/index.js";
import { baseContent } from "./helpers.js";

const content = baseContent();

describe("Sim", () => {
  it("applies commands while paused without time passing, and continues as if it had stepped", () => {
    const make = () => {
      const sim = Sim.create({ seed: "pause", content, startYear: 2017, startingCash: 5e8 });
      sim.enqueue({ type: "buyChips", chip: "data_gpu_2", count: 10 });
      sim.run(5);
      return sim;
    };
    // A slider dragged through 40 notches while paused sends 40 commands.
    const paused = make();
    const tick = paused.tick;
    for (let i = 1; i <= 40; i++) {
      paused.enqueue({ type: "setTrainShare", share: 1 - i / 100 });
      paused.applyCommands();
    }
    expect(paused.tick).toBe(tick);
    expect(paused.state.lab.cluster.trainShare).toBeCloseTo(0.6, 9);
    expect(paused.state.pending).toHaveLength(0);

    // The same commands applied by a normal step end in the same state.
    const stepped = make();
    for (let i = 1; i <= 40; i++) stepped.enqueue({ type: "setTrainShare", share: 1 - i / 100 });
    stepped.step();
    paused.step();
    expect(saveGame(paused.state)).toEqual(saveGame(stepped.state));
  });

  it("starts with five seated staff at their desks", () => {
    const sim = Sim.create({ seed: "start", content });
    expect(sim.state.staff).toHaveLength(5);
    for (const p of sim.state.staff) {
      const seat = sim.state.map.spots[p.seat]!;
      expect(seat.kind).toBe("seat");
      expect([p.x, p.y]).toEqual([seat.x, seat.y]);
    }
    expect(new Set(sim.state.staff.map((p) => p.seat)).size).toBe(5);
  });

  it("applies a command at the start of its scheduled tick", () => {
    const sim = Sim.create({ seed: "cmd", content });
    sim.enqueue({ type: "grantCash", cents: 100 }, 3);
    const cash = sim.state.cash;
    sim.step();
    sim.step();
    expect(sim.state.cash).toBe(cash);
    const events = sim.step();
    expect(sim.state.cash).toBe(cash + 100);
    expect(events).toContainEqual({ type: "cashGranted", cents: 100 });
  });

  it("applies commands for the same tick in the order they were sent", () => {
    const sim = Sim.create({ seed: "order", content });
    sim.enqueue({ type: "setTimeStretch", minGameDaysPerMonth: 1 }, 5);
    sim.enqueue({ type: "setTimeStretch", minGameDaysPerMonth: 2 }, 5);
    sim.enqueue({ type: "setTimeStretch", minGameDaysPerMonth: 3 }, 4);
    sim.run(5);
    expect(sim.state.settings.minGameDaysPerMonth).toBe(2);
  });

  it("hires, fires and rejects bad commands with a reason", () => {
    const sim = Sim.create({ seed: "staff", content });
    const events: SimEvent[] = [];
    sim.events.onAny((e) => events.push(e));
    sim.enqueue({ type: "hire", role: "researcher" });
    sim.enqueue({ type: "fire", staffId: 1 });
    sim.enqueue({ type: "fire", staffId: 42 });
    sim.enqueue({ type: "hire", role: "wizard" } as never);
    sim.step();
    expect(sim.state.staff.map((p) => p.id)).toEqual([2, 3, 4, 5, 6]);
    const types = events.map((e) => e.type);
    expect(types).toEqual(["staffHired", "staffFired", "commandRejected", "commandRejected"]);
    expect(events[3]).toMatchObject({ reason: "unknown role wizard" });
  });

  it("pays monthly salaries", () => {
    const sim = Sim.create({ seed: "pay", content, startYear: 2020 });
    const monthly = sim.state.staff.reduce((sum, p) => sum + Math.round(p.annualSalary / 12), 0);
    const cash = sim.state.cash;
    sim.run(TICKS_PER_DAY); // one month in 2020
    expect(sim.state.cash).toBe(cash - monthly);
  });

  it("keeps staff inside the office while they walk around", () => {
    const sim = Sim.create({ seed: "walk", content });
    for (let i = 0; i < 6; i++) sim.enqueue({ type: "hire", role: "ml_engineer" }, 10 + i * 50);
    const office = sim.state.map.rooms.find((r) => r.kind === "office")!;
    let walked = 0;
    for (let t = 0; t < 5000; t++) {
      sim.step();
      for (const p of sim.state.staff) {
        expect(p.x).toBeGreaterThanOrEqual(office.x);
        expect(p.x).toBeLessThanOrEqual(office.x + office.w);
        expect(p.y).toBeGreaterThanOrEqual(office.y);
        expect(p.y).toBeLessThanOrEqual(office.y + office.h);
        if (p.activity === "walking") walked++;
      }
    }
    expect(walked).toBeGreaterThan(100);
  });
});

describe("determinism", () => {
  it("produces byte-identical saves for the same seed and commands", () => {
    const a = saveGame(runScenario(content).state);
    const b = saveGame(runScenario(content).state);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it("diverges for a different seed", () => {
    const a = saveGame(runScenario(content).state);
    const b = saveGame(runScenario(content, { ...DETERMINISM_SCENARIO, seed: "other" }).state);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
  });

  it("gives the same result whether or not the game was saved and loaded midway", () => {
    const straight = runScenario(content);

    const first = Sim.create({ seed: DETERMINISM_SCENARIO.seed, content, startYear: DETERMINISM_SCENARIO.startYear });
    for (const c of DETERMINISM_SCENARIO.commands) first.enqueue(c.command, c.tick);
    first.run(12_345); // pending commands are part of the save
    const resumed = new Sim(loadGame(saveGame(first.state)), content);
    resumed.run(DETERMINISM_SCENARIO.ticks - 12_345);

    expect(Buffer.from(saveGame(resumed.state)).equals(Buffer.from(saveGame(straight.state)))).toBe(true);
  });
});
