/**
 * The building map. In M0 this is one fixed test layout (an office room and a
 * datacenter room with one rack row) used by the art style test. Construct
 * and Furnish modes replace it with player-built maps in M2.
 *
 * Units are tiles. Furniture x/y is the top-left corner. Staff walk between
 * "spots" along aisles: down or up to the spot's aisle, along it, then to the
 * spot. That keeps paths off desks without a pathfinder, which comes in M2.
 */
export type Dir = "up" | "down" | "left" | "right";

export interface Room {
  id: number;
  kind: "office" | "datacenter";
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Door {
  x: number;
  y: number;
  length: number;
  axis: "h" | "v";
}

export type FurnitureKind =
  | "desk"
  | "coffee"
  | "whiteboard"
  | "sofa"
  | "rug"
  | "plant"
  | "bookshelf"
  | "rack"
  | "cooler"
  | "power_panel";

export interface Furniture {
  id: number;
  kind: FurnitureKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Which side faces the user (where the chair or front panel is). */
  face: Dir;
}

export interface Spot {
  id: number;
  kind: "seat" | "break";
  furnitureId: number;
  x: number;
  y: number;
  /** The aisle (a y coordinate) this spot is reached from. */
  aisle: number;
  /** Direction a person faces while at this spot. */
  face: Dir;
}

export interface Zone {
  kind: "cold_aisle" | "hot_aisle";
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OfficeMap {
  width: number;
  height: number;
  rooms: Room[];
  doors: Door[];
  zones: Zone[];
  furniture: Furniture[];
  spots: Spot[];
  /** x of the free column used to move between aisles. */
  transferX: number;
  /** Where new hires walk in. */
  entrance: { x: number; y: number };
}

export const AISLE_TOP = 2.65;
export const AISLE_BOTTOM = 7.3;

export function createTestMap(): OfficeMap {
  const furniture: Furniture[] = [];
  const spots: Spot[] = [];
  const add = (kind: FurnitureKind, x: number, y: number, w: number, h: number, face: Dir): number => {
    const id = furniture.length;
    furniture.push({ id, kind, x, y, w, h, face });
    return id;
  };
  const spot = (kind: Spot["kind"], furnitureId: number, x: number, y: number, aisle: number, face: Dir) => {
    spots.push({ id: spots.length, kind, furnitureId, x, y, aisle, face });
  };

  // Decor first so it draws under everything else.
  add("rug", 0.7, 7.85, 3.6, 1.95, "up");

  const deskXs = [1, 3.5, 6, 8.5];
  // Row A against the top wall, chairs facing up toward the desks.
  for (const x of deskXs) {
    const id = add("desk", x, 0.35, 2, 0.9, "down");
    spot("seat", id, x + 1, 1.75, AISLE_TOP, "up");
  }
  // Back-to-back pod in the middle of the room.
  for (const x of deskXs) {
    const id = add("desk", x, 4.0, 2, 0.9, "up");
    spot("seat", id, x + 1, 3.55, AISLE_TOP, "down");
  }
  for (const x of deskXs) {
    const id = add("desk", x, 4.9, 2, 0.9, "down");
    spot("seat", id, x + 1, 6.25, AISLE_BOTTOM, "up");
  }

  const coffee = add("coffee", 11.1, 0.35, 1.6, 0.8, "down");
  spot("break", coffee, 11.9, 1.6, AISLE_TOP, "up");
  const board = add("whiteboard", 12.62, 3.4, 0.25, 2.2, "left");
  spot("break", board, 11.85, 4.5, AISLE_TOP, "right");
  const sofa = add("sofa", 1.0, 8.65, 2.6, 0.9, "up");
  spot("break", sofa, 2.3, 8.95, AISLE_BOTTOM, "up");
  const shelf = add("bookshelf", 4.4, 9.5, 2.6, 0.4, "up");
  spot("break", shelf, 5.7, 8.85, AISLE_BOTTOM, "down");

  add("plant", 0.15, 2.3, 0.65, 0.65, "down");
  add("plant", 12.2, 9.15, 0.65, 0.65, "down");
  add("plant", 12.2, 6.6, 0.65, 0.65, "down");

  // Datacenter: one row of eight racks between a hot and a cold aisle.
  for (let i = 0; i < 8; i++) add("rack", 14.1 + i * 0.85, 3.0, 0.8, 1.2, "down");
  add("cooler", 21.0, 0.9, 0.8, 1.8, "left");
  add("cooler", 21.0, 6.6, 0.8, 1.8, "left");
  add("power_panel", 14.0, 9.35, 2.0, 0.5, "up");

  return {
    width: 22,
    height: 10,
    rooms: [
      { id: 0, kind: "office", x: 0, y: 0, w: 13, h: 10 },
      { id: 1, kind: "datacenter", x: 13, y: 0, w: 9, h: 10 },
    ],
    doors: [
      { x: 13, y: 6.6, length: 1.2, axis: "v" },
      { x: 8.6, y: 10, length: 1.6, axis: "h" },
    ],
    zones: [
      { kind: "hot_aisle", x: 13.8, y: 1.6, w: 7.2, h: 1.4 },
      { kind: "cold_aisle", x: 13.8, y: 4.2, w: 7.2, h: 1.5 },
    ],
    furniture,
    spots,
    transferX: 11.85,
    entrance: { x: 9.4, y: 9.7 },
  };
}

export interface Point {
  x: number;
  y: number;
}

/** Waypoints from a position on a known aisle to a spot. */
export function routeTo(map: OfficeMap, from: Point, fromAisle: number, to: Spot): Point[] {
  const path: Point[] = [{ x: from.x, y: fromAisle }];
  if (fromAisle !== to.aisle) {
    path.push({ x: map.transferX, y: fromAisle }, { x: map.transferX, y: to.aisle });
  }
  path.push({ x: to.x, y: to.aisle }, { x: to.x, y: to.y });
  // Drop points that do not move.
  const out: Point[] = [];
  let last = from;
  for (const p of path) {
    if (p.x !== last.x || p.y !== last.y) out.push(p);
    last = p;
  }
  return out;
}
