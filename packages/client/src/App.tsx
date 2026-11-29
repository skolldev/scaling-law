import { useCallback, useEffect, useState } from "react";
import { ROLE_INFO, ROLES, SPEEDS, type Role, type SimEvent, type Speed } from "@scaling-law/sim";
import { MapView } from "./map/MapView.js";
import { hex, ROLE_COLOR } from "./map/palette.js";
import type { Frame } from "./sim/protocol.js";
import { SimClient } from "./sim/SimClient.js";
import { isDesktop, readQuickSave, writeQuickSave } from "./saves.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

interface FeedItem {
  id: number;
  text: string;
  tone: "info" | "good" | "bad";
}

let feedId = 0;

function describe(e: SimEvent): FeedItem | null {
  const item = (text: string, tone: FeedItem["tone"] = "info") => ({ id: ++feedId, text, tone });
  switch (e.type) {
    case "staffHired":
      return item(`${e.name} joined as ${ROLE_INFO[e.role].name}.`, "good");
    case "staffFired":
      return item(`${e.name} left the lab.`, "bad");
    case "yearStarted":
      return item(`Happy new year: ${e.year}.`);
    case "cashGranted":
      return item(`${money.format(e.cents / 100)} arrived.`, "good");
    case "commandRejected":
      return item(`Could not do that: ${e.reason}.`, "bad");
    default:
      return null;
  }
}

function SpeedIcon({ speed }: { speed: Speed }) {
  if (speed === 0) {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <rect x="3" y="2.5" width="3.5" height="11" rx="1" fill="currentColor" />
        <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" fill="currentColor" />
      </svg>
    );
  }
  return <span>{speed}×</span>;
}

export function App() {
  const [client] = useState(() => new SimClient());
  const [frame, setFrame] = useState<Frame | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [role, setRole] = useState<Role>("researcher");
  const [panelOpen, setPanelOpen] = useState(true);

  const notify = useCallback((text: string, tone: FeedItem["tone"] = "info") => {
    setFeed((f) => [...f.slice(-5), { id: ++feedId, text, tone }]);
  }, []);

  useEffect(() => {
    const offFrame = client.onFrame(setFrame);
    const offEvents = client.onEvents((events) => {
      const items = events.map(describe).filter((x): x is FeedItem => x !== null);
      if (items.length) setFeed((f) => [...f, ...items].slice(-6));
    });
    const offError = client.onError((m) => notify(`Error: ${m}`, "bad"));
    client.newGame(`lab-${Date.now().toString(36)}`, 2011);
    return () => {
      offFrame();
      offEvents();
      offError();
    };
  }, [client, notify]);

  // Older feed items fade out after a while.
  useEffect(() => {
    if (feed.length === 0) return;
    const t = setTimeout(() => setFeed((f) => f.slice(1)), 7000);
    return () => clearTimeout(t);
  }, [feed]);

  const setSpeed = useCallback((s: Speed) => client.setSpeed(s), [client]);

  const save = useCallback(async () => {
    const bytes = await client.save();
    const where = await writeQuickSave(bytes);
    notify(`Saved (${(bytes.length / 1024).toFixed(1)} KB) to ${where}.`, "good");
  }, [client, notify]);

  const load = useCallback(async () => {
    const bytes = await readQuickSave();
    if (!bytes) return notify("No quick save yet.", "bad");
    client.load(bytes);
    notify("Quick save loaded.", "good");
  }, [client, notify]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      const current = client.latest?.speed ?? 1;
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
  }, [client, setSpeed, save, load]);

  const d = frame?.date;
  const time = d ? `${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}` : "--:--";

  return (
    <div className="app">
      <MapView client={client} />

      <header className="bar" role="toolbar" aria-label="Game controls">
        <div className="brand">
          <img src="./favicon.svg" alt="" width="22" height="22" />
          <span>Scaling Law</span>
        </div>

        <div className="clock" aria-live="off">
          <span className="date">{d ? `${d.day} ${MONTHS[d.month - 1]} ${d.year}` : "…"}</span>
          <span className="time">{time}</span>
          {frame && <span className="era">{frame.era}</span>}
        </div>

        <div className="speeds" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              className={frame?.speed === s ? "on" : ""}
              aria-pressed={frame?.speed === s}
              title={s === 0 ? "Pause (Space)" : `${s}× speed (${s === 4 ? 3 : s})`}
              onClick={() => setSpeed(s)}
            >
              <SpeedIcon speed={s} />
            </button>
          ))}
        </div>

        <div className={`cash ${frame && frame.cash < 0 ? "neg" : ""}`} title="Cash on hand">
          {frame ? money.format(frame.cash / 100) : "…"}
        </div>

        <div className="spacer" />

        <div className="hire">
          <select value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Role to hire">
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_INFO[r].name}
              </option>
            ))}
          </select>
          <button onClick={() => client.command({ type: "hire", role })}>Hire</button>
        </div>

        <div className="files">
          <button onClick={() => void save()} title={`Quick save (F5)${isDesktop() ? "" : " to browser storage"}`}>
            Save
          </button>
          <button onClick={() => void load()} title="Quick load (F9)">
            Load
          </button>
        </div>
      </header>

      <aside className={`panel ${panelOpen ? "" : "closed"}`} aria-label="Staff">
        <button className="panel-head" onClick={() => setPanelOpen((o) => !o)} aria-expanded={panelOpen}>
          <span>Staff</span>
          <span className="count">{frame?.staff.length ?? 0}</span>
          <span className="chev" aria-hidden="true">{panelOpen ? "▾" : "▸"}</span>
        </button>
        {panelOpen && (
          <ul>
            {frame?.staff.map((s) => (
              <li key={s.id}>
                <span className="dot" style={{ background: hex(ROLE_COLOR[s.role]) }} />
                <div className="who">
                  <div className="name">{s.name}</div>
                  <div className="meta">
                    {ROLE_INFO[s.role].name} · {s.traits.map((t) => client.traitNames[t] ?? t).join(", ")}
                  </div>
                </div>
                <span className={`activity ${s.activity}`}>{s.activity}</span>
                <button
                  className="fire"
                  title={`Let ${s.name} go`}
                  aria-label={`Let ${s.name} go`}
                  onClick={() => client.command({ type: "fire", staffId: s.id })}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <ol className="feed" aria-live="polite">
        {feed.map((f) => (
          <li key={f.id} className={f.tone}>
            {f.text}
          </li>
        ))}
      </ol>

      {frame?.speed === 0 && <div className="paused">Paused · Space to resume</div>}
    </div>
  );
}
