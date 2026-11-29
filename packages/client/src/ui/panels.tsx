import { useMemo, useState, type ReactNode } from "react";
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
import { t, type StringKey } from "../strings/index.js";
import { QualityChart } from "./Chart.js";
import { content } from "./content.js";
import { incidentText, list, payoffText, payoffTime, reportLines } from "./describe.js";
import { centsPerBillion, count, dollarsPerMillion, money, monthName, months, percent, pricePerM, quality, sci } from "./format.js";

export type Send = (command: Command) => void;

/**
 * The planner's settings. They live in the page so the Research panel can
 * price its quality tags against the run the player is planning.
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

const techniqueName = (id: string) => content.techniques.find((x) => x.id === id)?.name ?? id;
const capabilityName = (id: string) => content.capabilities.find((c) => c.id === id)?.name ?? id;
const chipName = (id: string) => content.chips.find((c) => c.id === id)?.name ?? id;
const API_TECHNIQUE_NAME = techniqueName(API_UNLOCK_TECHNIQUE);

/** Month index of the frame's date, for comparisons with lab month stamps. */
function nowMonth(frame: Frame): number {
  return frame.date.year * 12 + frame.date.month - 1;
}

export function Panel({ title, hint, children, className = "" }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`} aria-label={title}>
      <h2 title={hint}>
        {title}
        {hint && (
          <span className="hint" aria-hidden="true">
            ?
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}

function Caps({ ids }: { ids: readonly string[] }) {
  if (ids.length === 0) return <span className="muted">{t("caps.none")}</span>;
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
const ROLE_HINT: Partial<Record<Role, StringKey>> = {
  researcher: "people.hint.researcher",
  ml_engineer: "people.hint.ml_engineer",
  infra_engineer: "people.hint.infra_engineer",
  data_specialist: "people.hint.data_specialist",
  product: "people.hint.product",
};

export function StaffPanel({ frame, send }: PanelProps) {
  return (
    <Panel title={t("people.title")} hint={t("people.hint")}>
      <table className="rows">
        <tbody>
          {HIREABLE.map((role) => {
            const people = frame.staff.filter((p) => p.role === role);
            const last = people[people.length - 1];
            const roleName = ROLE_INFO[role].name;
            const hint = ROLE_HINT[role];
            return (
              <tr key={role} title={hint ? t(hint) : undefined}>
                <td>{roleName}</td>
                <td className="num">{people.length}</td>
                <td className="num muted">{t("people.salary", { salary: money(ROLE_INFO[role].annualSalary) })}</td>
                <td className="actions">
                  <button onClick={() => send({ type: "hire", role })} aria-label={t("people.hireOne", { role: roleName })}>
                    {t("people.hire")}
                  </button>
                  <button
                    disabled={!last}
                    onClick={() => last && send({ type: "fire", staffId: last.id })}
                    aria-label={t("people.fireOne", { role: roleName })}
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
  const chips = tags.map((x) => payoffText(x, content)).filter((x): x is string => x !== null);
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
  const qualityTags = useMemo(() => {
    const out = new Map<string, PayoffTag[]>();
    for (const id of ids) {
      const tags = researchPayoff({ field, lab, cash: frame.cash }, content, id, { plan: settings, nowMonth: 0, pointsPerMonth: 0 });
      out.set(id, tags.filter((x) => x.kind === "quality"));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on qualityKey
  }, [qualityKey]);
  const now = nowMonth(frame);
  const points = researchPointsPerMonth(frame.staff);
  const out = new Map<string, PayoffTag[]>();
  for (const id of ids) {
    const rest = researchPayoff({ field, lab, cash: frame.cash }, content, id, { plan: null, nowMonth: now, pointsPerMonth: points });
    out.set(id, [...(qualityTags.get(id) ?? []), ...rest]);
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
    .filter((x) => canResearch(x, known) && !queued.has(x.id))
    .sort((a, b) => a.field_year - b.field_year || a.name.localeCompare(b.name));
  const payoffs = usePayoffs(frame, draft, [...lab.research.queue.map((q) => q.technique), ...available.map((x) => x.id)]);

  return (
    <Panel title={t("research.title")} hint={t("research.hint")}>
      <p className="muted small">{t("research.points", { count: points })}</p>
      {lab.secret.length > 0 && (
        <>
          <h3>{t("research.secrets")}</h3>
          <ul className="list">
            {lab.secret.map((id) => {
              const tech = content.techniques.find((x) => x.id === id);
              return (
                <li key={id}>
                  <span>
                    {techniqueName(id)}
                    {tech && <span className="muted small">{t("research.publicIn", { year: Math.max(tech.field_year, year) })}</span>}
                  </span>
                  <button onClick={() => send({ type: "publishTechnique", technique: id })} title={t("research.publishHint")}>
                    {t("research.publish")}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {lab.research.queue.length > 0 && (
        <>
          <h3>{t("research.queue")}</h3>
          <ul className="list">
            {lab.research.queue.map((q) => {
              const tech = content.techniques.find((x) => x.id === q.technique);
              const blocked = tech && !canResearch(tech, known);
              return (
                <li key={q.technique}>
                  <span className="grow">
                    {techniqueName(q.technique)}
                    {blocked && <span className="muted small">{t("research.waiting")}</span>}
                    <span className="bar">
                      <span style={{ width: percent(tech ? Math.min(1, q.points / tech.research_cost) : 0) }} />
                    </span>
                    <Payoff tags={payoffs.get(q.technique) ?? []} />
                  </span>
                  <button
                    onClick={() => send({ type: "cancelResearch", technique: q.technique })}
                    aria-label={t("research.cancel", { technique: techniqueName(q.technique) })}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <h3>{t("research.available")}</h3>
      <ul className="list scroll">
        {available.map((x) => (
          <li key={x.id} title={x.unlocks}>
            <span className="grow">
              {x.name}
              <span className="muted small">
                {t("research.cost", {
                  points: x.research_cost,
                  time: points > 0 ? months(x.research_cost / points) : t("research.noResearchers"),
                })}
              </span>
              <Payoff tags={payoffs.get(x.id) ?? []} />
            </span>
            <button onClick={() => send({ type: "queueResearch", technique: x.id })}>{t("research.queueButton")}</button>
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
    <Panel title={t("compute.title")} hint={t("compute.hint")}>
      <div className="stat-row">
        <div>
          <div className="stat">{sci(peak)}</div>
          <div className="muted small" title={t("hint.flops")}>
            {t("compute.peak")}
          </div>
        </div>
        <div>
          <div className="stat">{chipCount(lab.cluster)}</div>
          <div className="muted small">{t("compute.chips")}</div>
        </div>
        <div>
          <div className="stat">{money(lab.finance.lastMonth.compute)}</div>
          <div className="muted small">{t("compute.upkeep")}</div>
        </div>
      </div>

      <label className="slider">
        <span>{t("compute.split", { train: percent(lab.cluster.trainShare), serve: percent(1 - lab.cluster.trainShare) })}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(lab.cluster.trainShare * 100)}
          onChange={(e) => send({ type: "setTrainShare", share: Number(e.target.value) / 100 })}
          aria-label={t("compute.splitLabel")}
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
                    title={t("compute.sellHint", { share: percent(RESALE_SHARE) })}
                  >
                    {t("compute.sell", { count: Math.min(s.count, n) })}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="buy">
        <select value={selected?.id ?? ""} onChange={(e) => setChip(e.target.value)} aria-label={t("compute.chipLabel")}>
          {onSale.map((c) => (
            <option key={c.id} value={c.id}>
              {t("compute.chipOption", { name: c.name, tflops: c.tflops, price: money(c.price * 100) })}
            </option>
          ))}
        </select>
        <input
          type="number"
          min={1}
          value={n}
          onChange={(e) => setN(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
          aria-label={t("compute.countLabel")}
        />
        <button disabled={!selected} onClick={() => selected && send({ type: "buyChips", chip: selected.id, count: n })}>
          {t("compute.buy", { price: selected ? money(selected.price * n * 100) : "…" })}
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

const VERDICT_KEY = {
  unknown: "planner.verdict.unknown",
  better: "planner.verdict.better",
  similar: "planner.verdict.similar",
  worse: "planner.verdict.worse",
} as const satisfies Record<string, StringKey>;

const PLAN_KEY: Record<PlanKind, { title: StringKey; blurb: StringKey }> = {
  best_quality: { title: "plan.best_quality.title", blurb: "plan.best_quality.blurb" },
  cheap_to_serve: { title: "plan.cheap_to_serve.title", blurb: "plan.cheap_to_serve.blurb" },
  quick_test: { title: "plan.quick_test.title", blurb: "plan.quick_test.blurb" },
};

/** Before Compute-optimal scaling the first plan is the lab's old habit, not the best split. */
const RULE_OF_THUMB_KEY = { title: "plan.ruleOfThumb.title", blurb: "plan.ruleOfThumb.blurb" } as const;

function qualityRange(q: { low: number; high: number }): string {
  return q.low === q.high ? quality(q.low) : t("planner.qualityRange", { low: quality(q.low), high: quality(q.high) });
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
  const keys = option.kind === "best_quality" && option.ruleOfThumb ? RULE_OF_THUMB_KEY : PLAN_KEY[option.kind];
  const short = option.chipsToServe > clusterChips;
  const perParam = { perParam: RULE_OF_THUMB_TOKENS_PER_PARAM };
  return (
    <button type="button" className={`plan-card${selected ? " selected" : ""}`} aria-pressed={selected} onClick={onSelect}>
      <span className="plan-title">
        {t(keys.title)}
        {option.ruleOfThumb && (
          <span className="tag" title={t("plan.ruleOfThumb.hint", perParam)}>
            {t("plan.ruleOfThumb.tag")}
          </span>
        )}
      </span>
      <span className="muted small">{t(keys.blurb, perParam)}</span>
      <span className="plan-quality">
        {t("plan.quality")} <strong>{qualityRange(option.quality)}</strong>
        {vague && <span className="muted small">{t("plan.guess")}</span>}
      </span>
      <span className="small">
        {vague ? t("plan.mightReach") : t("plan.shouldReach")} <Caps ids={option.capabilities} />
      </span>
      <dl className="facts small">
        <dt>{t("plan.size")}</dt>
        <dd>{t("plan.sizeValue", { params: count(option.spec.params), tokens: count(option.spec.tokens) })}</dd>
        <dt>{t("plan.time")}</dt>
        <dd>{months(option.months)}</dd>
        <dt>{t("plan.data")}</dt>
        <dd>{money(option.dataCost)}</dd>
        <dt title={t("plan.servingHint")}>{t("plan.serving")}</dt>
        <dd>{t("plan.servingValue", { rate: count(option.tokensPerSecondPerChip) })}</dd>
      </dl>
      {servingFor && (
        <span className={`small ${short ? "warn" : "muted"}`}>
          {t("plan.chipsToServe", {
            count: option.chipsToServe,
            chips: count(option.chipsToServe),
            what: servingFor,
            have: count(clusterChips),
          })}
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
  const defaultName = t("planner.defaultName", { id: lab.nextModelId });
  const runName = name.trim() || defaultName;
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
      ? t("planner.servingOwn")
      : t("planner.servingMarket", { share: percent(SERVING_REFERENCE_SHARE) });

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
  if (!plan) advice = t("planner.advice.noChips");
  else if (plan.knowledge === "optimal") advice = t("planner.advice.optimal", { gain: quality(plan.optimalGain) });
  else if (plan.knowledge === "curve") advice = t("planner.advice.curve", { gain: quality(plan.optimalGain) });
  else advice = t("planner.advice.vague");

  return (
    <Panel title={t("planner.title")} hint={t("planner.hint")}>
      <div className="plan-top">
        <label className="field">
          <span>{t("planner.name")}</span>
          <input value={name} placeholder={defaultName} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="slider" title={t("planner.budgetHint")}>
          <span>
            {t("planner.budget")} <strong>{t("planner.budgetMonths", { count: budget })}</strong>
            {plan && <span className="muted">{t("planner.budgetFlops", { flops: sci(plan.flops) })}</span>}
          </span>
          <input
            type="range"
            min={MIN_BUDGET_MONTHS}
            max={MAX_BUDGET_MONTHS}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
            aria-label={t("planner.budgetLabel")}
          />
        </label>
      </div>

      {plan && (
        <div className="plan-cards" role="group" aria-label={t("planner.options")}>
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
            {custom ? t("planner.backToPlans") : t("planner.customSize")}
          </button>
        )}
      </p>

      <div className="planner">
        <div className="planner-form">
          {custom && (
            <>
              <LogSlider label={t("planner.params")} value={params} min={6} max={13} onChange={setParams} hint={t("planner.paramsHint")} />
              <LogSlider label={t("planner.tokens")} value={tokens} min={8} max={15} onChange={setTokens} hint={t("planner.tokensHint")} />
            </>
          )}
          <fieldset className="field">
            <legend>{t("planner.dataMix")}</legend>
            {sources.map((s) => (
              <label
                key={s.id}
                className="check"
                title={t("planner.sourceHint", {
                  tokens: count(s.tokens),
                  quality: percent(s.quality),
                  price: pricePerM(s.cost_per_million_tokens * 100_000),
                })}
              >
                <input type="checkbox" checked={data.includes(s.id)} onChange={() => toggle(s.id)} />
                {s.name}
              </label>
            ))}
          </fieldset>
          <label className="field" title={t("planner.checkpointHint")}>
            <span>{t("planner.checkpoint")}</span>
            <select value={checkpointEvery} onChange={(e) => setCheckpointEvery(Number(e.target.value))}>
              {CHECKPOINTS.map((c) => (
                <option key={c} value={c}>
                  {t("planner.checkpointOption", { share: percent(c) })}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="planner-preview">
          <dl className="facts">
            <dt title={t("hint.flops")}>{t("planner.compute")}</dt>
            <dd>{t("planner.flops", { flops: sci(preview.flops) })}</dd>
            <dt>{t("plan.time")}</dt>
            <dd>{preview.months === null ? t("planner.noCompute") : months(preview.months)}</dd>
            <dt>{t("planner.dataCost")}</dt>
            <dd>{money(preview.dataCost)}</dd>
          </dl>

          {preview.knowledge === "vague" ? (
            <div className="verdict">
              <p>{t(VERDICT_KEY[preview.verdict])}</p>
              <p className="muted small">{t("planner.needScalingLaws")}</p>
            </div>
          ) : (
            <>
              <QualityChart planned={preview.curve} best={best} label={t("chart.predicted")} height={150} />
              <p>
                {t("planner.predicted")} <strong>{quality(preview.quality ?? 0)}</strong>
                {best > 0 && <span className="muted">{t("planner.bestSoFar", { quality: quality(best) })}</span>}
              </p>
              <p>
                {t("planner.expected")} <Caps ids={preview.capabilities ?? []} />
              </p>
              {custom &&
                (preview.suggestion ? (
                  <p className="suggest">
                    {t("planner.suggestion", { params: count(preview.suggestion.params), tokens: count(preview.suggestion.tokens) })}{" "}
                    <button
                      onClick={() => {
                        setParams(Number(preview.suggestion!.params.toPrecision(2)));
                        setTokens(Number(preview.suggestion!.tokens.toPrecision(2)));
                      }}
                    >
                      {t("planner.useIt")}
                    </button>
                  </p>
                ) : (
                  <p className="muted small">{t("planner.needOptimal")}</p>
                ))}
            </>
          )}
          {/* Warnings and problems are English text from the sim: a known gap (ADR 0016). */}
          {preview.warnings.map((w) => (
            <p key={w} className="warn small">
              {w}
            </p>
          ))}
          {preview.problem && <p className="bad small">{preview.problem}</p>}
          <button className="primary" disabled={preview.problem !== null} onClick={() => send({ type: "startRun", spec })}>
            {t("planner.start")}
          </button>
          <p className="muted small">{t("planner.baseNote")}</p>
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
  const status = run.pausedTicks > 0 ? t("run.status.repairing") : run.throttle < 1 ? t("run.status.slowed") : t("run.status.training");
  const latest = run.samples[run.samples.length - 1];

  return (
    <Panel
      title={t(post ? "run.title.post" : "run.title.pretrain", { name: run.spec.name })}
      hint={post ? t("run.hint.post") : t("run.hint.pretrain")}
      className="run"
    >
      <div className="run-head">
        <span className={`status ${run.pausedTicks > 0 || run.throttle < 1 ? "warn" : "ok"}`}>{status}</span>
        <span>{t("run.done", { progress: percent(progress) })}</span>
        <span className="muted">
          {t("run.facts", {
            params: count(run.spec.params),
            tokens: count(run.spec.tokens),
            checkpoint: percent(run.checkpoint / run.flopsNeeded),
          })}
        </span>
      </div>
      <span className="bar big">
        <span style={{ width: percent(progress) }} />
      </span>
      {other && (
        <p className="muted small">
          {t("run.sharing", { other: other.spec.name, share: percent(post ? POST_TRAINING_SHARE : 1 - POST_TRAINING_SHARE) })}
        </p>
      )}
      {!post && (
        <>
          <QualityChart actual={run.samples} best={bestQuality(lab)} label={t("chart.soFar")} />
          <p>
            {t("run.qualityNow")} <strong>{quality(latest?.quality ?? 0)}</strong>
          </p>
        </>
      )}
      <div className="actions">
        {!post && (
          <button onClick={() => send({ type: "stopRun", slot })} title={t("run.stopHint")}>
            {t("run.stop")}
          </button>
        )}
        <button onClick={() => send({ type: "rollbackRun", slot })} title={t("run.rollbackHint")}>
          {t("run.rollback")}
        </button>
        {!post && (
          <button onClick={() => send({ type: "extendRun", tokens: run.spec.tokens * 0.25, slot })} title={t("run.extendHint")}>
            {t("run.extend")}
          </button>
        )}
        <button className="danger" onClick={() => send({ type: "cancelRun", slot })} title={t("run.cancelHint")}>
          {t("run.cancel")}
        </button>
      </div>
      {run.incidents.length > 0 && (
        <ul className="incidents">
          {run.incidents
            .slice(-6)
            .reverse()
            .map((i, k) => (
              <li key={k}>
                <span className="muted small">{monthName(i.month)}</span> {incidentText(i.kind)}
              </li>
            ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- Models

/**
 * The Post-train control for one base model: the button, and a note on what
 * it adds or why it cannot yet. Only the best base model explains why it has
 * to wait, to keep the list short. Null when there is nothing to offer.
 */
function postTrainControl({ frame, send, base, best }: PanelProps & { base: Model; best: boolean }): { button: ReactNode; note: string | null } | null {
  const offer = postTrainingOffer({ field: frame.field, lab: frame.lab, cash: frame.cash }, content, base.id);
  if (offer.adds.length === 0 && !best) return null;
  const tunedCaps = new Set(frame.lab.models.filter((m) => m.baseModelId === base.id).flatMap((m) => m.capabilities));
  const fresh = offer.adds.filter((c) => !tunedCaps.has(c));
  if (offer.adds.length > 0 && fresh.length === 0) return null; // already post-trained with today's techniques
  if (frame.lab.postRun?.spec.baseModelId === base.id) return { button: null, note: t("models.postTraining") };

  // offer.problem is English text from the sim: a known gap (ADR 0016).
  let reason = offer.problem;
  if (offer.adds.length === 0 && offer.next) {
    const tech = content.techniques.find((x) => x.id === offer.next!.technique);
    const vars = { technique: tech?.name ?? offer.next.technique, capability: capabilityName(offer.next.capability) };
    reason =
      tech && tech.field_year > frame.date.year
        ? t("models.needsTechniqueLater", { ...vars, year: tech.field_year })
        : t("models.needsTechnique", vars);
  } else if (reason) {
    reason = t("models.problem", { problem: reason.charAt(0).toUpperCase() + reason.slice(1) });
  }
  const adds = list(fresh.map(capabilityName));
  const title =
    offer.adds.length > 0
      ? [
          t("models.postTrainAdds", { caps: adds }),
          offer.months === null ? "" : t("models.postTrainTime", { time: months(offer.months) }),
          t("models.postTrainData", { cost: money(offer.dataCost) }),
          reason ?? "",
        ]
          .filter((x) => x)
          .join(" ")
      : (reason ?? "");
  return {
    button: (
      <button disabled={offer.problem !== null} title={title} onClick={() => send({ type: "startRun", spec: offer.spec })}>
        {fresh.includes("chat") ? t("models.makeChat") : t("models.postTrain")}
      </button>
    ),
    note: offer.adds.length > 0 ? t("models.postTrainPlus", { caps: adds }) : reason,
  };
}

function RunReportView({ model }: { model: Model }) {
  if (!model.report) return <p className="muted small">{t("models.noReport")}</p>;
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

/** One model: name, quality and actions on top, facts and notes underneath. */
function ModelCard({
  frame,
  send,
  model: m,
  best,
  apiOpen,
  open,
  toggle,
}: PanelProps & { model: Model; best: boolean; apiOpen: boolean; open: boolean; toggle: () => void }) {
  const { lab } = frame;
  const onApi = lab.api.modelId === m.id;
  const servable = m.capabilities.includes(API_REQUIRED_CAPABILITY);
  const post = m.baseModelId === null ? postTrainControl({ frame, send, base: m, best }) : null;
  return (
    <li className={`model${onApi ? " on" : ""}`} aria-label={m.name}>
      <div className="model-head">
        <span className="model-name">{m.name}</span>
        <span className="model-quality" title={t("models.quality")}>
          {quality(m.quality)}
        </span>
        <div className="model-actions">
          {onApi ? (
            <span className="tag on-api">{t("models.onApi")}</span>
          ) : (
            <button
              disabled={!apiOpen || !servable}
              title={
                !apiOpen
                  ? t("models.serveNeedsApi", { technique: API_TECHNIQUE_NAME })
                  : servable
                    ? t("models.serveHint")
                    : t("models.serveNeedsFluent")
              }
              onClick={() => send({ type: "deployModel", modelId: m.id })}
            >
              {t("models.serve")}
            </button>
          )}
          {post?.button}
          <button aria-expanded={open} aria-label={t("models.reportFor", { name: m.name })} onClick={toggle}>
            {t("models.report")}
          </button>
        </div>
      </div>
      <div className="model-facts small">
        <span className="muted">{t("models.facts", { month: monthName(m.month), size: count(m.params) })}</span>
        <Caps ids={m.capabilities} />
      </div>
      {post?.note && <p className="post-note muted small">{post.note}</p>}
      {open && <RunReportView model={m} />}
    </li>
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
    <Panel title={t("models.title")} hint={t("models.hint")}>
      <ul className="models">
        {[...lab.models].reverse().map((m) => (
          <ModelCard
            key={m.id}
            frame={frame}
            send={send}
            model={m}
            best={m === bestBase}
            apiOpen={apiOpen}
            open={shown === m.id}
            toggle={() => setOpen(shown === m.id ? null : m.id)}
          />
        ))}
      </ul>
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
    <Panel title={t("api.title")} hint={t("api.hint")}>
      {!unlocked ? (
        <p className="muted">
          {t("api.locked", {
            technique: API_TECHNIQUE_NAME,
            year: content.techniques.find((x) => x.id === API_UNLOCK_TECHNIQUE)?.field_year ?? "",
          })}
        </p>
      ) : !model ? (
        <p className="muted">{t("api.noModel")}</p>
      ) : (
        <>
          <div className="serving">
            <span>
              {t("api.serving")} <strong>{model.name}</strong>
              <span className="muted">{t("api.servingQuality", { quality: quality(model.quality) })}</span>
            </span>
            <button onClick={() => send({ type: "deployModel", modelId: null })}>{t("api.takeOffline")}</button>
          </div>
          <dl className="facts">
            <dt title={t("api.demandHint")}>{t("api.demand")}</dt>
            <dd>{t("api.rate", { rate: count(api.demand) })}</dd>
            <dt title={t("api.capacityHint")}>{t("api.capacity")}</dt>
            <dd>{t("api.rate", { rate: count(api.capacity) })}</dd>
            <dt>{t("api.served")}</dt>
            <dd>{t("api.rate", { rate: count(api.served) })}</dd>
          </dl>
          <span className="bar">
            <span style={{ width: percent(api.capacity > 0 ? Math.min(1, api.served / api.capacity) : 0) }} />
          </span>
          {overloaded && <p className="warn small">{t("api.overloaded")}</p>}
        </>
      )}
      {unlocked && (
        <div className="buy">
          <span className="small">
            {t("api.price", { price: pricePerM(api.priceCentsPerBillion) })}{" "}
            <span className="muted">{t(model ? "api.goingRate" : "api.frontierRate", { price: pricePerM(going) })}</span>
          </span>
          <input
            type="number"
            min={0.00001}
            step="any"
            placeholder={dollarsPerMillion(api.priceCentsPerBillion).toString()}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-label={t("api.priceLabel")}
          />
          <button
            disabled={!(Number(price) > 0)}
            onClick={() => {
              send({ type: "setApiPrice", priceCentsPerBillion: centsPerBillion(Number(price)) });
              setPrice("");
            }}
          >
            {t("api.set")}
          </button>
          <button onClick={() => send({ type: "setApiPrice", priceCentsPerBillion: Math.max(1, Math.round(going)) })}>
            {t("api.useGoingRate")}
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
    <Panel title={t("rival.title")} hint={t("rival.hint")}>
      {!rival ? (
        <p className="muted">{t("rival.none")}</p>
      ) : (
        <>
          <p>
            <strong>{rival.name}</strong>
            {archetype && <span className="muted small">{t("rival.archetype", { name: archetype.name })}</span>}
          </p>
          {archetype && <p className="muted small">{t("rival.description", { description: archetype.description })}</p>}
          {rival.model ? (
            <>
              <p>
                {t("rival.latest", { name: rival.model.name })} <strong>{quality(rival.model.quality)}</strong>{" "}
                <span className="muted small">{t("rival.when", { month: monthName(rival.model.month) })}</span>
              </p>
              <p>
                <Caps ids={rival.model.capabilities} />
              </p>
              <p className="small">
                {t("rival.share", { share: percent(rival.share), price: pricePerM(rival.priceCentsPerBillion) })}
                {ourShare > 0 && <span className="muted">{t("rival.you", { rate: count(lab.api.demand) })}</span>}
              </p>
            </>
          ) : (
            <p className="muted">{t("rival.noModel")}</p>
          )}
          {rival.nextReleaseMonth > nowMonth(frame) && (
            <p className="muted small">{t("rival.next", { month: monthName(rival.nextReleaseMonth) })}</p>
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
    <Panel title={t("money.title")} hint={t("money.hint")}>
      <dl className="facts">
        <dt>{t("money.revenue")}</dt>
        <dd className="good">{money(last.revenue)}</dd>
        <dt>{t("money.salaries")}</dt>
        <dd>{money(-last.salaries)}</dd>
        <dt>{t("money.compute")}</dt>
        <dd>{money(-last.compute)}</dd>
        <dt title={t("money.burnHint")}>{t("money.burn")}</dt>
        <dd className={net < 0 ? "bad" : "good"}>
          {t("money.perMonth", { amount: money(net) })}
          {net < 0 && frame.cash > 0 && (
            <span className="muted small">{t("money.runway", { count: Math.floor(frame.cash / -net) })}</span>
          )}
        </dd>
        <dt>{t("money.chips")}</dt>
        <dd>{money(-last.chips)}</dd>
        <dt>{t("money.data")}</dt>
        <dd>{money(-last.data)}</dd>
      </dl>
      <p className="muted small">{t("money.lastMonth")}</p>
      <h3>{t("money.valuation")}</h3>
      <p className="small">{t("money.valuationText", { worth: money(worth), owned: percent(1 - f.equitySold) })}</p>
      <p className="muted small">{t("money.reputation", { reputation: frame.lab.reputation.toFixed(0) })}</p>
    </Panel>
  );
}
