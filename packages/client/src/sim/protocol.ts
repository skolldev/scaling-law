import type {
  CalendarDate,
  Command,
  Dir,
  Look,
  OfficeMap,
  Role,
  SimEvent,
  Speed,
  Activity,
} from "@scaling-law/sim";

/**
 * Messages between the UI thread and the sim worker. The view never touches
 * sim state: it gets read-only frames and sends commands back.
 */
export type ToWorker =
  | { type: "newGame"; seed: string; startYear: number }
  | { type: "load"; bytes: Uint8Array }
  | { type: "save"; requestId: number }
  | { type: "speed"; speed: Speed }
  | { type: "command"; command: Command };

export interface StaffView {
  id: number;
  name: string;
  role: Role;
  traits: string[];
  look: Look;
  x: number;
  y: number;
  face: Dir;
  activity: Activity;
}

export interface Frame {
  tick: number;
  speed: Speed;
  date: CalendarDate;
  era: string;
  cash: number;
  staff: StaffView[];
}

export type FromWorker =
  | { type: "started"; map: OfficeMap; traitNames: Record<string, string> }
  | { type: "frame"; frame: Frame }
  | { type: "events"; events: SimEvent[] }
  | { type: "saved"; requestId: number; bytes: Uint8Array }
  | { type: "error"; message: string };
