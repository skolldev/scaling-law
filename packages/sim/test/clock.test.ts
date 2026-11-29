import { describe, expect, it } from "vitest";
import {
  advanceClock,
  calendarDate,
  createClock,
  daysInMonth,
  ticksPerMonth,
  TICKS_PER_DAY,
  type SimEvent,
} from "../src/index.js";
import { baseContent } from "./helpers.js";

const content = baseContent();

describe("time scale per era (GDD section 5)", () => {
  it("makes one day a quarter before 2012, two months until 2020, one month after", () => {
    expect(ticksPerMonth(content, 2005, 0)).toBe(TICKS_PER_DAY / 3);
    expect(ticksPerMonth(content, 2011, 0)).toBe(TICKS_PER_DAY / 3);
    expect(ticksPerMonth(content, 2012, 0)).toBe(TICKS_PER_DAY / 2);
    expect(ticksPerMonth(content, 2019, 0)).toBe(TICKS_PER_DAY / 2);
    expect(ticksPerMonth(content, 2020, 0)).toBe(TICKS_PER_DAY);
    expect(ticksPerMonth(content, 2040, 0)).toBe(TICKS_PER_DAY);
  });

  it("lets the player stretch months up to 4 days", () => {
    expect(ticksPerMonth(content, 2015, 4)).toBe(TICKS_PER_DAY * 4);
    expect(ticksPerMonth(content, 2025, 0.5)).toBe(TICKS_PER_DAY); // never shorter than the era
  });
});

describe("advanceClock", () => {
  it("rolls days, months and years and emits events", () => {
    const clock = createClock(2019);
    clock.month = 11;
    const events: SimEvent[] = [];
    const tpm = ticksPerMonth(content, 2019, 0);
    for (let i = 0; i < tpm; i++) advanceClock(clock, content, 0, (e) => events.push(e));
    expect(clock).toMatchObject({ year: 2020, month: 0, monthTick: 0, tick: tpm });
    expect(events.map((e) => e.type)).toEqual(["yearStarted", "monthStarted"]);

    for (let i = 0; i < TICKS_PER_DAY - tpm; i++) advanceClock(clock, content, 0, (e) => events.push(e));
    expect(clock.day).toBe(1);
    expect(events.at(-1)).toEqual({ type: "dayStarted", day: 1 });
  });

  it("covers a 2011-2027 run in a sensible number of game days", () => {
    const clock = createClock(2011);
    let guard = 0;
    while (clock.year < 2028 && guard++ < 10_000_000) advanceClock(clock, content, 0, () => {});
    // 12 months at 1/3 day + 96 at 1/2 day + 96 at 1 day.
    expect(clock.day).toBe(4 + 48 + 96);
  });
});

describe("calendarDate", () => {
  it("maps month progress onto days and the staff day onto a clock time", () => {
    const clock = createClock(2020);
    clock.month = 1; // February 2020, a leap year
    clock.monthTick = TICKS_PER_DAY / 2;
    clock.dayTick = 12 * 12 + 6; // 12:30
    expect(calendarDate(clock, content, 0)).toEqual({ year: 2020, month: 2, day: 15, hour: 12, minute: 30 });
  });

  it("knows leap years", () => {
    expect(daysInMonth(2000, 1)).toBe(29);
    expect(daysInMonth(1900, 1)).toBe(28);
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2023, 1)).toBe(28);
  });
});
