import { Container, Graphics, Text } from "pixi.js";
import type { Dir, Look, Role } from "@scaling-law/sim";
import { ACCESSORY_COLOR, C, HAIR, INK, LINE, ROLE_COLOR, SKIN, TILE } from "./palette.js";

/**
 * Limbless top-down staff assembled from parts (body, head, hair, accessory)
 * chosen by the sim's Look indices. Characters face +y in local space and the
 * container rotates them. They slide and bob instead of animating, so there
 * are no frames to draw.
 */
const T = TILE;
const BODY_W = [0.6, 0.68, 0.54];
const HEAD_R = 0.165 * T;

function drawCharacter(g: Graphics, look: Look, role: Role): void {
  const shirt = ROLE_COLOR[role];
  const skin = SKIN[look.skin] ?? SKIN[0];
  const hair = HAIR[look.hairColor] ?? HAIR[0];
  const bw = (BODY_W[look.body] ?? 0.6) * T;
  const bh = 0.36 * T;

  // Body: shoulders seen from above, with a collar notch toward the front.
  g.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2).fill(shirt).stroke({ width: LINE, color: INK });
  g.moveTo(-0.07 * T, bh / 2 - 1)
    .lineTo(0, bh / 2 - 0.07 * T)
    .lineTo(0.07 * T, bh / 2 - 1)
    .stroke({ width: LINE, color: INK, alpha: 0.35 });

  // Head, slightly forward of the shoulders.
  const hy = 0.02 * T;
  g.circle(0, hy, HEAD_R).fill(skin).stroke({ width: LINE, color: INK });

  // Hair, drawn from above: most of it sits toward the back (-y).
  const r = HEAD_R;
  switch (look.hair) {
    case 0: // bald
      break;
    case 1: // short
      g.ellipse(0, hy - r * 0.22, r * 0.95, r * 0.82).fill(hair);
      break;
    case 2: // long, falling over the shoulders
      g.roundRect(-r * 0.95, hy - r * 0.6, r * 1.9, r * 1.55, r * 0.7).fill(hair).stroke({ width: LINE, color: INK });
      g.ellipse(0, hy - r * 0.2, r * 0.98, r * 0.9).fill(hair);
      break;
    case 3: // bun
      g.ellipse(0, hy - r * 0.2, r * 0.95, r * 0.85).fill(hair);
      g.circle(0, hy - r * 1.0, r * 0.42).fill(hair).stroke({ width: LINE, color: INK });
      break;
    case 4: // curly
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i / 6) * Math.PI;
        g.circle(Math.cos(a) * r * 0.62, hy + Math.sin(a) * r * 0.62 + r * 0.05, r * 0.42).fill(hair);
      }
      g.ellipse(0, hy - r * 0.25, r * 0.8, r * 0.6).fill(hair);
      break;
    case 5: // side part
      g.ellipse(0, hy - r * 0.2, r * 0.96, r * 0.84).fill(hair);
      g.moveTo(r * 0.25, hy - r * 0.95).lineTo(r * 0.1, hy + r * 0.3).stroke({ width: 1.5, color: INK, alpha: 0.45 });
      break;
    default: // buzz cut
      g.ellipse(0, hy - r * 0.15, r * 0.9, r * 0.8).fill({ color: hair, alpha: 0.55 });
      break;
  }
  // Redraw the head outline over the hair so edges stay crisp.
  g.circle(0, hy, HEAD_R).stroke({ width: LINE, color: INK });

  const acc = ACCESSORY_COLOR[look.accessory] ?? 0;
  switch (look.accessory) {
    case 1: // headphones: band over the top, cups at the ears
      g.moveTo(-r * 1.02, hy).arc(0, hy, r * 1.02, Math.PI, 0).stroke({ width: 3, color: acc });
      g.roundRect(-r * 1.25, hy - r * 0.32, r * 0.42, r * 0.64, 3).fill(acc);
      g.roundRect(r * 0.83, hy - r * 0.32, r * 0.42, r * 0.64, 3).fill(acc);
      break;
    case 2: // cap: crown with seams, brim to the front
      g.ellipse(0, hy + r * 0.92, r * 0.78, r * 0.42).fill(acc).stroke({ width: LINE, color: INK });
      g.circle(0, hy, r * 0.98).fill(acc).stroke({ width: LINE, color: INK });
      g.moveTo(0, hy - r * 0.95).lineTo(0, hy + r * 0.95).stroke({ width: 1.5, color: INK, alpha: 0.35 });
      g.moveTo(-r * 0.7, hy - r * 0.65).quadraticCurveTo(0, hy - r * 0.1, r * 0.7, hy - r * 0.65).stroke({ width: 1.5, color: INK, alpha: 0.25 });
      break;
    case 3: // beanie: ribbed band, bobble at the back
      g.circle(0, hy - r * 0.05, r * 1.0).fill(acc).stroke({ width: LINE, color: INK });
      for (const k of [-0.5, 0, 0.5]) {
        g.moveTo(k * r, hy - r * 0.9).lineTo(k * r * 1.2, hy + r * 0.85).stroke({ width: 1.5, color: INK, alpha: 0.22 });
      }
      g.circle(0, hy - r * 0.95, r * 0.26).fill(C.mug).stroke({ width: LINE, color: INK });
      break;
  }
}

const FACE_ANGLE: Record<Dir, number> = { down: 0, up: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };

function shortestAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class CharacterSprite {
  readonly root = new Container();
  private readonly body = new Container();
  private readonly shadow = new Graphics();
  private readonly label: Text;
  private targetX = 0;
  private targetY = 0;
  private targetAngle = 0;
  private walking = false;
  private phase = Math.random() * Math.PI * 2;

  constructor(
    readonly id: number,
    look: Look,
    role: Role,
    name: string,
    subtitle: string,
  ) {
    this.shadow.ellipse(0, 0.06 * T, 0.36 * T, 0.24 * T).fill({ color: C.shadow, alpha: 0.16 });
    const g = new Graphics();
    drawCharacter(g, look, role);
    this.body.addChild(g);
    this.root.addChild(this.shadow, this.body);

    this.label = new Text({
      text: `${name}\n${subtitle}`,
      style: {
        fontFamily: "Inter, system-ui, sans-serif",
        fontSize: 12,
        fontWeight: "600",
        fill: 0xffffff,
        align: "center",
        lineHeight: 15,
        stroke: { color: INK, width: 4, join: "round" },
      },
    });
    this.label.anchor.set(0.5, 1);
    this.label.position.set(0, -0.42 * T);
    this.label.visible = false;
    this.root.addChild(this.label);

    this.root.eventMode = "static";
    this.root.cursor = "pointer";
    this.root.hitArea = { contains: (x: number, y: number) => x * x + y * y < (0.4 * T) ** 2 };
    this.root.on("pointerover", () => (this.label.visible = true));
    this.root.on("pointerout", () => (this.label.visible = false));
  }

  setTarget(x: number, y: number, face: Dir, walking: boolean, snap = false): void {
    this.targetX = x * T;
    this.targetY = y * T;
    this.targetAngle = FACE_ANGLE[face];
    this.walking = walking;
    if (snap) {
      this.root.position.set(this.targetX, this.targetY);
      this.body.rotation = this.targetAngle;
    }
  }

  /** dt in seconds; speed is the sim speed (0 when paused). */
  update(dt: number, speed: number): void {
    const k = 1 - Math.exp(-dt * 14);
    const p = this.root.position;
    p.x += (this.targetX - p.x) * k;
    p.y += (this.targetY - p.y) * k;
    this.body.rotation += shortestAngle(this.body.rotation, this.targetAngle) * (1 - Math.exp(-dt * 12));

    if (this.walking && speed > 0) {
      this.phase += dt * (8 + speed * 2);
      const bob = Math.abs(Math.sin(this.phase));
      this.body.scale.set(1 + bob * 0.05);
      this.body.y = -bob * 2.5;
    } else {
      this.body.scale.set(1);
      this.body.y *= 0.8;
    }
  }
}
