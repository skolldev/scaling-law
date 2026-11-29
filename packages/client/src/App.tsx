import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { MapView } from "./map/MapView.js";
import type { Insets } from "./map/scene.js";
import { t, type StringKey } from "./strings/index.js";
import { content } from "./ui/content.js";
import { EndScreen, GoalsPanel, playtestNotes, useSessionTimer } from "./ui/goals.js";
import { PanelGuard } from "./ui/PanelGuard.js";
import {
  ApiPanel,
  ComputePanel,
  FinancePanel,
  MarketPanel,
  ModelsPanel,
  PlannerPanel,
  ResearchPanel,
  RunPanel,
  StaffPanel,
} from "./ui/panels.js";
import { TopBar } from "./ui/TopBar.js";
import { useGame, type LogItem } from "./ui/useGame.js";

/**
 * The game page (M2 step 1): the map fills the window and the panels dock
 * around it. The left dock runs the lab (goals, people, research, compute),
 * the right dock holds training, models and the market in tabs, and the log
 * sits under the map.
 */
const CHIP_ORDER = content.chips.map((c) => c.id);
const TABS = ["training", "models", "market"] as const;
type Tab = (typeof TABS)[number];
const TAB_KEY: Record<Tab, StringKey> = { training: "dock.tab.training", models: "dock.tab.models", market: "dock.tab.market" };
const FEED_LENGTH = 4;

/** Space the docks and bars cover, measured from the elements themselves. */
function useInsets(refs: { top: RefObject<HTMLElement | null>; left: RefObject<HTMLElement | null>; right: RefObject<HTMLElement | null>; bottom: RefObject<HTMLElement | null> }, ready: boolean): Insets {
  const [insets, setInsets] = useState<Insets>({ top: 0, right: 0, bottom: 0, left: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const next: Insets = {
        top: refs.top.current?.getBoundingClientRect().bottom ?? 0,
        left: refs.left.current?.getBoundingClientRect().right ?? 0,
        right: refs.right.current ? w - refs.right.current.getBoundingClientRect().left : 0,
        bottom: refs.bottom.current ? h - refs.bottom.current.getBoundingClientRect().top : 0,
      };
      setInsets((old) =>
        old.top === next.top && old.left === next.left && old.right === next.right && old.bottom === next.bottom ? old : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const r of [refs.top, refs.left, refs.right, refs.bottom]) if (r.current) observer.observe(r.current);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
    // The refs fill in once the first frame arrives; the observer follows them after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs are stable
  }, [ready]);
  return insets;
}

function Dock({
  side,
  label,
  open,
  setOpen,
  dockRef,
  children,
  header,
}: {
  side: "left" | "right";
  label: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  dockRef: RefObject<HTMLElement | null>;
  children: ReactNode;
  header?: ReactNode;
}) {
  const arrow = (side === "left") === open ? "‹" : "›";
  const toggle = (
    <button className="dock-toggle" aria-expanded={open} aria-label={open ? t("dock.hide", { name: label }) : t("dock.show", { name: label })} onClick={() => setOpen(!open)}>
      {arrow}
    </button>
  );
  return (
    <aside ref={dockRef} className={`dock ${side} ${open ? "open" : "closed"}`} aria-label={label}>
      <div className="dock-head">
        {side === "right" && toggle}
        {open && header}
        {side === "left" && toggle}
      </div>
      <div className="dock-body" hidden={!open}>
        {children}
      </div>
    </aside>
  );
}

function Feed({ log, feedRef, left, right }: { log: LogItem[]; feedRef: RefObject<HTMLElement | null>; left: number; right: number }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? log : log.slice(0, FEED_LENGTH);
  return (
    <section ref={feedRef} className={`feed ${expanded ? "expanded" : ""}`} style={{ left, right }} aria-label={t("log.title")}>
      <div className="feed-head">
        <h2>{t("log.title")}</h2>
        {log.length > FEED_LENGTH && (
          <button className="link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? t("log.showLess") : t("log.showAll", { count: log.length })}
          </button>
        )}
      </div>
      {log.length === 0 ? (
        <p className="muted small">{t("log.empty")}</p>
      ) : (
        <ol aria-live="polite">
          {shown.map((l) => (
            <li key={l.id} className={l.tone}>
              <span className="muted small">{l.date}</span> {l.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function App() {
  const { client, frame, log, game, draft, setDraft, send, setSpeed, save, load, newGame } = useGame("lab");
  const [endClosed, setEndClosed] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [tab, setTab] = useState<Tab>("training");
  /** Models seen on the Models tab; more than this shows a badge. */
  const [modelsSeen, setModelsSeen] = useState(0);
  const sessionTime = useSessionTimer(frame, game);
  const topRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLElement>(null);
  const rightRef = useRef<HTMLElement>(null);
  const feedRef = useRef<HTMLElement>(null);
  const insets = useInsets({ top: topRef, left: leftRef, right: rightRef, bottom: feedRef }, frame !== null);

  const over = frame?.end.over ?? false;
  useEffect(() => {
    if (!over) setEndClosed(false);
  }, [over]);
  useEffect(() => setModelsSeen(0), [game]);

  const modelCount = frame?.lab.models.length ?? 0;
  useEffect(() => {
    if (tab === "models") setModelsSeen(modelCount);
  }, [tab, modelCount]);

  const training = frame !== null && (frame.lab.run !== null || frame.lab.postRun !== null);

  return (
    <div className="game" style={{ "--dock-top": `${insets.top + 8}px` } as CSSProperties}>
      <MapView client={client} chipOrder={CHIP_ORDER} insets={insets} />

      {!frame ? (
        <div className="game-loading">{t("game.loading")}</div>
      ) : (
        <>
          <div className="top" ref={topRef}>
            <TopBar frame={frame} setSpeed={setSpeed} save={() => void save()} load={() => void load()} newGame={newGame} />
          </div>
          <div className="banners" style={{ top: insets.top + 8, left: insets.left + 12, right: insets.right + 12 }}>
            {frame.lab.finance.bankrupt && (
              <div className="banner bad" role="alert">
                {t("game.bankrupt")}
              </div>
            )}
            {over ? (
              <div className="banner">
                {t("game.over")}{" "}
                <button className="link" onClick={() => setEndClosed(false)}>
                  {t("game.showSummary")}
                </button>
              </div>
            ) : (
              frame.speed === 0 && <div className="banner quiet">{t("game.paused")}</div>
            )}
          </div>

          <Dock side="left" label={t("dock.lab")} open={leftOpen} setOpen={setLeftOpen} dockRef={leftRef} header={<h2 className="dock-title">{t("dock.lab")}</h2>}>
            <PanelGuard name={t("goals.title")}>
              <GoalsPanel frame={frame} send={send} />
            </PanelGuard>
            <PanelGuard name={t("people.title")}>
              <StaffPanel frame={frame} send={send} />
            </PanelGuard>
            <PanelGuard name={t("research.title")}>
              <ResearchPanel frame={frame} send={send} draft={draft} />
            </PanelGuard>
            <PanelGuard name={t("compute.title")}>
              <ComputePanel frame={frame} send={send} />
            </PanelGuard>
          </Dock>

          <Dock
            side="right"
            label={t("dock.work")}
            open={rightOpen}
            setOpen={setRightOpen}
            dockRef={rightRef}
            header={
              <div className="tabs" role="tablist" aria-label={t("dock.work")}>
                {TABS.map((id) => {
                  const badge = id === "models" && tab !== "models" && modelCount > modelsSeen;
                  const busy = id === "training" && training;
                  return (
                    <button
                      key={id}
                      role="tab"
                      id={`tab-${id}`}
                      aria-controls={`tabpanel-${id}`}
                      aria-selected={tab === id}
                      className={tab === id ? "on" : ""}
                      onClick={() => setTab(id)}
                    >
                      {t(TAB_KEY[id])}
                      {badge && <span className="badge" aria-label={t("dock.newModel")} />}
                      {busy && <span className="pulse" aria-label={t("dock.training")} />}
                    </button>
                  );
                })}
              </div>
            }
          >
            <div role="tabpanel" id="tabpanel-training" aria-labelledby="tab-training" hidden={tab !== "training"}>
              <PanelGuard name={t("run.guard.pretrain")}>
                <RunPanel frame={frame} send={send} slot="pretrain" />
              </PanelGuard>
              <PanelGuard name={t("run.guard.post")}>
                <RunPanel frame={frame} send={send} slot="post" />
              </PanelGuard>
              {/* Kept mounted while a run trains so the last plan is still there afterwards. */}
              <div hidden={frame.lab.run !== null}>
                <PanelGuard name={t("planner.title")}>
                  <PlannerPanel frame={frame} send={send} draft={draft} setDraft={setDraft} />
                </PanelGuard>
              </div>
            </div>
            <div role="tabpanel" id="tabpanel-models" aria-labelledby="tab-models" hidden={tab !== "models"}>
              <PanelGuard name={t("models.title")}>
                {modelCount === 0 ? <p className="dock-empty muted">{t("dock.noModels")}</p> : <ModelsPanel frame={frame} send={send} />}
              </PanelGuard>
            </div>
            <div role="tabpanel" id="tabpanel-market" aria-labelledby="tab-market" hidden={tab !== "market"}>
              <PanelGuard name={t("api.title")}>
                <ApiPanel frame={frame} send={send} />
              </PanelGuard>
              <PanelGuard name={t("rival.title")}>
                <MarketPanel frame={frame} send={send} />
              </PanelGuard>
              <PanelGuard name={t("money.title")}>
                <FinancePanel frame={frame} send={send} />
              </PanelGuard>
            </div>
          </Dock>

          <Feed log={log} feedRef={feedRef} left={insets.left + 12} right={insets.right + 12} />

          {over && !endClosed && (
            <EndScreen
              frame={frame}
              send={send}
              notes={() => playtestNotes(frame, sessionTime())}
              onClose={() => setEndClosed(true)}
              onNewGame={newGame}
            />
          )}
        </>
      )}
    </div>
  );
}
