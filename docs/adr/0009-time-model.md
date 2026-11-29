# 0009. Fixed ticks, a staff day and an era-scaled calendar

**Status:** Accepted, M0 (Dec 2026)

## Context

GDD section 5: the sim runs in real time with pause and speed controls, staff live through days, and history speeds up so game time slows down: one in-game day is a quarter before 2012, two months until 2020, one month after, and the player can stretch any period up to 4 days per month.

## Decision

- One tick is 5 in-game minutes; a game day is 288 ticks. New games start at 09:00.
- Two clocks run off the tick: the **staff day** (`dayTick`, `day`) and the **calendar** (`year`, `month`, `monthTick`). A month lasts `288 × game_days_per_month` ticks, from the era in `data/eras.toml`, or longer if the player stretched time (`setTimeStretch`). 288 is divisible by 6, so 1/3 and 1/2 day months are whole ticks.
- Monthly costs run on `monthStarted`. Staff behaviour runs every tick.
- The worker runs 6 ticks per real second at 1× (a game day is 48 seconds), 12 at 2×, 24 at 4×. Speed is not sim state, so replays do not depend on it.
- The displayed date maps month progress onto the month's real days; the displayed time is the staff day.

## Consequences

- A default 2011–2027 game is 148 game days, about 2 hours at 1× and 30 minutes at 4× of pure clock time, before pauses. Balancing may change `TICKS_PER_SECOND_AT_1X` or era values; both are single constants or data.
- In the prologue the calendar moves three months per game day, so the date jumps while staff work an ordinary day. That is the intended feel.
