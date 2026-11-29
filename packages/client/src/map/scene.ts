import { Application, Container, Graphics } from "pixi.js";
import type { Furniture, OfficeMap } from "@scaling-law/sim";
import type { Frame } from "../sim/protocol.js";
import { CharacterSprite } from "./character.js";
import { C, chipGenerationColor, INK, LINE, TILE, WALL } from "./palette.js";
import { rackLights } from "./racks.js";

/**
 * Draws the building map. Static parts (floors, walls, furniture) are drawn
 * once per map; characters and rack lights update every frame. All shapes are
 * flat vector fills with one ink outline, following the style guide.
 *
 * The map is still the fixed M0 layout, but it shows the game: staff walk to
 * their desks, and racks light up with the chips the lab owns (racks.ts).
 */
const T = TILE;
const ink = { width: LINE, color: INK } as const;

function shade(g: Graphics, x: number, y: number, w: number, h: number, r: number): void {
  g.roundRect(x + 2, y + 4, w, h, r).fill({ color: C.shadow, alpha: 0.12 });
}

function drawFloors(g: Graphics, map: OfficeMap): void {
  for (const room of map.rooms) {
    const x = room.x * T;
    const y = room.y * T;
    const w = room.w * T;
    const h = room.h * T;
    if (room.kind === "office") {
      g.rect(x, y, w, h).fill(C.officeFloor);
      // Planks: long boards with staggered joints.
      const plank = T / 2;
      for (let row = 0; row * plank < h; row++) {
        const py = y + row * plank;
        g.moveTo(x, py).lineTo(x + w, py).stroke({ width: 1, color: C.officePlank });
        const offset = (row % 3) * T * 1.1;
        for (let jx = x + offset + T * 0.6; jx < x + w; jx += T * 3.3) {
          g.moveTo(jx, py).lineTo(jx, py + plank).stroke({ width: 1, color: C.officePlank });
        }
      }
    } else {
      g.rect(x, y, w, h).fill(C.dcFloor);
      for (let gx = x; gx <= x + w; gx += T) g.moveTo(gx, y).lineTo(gx, y + h).stroke({ width: 1, color: C.dcGrid });
      for (let gy = y; gy <= y + h; gy += T) g.moveTo(x, gy).lineTo(x + w, gy).stroke({ width: 1, color: C.dcGrid });
      // Perforated cold-air tiles get small dots later via zones.
    }
  }
  for (const zone of map.zones) {
    const color = zone.kind === "cold_aisle" ? C.coldAisle : C.hotAisle;
    g.rect(zone.x * T, zone.y * T, zone.w * T, zone.h * T).fill({ color, alpha: zone.kind === "cold_aisle" ? 0.16 : 0.2 });
    if (zone.kind === "cold_aisle") {
      for (let dx = zone.x * T + 10; dx < (zone.x + zone.w) * T; dx += 12) {
        for (let dy = zone.y * T + 10; dy < (zone.y + zone.h) * T - 4; dy += 12) {
          g.circle(dx, dy, 1.4).fill({ color: C.coldAisle, alpha: 0.45 });
        }
      }
    }
  }
}

function drawWalls(g: Graphics, map: OfficeMap): void {
  // Each room outline, then doors cut back in with floor colour and jambs.
  for (const room of map.rooms) {
    g.rect(room.x * T, room.y * T, room.w * T, room.h * T).stroke({ width: WALL, color: C.wall, alignment: 0.5 });
  }
  for (const door of map.doors) {
    const x = door.x * T;
    const y = door.y * T;
    const len = door.length * T;
    const floor = C.officeFloor;
    if (door.axis === "v") {
      g.rect(x - WALL / 2 - 1, y, WALL + 2, len).fill(floor);
      g.rect(x - WALL / 2 - 1, y - 3, WALL + 2, 3).fill(C.wall);
      g.rect(x - WALL / 2 - 1, y + len, WALL + 2, 3).fill(C.wall);
      // Door leaf swung open.
      g.moveTo(x, y).arc(x, y, len * 0.92, Math.PI / 2, Math.PI / 2 - 0.9, true).stroke({ width: 1.5, color: INK, alpha: 0.35 });
    } else {
      g.rect(x, y - WALL / 2 - 1, len, WALL + 2).fill(floor);
      g.rect(x - 3, y - WALL / 2 - 1, 3, WALL + 2).fill(C.wall);
      g.rect(x + len, y - WALL / 2 - 1, 3, WALL + 2).fill(C.wall);
      g.moveTo(x + 2, y + WALL).lineTo(x + len - 2, y + WALL).stroke({ width: 3, color: INK, alpha: 0.25 });
    }
  }
}

function drawDesk(g: Graphics, f: Furniture): void {
  const x = f.x * T;
  const y = f.y * T;
  const w = f.w * T;
  const h = f.h * T;
  shade(g, x, y, w, h, 5);
  g.roundRect(x, y, w, h, 5).fill(C.desk).stroke(ink);
  g.roundRect(x + 3, y + 3, w - 6, h - 6, 3).stroke({ width: 1, color: C.deskEdge });
  // Monitor at the far edge, keyboard and mug toward the chair.
  const front = f.face === "down" ? 1 : -1;
  const backY = front === 1 ? y + 6 : y + h - 6 - 7;
  const kbY = front === 1 ? y + h - 15 : y + 8;
  g.roundRect(x + w / 2 - 22, backY, 44, 7, 2).fill(C.monitor).stroke(ink);
  g.rect(x + w / 2 - 19, backY + (front === 1 ? 5 : 0), 38, 2).fill(C.screen);
  g.roundRect(x + w / 2 - 15, kbY, 30, 8, 2).fill(C.keyboard).stroke({ width: 1.5, color: INK });
  g.circle(x + w - 13, kbY + 4, 4.5).fill(C.mug).stroke({ width: 1.5, color: INK });
  // Chair on the user's side.
  const cx = x + w / 2;
  const cy = front === 1 ? y + h + 0.42 * T : y - 0.42 * T;
  g.circle(cx, cy, 0.24 * T).fill(C.chair).stroke(ink);
  g.roundRect(cx - 0.2 * T, cy + front * 0.17 * T - 3, 0.4 * T, 6, 3).fill(C.chair).stroke({ width: 1.5, color: INK });
}

function drawPlant(g: Graphics, f: Furniture): void {
  const cx = (f.x + f.w / 2) * T;
  const cy = (f.y + f.h / 2) * T;
  const r = (f.w / 2) * T;
  g.circle(cx + 2, cy + 4, r).fill({ color: C.shadow, alpha: 0.12 });
  g.circle(cx, cy, r * 0.62).fill(C.pot).stroke(ink);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    g.ellipse(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45, r * 0.42, r * 0.28)
      .fill(i % 2 ? C.leaf : C.leafDark)
      .stroke({ width: 1.5, color: INK });
  }
  g.circle(cx, cy, r * 0.22).fill(C.leaf).stroke({ width: 1.5, color: INK });
}

function drawFurniture(g: Graphics, f: Furniture): void {
  const x = f.x * T;
  const y = f.y * T;
  const w = f.w * T;
  const h = f.h * T;
  switch (f.kind) {
    case "desk":
      return drawDesk(g, f);
    case "plant":
      return drawPlant(g, f);
    case "rug":
      g.roundRect(x, y, w, h, 10).fill(C.rug);
      g.roundRect(x + 6, y + 6, w - 12, h - 12, 7).stroke({ width: 3, color: C.rugBorder });
      return;
    case "sofa":
      shade(g, x, y, w, h, 10);
      g.roundRect(x, y, w, h, 10).fill(C.sofa).stroke(ink);
      g.roundRect(x + 4, y + h * 0.42, w - 8, h * 0.5, 7).fill(C.sofaCushion).stroke({ width: 1.5, color: INK });
      g.moveTo(x + w / 2, y + h * 0.45).lineTo(x + w / 2, y + h * 0.9).stroke({ width: 1.5, color: INK, alpha: 0.5 });
      return;
    case "coffee":
      shade(g, x, y, w, h, 4);
      g.roundRect(x, y, w, h, 4).fill(C.counter).stroke(ink);
      g.roundRect(x + 8, y + 6, 26, h - 14, 4).fill(C.machine).stroke(ink);
      g.circle(x + 21, y + h - 13, 3).fill(C.ledAmber);
      g.circle(x + w - 22, y + h / 2, 5).fill(C.mug).stroke({ width: 1.5, color: INK });
      g.circle(x + w - 10, y + h / 2 + 4, 5).fill(C.mug).stroke({ width: 1.5, color: INK });
      return;
    case "whiteboard":
      g.roundRect(x - 3, y - 3, w + 6, h + 6, 3).fill(C.boardFrame).stroke(ink);
      g.rect(x, y, w, h).fill(C.board);
      // Marker scribbles.
      g.rect(x + 3, y + 12, 3, h * 0.3).fill(0xe76f51);
      g.rect(x + 3, y + h * 0.55, 3, h * 0.2).fill(0x4d96ff);
      return;
    case "bookshelf":
      g.roundRect(x, y, w, h, 2).fill(C.shelf).stroke(ink);
      for (let bx = x + 4, i = 0; bx < x + w - 6; i++) {
        const bw = 5 + ((i * 7) % 5);
        g.rect(bx, y + 3, bw, h - 6).fill(C.books[i % C.books.length] as number);
        bx += bw + 1;
      }
      return;
    case "rack": {
      shade(g, x, y, w, h, 3);
      g.roundRect(x, y, w, h, 3).fill(C.rack).stroke(ink);
      for (let vy = y + 6; vy < y + h - 18; vy += 5) g.moveTo(x + 6, vy).lineTo(x + w - 6, vy).stroke({ width: 1.5, color: C.vent });
      return;
    }
    case "cooler":
      shade(g, x, y, w, h, 4);
      g.roundRect(x, y, w, h, 4).fill(C.cooler).stroke(ink);
      for (let i = 0; i < 2; i++) {
        const cy = y + h * (0.28 + i * 0.44);
        g.circle(x + w / 2, cy, w * 0.32).fill(C.fan).stroke({ width: 1.5, color: INK });
        g.circle(x + w / 2, cy, 3).fill(INK);
      }
      return;
    case "power_panel":
      g.roundRect(x, y, w, h, 3).fill(C.panel).stroke(ink);
      for (let i = 0; i < 4; i++) g.roundRect(x + 8 + i * 14, y + 5, 9, h - 10, 2).fill(i === 0 ? C.cable : C.vent);
      return;
  }
}

interface Led {
  g: Graphics;
  seed: number;
}

/** One rack's front panel: a stripe in the chip's colour and three LEDs. */
interface RackFace {
  face: Graphics;
  leds: Led[];
  chip: string | null;
  width: number;
}

/** Space the interface covers on each side of the canvas, in CSS pixels. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export class MapScene {
  readonly world = new Container();
  private readonly staticLayer = new Graphics();
  private readonly ledLayer = new Container();
  private readonly characterLayer = new Container();
  private readonly characters = new Map<number, CharacterSprite>();
  private racks: RackFace[] = [];
  private map: OfficeMap | null = null;
  private speed = 0;
  /** Whether the cluster is training or serving: racks blink only when busy. */
  private busy = false;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private time = 0;
  private zoom = 1;
  private fitted = 1;
  private dragging: { x: number; y: number } | null = null;

  constructor(
    private readonly app: Application,
    private readonly traitName: (id: string) => string,
    /** Chip ids oldest to newest, for rack colours. */
    private readonly chipOrder: readonly string[],
  ) {
    this.world.addChild(this.staticLayer, this.ledLayer, this.characterLayer);
    app.stage.addChild(this.world);
    app.ticker.add((ticker) => this.update(ticker.deltaMS / 1000));
    this.installCamera();
  }

  setMap(map: OfficeMap): void {
    this.map = map;
    for (const c of this.characters.values()) c.root.destroy({ children: true });
    this.characters.clear();
    const g = this.staticLayer;
    g.clear();
    // Outside ground and a soft drop shadow under the building.
    g.roundRect(-T * 0.6 + 6, -T * 0.6 + 10, (map.width + 1.2) * T, (map.height + 1.2) * T, 18).fill({ color: 0x000000, alpha: 0.18 });
    g.roundRect(-T * 0.6, -T * 0.6, (map.width + 1.2) * T, (map.height + 1.2) * T, 18).fill(C.outside);
    drawFloors(g, map);
    for (const f of map.furniture) drawFurniture(g, f);
    drawWalls(g, map);

    this.ledLayer.removeChildren().forEach((c) => c.destroy());
    this.racks = [];
    let n = 0;
    for (const f of map.furniture.filter((f) => f.kind === "rack")) {
      const face = new Graphics();
      face.position.set(f.x * T + 4, f.y * T + f.h * T - 14);
      this.ledLayer.addChild(face);
      const leds: Led[] = [];
      for (let i = 0; i < 3; i++) {
        const led = new Graphics().circle(0, 0, 2.2).fill(0xffffff);
        led.position.set(f.x * T + 9 + i * 8, f.y * T + f.h * T - 9);
        this.ledLayer.addChild(led);
        leds.push({ g: led, seed: n++ * 7.31 });
      }
      const rack: RackFace = { face, leds, chip: null, width: f.w * T - 8 };
      this.drawRackFace(rack);
      this.racks.push(rack);
    }
    this.fit();
  }

  /** What the map shows, for tests and debugging: people drawn and racks lit. */
  summary(): { staff: number; litRacks: number } {
    return { staff: this.characters.size, litRacks: this.racks.filter((r) => r.chip !== null).length };
  }

  private drawRackFace(rack: RackFace): void {
    const width = rack.width;
    rack.face.clear();
    rack.face.rect(0, 0, width, 10).fill(C.rackFace);
    if (rack.chip !== null) {
      rack.face.rect(0, 0, width, 2.5).fill(chipGenerationColor(this.chipOrder.indexOf(rack.chip)));
    }
  }

  setFrame(frame: Frame): void {
    this.speed = frame.speed;
    const lab = frame.lab;
    this.busy = lab.run !== null || lab.postRun !== null || lab.api.modelId !== null;
    const lights = rackLights(lab.cluster.chips, this.chipOrder, this.racks.length);
    this.racks.forEach((rack, i) => {
      const chip = lights[i] ?? null;
      if (chip === rack.chip) return;
      rack.chip = chip;
      this.drawRackFace(rack);
    });
    const seen = new Set<number>();
    for (const s of frame.staff) {
      seen.add(s.id);
      let sprite = this.characters.get(s.id);
      const fresh = !sprite;
      if (!sprite) {
        const traits = s.traits.map(this.traitName).join(" · ");
        sprite = new CharacterSprite(s.id, s.look, s.role, s.name, traits);
        this.characters.set(s.id, sprite);
        this.characterLayer.addChild(sprite.root);
      }
      sprite.setTarget(s.x, s.y, s.face, s.activity === "walking", fresh);
    }
    for (const [id, sprite] of this.characters) {
      if (!seen.has(id)) {
        sprite.root.destroy({ children: true });
        this.characters.delete(id);
      }
    }
  }

  private update(dt: number): void {
    this.time += dt;
    for (const c of this.characters.values()) c.update(dt, this.speed);
    // Draw order: lower on screen draws on top.
    this.characterLayer.children.sort((a, b) => a.y - b.y);
    for (const rack of this.racks) {
      for (const led of rack.leds) {
        if (rack.chip === null) {
          led.g.tint = C.ledOff;
          continue;
        }
        // Owned chips glow amber when idle and green while they train or serve,
        // blinking while time runs and steady while paused.
        if (!this.busy) {
          led.g.tint = C.ledAmber;
          continue;
        }
        const phase = Math.sin(this.time * (3 + this.speed) + led.seed);
        led.g.tint = this.speed === 0 || phase > -0.2 ? C.ledGreen : C.ledOff;
      }
    }
  }

  /** Sets the space the interface covers and fits the map into what is left. */
  setInsets(insets: Insets): void {
    this.insets = insets;
    this.fit();
  }

  fit(): void {
    if (!this.map) return;
    const { width, height } = this.app.screen;
    const { top, right, bottom, left } = this.insets;
    const mw = (this.map.width + 1.2) * T;
    const mh = (this.map.height + 1.2) * T;
    const pad = 24;
    const w = Math.max(120, width - left - right - pad * 2);
    const h = Math.max(120, height - top - bottom - pad * 2);
    this.fitted = Math.min(w / mw, h / mh);
    this.zoom = 1;
    this.applyZoom(left + (width - left - right) / 2, top + (height - top - bottom) / 2, true);
  }

  /** Centres the camera on a tile position at a zoom relative to the fitted view. */
  focus(tileX: number, tileY: number, zoom: number): void {
    const { width, height } = this.app.screen;
    this.zoom = zoom;
    const scale = this.fitted * zoom;
    this.world.scale.set(scale);
    this.world.position.set(width / 2 - tileX * T * scale, height / 2 - tileY * T * scale);
  }

  private applyZoom(cx: number, cy: number, center = false): void {
    if (!this.map) return;
    const scale = this.fitted * this.zoom;
    if (center) {
      this.world.scale.set(scale);
      this.world.position.set(cx - (this.map.width * T * scale) / 2, cy - (this.map.height * T * scale) / 2);
      return;
    }
    const before = this.world.toLocal({ x: cx, y: cy });
    this.world.scale.set(scale);
    const after = this.world.toGlobal(before);
    this.world.x += cx - after.x;
    this.world.y += cy - after.y;
  }

  private installCamera(): void {
    const canvas = this.app.canvas;
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom = Math.min(3, Math.max(0.6, this.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
        const rect = canvas.getBoundingClientRect();
        this.applyZoom(e.clientX - rect.left, e.clientY - rect.top);
      },
      { passive: false },
    );
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button === 1 || e.button === 2 || e.shiftKey || e.button === 0) this.dragging = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.dragging) return;
      this.world.x += e.clientX - this.dragging.x;
      this.world.y += e.clientY - this.dragging.y;
      this.dragging = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointerup", () => (this.dragging = null));
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }
}
