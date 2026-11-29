/**
 * Time constants. One tick is five in-game minutes of the staff day. The
 * calendar advances separately: each era sets how many in-game days one
 * calendar month takes (GDD section 5), so a month lasts a whole number of
 * ticks as long as TICKS_PER_DAY is divisible by 6 (1/3 and 1/2 day months).
 */
export const MINUTES_PER_TICK = 5;
export const TICKS_PER_DAY = (24 * 60) / MINUTES_PER_TICK; // 288

/** Recommended runner rate at 1x speed. The sim itself has no notion of real time. */
export const TICKS_PER_SECOND_AT_1X = 6;

export const SPEEDS = [0, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];
