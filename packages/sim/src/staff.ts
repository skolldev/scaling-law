import type { Content } from "./content/schema.js";
import { sqrt } from "./dmath.js";
import { AISLE_BOTTOM, routeTo, type Dir, type OfficeMap, type Point, type Spot } from "./map.js";
import type { Prng } from "./prng.js";
import { ROLE_INFO, type Role } from "./roles.js";

/**
 * Staff members. M0 has just enough for the art style test: generated names,
 * looks and traits, a desk, and walking between the desk and break spots.
 */

/** How many variants of each character part exist. The client draws them by index. */
export const LOOK_VARIANTS = {
  body: 3,
  skin: 6,
  hair: 7,
  hairColor: 6,
  accessory: 4,
} as const;

export interface Look {
  body: number;
  skin: number;
  hair: number;
  hairColor: number;
  accessory: number;
}

export type Activity = "working" | "walking" | "break" | "idle";

export interface Staff {
  id: number;
  name: string;
  role: Role;
  traits: string[];
  look: Look;
  annualSalary: number;
  x: number;
  y: number;
  face: Dir;
  /** Desk spot id, or -1 if no desk was free. */
  seat: number;
  activity: Activity;
  /** Ticks left in the current activity (working, break, idle). */
  timer: number;
  /** Remaining waypoints while walking. */
  path: Point[];
  /** Spot the walk ends at. */
  destination: number;
  /** Aisle the person is standing on or will enter from. */
  aisle: number;
}

/** Tiles per tick. */
export const WALK_SPEED = 0.08;

export function generateLook(rng: Prng): Look {
  return {
    body: rng.int(0, LOOK_VARIANTS.body - 1),
    skin: rng.int(0, LOOK_VARIANTS.skin - 1),
    hair: rng.int(0, LOOK_VARIANTS.hair - 1),
    hairColor: rng.int(0, LOOK_VARIANTS.hairColor - 1),
    accessory: rng.int(0, LOOK_VARIANTS.accessory - 1),
  };
}

function pickTraits(rng: Prng, content: Content): string[] {
  const traits = content.traits;
  if (traits.length < 2) return traits.map((t) => t.id);
  const first = rng.pick(traits);
  const options = traits.filter(
    (t) => t.id !== first.id && !first.clashes_with.includes(t.id) && !t.clashes_with.includes(first.id),
  );
  const second = rng.pick(options.length > 0 ? options : traits.filter((t) => t.id !== first.id));
  return [first.id, second.id];
}

export function freeSeat(map: OfficeMap, staff: readonly Staff[]): Spot | undefined {
  const taken = new Set(staff.map((s) => s.seat));
  return map.spots.find((s) => s.kind === "seat" && !taken.has(s.id));
}

export interface NewStaffOptions {
  id: number;
  role: Role;
  /** Start seated at the desk (initial staff) or walk in from the entrance (hires). */
  seated: boolean;
}

export function createStaff(
  rng: Prng,
  content: Content,
  map: OfficeMap,
  existing: readonly Staff[],
  opts: NewStaffOptions,
): Staff {
  const name = `${rng.pick(content.names.first)} ${rng.pick(content.names.last)}`;
  const traits = pickTraits(rng, content);
  const look = generateLook(rng);
  const seat = freeSeat(map, existing);
  const person: Staff = {
    id: opts.id,
    name,
    role: opts.role,
    traits,
    look,
    annualSalary: ROLE_INFO[opts.role].annualSalary,
    x: map.entrance.x,
    y: map.entrance.y,
    face: "up",
    seat: seat ? seat.id : -1,
    activity: "idle",
    timer: rng.int(10, 40),
    path: [],
    destination: -1,
    aisle: AISLE_BOTTOM,
  };
  if (seat && opts.seated) {
    person.x = seat.x;
    person.y = seat.y;
    person.face = seat.face;
    person.aisle = seat.aisle;
    person.activity = "working";
    person.timer = rng.int(20, 140);
  } else if (seat) {
    startWalk(person, map, seat);
  }
  return person;
}

function startWalk(person: Staff, map: OfficeMap, to: Spot): void {
  person.path = routeTo(map, { x: person.x, y: person.y }, person.aisle, to);
  person.destination = to.id;
  person.activity = "walking";
}

function faceToward(dx: number, dy: number): Dir {
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "down" : "up";
}

function arrive(person: Staff, map: OfficeMap, rng: Prng): void {
  const spot = map.spots[person.destination];
  person.path = [];
  if (!spot) {
    person.activity = "idle";
    person.timer = rng.int(10, 30);
    return;
  }
  person.face = spot.face;
  person.aisle = spot.aisle;
  if (spot.kind === "seat") {
    person.activity = "working";
    person.timer = rng.int(60, 220);
  } else {
    person.activity = "break";
    person.timer = rng.int(12, 40);
  }
}

/** One tick of behaviour for every staff member, in id order. */
export function updateStaff(staff: Staff[], map: OfficeMap, rng: Prng): void {
  const breakSpots = map.spots.filter((s) => s.kind === "break");
  for (const person of staff) {
    if (person.activity === "walking") {
      let budget = WALK_SPEED;
      while (budget > 0 && person.path.length > 0) {
        const target = person.path[0] as Point;
        const dx = target.x - person.x;
        const dy = target.y - person.y;
        const dist = sqrt(dx * dx + dy * dy);
        if (dist > 0) person.face = faceToward(dx, dy);
        if (dist <= budget) {
          person.x = target.x;
          person.y = target.y;
          person.path.shift();
          budget -= dist;
        } else {
          person.x += (dx / dist) * budget;
          person.y += (dy / dist) * budget;
          budget = 0;
        }
      }
      if (person.path.length === 0) arrive(person, map, rng);
      continue;
    }

    person.timer -= 1;
    if (person.timer > 0) continue;

    const seat = person.seat >= 0 ? map.spots[person.seat] : undefined;
    if (person.activity === "working" || !seat) {
      // Take a break, or wander if there is no desk.
      const atSpot = map.spots[person.destination];
      const options = breakSpots.filter((s) => s.id !== atSpot?.id);
      if (options.length === 0) {
        person.timer = 30;
        continue;
      }
      startWalk(person, map, rng.pick(options));
    } else {
      startWalk(person, map, seat);
    }
  }
}
