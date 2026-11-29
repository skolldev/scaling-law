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
import { t } from "../strings/index.js";
import { list, milestoneNeeds, roundName } from "./describe.js";
import { Panel, type Send } from "./panels.js";
import { money, monthName, percent, quality, share } from "./format.js";

/**
 * Goals (prototype round 2, section 3.1): the Goals panel,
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
        ? t("goals.progress.noApi")
        : t("goals.progress.revenue", { revenue: money(lab.finance.lastMonth.revenue) });
    case "series_d": {
      const rival = frame.rival?.model;
      if (!rival) return null;
      return t("goals.progress.rival", {
        best: quality(bestQuality(lab)),
        rival: frame.rival?.name ?? "",
        name: rival.name,
        quality: quality(rival.quality),
      });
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
    <Panel title={t("goals.title")} hint={t("goals.hint")}>
      {offers.map((offer) => (
        <div key={offer.id} className="offer" role="group" aria-label={t("goals.offerLabel", { round: roundName(offer.id) })}>
          <p>
            <strong>{t("goals.offer", { round: roundName(offer.id) })}</strong>{" "}
            {t("goals.offerTerms", { cents: money(offer.cents), equity: percent(offer.equity) })}
            {offer.late && <span className="muted small">{t("goals.offerLate")}</span>}
          </p>
          <button className="primary" onClick={() => send({ type: "raiseFunding", round: offer.id })}>
            {t("goals.take", { cents: money(offer.cents) })}
          </button>
          <p className="muted small">{t("goals.offerNote")}</p>
        </div>
      ))}
      {next ? (
        <>
          <h3>{t("goals.next", { name: next.name })}</h3>
          <p>{milestoneNeeds(next.id)}</p>
          {note && <p className="muted small">{note}</p>}
          <dl className="facts">
            <dt>{t("goals.target")}</dt>
            <dd className={late ? "bad" : ""}>
              {lastFullMonth(next.fullBefore)}
              {late && t("goals.passed")}
            </dd>
            <dt title={t("goals.rewardHint")}>{t("goals.reward")}</dt>
            <dd>
              {t("goals.rewardValue", {
                cents: money(Math.round(worth * next.equity * (late ? LATE_ROUND_SHARE : 1))),
                equity: percent(next.equity),
              })}
            </dd>
          </dl>
        </>
      ) : (
        <p>{t("goals.allReached")}</p>
      )}
      <h3>{t("goals.rounds")}</h3>
      <table className="rows">
        <tbody>
          {f.rounds.map((r) => (
            <tr key={r.id}>
              <td>{roundName(r.id)}</td>
              <td className="muted">{monthName(r.month)}</td>
              <td className="num">{money(r.cents)}</td>
              <td className="muted small">{r.raised ? t("goals.sold", { equity: percent(r.equity) }) : t("goals.open")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small">
        {t("goals.stake", { owned: percent(1 - f.equitySold), worth: money(stakeValue(content, lab, year, month)) })}
      </p>
      <p className="muted small">{t("goals.ends", { month: monthName(frame.end.month - 1) })}</p>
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
  return m < 1 ? t("time.seconds", { n: Math.round(ms / 1000) }) : t("time.minutes", { n: m.toFixed(m < 10 ? 1 : 0) });
}

// ---------------------------------------------------------------- End of the game

function roundLine(r: FundingRound): string {
  const timing = r.id === "seed" ? t("notes.atStart") : r.late ? t("notes.late") : t("notes.onTime");
  return t("notes.round", {
    round: roundName(r.id),
    month: monthName(r.month),
    timing,
    cents: money(r.cents),
    equity: percent(r.equity),
    raised: r.raised ? t("notes.raised") : t("notes.notTaken"),
  });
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
    t("notes.title"),
    t("notes.played", { from: monthName(startMonth), to: monthName(frame.end.month - 1) }),
    t("notes.score", { score: money(s.score), owned: percent(s.owned), worth: money(s.worth) }),
    s.best
      ? t("notes.best", {
          name: s.best.name,
          quality: quality(s.best.quality),
          caps: list(s.best.capabilities.map(capName)) || t("event.capsNone"),
        })
      : t("notes.bestNone"),
    s.rival ? t("notes.rival", { lab: s.rival.lab, name: s.rival.name, quality: quality(s.rival.quality) }) : t("notes.rivalNone"),
    t("notes.api", { total: money(s.revenueTotal), last: money(s.lastMonthRevenue), share: share(s.apiShare) }),
    t("notes.milestones"),
    ...frame.lab.finance.rounds.map((r) => `  ${roundLine(r)}`),
    ...MILESTONES.filter((m) => !reached.has(m.id)).map((m) => `  ${t("notes.notReached", { name: m.name })}`),
    t("notes.time", {
      total: minutes(total),
      paused: minutes(time[0]),
      x1: minutes(time[1]),
      x2: minutes(time[2]),
      x4: minutes(time[4]),
    }),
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
        <p className="muted small">{t("end.over", { month: monthName(frame.end.month - 1) })}</p>
        <h2 id="end-title">{t("end.title", { score: money(s.score) })}</h2>
        <p>{t("end.owned", { owned: percent(s.owned), worth: money(s.worth) })}</p>

        <dl className="facts">
          <dt>{t("end.best")}</dt>
          <dd>{s.best ? t("end.modelQuality", { name: s.best.name, quality: quality(s.best.quality) }) : t("caps.none")}</dd>
          <dt>{t("end.rival")}</dt>
          <dd>
            {s.rival ? t("end.modelQuality", { name: s.rival.name, quality: quality(s.rival.quality) }) : t("caps.none")}
            {ahead !== null && (
              <span className={`small ${ahead > 0 ? "good" : "bad"}`}>
                {" "}
                {ahead > 0
                  ? t("end.lead", { by: quality(ahead) })
                  : ahead < 0
                    ? t("end.trail", { by: quality(-ahead) })
                    : t("end.level")}
              </span>
            )}
          </dd>
          <dt>{t("end.revenue")}</dt>
          <dd>{t("end.revenueValue", { total: money(s.revenueTotal), last: money(s.lastMonthRevenue) })}</dd>
          <dt>{t("end.share")}</dt>
          <dd>{share(s.apiShare)}</dd>
        </dl>

        <h3>{t("end.milestones")}</h3>
        <ul className="list">
          {frame.lab.finance.rounds
            .filter((r) => r.id !== "seed")
            .map((r) => (
              <li key={r.id}>
                <span>
                  {roundName(r.id)} <span className="muted small">{monthName(r.month)}</span>
                </span>
                <span className={`small ${r.late ? "warn" : "good"}`}>{r.late ? t("notes.late") : t("notes.onTime")}</span>
              </li>
            ))}
          {MILESTONES.filter((m) => !reached.has(m.id)).map((m) => (
            <li key={m.id}>
              <span>{m.name}</span>
              <span className="small muted">{t("end.notReached")}</span>
            </li>
          ))}
        </ul>

        <div className="end-actions">
          <button className="primary" onClick={() => void copy()}>
            {t("end.copy")}
          </button>
          {canKeepPlaying && (
            <button onClick={() => send({ type: "keepPlaying" })} title={t("end.keepPlayingHint", { year: SANDBOX_END_YEAR - 1 })}>
              {t("end.keepPlaying")}
            </button>
          )}
          <button onClick={onNewGame}>{t("game.newGame")}</button>
          <button className="link" onClick={onClose}>
            {t("end.lookAround")}
          </button>
        </div>
        {copied === "yes" && <p className="good small" role="status">{t("end.copied")}</p>}
        {copied === "failed" && <p className="bad small" role="status">{t("end.copyFailed")}</p>}
        {text && <textarea className="notes" readOnly value={text} aria-label={t("end.notesLabel")} rows={8} />}
      </section>
    </div>
  );
}
