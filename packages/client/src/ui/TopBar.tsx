import type { ReactNode } from "react";
import { monthlyNet, SPEEDS, type Speed } from "@scaling-law/sim";
import type { Frame } from "../sim/protocol.js";
import { t } from "../strings/index.js";
import { money, shortMonth } from "./format.js";

function SpeedIcon({ speed }: { speed: Speed }) {
  if (speed === 0) {
    return (
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
        <rect x="3" y="2.5" width="3.5" height="11" rx="1" fill="currentColor" />
        <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" fill="currentColor" />
      </svg>
    );
  }
  return <>{t("bar.speed", { speed })}</>;
}

/** Date, speed, cash and the file buttons. `tag` marks the debug page. */
export function TopBar({
  frame,
  setSpeed,
  save,
  load,
  newGame,
  tag,
  children,
}: {
  frame: Frame;
  setSpeed: (s: Speed) => void;
  save: () => void;
  load: () => void;
  newGame: () => void;
  tag?: string;
  children?: ReactNode;
}) {
  const d = frame.date;
  const net = monthlyNet(frame.lab.finance.lastMonth);
  return (
    <header className="topbar" role="toolbar" aria-label={t("bar.label")}>
      <div className="brand">
        <img src="./favicon.svg" alt="" width="20" height="20" />
        <span>{t("game.title")}</span>
        {tag && <span className="tag">{tag}</span>}
      </div>
      <div className="date">
        {t("format.date", { day: d.day, month: shortMonth(d.month), year: d.year })}
        <span className="muted small">{t("bar.era", { era: frame.era })}</span>
      </div>
      <div className="speeds" role="group" aria-label={t("bar.speeds")}>
        {SPEEDS.map((s) => (
          <button
            key={s}
            className={frame.speed === s ? "on" : ""}
            aria-pressed={frame.speed === s}
            aria-label={s === 0 ? t("bar.pause") : t("bar.speed", { speed: s })}
            title={s === 0 ? t("bar.pauseHint") : t("bar.speedHint", { speed: s, key: s === 4 ? 3 : s })}
            onClick={() => setSpeed(s)}
          >
            <SpeedIcon speed={s} />
          </button>
        ))}
      </div>
      <div className={`cash ${frame.cash < 0 ? "bad" : ""}`} title={t("bar.cash")}>
        {money(frame.cash)}
        <span className={`small ${net < 0 ? "bad" : "good"}`}>{t("bar.net", { net: money(net) })}</span>
      </div>
      {children}
      <div className="spacer" />
      <button onClick={save} title={t("bar.saveHint")}>
        {t("bar.save")}
      </button>
      <button onClick={load} title={t("bar.loadHint")}>
        {t("bar.load")}
      </button>
      <button onClick={newGame}>{t("game.newGame")}</button>
    </header>
  );
}
