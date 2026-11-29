import type { Role } from "@scaling-law/sim";

/**
 * Style guide v0 (docs/style-guide.md). Flat fills, one ink colour for every
 * outline, warm office against a cool datacenter. Change values here, not in
 * drawing code, and update the style guide with them.
 */
export const TILE = 48;
export const LINE = 2;
export const WALL = 9;

export const INK = 0x2b2f3a;

export const C = {
  background: 0x23262f,
  outside: 0x2d313c,
  officeFloor: 0xf1e8da,
  officePlank: 0xe6dac6,
  dcFloor: 0xdfe5ec,
  dcGrid: 0xccd4de,
  wall: INK,
  doorGap: 0xf1e8da,
  hotAisle: 0xf4a261,
  coldAisle: 0x5aa9ff,
  desk: 0xd9b48a,
  deskEdge: 0xc29a6c,
  monitor: 0x3a4152,
  screen: 0x9fd3e6,
  keyboard: 0xeef1f4,
  chair: 0x59627a,
  leaf: 0x6cbf73,
  leafDark: 0x4f9e5a,
  pot: 0xc9774a,
  sofa: 0x6d8bc4,
  sofaCushion: 0x86a2d6,
  rug: 0xe7c3a5,
  rugBorder: 0xd6a785,
  counter: 0xd3d9e0,
  machine: 0x3a4152,
  mug: 0xffffff,
  boardFrame: 0x9aa3b2,
  board: 0xffffff,
  shelf: 0xa77b52,
  books: [0xe76f51, 0x2a9d8f, 0xe9c46a, 0x4d96ff, 0x8e7dbe, 0xf1faee],
  rack: 0x2f3442,
  rackFace: 0x3b4152,
  vent: 0x4a5163,
  ledGreen: 0x7be495,
  ledAmber: 0xffc857,
  ledOff: 0x55607a,
  cooler: 0xe6ebf0,
  fan: 0xaab3c2,
  panel: 0xc9d0d9,
  cable: 0xffc857,
  shadow: INK,
} as const;

export const SKIN = [0xf6d7c3, 0xeac09f, 0xd29f7c, 0xb07a55, 0x8a5a3c, 0x5e3b27] as const;
export const HAIR = [0x2b2220, 0x5a3a26, 0x9a6a3c, 0xd9b26a, 0xa1452f, 0xb9b9c2] as const;

export const ROLE_COLOR: Record<Role, number> = {
  researcher: 0xe76f51,
  ml_engineer: 0x2a9d8f,
  infra_engineer: 0xe9a23b,
  data_specialist: 0x8e7dbe,
  product: 0x4d96ff,
  policy_safety: 0xd16ba5,
  go_to_market: 0x6aa84f,
};

/**
 * Rack stripe per chip generation, oldest to newest: cool and muted for old
 * chips, warmer and brighter for new ones. Newer chips than the list repeat
 * its last colour.
 */
export const CHIP_GENERATION = [0x8a96ab, 0x6fa8d6, 0x4fbfc4, 0x63cf8f, 0xa3dc63, 0xf0cf4f, 0xf29e4c] as const;

export function chipGenerationColor(index: number): number {
  return CHIP_GENERATION[Math.max(0, Math.min(CHIP_GENERATION.length - 1, index))] as number;
}

export const ACCESSORY_COLOR = [0, 0x2b2f3a, 0xe63946, 0x2a9d8f] as const;

export function hex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}
