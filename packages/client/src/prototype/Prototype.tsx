import { useEffect, useState } from "react";
import { t } from "../strings/index.js";
import { EndScreen, GoalsPanel, playtestNotes, useSessionTimer } from "../ui/goals.js";
import { PanelGuard } from "../ui/PanelGuard.js";
import {
  ApiPanel,
  ComputePanel,
  FinancePanel,
  MarketPanel,
  ModelsPanel,
  Panel,
  PlannerPanel,
  ResearchPanel,
  RunPanel,
  StaffPanel,
} from "../ui/panels.js";
import { TopBar } from "../ui/TopBar.js";
import { useGame } from "../ui/useGame.js";

/**
 * The prototype debug page: every panel in three plain columns, no map. The
 * game page (src/App.tsx) is the real interface; this stays while it is
 * useful for debugging (M2 plan, open questions).
 */
export function Prototype() {
  const { frame, log, game, draft, setDraft, send, setSpeed, save, load, newGame } = useGame("proto");
  /** The player closed the end screen to look around. */
  const [endClosed, setEndClosed] = useState(false);
  const sessionTime = useSessionTimer(frame, game);

  const over = frame?.end.over ?? false;
  useEffect(() => {
    if (!over) setEndClosed(false);
  }, [over]);

  if (!frame) return <div className="proto loading">{t("game.loading")}</div>;

  return (
    <div className="proto">
      <TopBar frame={frame} setSpeed={setSpeed} save={() => void save()} load={() => void load()} newGame={newGame} tag={t("proto.tag")} />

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
        frame.speed === 0 && <div className="banner">{t("game.paused")}</div>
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
          <PanelGuard name={t("people.title")}>
            <StaffPanel frame={frame} send={send} />
          </PanelGuard>
          <PanelGuard name={t("research.title")}>
            <ResearchPanel frame={frame} send={send} draft={draft} />
          </PanelGuard>
          <PanelGuard name={t("compute.title")}>
            <ComputePanel frame={frame} send={send} />
          </PanelGuard>
        </div>
        <div className="col wide">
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
          <PanelGuard name={t("models.title")}>
            <ModelsPanel frame={frame} send={send} />
          </PanelGuard>
        </div>
        <div className="col">
          <PanelGuard name={t("goals.title")}>
            <GoalsPanel frame={frame} send={send} />
          </PanelGuard>
          <PanelGuard name={t("api.title")}>
            <ApiPanel frame={frame} send={send} />
          </PanelGuard>
          <PanelGuard name={t("rival.title")}>
            <MarketPanel frame={frame} send={send} />
          </PanelGuard>
          <PanelGuard name={t("money.title")}>
            <FinancePanel frame={frame} send={send} />
          </PanelGuard>
          <Panel title={t("log.title")} className="log">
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
