import type { Content } from "./content/schema.js";
import type { SimEvent } from "./events.js";
import { bestQuality, valuation } from "./finance.js";
import { monthIndex, type FundingRound, type LabState } from "./lab.js";
import { addCents, dollars, mulCents, type Cents } from "./money.js";
import { frontierQuality } from "./scaling.js";
import type { SimState } from "./sim.js";

/**
 * Goals of the prototype (prototype round 2, section 3.1): a chain of
 * investor milestones and the end of the game. Each milestone, once reached,
 * makes investors offer a round. Amounts, shares and dates are placeholders.
 */

/** The seed round, raised at game start for the starting cash, sells this share of the lab. */
export const SEED_EQUITY = 0.1;

export interface Milestone {
  id: string;
  name: string;
  /** Reached before the start of this month (a month index) gives the full round. */
  fullBefore: number;
  /** Share of the lab the round sells. */
  equity: number;
}

/** In order: each milestone is checked once the one before it is reached. */
export const MILESTONES: readonly Milestone[] = [
  // Train a model with Fluent text, by mid-2019.
  { id: "series_a", name: "Series A", fullBefore: monthIndex(2019, 6), equity: 0.2 },
  // Earn SERIES_B_REVENUE in one month, by the end of 2020.
  { id: "series_b", name: "Series B", fullBefore: monthIndex(2021, 0), equity: 0.15 },
  // Release a chat model, by the end of 2022.
  { id: "series_c", name: "Series C", fullBefore: monthIndex(2023, 0), equity: 0.1 },
  // Release a model better than the rival's latest, by the end of 2023.
  { id: "series_d", name: "Series D", fullBefore: monthIndex(2024, 0), equity: 0.1 },
];

/** A round offered after its target date pays this share of the full round, for the same equity. */
export const LATE_ROUND_SHARE = 0.5;
/** Series B needs this much revenue in one calendar month. */
export const SERIES_B_REVENUE: Cents = dollars(1_000_000);

/** The game ends when this year starts (after December 2023). */
export const GAME_END_YEAR = 2024;
/** "Keep playing" continues until this year starts (after December 2027), then the game stops. */
export const SANDBOX_END_YEAR = 2028;

export function milestone(id: string): Milestone | undefined {
  return MILESTONES.find((m) => m.id === id);
}

/** The first milestone the lab has not reached, or undefined when all are done. */
export function nextMilestone(lab: LabState): Milestone | undefined {
  return MILESTONES.find((m) => !lab.finance.rounds.some((r) => r.id === m.id));
}

/** The oldest round investors offered that the player has not taken. */
export function openRound(lab: LabState): FundingRound | undefined {
  return lab.finance.rounds.find((r) => !r.raised);
}

/** Every round investors offered that the player has not taken, oldest first. */
export function openRounds(lab: LabState): FundingRound[] {
  return lab.finance.rounds.filter((r) => !r.raised);
}

/** Whether the lab meets a milestone's condition right now. */
export function milestoneMet(content: Content, s: SimState, id: string): boolean {
  const lab = s.lab;
  switch (id) {
    case "series_a":
      return lab.models.some((m) => m.capabilities.includes("fluent_text"));
    case "series_b":
      return lab.finance.lastMonth.revenue >= SERIES_B_REVENUE;
    case "series_c":
      return lab.models.some((m) => m.capabilities.includes("chat"));
    case "series_d": {
      if (lab.models.length === 0) return false;
      const target = s.rival?.model ? s.rival.model.quality : frontierQuality(content, s.clock.year, s.clock.month);
      return bestQuality(lab) > target;
    }
    default:
      return false;
  }
}

/** What investors offer for a milestone reached now: its share of the lab at today's valuation. */
export function roundOffer(content: Content, s: SimState, m: Milestone, month: number): FundingRound {
  const worth = valuation(content, s.lab, s.clock.year, s.clock.month);
  const late = month >= m.fullBefore;
  const cents = mulCents(worth, m.equity * (late ? LATE_ROUND_SHARE : 1));
  return { id: m.id, month, late, valuation: worth, cents, equity: m.equity, raised: false };
}

/** The value of the share of the lab the player still owns: the headline score. */
export function stakeValue(content: Content, lab: LabState, year: number, month: number): Cents {
  return mulCents(valuation(content, lab, year, month), 1 - lab.finance.equitySold);
}

/**
 * Takes an open offer: the round named by `id`, or the oldest open one.
 * Offers are independent, so leaving one open never blocks a later one.
 * Returns a rejection reason, or null.
 */
export function raiseFunding(s: SimState, emit: (e: SimEvent) => void, id?: string): string | null {
  if (id !== undefined) {
    const named = s.lab.finance.rounds.find((r) => r.id === id);
    if (!named) return "investors have not offered that round";
    if (named.raised) return "that round is already raised";
  }
  const round = id === undefined ? openRound(s.lab) : s.lab.finance.rounds.find((r) => r.id === id);
  if (!round) return "investors have no offer open. Reach the next milestone first";
  const f = s.lab.finance;
  s.cash = addCents(s.cash, round.cents);
  round.raised = true;
  // Each round sells a share of what the existing owners hold.
  f.equitySold = 1 - (1 - f.equitySold) * (1 - round.equity);
  emit({ type: "fundingRaised", round: round.id, cents: round.cents, valuation: round.valuation });
  return null;
}

/** "Keep playing" after the end: continues to SANDBOX_END_YEAR, once. */
export function keepPlaying(s: SimState): string | null {
  if (!s.end.over) return "the game has not ended yet";
  const sandboxEnd = monthIndex(SANDBOX_END_YEAR, 0);
  if (s.end.month >= sandboxEnd) return "the game is over";
  s.end.month = sandboxEnd;
  s.end.over = false;
  return null;
}

/**
 * Runs every tick after the month closes: offers rounds for milestones the
 * lab has reached, then ends the game when its last month is over.
 */
export function goalsTick(content: Content, s: SimState, month: number, newMonth: boolean, emit: (e: SimEvent) => void): void {
  for (let m = nextMilestone(s.lab); m && milestoneMet(content, s, m.id); m = nextMilestone(s.lab)) {
    const round = roundOffer(content, s, m, month);
    s.lab.finance.rounds.push(round);
    emit({ type: "milestoneReached", round: m.id, cents: round.cents, equity: round.equity, late: round.late });
  }
  if (newMonth && !s.end.over && monthIndex(s.clock.year, s.clock.month) >= s.end.month) {
    s.end.over = true;
    emit({ type: "gameEnded", score: stakeValue(content, s.lab, s.clock.year, s.clock.month) });
  }
}
