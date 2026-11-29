import { TICKS_PER_DAY, MINUTES_PER_TICK } from "./constants.js";
import type { Content, Era } from "./content/schema.js";
import type { SimEvent } from "./events.js";

/**
 * Two clocks run off the same fixed tick:
 * - the staff day (dayTick, 0..TICKS_PER_DAY-1), which drives commutes,
 *   breaks and movement, and
 * - the calendar (year, month, monthTick), which drives the field clock and
 *   monthly costs. How many ticks a month lasts depends on the era.
 */
export interface ClockState {
  /** Ticks completed since the start of the game. */
  tick: number;
  /** In-game days completed. */
  day: number;
  dayTick: number;
  year: number;
  /** 0 = January. */
  month: number;
  monthTick: number;
}

/** New games start at the beginning of the working day. */
export const START_HOUR = 9;

export function createClock(startYear: number): ClockState {
  const dayTick = (START_HOUR * 60) / MINUTES_PER_TICK;
  return { tick: 0, day: 0, dayTick, year: startYear, month: 0, monthTick: 0 };
}

export function eraFor(content: Content, year: number): Era {
  const eras = content.eras;
  for (const era of eras) {
    if (year >= era.start_year && year <= era.end_year) return era;
  }
  // Before the first era use the first, after the last use the last.
  let first = eras[0] as Era;
  let last = eras[0] as Era;
  for (const era of eras) {
    if (era.start_year < first.start_year) first = era;
    if (era.end_year > last.end_year) last = era;
  }
  return year < first.start_year ? first : last;
}

export function ticksPerMonth(content: Content, year: number, minGameDaysPerMonth: number): number {
  const days = Math.max(eraFor(content, year).game_days_per_month, minGameDaysPerMonth);
  return Math.max(1, Math.round(TICKS_PER_DAY * days));
}

/** Advances one tick, emitting day, month and year events. */
export function advanceClock(
  clock: ClockState,
  content: Content,
  minGameDaysPerMonth: number,
  emit: (e: SimEvent) => void,
): { newDay: boolean; newMonth: boolean } {
  clock.tick += 1;
  clock.dayTick += 1;
  let newDay = false;
  if (clock.dayTick >= TICKS_PER_DAY) {
    clock.dayTick = 0;
    clock.day += 1;
    newDay = true;
    emit({ type: "dayStarted", day: clock.day });
  }
  clock.monthTick += 1;
  let newMonth = false;
  // Compare with >= so a shorter month after a settings change rolls over at once.
  if (clock.monthTick >= ticksPerMonth(content, clock.year, minGameDaysPerMonth)) {
    clock.monthTick = 0;
    clock.month += 1;
    if (clock.month >= 12) {
      clock.month = 0;
      clock.year += 1;
      emit({ type: "yearStarted", year: clock.year });
    }
    newMonth = true;
    emit({ type: "monthStarted", year: clock.year, month: clock.month });
  }
  return { newDay, newMonth };
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonth(year: number, month: number): number {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return month === 1 && leap ? 29 : (MONTH_DAYS[month] as number);
}

export interface CalendarDate {
  year: number;
  /** 1-12 */
  month: number;
  /** 1-31 */
  day: number;
  /** Staff-day time, 0-23 and 0-59. */
  hour: number;
  minute: number;
}

/** The calendar date shown to players: the month's progress mapped onto its days. */
export function calendarDate(
  clock: ClockState,
  content: Content,
  minGameDaysPerMonth: number,
): CalendarDate {
  const tpm = ticksPerMonth(content, clock.year, minGameDaysPerMonth);
  const dim = daysInMonth(clock.year, clock.month);
  const minutes = clock.dayTick * MINUTES_PER_TICK;
  return {
    year: clock.year,
    month: clock.month + 1,
    day: 1 + Math.floor((clock.monthTick * dim) / tpm),
    hour: Math.floor(minutes / 60),
    minute: minutes % 60,
  };
}
