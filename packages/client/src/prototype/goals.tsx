import { useEffect, useMemo, useRef, useState } from "react";
import {
  bestQuality,
  LATE_ROUND_SHARE,
  MILESTONES,
  nextMilestone,
  openRounds,
  SANDBOX_END_YEAR,
  stakeValue,
  valuation,
  type FundingRound,
  type Model,
  type Speed,
} from "@scaling-law/sim";
import type { Frame } from "../sim/protocol.js";
import { content } from "./content.js";
import { MILESTONE_NEEDS, roundName } from "./describe.js";
import { Panel, type Send } from "./panels.js";
import { money, monthName, percent, quality, share } from "./format.js";

/**
 * Goals of the prototype (prototype round 2, section 3.1): the Goals panel,
 * the end-of-game summary and the playtest notes it copies.
 */

/** "Jun 2019": the last month that still gives the full round. */
function lastFullMonth(fullBefore: number): string {
  return monthName(fullBefore - 1);
}

function nowMonth(frame: Frame): number {
  return frame.date.year * 12 + frame.date.month - 1;
}

function bestModel(models: readonly Model[]): Model | undefined {
  let best: Model | undefined;
  for (const m of models) if (!best || m.quality > best.quality) best = m;
  return best;
}

/** How close the lab is to the next milestone, when there is a number to show. */
function progress(frame: Frame, id: string): string | null {
  const lab = frame.lab;
  switch (id) {
    case "series_b":
      return lab.api.modelId === null
        ? "No model is on the API yet."
        : `Last month the lab earned ${money(lab.finance.lastMonth.revenue)}.`;
    case "series_d": {
      const rival = frame.rival?.model;
      if (!rival) return null;
      return `Your best is quality ${quality(bestQuality(lab))}. ${frame.rival?.name}'s latest, ${rival.name}, is ${quality(rival.quality)}.`;
    }
    default:
      return null;
  }
}

export function GoalsPanel({ frame, send }: { frame: Frame; send: Send }) {
  const { lab } = frame;
  const f = lab.finance;
  const year = frame.date.year;
  const month = frame.date.month - 1;
  const worth = useMemo(() => valuation(content, lab, year, month), [lab, year, month]);
  const offers = openRounds(lab);
  const next = nextMilestone(lab);
  const late = next !== undefined && nowMonth(frame) >= next.fullBefore;
  const note = next ? progress(frame, next.id) : null;

  return (
    <Panel
      title="Goals"
      hint="Investors fund the lab when it reaches a milestone. Reach it by the target date for the full round. Each round sells a share of the lab."
    >
      {offers.map((offer) => (
        <div key={offer.id} className="offer" role="group" aria-label={`${roundName(offer.id)} offer`}>
          <p>
            <strong>{roundName(offer.id)} offer:</strong> {money(offer.cents)} for {percent(offer.equity)} of the lab.
            {offer.late && <span className="muted small"> A smaller round: you reached it after the target date.</span>}
          </p>
          <button className="primary" onClick={() => send({ type: "raiseFunding", round: offer.id })}>
            Take {money(offer.cents)}
          </button>
          <p className="muted small">The offer stays open. Taking it costs part of your stake.</p>
        </div>
      ))}
      {next ? (
        <>
          <h3>Next: {next.name}</h3>
          <p>{MILESTONE_NEEDS[next.id]}</p>
          {note && <p className="muted small">{note}</p>}
          <dl className="facts">
            <dt>Target date</dt>
            <dd className={late ? "bad" : ""}>
              {lastFullMonth(next.fullBefore)}
              {late && " (passed)"}
            </dd>
            <dt title="At today's valuation. The offer is fixed when you reach the milestone.">Reward today</dt>
            <dd>
              {money(Math.round(worth * next.equity * (late ? LATE_ROUND_SHARE : 1)))} for {percent(next.equity)}
            </dd>
          </dl>
        </>
      ) : (
        <p>Every milestone is reached. Now grow your stake before the end.</p>
      )}
      <h3>Rounds</h3>
      <table className="rows">
        <tbody>
          {f.rounds.map((r) => (
            <tr key={r.id}>
              <td>{roundName(r.id)}</td>
              <td className="muted">{monthName(r.month)}</td>
              <td className="num">{money(r.cents)}</td>
              <td className="muted small">{r.raised ? `sold ${percent(r.equity)}` : "offer open"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small">
        You own <strong>{percent(1 - f.equitySold)}</strong> of the lab, worth{" "}
        <strong>{money(stakeValue(content, lab, year, month))}</strong>.
      </p>
      <p className="muted small">The game ends after {monthName(frame.end.month - 1)}. Your score is what your share is worth then.</p>
    </Panel>
  );
}

// ---------------------------------------------------------------- Session timer

export type SpeedTime = Record<Speed, number>;

/**
 * Real time spent paused and at each speed, for playtest notes. Counted on
 * the UI thread from frames: the time since the last frame goes to the speed
 * the game was running at.
 */
export function useSessionTimer(frame: Frame | null, resetKey: number): () => SpeedTime {
  const spent = useRef<SpeedTime>({ 0: 0, 1: 0, 2: 0, 4: 0 });
  const last = useRef<{ at: number; speed: Speed } | null>(null);

  useEffect(() => {
    spent.current = { 0: 0, 1: 0, 2: 0, 4: 0 };
    last.current = null;
  }, [resetKey]);

  const flush = (speed: Speed | null) => {
    const now = performance.now();
    if (last.current) spent.current[last.current.speed] += now - last.current.at;
    last.current = { at: now, speed: speed ?? last.current?.speed ?? 0 };
  };

  useEffect(() => {
    if (frame) flush(frame.speed);
  });

  return () => {
    flush(null);
    return { ...spent.current };
  };
}

function minutes(ms: number): string {
  const m = ms / 60_000;
  return m < 1 ? `${Math.round(ms / 1000)} s` : `${m.toFixed(m < 10 ? 1 : 0)} min`;
}

// ---------------------------------------------------------------- End of the game

function roundLine(r: FundingRound): string {
  const timing = r.id === "seed" ? "at the start" : r.late ? "late" : "on time";
  return `${roundName(r.id)}: ${monthName(r.month)}, ${timing}, ${money(r.cents)} for ${percent(r.equity)}, ${r.raised ? "raised" : "not taken"}`;
}

export interface Summary {
  score: number;
  owned: number;
  worth: number;
  best: Model | undefined;
  rival: { lab: string; name: string; quality: number } | null;
  revenueTotal: number;
  lastMonthRevenue: number;
  apiShare: number;
}

export function summarize(frame: Frame): Summary {
  const { lab } = frame;
  const year = frame.date.year;
  const month = frame.date.month - 1;
  const rival = frame.rival?.model;
  return {
    score: stakeValue(content, lab, year, month),
    owned: 1 - lab.finance.equitySold,
    worth: valuation(content, lab, year, month),
    best: bestModel(lab.models),
    rival: rival && frame.rival ? { lab: frame.rival.name, name: rival.name, quality: rival.quality } : null,
    revenueTotal: lab.finance.revenueTotal,
    lastMonthRevenue: lab.finance.lastMonth.revenue,
    apiShare: lab.api.share,
  };
}

/** Plain text for the playtest notes. */
export function playtestNotes(frame: Frame, time: SpeedTime): string {
  const s = summarize(frame);
  const startMonth = frame.lab.finance.rounds.find((r) => r.id === "seed")?.month ?? nowMonth(frame);
  const capName = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
  const total = time[0] + time[1] + time[2] + time[4];
  const reached = new Set(frame.lab.finance.rounds.map((r) => r.id));
  const lines = [
    "Scaling Law prototype: playtest notes",
    `Played ${monthName(startMonth)} to ${monthName(frame.end.month - 1)}`,
    `Score: ${money(s.score)} (you own ${percent(s.owned)} of a lab valued at ${money(s.worth)})`,
    s.best
      ? `Best model: ${s.best.name}, quality ${quality(s.best.quality)}, can do: ${s.best.capabilities.map(capName).join(", ") || "nothing yet"}`
      : "Best model: none",
    s.rival ? `Rival: ${s.rival.lab}, latest ${s.rival.name}, quality ${quality(s.rival.quality)}` : "Rival: no model",
    `API: ${money(s.revenueTotal)} earned in all, ${money(s.lastMonthRevenue)} last month, ${share(s.apiShare)} of the market`,
    "Milestones:",
    ...frame.lab.finance.rounds.map((r) => `  ${roundLine(r)}`),
    ...MILESTONES.filter((m) => !reached.has(m.id)).map((m) => `  ${m.name}: not reached`),
    `Session time: ${minutes(total)} in all. Paused ${minutes(time[0])}, 1× ${minutes(time[1])}, 2× ${minutes(time[2])}, 4× ${minutes(time[4])}`,
  ];
  return lines.join("\n");
}

interface EndProps {
  frame: Frame;
  send: Send;
  notes: () => string;
  onClose: () => void;
  onNewGame: () => void;
}

export function EndScreen({ frame, send, notes, onClose, onNewGame }: EndProps) {
  const s = summarize(frame);
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const [text, setText] = useState("");
  const canKeepPlaying = frame.end.month < SANDBOX_END_YEAR * 12;
  const reached = new Set(frame.lab.finance.rounds.map((r) => r.id));
  const ahead = s.best && s.rival ? s.best.quality - s.rival.quality : null;

  const copy = async () => {
    const t = notes();
    setText(t);
    try {
      await navigator.clipboard.writeText(t);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <div className="end-backdrop">
      <section className="end" role="dialog" aria-modal="true" aria-labelledby="end-title">
        <p className="muted small">{monthName(frame.end.month - 1)} is over</p>
        <h2 id="end-title">Your stake is worth {money(s.score)}</h2>
        <p>
          You own {percent(s.owned)} of a lab investors value at {money(s.worth)}.
        </p>

        <dl className="facts">
          <dt>Your best model</dt>
          <dd>{s.best ? `${s.best.name}, quality ${quality(s.best.quality)}` : "none"}</dd>
          <dt>Rival's latest</dt>
          <dd>
            {s.rival ? `${s.rival.name}, quality ${quality(s.rival.quality)}` : "none"}
            {ahead !== null && (
              <span className={`small ${ahead > 0 ? "good" : "bad"}`}>
                {" "}
                {ahead > 0 ? `you lead by ${quality(ahead)}` : ahead < 0 ? `you trail by ${quality(-ahead)}` : "level"}
              </span>
            )}
          </dd>
          <dt>API revenue</dt>
          <dd>
            {money(s.revenueTotal)} in all · {money(s.lastMonthRevenue)} last month
          </dd>
          <dt>API market share</dt>
          <dd>{share(s.apiShare)}</dd>
        </dl>

        <h3>Milestones</h3>
        <ul className="list">
          {frame.lab.finance.rounds
            .filter((r) => r.id !== "seed")
            .map((r) => (
              <li key={r.id}>
                <span>
                  {roundName(r.id)} <span className="muted small">{monthName(r.month)}</span>
                </span>
                <span className={`small ${r.late ? "warn" : "good"}`}>{r.late ? "late" : "on time"}</span>
              </li>
            ))}
          {MILESTONES.filter((m) => !reached.has(m.id)).map((m) => (
            <li key={m.id}>
              <span>{m.name}</span>
              <span className="small muted">not reached</span>
            </li>
          ))}
        </ul>

        <div className="end-actions">
          <button className="primary" onClick={() => void copy()}>
            Copy for playtest notes
          </button>
          {canKeepPlaying && (
            <button onClick={() => send({ type: "keepPlaying" })} title={`Carry on as a sandbox until the end of ${SANDBOX_END_YEAR - 1}.`}>
              Keep playing
            </button>
          )}
          <button onClick={onNewGame}>New game</button>
          <button className="link" onClick={onClose}>
            Look around
          </button>
        </div>
        {copied === "yes" && <p className="good small" role="status">Copied. Paste it into your notes.</p>}
        {copied === "failed" && <p className="bad small" role="status">Could not copy. Select the text below instead.</p>}
        {text && <textarea className="notes" readOnly value={text} aria-label="Playtest notes" rows={8} />}
      </section>
    </div>
  );
}
