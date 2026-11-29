import { Fragment, useMemo, useState, type ReactNode } from "react";
import {
  API_REQUIRED_CAPABILITY,
  API_UNLOCK_TECHNIQUE,
  bestQuality,
  canResearch,
  chipCount,
  clusterPeakFlops,
  frontierQuality,
  goingPrice,
  labKnows,
  MAX_BUDGET_MONTHS,
  MIN_BUDGET_MONTHS,
  monthlyNet,
  planOptions,
  POST_TRAINING_SHARE,
  postTrainingOffer,
  RESALE_SHARE,
  researchPayoff,
  researchPointsPerMonth,
  previewRun,
  ROLE_INFO,
  RULE_OF_THUMB_TOKENS_PER_PARAM,
  SERVING_REFERENCE_SHARE,
  runIn,
  runProgress,
  valuation,
  type Command,
  type Model,
  type PayoffTag,
  type PlanKind,
  type PlanOption,
  type Role,
  type RunSlot,
  type RunSpec,
} from "@scaling-law/sim";
import type { Frame } from "../sim/protocol.js";
import { QualityChart } from "./Chart.js";
import { content } from "./content.js";
import { INCIDENT_TEXT, payoffText, payoffTime, reportLines } from "./describe.js";
import { centsPerBillion, count, dollarsPerMillion, money, monthName, months, percent, pricePerM, quality, sci } from "./format.js";

export type Send = (command: Command) => void;

/**
 * The planner's settings. They live in the Prototype so the Research panel
 * can price its quality tags against the run the player is planning.
 */
export interface PlannerDraft {
  budget: number;
  data: string[];
  checkpointEvery: number;
}

export const DEFAULT_DRAFT: PlannerDraft = { budget: 3, data: ["web_crawl", "code", "books_papers"], checkpointEvery: 0.1 };

/** Pretraining data sources the lab can use now. */
function pretrainingSources(frame: Frame) {
  const known = labKnows(frame.field, frame.lab);
  return content.dataSources.filter(
    (d) => d.stage === "pretraining" && (!d.unlock_technique || known.includes(d.unlock_technique)),
  );
}

/** The planner settings as planOptions and researchPayoff take them. */
export function planSettings(frame: Frame, draft: PlannerDraft) {
  const sources = pretrainingSources(frame);
  return {
    budgetMonths: draft.budget,
    data: draft.data.filter((d) => sources.some((s) => s.id === d)),
    checkpointEvery: draft.checkpointEvery,
    year: frame.date.year + (frame.date.month - 1) / 12,
  };
}

interface PanelProps {
  frame: Frame;
  send: Send;
}

const techniqueName = (id: string) => content.techniques.find((t) => t.id === id)?.name ?? id;
const capabilityName = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
const chipName = (id: string) => content.chips.find((c) => c.id === id)?.name ?? id;
const API_TECHNIQUE_NAME = techniqueName(API_UNLOCK_TECHNIQUE);
const FLOPS_HINT = "FLOPs are floating-point operations, the unit of compute. FLOP/s is compute per second.";

/** Month index of the frame's date, for comparisons with lab month stamps. */
function nowMonth(frame: Frame): number {
  return frame.date.year * 12 + frame.date.month - 1;
}

export function Panel({ title, hint, children, className = "" }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`} aria-label={title}>
      <h2 title={hint}>
        {title}
        {hint && <span className="hint" aria-hidden="true">?</span>}
      </h2>
      {children}
    </section>
  );
}

function Caps({ ids }: { ids: readonly string[] }) {
  if (ids.length === 0) return <span className="muted">none</span>;
  return (
    <span className="caps">
      {ids.map((id) => (
        <span key={id} className="cap">
          {capabilityName(id)}
        </span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------- Staff

const HIREABLE: Role[] = ["researcher", "ml_engineer", "infra_engineer", "data_specialist", "product"];
const ROLE_HINT: Record<string, string> = {
  researcher: "Researchers find techniques: 8 research points a month.",
  ml_engineer: "ML engineers help research: 3 points a month.",
  infra_engineer: "Infra engineers repair failed nodes faster.",
  data_specialist: "Data specialists catch data bugs before they spoil a run.",
  product: "Product staff do not affect the prototype yet.",
};

export function StaffPanel({ frame, send }: PanelProps) {
  return (
    <Panel title="People" hint="Salaries are paid every month.">
      <table className="rows">
        <tbody>
          {HIREABLE.map((role) => {
            const people = frame.staff.filter((p) => p.role === role);
            const last = people[people.length - 1];
            return (
              <tr key={role} title={ROLE_HINT[role]}>
                <td>{ROLE_INFO[role].name}</td>
                <td className="num">{people.length}</td>
                <td className="num muted">{money(ROLE_INFO[role].annualSalary)}/yr</td>
                <td className="actions">
                  <button onClick={() => send({ type: "hire", role })} aria-label={`Hire one more ${ROLE_INFO[role].name}`}>
                    Hire
                  </button>
                  <button
                    disabled={!last}
                    onClick={() => last && send({ type: "fire", staffId: last.id })}
                    aria-label={`Let one ${ROLE_INFO[role].name} go`}
                  >
                    −
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}

// ---------------------------------------------------------------- Research

function Payoff({ tags }: { tags: readonly PayoffTag[] }) {
  const chips = tags.map((t) => payoffText(t, content)).filter((t): t is string => t !== null);
  const time = payoffTime(tags);
  return (
    <span className="payoff">
      {chips.length > 0 && (
        <span className="caps">
          {chips.map((c) => (
            <span key={c} className="cap pay">
              {c}
            </span>
          ))}
        </span>
      )}
      {time && <span className="muted small">{time}</span>}
    </span>
  );
}

/**
 * Payoff tags for techniques. The quality tag runs the planner twice per
 * technique, so it is memoized on what it depends on; the rest is cheap and
 * follows research progress every frame.
 */
function usePayoffs(frame: Frame, draft: PlannerDraft, ids: readonly string[]): Map<string, PayoffTag[]> {
  const { lab, field } = frame;
  const settings = planSettings(frame, draft);
  const known = labKnows(field, lab);
  const qualityKey = JSON.stringify([ids, known, settings.budgetMonths, settings.data, settings.checkpointEvery, lab.cluster, lab.run !== null, lab.postRun !== null, frame.date.year]);
  const quality = useMemo(() => {
    const out = new Map<string, PayoffTag[]>();
    for (const id of ids) {
      const tags = researchPayoff({ field, lab, cash: frame.cash }, content, id, { plan: settings, nowMonth: 0, pointsPerMonth: 0 });
      out.set(id, tags.filter((t) => t.kind === "quality"));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on qualityKey
  }, [qualityKey]);
  const now = nowMonth(frame);
  const points = researchPointsPerMonth(frame.staff);
  const out = new Map<string, PayoffTag[]>();
  for (const id of ids) {
    const rest = researchPayoff({ field, lab, cash: frame.cash }, content, id, { plan: null, nowMonth: now, pointsPerMonth: points });
    out.set(id, [...(quality.get(id) ?? []), ...rest]);
  }
  return out;
}

export function ResearchPanel({ frame, send, draft }: PanelProps & { draft: PlannerDraft }) {
  const { lab, field } = frame;
  const known = labKnows(field, lab);
  const queued = new Set(lab.research.queue.map((q) => q.technique));
  const points = researchPointsPerMonth(frame.staff);
  const year = frame.date.year;
  const available = content.techniques
    .filter((t) => canResearch(t, known) && !queued.has(t.id))
    .sort((a, b) => a.field_year - b.field_year || a.name.localeCompare(b.name));
  const payoffs = usePayoffs(frame, draft, [...lab.research.queue.map((q) => q.technique), ...available.map((t) => t.id)]);

  return (
    <Panel
      title="Research"
      hint="Every technique goes public in January of its field year. Research gets your lab there first."
    >
      <p className="muted small">{points} research points a month.</p>
      {lab.secret.length > 0 && (
        <>
          <h3>Your secrets</h3>
          <ul className="list">
            {lab.secret.map((id) => {
              const t = content.techniques.find((x) => x.id === id);
              return (
                <li key={id}>
                  <span>
                    {techniqueName(id)}
                    {t && <span className="muted small"> · public in {Math.max(t.field_year, year)}</span>}
                  </span>
                  <button
                    onClick={() => send({ type: "publishTechnique", technique: id })}
                    title="Publishing earns reputation, which raises your valuation. Every rival gets the technique."
                  >
                    Publish
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {lab.research.queue.length > 0 && (
        <>
          <h3>Queue</h3>
          <ul className="list">
            {lab.research.queue.map((q) => {
              const t = content.techniques.find((x) => x.id === q.technique);
              const blocked = t && !canResearch(t, known);
              return (
                <li key={q.technique}>
                  <span className="grow">
                    {techniqueName(q.technique)}
                    {blocked && <span className="muted small"> · waiting for prerequisites</span>}
                    <span className="bar">
                      <span style={{ width: percent(t ? Math.min(1, q.points / t.research_cost) : 0) }} />
                    </span>
                    <Payoff tags={payoffs.get(q.technique) ?? []} />
                  </span>
                  <button onClick={() => send({ type: "cancelResearch", technique: q.technique })} aria-label="Cancel">
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <h3>Can research now</h3>
      <ul className="list scroll">
        {available.map((t) => (
          <li key={t.id} title={t.unlocks}>
            <span className="grow">
              {t.name}
              <span className="muted small">
                {" "}
                · {t.research_cost} pts · {points > 0 ? months(t.research_cost / points) : "no researchers"}
              </span>
              <Payoff tags={payoffs.get(t.id) ?? []} />
            </span>
            <button onClick={() => send({ type: "queueResearch", technique: t.id })}>Queue</button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- Compute

export function ComputePanel({ frame, send }: PanelProps) {
  const { lab } = frame;
  const onSale = content.chips.filter((c) => c.year <= frame.date.year);
  const [chip, setChip] = useState(onSale[onSale.length - 1]?.id ?? "");
  const [n, setN] = useState(100);
  const selected = content.chips.find((c) => c.id === chip) ?? onSale[onSale.length - 1];
  const peak = clusterPeakFlops(content, lab.cluster);

  return (
    <Panel title="Compute" hint="One cluster. The slider splits it between training and serving the API.">
      <div className="stat-row">
        <div>
          <div className="stat">{sci(peak)}</div>
          <div className="muted small" title={FLOPS_HINT}>
            peak FLOP/s
          </div>
        </div>
        <div>
          <div className="stat">{chipCount(lab.cluster)}</div>
          <div className="muted small">chips</div>
        </div>
        <div>
          <div className="stat">{money(lab.finance.lastMonth.compute)}</div>
          <div className="muted small">power and upkeep last month</div>
        </div>
      </div>

      <label className="slider">
        <span>
          Train {percent(lab.cluster.trainShare)} · Serve {percent(1 - lab.cluster.trainShare)}
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(lab.cluster.trainShare * 100)}
          onChange={(e) => send({ type: "setTrainShare", share: Number(e.target.value) / 100 })}
          aria-label="Share of the cluster used for training"
        />
      </label>

      {lab.cluster.chips.length > 0 && (
        <table className="rows">
          <tbody>
            {lab.cluster.chips.map((s) => (
              <tr key={s.chip}>
                <td>{chipName(s.chip)}</td>
                <td className="num">{s.count}</td>
                <td className="actions">
                  <button
                    onClick={() => send({ type: "sellChips", chip: s.chip, count: Math.min(s.count, n) })}
                    title={`Sells at ${percent(RESALE_SHARE)} of the price`}
                  >
                    Sell {Math.min(s.count, n)}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="buy">
        <select value={selected?.id ?? ""} onChange={(e) => setChip(e.target.value)} aria-label="Chip to buy">
          {onSale.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.tflops} TFLOP/s · ${c.price.toLocaleString("en-US")}
            </option>
          ))}
        </select>
        <input
          type="number"
          min={1}
          value={n}
          onChange={(e) => setN(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
          aria-label="How many chips"
        />
        <button
          disabled={!selected}
          onClick={() => selected && send({ type: "buyChips", chip: selected.id, count: n })}
        >
          Buy for {selected ? money(selected.price * n * 100) : "…"}
        </button>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- Planner

const CHECKPOINTS = [0.02, 0.05, 0.1, 0.25, 0.5];

function LogSlider({
  label,
  value,
  min,
  max,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  hint: string;
}) {
  return (
    <label className="slider" title={hint}>
      <span>
        {label} <strong>{count(value)}</strong>
      </span>
      <input
        type="range"
        min={min * 10}
        max={max * 10}
        value={Math.round(Math.log10(value) * 10)}
        onChange={(e) => onChange(Number((10 ** (Number(e.target.value) / 10)).toPrecision(2)))}
        aria-label={label}
      />
    </label>
  );
}

const VERDICT_TEXT = {
  unknown: "No idea yet. Train something, then you will have a model to compare against.",
  better: "Your researchers think this will probably beat your best model.",
  similar: "Hard to say. It might come out about the same as your best model.",
  worse: "Your researchers think this will probably be weaker than your best model.",
} as const;

const PLAN_TEXT: Record<PlanKind, { title: string; blurb: string }> = {
  best_quality: { title: "Best quality", blurb: "The split of size and data that scores best." },
  cheap_to_serve: { title: "Cheap to serve", blurb: "A quarter of the size on four times the data." },
  quick_test: { title: "Quick test", blurb: "A quarter of the budget. Done sooner, lower quality." },
};

/** Before Compute-optimal scaling the first plan is the lab's old habit, not the best split. */
const RULE_OF_THUMB_TEXT = {
  title: "Biggest model",
  blurb: `Your lab's habit: as many parameters as the budget allows, about ${RULE_OF_THUMB_TOKENS_PER_PARAM} tokens each.`,
};

function qualityRange(q: { low: number; high: number }): string {
  return q.low === q.high ? quality(q.low) : `${quality(q.low)}–${quality(q.high)}`;
}

function PlanCard({
  option,
  vague,
  selected,
  clusterChips,
  servingFor,
  onSelect,
}: {
  option: PlanOption;
  vague: boolean;
  selected: boolean;
  clusterChips: number;
  /** What the chip estimate is sized for, or null before the lab can open an API. */
  servingFor: string | null;
  onSelect: () => void;
}) {
  const text = option.kind === "best_quality" && option.ruleOfThumb ? RULE_OF_THUMB_TEXT : PLAN_TEXT[option.kind];
  const short = option.chipsToServe > clusterChips;
  return (
    <button type="button" className={`plan-card${selected ? " selected" : ""}`} aria-pressed={selected} onClick={onSelect}>
      <span className="plan-title">
        {text.title}
        {option.ruleOfThumb && (
          <span
            className="tag"
            title={`Without Compute-optimal scaling your lab uses the old habit of about ${RULE_OF_THUMB_TOKENS_PER_PARAM} tokens per parameter.`}
          >
            Rule of thumb
          </span>
        )}
      </span>
      <span className="muted small">{text.blurb}</span>
      <span className="plan-quality">
        Quality <strong>{qualityRange(option.quality)}</strong>
        {vague && <span className="muted small"> (a guess)</span>}
      </span>
      <span className="small">
        {vague ? "Might reach" : "Should reach"}: <Caps ids={option.capabilities} />
      </span>
      <dl className="facts small">
        <dt>Size</dt>
        <dd>
          {count(option.spec.params)} on {count(option.spec.tokens)}
        </dd>
        <dt>Time</dt>
        <dd>{months(option.months)}</dd>
        <dt>Data</dt>
        <dd>{money(option.dataCost)}</dd>
        <dt title="Serving one token takes about 2 × parameters FLOPs, so bigger models serve fewer tokens per chip.">Serving</dt>
        <dd>{count(option.tokensPerSecondPerChip)} tokens/s per chip</dd>
      </dl>
      {servingFor && (
        <span className={`small ${short ? "warn" : "muted"}`}>
          {count(option.chipsToServe)} {option.chipsToServe === 1 ? "chip" : "chips"} to serve {servingFor} (you have{" "}
          {count(clusterChips)})
        </span>
      )}
    </button>
  );
}

export function PlannerPanel({ frame, send, draft, setDraft }: PanelProps & { draft: PlannerDraft; setDraft: (d: PlannerDraft) => void }) {
  const { lab, field } = frame;
  const known = labKnows(field, lab);
  // The planner builds base models. Post-training starts from a base model in the Models list.
  const sources = pretrainingSources(frame);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<PlanKind | "custom">("best_quality");
  const [params, setParams] = useState(1e9);
  const [tokens, setTokens] = useState(2e10);
  const { budget, data, checkpointEvery } = draft;
  const setBudget = (b: number) => setDraft({ ...draft, budget: b });
  const setCheckpointEvery = (c: number) => setDraft({ ...draft, checkpointEvery: c });

  const settings = planSettings(frame, draft);
  const mix = settings.data;
  const runName = name.trim() || `Model ${lab.nextModelId}`;
  const view = { field, lab, cash: frame.cash };
  const plan = planOptions(view, content, { ...settings, name: runName });
  const chosen = mode === "custom" ? undefined : plan?.options.find((o) => o.kind === mode);
  const custom = !chosen;
  const spec: RunSpec = chosen ? chosen.spec : { name: runName, params, tokens, data: mix, checkpointEvery, baseModelId: null };
  const preview = previewRun(view, content, spec);
  const best = bestQuality(lab);
  const clusterChips = chipCount(lab.cluster);
  const apiPossible = lab.api.modelId !== null || known.includes(API_UNLOCK_TECHNIQUE);
  const servingFor = !apiPossible
    ? null
    : plan?.ownDemand
      ? "your API demand"
      : `${percent(SERVING_REFERENCE_SHARE)} of today's API market`;

  const toggle = (id: string) =>
    setDraft({ ...draft, data: data.includes(id) ? data.filter((x) => x !== id) : [...data, id] });
  const openCustom = () => {
    if (chosen) {
      setParams(chosen.spec.params);
      setTokens(chosen.spec.tokens);
    }
    setMode("custom");
  };

  let advice: string;
  if (!plan) advice = "Buy chips to see what your training budget can buy.";
  else if (plan.knowledge === "optimal")
    advice = `Compute-optimal scaling adds about ${quality(plan.optimalGain)} quality to Best quality over the old rule of thumb.`;
  else if (plan.knowledge === "curve")
    advice = `Researching Compute-optimal scaling would find the best split: about ${quality(plan.optimalGain)} more quality than Biggest model.`;
  else advice = "Quality is a guess until your lab knows Scaling laws. Compute-optimal scaling would find the best split of size and data.";

  return (
    <Panel
      title="Plan a base model"
      hint="Pretraining builds a base model. Choose how long to train, then how to spend that compute. Compute is 6 × parameters × tokens."
    >
      <div className="plan-top">
        <label className="field">
          <span>Name</span>
          <input value={name} placeholder={`Model ${lab.nextModelId}`} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="slider" title="Months of your cluster's training share this run may use.">
          <span>
            Training budget <strong>{budget === 1 ? "1 month" : `${budget} months`}</strong>
            {plan && <span className="muted"> · {sci(plan.flops)} FLOPs</span>}
          </span>
          <input
            type="range"
            min={MIN_BUDGET_MONTHS}
            max={MAX_BUDGET_MONTHS}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
            aria-label="Training budget in months"
          />
        </label>
      </div>

      {plan && (
        <div className="plan-cards" role="group" aria-label="Plan options">
          {plan.options.map((o) => (
            <PlanCard
              key={o.kind}
              option={o}
              vague={plan.knowledge === "vague"}
              selected={mode === o.kind}
              clusterChips={clusterChips}
              servingFor={servingFor}
              onSelect={() => setMode(o.kind)}
            />
          ))}
        </div>
      )}
      <p className="plan-advice small">
        {advice}{" "}
        {plan && (
          <button type="button" className="link" onClick={custom ? () => setMode("best_quality") : openCustom}>
            {custom ? "Back to the plans" : "Custom size"}
          </button>
        )}
      </p>

      <div className="planner">
        <div className="planner-form">
          {custom && (
            <>
              <LogSlider
                label="Parameters"
                value={params}
                min={6}
                max={13}
                onChange={setParams}
                hint="N: how big the model is. Bigger models learn more from each token but cost more to train and to serve."
              />
              <LogSlider
                label="Tokens"
                value={tokens}
                min={8}
                max={15}
                onChange={setTokens}
                hint="D: how much text the model trains on."
              />
            </>
          )}
          <fieldset className="field">
            <legend>Data mix</legend>
            {sources.map((s) => (
              <label
                key={s.id}
                className="check"
                title={`${count(s.tokens)} tokens · quality ${percent(s.quality)} · $${s.cost_per_million_tokens} per million tokens`}
              >
                <input type="checkbox" checked={data.includes(s.id)} onChange={() => toggle(s.id)} />
                {s.name}
              </label>
            ))}
          </fieldset>
          <label
            className="field"
            title="If a loss spike hits, the run rolls back to the last checkpoint. Frequent checkpoints cost a little speed."
          >
            <span>Checkpoint every</span>
            <select value={checkpointEvery} onChange={(e) => setCheckpointEvery(Number(e.target.value))}>
              {CHECKPOINTS.map((c) => (
                <option key={c} value={c}>
                  {percent(c)} of the run
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="planner-preview">
          <dl className="facts">
            <dt title={FLOPS_HINT}>Compute</dt>
            <dd>{sci(preview.flops)} FLOPs</dd>
            <dt>Time</dt>
            <dd>{preview.months === null ? "no training compute" : months(preview.months)}</dd>
            <dt>Data cost</dt>
            <dd>{money(preview.dataCost)}</dd>
          </dl>

          {preview.knowledge === "vague" ? (
            <div className="verdict">
              <p>{VERDICT_TEXT[preview.verdict]}</p>
              <p className="muted small">Research Scaling laws to see the quality curve before you train.</p>
            </div>
          ) : (
            <>
              <QualityChart planned={preview.curve} best={best} label="Predicted quality over the run" height={150} />
              <p>
                Predicted quality <strong>{quality(preview.quality ?? 0)}</strong>
                {best > 0 && <span className="muted"> (best so far {quality(best)})</span>}
              </p>
              <p>
                Expected to do: <Caps ids={preview.capabilities ?? []} />
              </p>
              {custom &&
                (preview.suggestion ? (
                  <p className="suggest">
                    Best use of this compute: {count(preview.suggestion.params)} parameters on {count(preview.suggestion.tokens)} tokens.{" "}
                    <button
                      onClick={() => {
                        setParams(Number(preview.suggestion!.params.toPrecision(2)));
                        setTokens(Number(preview.suggestion!.tokens.toPrecision(2)));
                      }}
                    >
                      Use it
                    </button>
                  </p>
                ) : (
                  <p className="muted small">Research Compute-optimal scaling to get the best balance of size and data.</p>
                ))}
            </>
          )}
          {preview.warnings.map((w) => (
            <p key={w} className="warn small">
              {w}
            </p>
          ))}
          {preview.problem && <p className="bad small">{preview.problem}</p>}
          <button className="primary" disabled={preview.problem !== null} onClick={() => send({ type: "startRun", spec })}>
            Start training
          </button>
          <p className="muted small">
            A base model writes text and code. To make a chat model, post-train a base model from the Models list.
          </p>
        </div>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- Run

export function RunPanel({ frame, send, slot }: PanelProps & { slot: RunSlot }) {
  const { lab } = frame;
  const run = runIn(lab, slot);
  if (!run) return null;
  const post = slot === "post";
  const other = runIn(lab, post ? "pretrain" : "post");
  const progress = runProgress(run);
  const status =
    run.pausedTicks > 0 ? "Paused: repairing a node" : run.throttle < 1 ? "Slowed down" : "Training";
  const latest = run.samples[run.samples.length - 1];

  return (
    <Panel
      title={`${post ? "Post-training" : "Training"}: ${run.spec.name}`}
      hint={
        post
          ? "Post-training keeps the base model's quality and adds the skills of today's post-training techniques."
          : "Quality rises as the model sees more tokens."
      }
      className="run"
    >
      <div className="run-head">
        <span className={`status ${run.pausedTicks > 0 || run.throttle < 1 ? "warn" : "ok"}`}>{status}</span>
        <span>{percent(progress)} done</span>
        <span className="muted">
          {count(run.spec.params)} params · {count(run.spec.tokens)} tokens · checkpoint at {percent(run.checkpoint / run.flopsNeeded)}
        </span>
      </div>
      <span className="bar big">
        <span style={{ width: percent(progress) }} />
      </span>
      {other && (
        <p className="muted small">
          Sharing the cluster with {other.spec.name}: this run gets {percent(post ? POST_TRAINING_SHARE : 1 - POST_TRAINING_SHARE)} of
          the training compute until one of them finishes.
        </p>
      )}
      {!post && (
        <>
          <QualityChart actual={run.samples} best={bestQuality(lab)} label="Quality so far" />
          <p>
            Quality now <strong>{quality(latest?.quality ?? 0)}</strong>
          </p>
        </>
      )}
      <div className="actions">
        {!post && (
          <button onClick={() => send({ type: "stopRun", slot })} title="Finish now with what the model has learned so far.">
            Stop and keep
          </button>
        )}
        <button onClick={() => send({ type: "rollbackRun", slot })} title="Go back to the last checkpoint.">
          Roll back
        </button>
        {!post && (
          <button
            onClick={() => send({ type: "extendRun", tokens: run.spec.tokens * 0.25, slot })}
            title="Train on 25% more tokens. Pays for the extra data."
          >
            Extend +25%
          </button>
        )}
        <button className="danger" onClick={() => send({ type: "cancelRun", slot })} title="Throw the run away.">
          Cancel
        </button>
      </div>
      {run.incidents.length > 0 && (
        <ul className="incidents">
          {run.incidents
            .slice(-6)
            .reverse()
            .map((i, k) => (
              <li key={k}>
                <span className="muted small">{monthName(i.month)}</span> {INCIDENT_TEXT[i.kind]}
              </li>
            ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- Models

/**
 * The Post-train control for one base model: what it adds, or why it cannot
 * yet. Only the best base model explains why it has to wait, to keep the list short.
 */
function PostTrain({ frame, send, base, best }: PanelProps & { base: Model; best: boolean }) {
  const offer = postTrainingOffer({ field: frame.field, lab: frame.lab, cash: frame.cash }, content, base.id);
  if (offer.adds.length === 0 && !best) return null;
  const tunedCaps = new Set(frame.lab.models.filter((m) => m.baseModelId === base.id).flatMap((m) => m.capabilities));
  const fresh = offer.adds.filter((c) => !tunedCaps.has(c));
  if (offer.adds.length > 0 && fresh.length === 0) return null; // already post-trained with today's techniques
  if (frame.lab.postRun?.spec.baseModelId === base.id) return <span className="post-train muted small">post-training…</span>;

  let reason = offer.problem;
  if (offer.adds.length === 0 && offer.next) {
    const t = content.techniques.find((x) => x.id === offer.next!.technique);
    const year = t && t.field_year > frame.date.year ? `public in ${t.field_year}, or research it` : "research it";
    reason = `Needs ${t?.name ?? offer.next.technique} for ${capabilityName(offer.next.capability)} (${year}).`;
  } else if (reason) {
    reason = reason.charAt(0).toUpperCase() + reason.slice(1) + ".";
  }
  const time = offer.months === null ? "" : `About ${months(offer.months)}. `;
  const title =
    offer.adds.length > 0
      ? `Adds ${fresh.map(capabilityName).join(", ")}. ${time}${money(offer.dataCost)} of data.${reason ? ` ${reason}` : ""}`
      : (reason ?? "");
  return (
    <span className="post-train">
      <button disabled={offer.problem !== null} title={title} onClick={() => send({ type: "startRun", spec: offer.spec })}>
        {fresh.includes("chat") ? "Make chat model" : "Post-train"}
      </button>
      <span className="muted small">
        {offer.adds.length > 0 ? `+ ${fresh.map(capabilityName).join(", ")}` : reason}
      </span>
    </span>
  );
}

function RunReportView({ model }: { model: Model }) {
  if (!model.report) return <p className="muted small">No report: this model was trained before reports existed.</p>;
  return (
    <ul className="report">
      {reportLines(model.report, model.baseModelId === null, content).map((l) => (
        <li key={l.text} className={l.tone}>
          {l.text}
        </li>
      ))}
    </ul>
  );
}

export function ModelsPanel({ frame, send }: PanelProps) {
  const { lab } = frame;
  // Which model's report is open: undefined follows the newest model, null closes all.
  const [open, setOpen] = useState<number | null | undefined>(undefined);
  if (lab.models.length === 0) return null;
  const newest = lab.models[lab.models.length - 1];
  const shown = open === undefined ? newest?.id : open;
  const apiOpen = labKnows(frame.field, lab).includes(API_UNLOCK_TECHNIQUE);
  let bestBase: Model | undefined;
  for (const m of lab.models) if (m.baseModelId === null && (!bestBase || m.quality > bestBase.quality)) bestBase = m;
  return (
    <Panel title="Models" hint="Quality is a score built from the hidden loss: about 12 points for every 10× of effective compute.">
      <table className="rows models">
        <thead>
          <tr>
            <th>Model</th>
            <th>Done</th>
            <th className="num">Size</th>
            <th className="num">Quality</th>
            <th>Can do</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {[...lab.models].reverse().map((m) => (
            <Fragment key={m.id}>
            <tr className={lab.api.modelId === m.id ? "on" : ""}>
              <td>{m.name}</td>
              <td className="muted">{monthName(m.month)}</td>
              <td className="num muted">{count(m.params)}</td>
              <td className="num">
                <strong>{quality(m.quality)}</strong>
              </td>
              <td>
                <Caps ids={m.capabilities} />
              </td>
              <td className="actions">
                {lab.api.modelId === m.id ? (
                  <span className="muted small">on the API</span>
                ) : (
                  <button
                    disabled={!apiOpen || !m.capabilities.includes(API_REQUIRED_CAPABILITY)}
                    title={
                      !apiOpen
                        ? `The API needs ${API_TECHNIQUE_NAME}.`
                        : m.capabilities.includes(API_REQUIRED_CAPABILITY)
                          ? "Serve this model on the API."
                          : "Only models with Fluent text can be served."
                    }
                    onClick={() => send({ type: "deployModel", modelId: m.id })}
                  >
                    Serve
                  </button>
                )}
                {m.baseModelId === null && <PostTrain frame={frame} send={send} base={m} best={m === bestBase} />}
                <button
                  aria-expanded={shown === m.id}
                  aria-label={`Run report for ${m.name}`}
                  onClick={() => setOpen(shown === m.id ? null : m.id)}
                >
                  Report
                </button>
              </td>
            </tr>
            {shown === m.id && (
              <tr className="report-row">
                <td colSpan={6}>
                  <RunReportView model={m} />
                </td>
              </tr>
            )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

// ---------------------------------------------------------------- API

export function ApiPanel({ frame, send }: PanelProps) {
  const { lab } = frame;
  const api = lab.api;
  const model = lab.models.find((m) => m.id === api.modelId);
  const { year } = frame.date;
  const month = frame.date.month - 1;
  // The going price for the served model, or for frontier quality when none is served.
  const going = goingPrice(content, model?.quality ?? frontierQuality(content, year, month), year, month);
  const [price, setPrice] = useState("");
  const unlocked = labKnows(frame.field, lab).includes(API_UNLOCK_TECHNIQUE);
  const overloaded = model !== undefined && api.users > api.capacity * 1.01;

  return (
    <Panel
      title="API"
      hint="Developers pay per token. The going rate depends on how your model compares with the best of its time, and falls fast as your model ages."
    >
      {!unlocked ? (
        <p className="muted">
          The API needs {API_TECHNIQUE_NAME}. It goes public in{" "}
          {content.techniques.find((t) => t.id === API_UNLOCK_TECHNIQUE)?.field_year}, or research it sooner.
        </p>
      ) : !model ? (
        <p className="muted">No model is being served. Pick one with Fluent text in the Models list.</p>
      ) : (
        <>
          <p>
            Serving <strong>{model.name}</strong> · quality {quality(model.quality)}
            <button className="link" onClick={() => send({ type: "deployModel", modelId: null })}>
              take offline
            </button>
          </p>
          <dl className="facts">
            <dt title="Tokens per second developers would buy from you at this price.">Demand</dt>
            <dd>{count(api.demand)} tokens/s</dd>
            <dt title="Tokens per second the serving share of your cluster can produce with this model.">Capacity</dt>
            <dd>{count(api.capacity)} tokens/s</dd>
            <dt>Served</dt>
            <dd>{count(api.served)} tokens/s</dd>
          </dl>
          <span className="bar">
            <span style={{ width: percent(api.capacity > 0 ? Math.min(1, api.served / api.capacity) : 0) }} />
          </span>
          {overloaded && <p className="warn small">Not enough serving capacity. Users are hitting rate limits and leaving.</p>}
        </>
      )}
      {unlocked && (
        <div className="buy">
          <span className="small">
            Price {pricePerM(api.priceCentsPerBillion)} per million tokens{" "}
            <span className="muted">
              ({model ? "going rate" : "frontier models go for"} {pricePerM(going)})
            </span>
          </span>
          <input
            type="number"
            min={0.00001}
            step="any"
            placeholder={dollarsPerMillion(api.priceCentsPerBillion).toString()}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-label="New price in dollars per million tokens"
          />
          <button
            disabled={!(Number(price) > 0)}
            onClick={() => {
              send({ type: "setApiPrice", priceCentsPerBillion: centsPerBillion(Number(price)) });
              setPrice("");
            }}
          >
            Set
          </button>
          <button onClick={() => send({ type: "setApiPrice", priceCentsPerBillion: Math.max(1, Math.round(going)) })}>
            Use going rate
          </button>
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- Market

export function MarketPanel({ frame }: PanelProps) {
  const rival = frame.rival;
  const lab = frame.lab;
  const ourShare = lab.api.demand > 0 ? lab.api.demand : 0;
  const archetype = rival ? content.rivals.find((r) => r.id === rival.archetype) : undefined;
  return (
    <Panel title="Rival" hint="One rival lab trains on the real historical compute curve.">
      {!rival ? (
        <p className="muted">No rival yet.</p>
      ) : (
        <>
          <p>
            <strong>{rival.name}</strong> <span className="muted small">· {archetype?.name}</span>
          </p>
          {archetype && <p className="muted small">{archetype.description}.</p>}
          {rival.model ? (
            <>
              <p>
                Latest: {rival.model.name} · quality <strong>{quality(rival.model.quality)}</strong>{" "}
                <span className="muted small">({monthName(rival.model.month)})</span>
              </p>
              <p>
                <Caps ids={rival.model.capabilities} />
              </p>
              <p className="small">
                API share {percent(rival.share)} · price {pricePerM(rival.priceCentsPerBillion)}
                {ourShare > 0 && <span className="muted"> · you: {count(lab.api.demand)} tokens/s of demand</span>}
              </p>
            </>
          ) : (
            <p className="muted">Has not released a model yet.</p>
          )}
          {rival.nextReleaseMonth > nowMonth(frame) && (
            <p className="muted small">Next release expected around {monthName(rival.nextReleaseMonth)}.</p>
          )}
        </>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- Finance

export function FinancePanel({ frame }: PanelProps) {
  const f = frame.lab.finance;
  const last = f.lastMonth;
  const net = monthlyNet(last);
  const worth = useMemo(
    () => valuation(content, frame.lab, frame.date.year, frame.date.month - 1),
    [frame.lab, frame.date.year, frame.date.month],
  );
  return (
    <Panel title="Money" hint="Salaries and compute are paid monthly. Chips and data are paid when you buy them.">
      <dl className="facts">
        <dt>Revenue</dt>
        <dd className="good">{money(last.revenue)}</dd>
        <dt>Salaries</dt>
        <dd>{money(-last.salaries)}</dd>
        <dt>Compute</dt>
        <dd>{money(-last.compute)}</dd>
        <dt title="Monthly burn: revenue less salaries and compute.">Burn</dt>
        <dd className={net < 0 ? "bad" : "good"}>
          {money(net)}/month
          {net < 0 && frame.cash > 0 && <span className="muted small"> · {Math.floor(frame.cash / -net)} months of cash</span>}
        </dd>
        <dt>Chips bought</dt>
        <dd>{money(-last.chips)}</dd>
        <dt>Data bought</dt>
        <dd>{money(-last.data)}</dd>
      </dl>
      <p className="muted small">Last month's figures.</p>
      <h3>Valuation</h3>
      <p className="small">
        Investors value the lab at <strong>{money(worth)}</strong>, from your best model against the frontier, your
        reputation and revenue. You own {percent(1 - f.equitySold)}. Funding rounds are in Goals.
      </p>
      <p className="muted small">Reputation {frame.lab.reputation.toFixed(0)} (from published research).</p>
    </Panel>
  );
}
