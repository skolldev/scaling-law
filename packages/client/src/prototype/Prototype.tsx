import { useCallback, useEffect, useRef, useState } from "react";
import { monthlyNet, researchPayoff, SPEEDS, type Command, type Speed } from "@scaling-law/sim";
import { readQuickSave, writeQuickSave } from "../saves.js";
import type { Frame } from "../sim/protocol.js";
import { SimClient } from "../sim/SimClient.js";
import { content } from "./content.js";
import { describeEvent, postTrainingNote, researchDoneNote, type Tone } from "./describe.js";
import { money, MONTHS } from "./format.js";
import { EndScreen, GoalsPanel, playtestNotes, useSessionTimer } from "./goals.js";
import { PanelGuard } from "./PanelGuard.js";
import {
  ApiPanel,
  ComputePanel,
  DEFAULT_DRAFT,
  FinancePanel,
  MarketPanel,
  ModelsPanel,
  Panel,
  planSettings,
  PlannerPanel,
  type PlannerDraft,
  ResearchPanel,
  RunPanel,
  StaffPanel,
} from "./panels.js";

/**
 * The M1 prototype: a plain debug interface over the real sim, with no map.
 * It answers one question (is planning and running a training run fun on its
 * own?) and will be thrown away; the sim code underneath stays.
 */
const START_YEAR = 2017;
const STARTING_CASH_CENTS = 5_000_000 * 100;
/** The interface redraws at most this often; the sim runs at full speed in the worker. */
const REDRAW_MS = 120;

interface LogItem {
  id: number;
  date: string;
  text: string;
  tone: Tone;
}

let logId = 0;

export function Prototype() {
  const [client] = useState(() => new SimClient());
  const [frame, setFrame] = useState<Frame | null>(null);
  const [log, setLog] = useState<LogItem[]>([]);
  /** Bumped on every new game; resets the session timer. */
  const [game, setGame] = useState(0);
  /** The player closed the end screen to look around. */
  const [endClosed, setEndClosed] = useState(false);
  const sessionTime = useSessionTimer(frame, game);
  const latest = useRef<Frame | null>(null);
  const dirty = useRef(false);
  /** Set when a post-training technique arrives; the next frame says which model it could improve. */
  const checkPostTraining = useRef(false);
  /** Techniques your researchers just finished; the next frame says what each one changed. */
  const researched = useRef<string[]>([]);
  /** The planner's settings, shared with Research for its quality tags. */
  const [draft, setDraft] = useState<PlannerDraft>(DEFAULT_DRAFT);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const addLog = useCallback((text: string, tone: Tone) => {
    const f = latest.current;
    const date = f ? `${MONTHS[f.date.month - 1]} ${f.date.year}` : "";
    setLog((l) => [{ id: ++logId, date, text, tone }, ...l].slice(0, 120));
  }, []);

  const newGame = useCallback(() => {
    setLog([]);
    setGame((g) => g + 1);
    setEndClosed(false);
    client.newGame(`proto-${Date.now().toString(36)}`, START_YEAR, STARTING_CASH_CENTS);
    client.setSpeed(0);
  }, [client]);

  useEffect(() => {
    const offFrame = client.onFrame((f) => {
      latest.current = f;
      dirty.current = true;
      for (const id of researched.current) {
        const tags = researchPayoff({ field: f.field, lab: f.lab, cash: f.cash }, content, id, {
          plan: planSettings(f, draftRef.current),
          nowMonth: f.date.year * 12 + f.date.month - 1,
          pointsPerMonth: 0,
        });
        const name = content.techniques.find((t) => t.id === id)?.name ?? id;
        addLog(researchDoneNote(tags, name, content), "good");
      }
      researched.current = [];
      if (checkPostTraining.current) {
        checkPostTraining.current = false;
        const note = postTrainingNote(f, content);
        if (note) addLog(note, "good");
      }
    });
    const timer = setInterval(() => {
      if (dirty.current) {
        dirty.current = false;
        setFrame(latest.current);
      }
    }, REDRAW_MS);
    const offEvents = client.onEvents((events) => {
      for (const e of events) {
        if (e.type === "researchCompleted") researched.current.push(e.technique);
        const d = e.type === "researchCompleted" ? null : describeEvent(e, content);
        if (d) addLog(d.text, d.tone);
        if (e.type === "techniquePublic" || e.type === "researchCompleted") {
          if (content.techniques.find((t) => t.id === e.technique)?.field === "post_training") checkPostTraining.current = true;
        }
      }
    });
    const offError = client.onError((m) => addLog(`Error: ${m}`, "bad"));
    newGame();
    return () => {
      offFrame();
      offEvents();
      offError();
      clearInterval(timer);
    };
  }, [client, addLog, newGame]);

  const send = useCallback((command: Command) => client.command(command), [client]);
  const setSpeed = useCallback((s: Speed) => client.setSpeed(s), [client]);

  const save = useCallback(async () => {
    const bytes = await client.save();
    addLog(`Saved to ${await writeQuickSave(bytes)}.`, "good");
  }, [client, addLog]);

  const load = useCallback(async () => {
    const bytes = await readQuickSave();
    if (!bytes) return addLog("No quick save yet.", "bad");
    client.load(bytes);
    addLog("Quick save loaded.", "good");
  }, [client, addLog]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement) return;
      const current = latest.current?.speed ?? 0;
      if (e.code === "Space") {
        e.preventDefault();
        setSpeed(current === 0 ? 1 : 0);
      } else if (e.key === "1") setSpeed(1);
      else if (e.key === "2") setSpeed(2);
      else if (e.key === "3") setSpeed(4);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSpeed]);

  const over = frame?.end.over ?? false;
  useEffect(() => {
    if (!over) setEndClosed(false);
  }, [over]);

  if (!frame) return <div className="proto loading">Starting the lab…</div>;

  const d = frame.date;
  const net = monthlyNet(frame.lab.finance.lastMonth);

  return (
    <div className="proto">
      <header className="topbar" role="toolbar" aria-label="Game controls">
        <div className="brand">
          <img src="./favicon.svg" alt="" width="20" height="20" />
          <span>Scaling Law</span>
          <span className="tag">prototype</span>
        </div>
        <div className="date">
          {d.day} {MONTHS[d.month - 1]} {d.year}
          <span className="muted small"> · {frame.era}</span>
        </div>
        <div className="speeds" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              className={frame.speed === s ? "on" : ""}
              aria-pressed={frame.speed === s}
              title={s === 0 ? "Pause (Space)" : `${s}× speed (${s === 4 ? 3 : s})`}
              onClick={() => setSpeed(s)}
            >
              {s === 0 ? "❚❚" : `${s}×`}
            </button>
          ))}
        </div>
        <div className={`cash ${frame.cash < 0 ? "bad" : ""}`} title="Cash on hand">
          {money(frame.cash)}
          <span className={`small ${net < 0 ? "bad" : "good"}`}> {money(net)}/mo</span>
        </div>
        <div className="spacer" />
        <button onClick={() => void save()}>Save</button>
        <button onClick={() => void load()}>Load</button>
        <button onClick={newGame}>New game</button>
      </header>

      {frame.lab.finance.bankrupt && (
        <div className="banner bad" role="alert">
          Your lab ran out of money. Take an investor offer in Goals if you have one, or start a new game.
        </div>
      )}
      {over ? (
        <div className="banner">
          The game is over.{" "}
          <button className="link" onClick={() => setEndClosed(false)}>
            Show the summary
          </button>
        </div>
      ) : (
        frame.speed === 0 && <div className="banner">Paused. Press Space or pick a speed to run time.</div>
      )}
      {over && !endClosed && (
        <EndScreen
          frame={frame}
          send={send}
          notes={() => playtestNotes(frame, sessionTime())}
          onClose={() => setEndClosed(true)}
          onNewGame={newGame}
        />
      )}

      <main className="grid">
        <div className="col">
          <PanelGuard name="People">
            <StaffPanel frame={frame} send={send} />
          </PanelGuard>
          <PanelGuard name="Research">
            <ResearchPanel frame={frame} send={send} draft={draft} />
          </PanelGuard>
          <PanelGuard name="Compute">
            <ComputePanel frame={frame} send={send} />
          </PanelGuard>
        </div>
        <div className="col wide">
          <PanelGuard name="Training">
            <RunPanel frame={frame} send={send} slot="pretrain" />
          </PanelGuard>
          <PanelGuard name="Post-training">
            <RunPanel frame={frame} send={send} slot="post" />
          </PanelGuard>
          {/* Kept mounted while a run trains so the last plan is still there afterwards. */}
          <div hidden={frame.lab.run !== null}>
            <PanelGuard name="Plan a base model">
              <PlannerPanel frame={frame} send={send} draft={draft} setDraft={setDraft} />
            </PanelGuard>
          </div>
          <PanelGuard name="Models">
            <ModelsPanel frame={frame} send={send} />
          </PanelGuard>
        </div>
        <div className="col">
          <PanelGuard name="Goals">
            <GoalsPanel frame={frame} send={send} />
          </PanelGuard>
          <PanelGuard name="API">
            <ApiPanel frame={frame} send={send} />
          </PanelGuard>
          <PanelGuard name="Rival">
            <MarketPanel frame={frame} send={send} />
          </PanelGuard>
          <PanelGuard name="Money">
            <FinancePanel frame={frame} send={send} />
          </PanelGuard>
          <Panel title="What happened" className="log">
            <ol aria-live="polite">
              {log.map((l) => (
                <li key={l.id} className={l.tone}>
                  <span className="muted small">{l.date}</span> {l.text}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </main>
    </div>
  );
}
