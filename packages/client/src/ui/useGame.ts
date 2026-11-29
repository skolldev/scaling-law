import { useCallback, useEffect, useRef, useState } from "react";
import { researchPayoff, type Command, type Speed } from "@scaling-law/sim";
import { readQuickSave, writeQuickSave } from "../saves.js";
import type { Frame } from "../sim/protocol.js";
import { SimClient } from "../sim/SimClient.js";
import { t } from "../strings/index.js";
import { content } from "./content.js";
import { describeEvent, postTrainingNote, researchDoneNote, type Tone } from "./describe.js";
import { monthName } from "./format.js";
import { DEFAULT_DRAFT, planSettings, type PlannerDraft } from "./panels.js";

/**
 * One game session over the sim worker, shared by the game page and the
 * prototype debug page: throttled frames, the event log, the planner draft,
 * new game, save and load, and the speed keys.
 */
export const START_YEAR = 2017;
export const STARTING_CASH_CENTS = 5_000_000 * 100;
/** The interface redraws at most this often; the sim runs at full speed in the worker. */
const REDRAW_MS = 120;
const LOG_LENGTH = 120;

export interface LogItem {
  id: number;
  date: string;
  text: string;
  tone: Tone;
}

let logId = 0;

export function useGame(seedPrefix: string) {
  const [client] = useState(() => new SimClient());
  const [frame, setFrame] = useState<Frame | null>(null);
  const [log, setLog] = useState<LogItem[]>([]);
  /** Bumped on every new game; resets the session timer. */
  const [game, setGame] = useState(0);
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
    const date = f ? monthName(f.date.year * 12 + f.date.month - 1) : "";
    setLog((l) => [{ id: ++logId, date, text, tone }, ...l].slice(0, LOG_LENGTH));
  }, []);

  const newGame = useCallback(() => {
    setLog([]);
    setGame((g) => g + 1);
    client.newGame(`${seedPrefix}-${Date.now().toString(36)}`, START_YEAR, STARTING_CASH_CENTS);
    client.setSpeed(0);
  }, [client, seedPrefix]);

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
        const name = content.techniques.find((x) => x.id === id)?.name ?? id;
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
          if (content.techniques.find((x) => x.id === e.technique)?.field === "post_training") checkPostTraining.current = true;
        }
      }
    });
    const offError = client.onError((m) => addLog(t("log.error", { message: m }), "bad"));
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
    const where = await writeQuickSave(bytes);
    addLog(where === null ? t("log.savedBrowser") : t("log.saved", { where }), "good");
  }, [client, addLog]);

  const load = useCallback(async () => {
    const bytes = await readQuickSave();
    if (!bytes) return addLog(t("log.noSave"), "bad");
    client.load(bytes);
    addLog(t("log.loaded"), "good");
  }, [client, addLog]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) return;
      const current = latest.current?.speed ?? 0;
      if (e.code === "Space") {
        e.preventDefault();
        setSpeed(current === 0 ? 1 : 0);
      } else if (e.key === "1") setSpeed(1);
      else if (e.key === "2") setSpeed(2);
      else if (e.key === "3") setSpeed(4);
      else if (e.key === "F5") {
        e.preventDefault();
        void save();
      } else if (e.key === "F9") {
        e.preventDefault();
        void load();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSpeed, save, load]);

  return { client, frame, log, game, draft, setDraft, send, setSpeed, save, load, newGame };
}
