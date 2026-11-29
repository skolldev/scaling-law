# Style guide — version 0

The look of Scaling Law, set by the M0 art style test. Version 0 is what gate G2 reviews: people outside the team should say it looks finished, not like placeholder art. The direction (2D top-down, flat vector, no artist) is decided; the details below are open until G2 closes.

Source of truth for values: `packages/client/src/map/palette.ts` (map) and `packages/client/src/ui/ui.css` (interface tokens and panels; the game page layout is in `src/game.css`). Change them together with this page.

## Principles

1. **Flat shapes, one ink.** Every object is flat fills with a single dark ink outline (`#2b2f3a`). No gradients, no textures, no lighting.
2. **Readable at a glance.** Shape tells you what it is; colour tells you its state. The datacenter must be readable through colour (heat, power, network overlays in M2).
3. **Warm office, cool machines.** Wood floor and warm accents where people work; grey-blue floor and dark racks where machines live.
4. **Personality in motion and words, not detail.** Characters slide and bob. Jokes live in traits, thoughts and headlines.
5. **Code can draw it.** Every asset must be something we can build from rectangles, circles and a few curves, by hand or in code.

## Scale and line

| | Value |
|---|---|
| Tile | 48 px at 100% zoom |
| Outline | 2 px ink; 1.5 px for small details |
| Walls | 9 px ink, centred on the room edge |
| Corner radius | 3–5 px for furniture, 10 px for soft furniture, round ends for bodies |
| Drop shadow | ink at 12% opacity, offset (2, 4) px, same shape |
| Camera | Top-down, no perspective. Zoom 0.6×–3× of the fitted view |

## Palette

| Use | Colour |
|---|---|
| Ink (outlines, walls, UI text) | `#2b2f3a` |
| Office floor / plank lines | `#f1e8da` / `#e6dac6` |
| Datacenter floor / tile grid | `#dfe5ec` / `#ccd4de` |
| Desk / desk inset | `#d9b48a` / `#c29a6c` |
| Chairs, monitors | `#59627a`, `#3a4152` |
| Plants | `#6cbf73`, `#4f9e5a`, pot `#c9774a` |
| Racks / vents | `#2f3442` / `#4a5163` |
| Rack LEDs: working (training or serving), owned but idle, off or empty | `#7be495`, `#ffc857`, `#55607a` |
| Rack stripe by chip generation, oldest to newest | `#8a96ab`, `#6fa8d6`, `#4fbfc4`, `#63cf8f`, `#a3dc63`, `#f0cf4f`, `#f29e4c` |
| Cold aisle (16%) / hot aisle (20%) | `#5aa9ff` / `#f4a261` |
| Night background | `#23262f` |

### Role colours (shirts, list dots)

| Role | Colour |
|---|---|
| Researcher | `#e76f51` coral |
| ML Engineer | `#2a9d8f` teal |
| Infra Engineer | `#e9a23b` amber |
| Data Specialist | `#8e7dbe` violet |
| Product | `#4d96ff` blue |
| Policy and Safety | `#d16ba5` pink |
| Go-to-market | `#6aa84f` green |

Role colours must stay distinguishable for the common colour-vision deficiencies; the M4 colour-blind pass may add a pattern or icon per role.

## Characters

Limbless, seen from above, about 0.6 tiles wide. Built from parts chosen by the sim (`Look` in `packages/sim/src/staff.ts`):

| Part | Variants |
|---|---|
| Body (shoulder width) | 3: regular 0.60, broad 0.68, slim 0.54 tiles |
| Skin tone | 6, from `#f6d7c3` to `#5e3b27` |
| Hair | 7: bald, short, long, bun, curly, side part, buzz |
| Hair colour | 6: black, brown, light brown, blonde, auburn, grey |
| Accessory | 4: none, headphones, cap, beanie |

Shirt colour is the role colour. Characters face +y in their own space and rotate toward where they walk or what they work at. Walking adds a small bob (5% scale, 2.5 px lift); nothing else animates. Hover shows the name and traits.

## Furniture and machines

Draw from the top, outline everything, add one or two inner details that say what it is (monitor and keyboard on a desk, vents on a rack, fans on a cooler). Keep details at least 3 px so they survive 0.6× zoom.

## Interface

Cream panels (`#fbf8f2`) with a 2 px ink border, 10 px radius and a soft shadow over the dark map. System sans-serif (Inter where installed), bold for names and numbers, tabular figures for money and dates. Buttons are outlined; the main action in a group is filled ink.

## Direction for version 1 (M2)

The project owner likes version 0 and wants it to move **a bit more toward the feel of a classic top-down building-management game**, Prison Architect being the reference they named. The GDD already describes construction that way (section 6). We take the qualities that make that genre readable and build them in our own shapes, palette and characters. No assets, layouts or characters are copied from any game.

Qualities to try in the M2 style pass, each tested against version 0 side by side:

1. **Buildings read as built structures.** Thicker walls with a visible top, doors and windows set into them, and a plot of land around the building (grass, paths, a fence line), so the lab sits on a site instead of floating on a dark background.
2. **Smaller people, more of them.** Characters a little smaller against the tile, so rooms look busy with a full team. They stay limbless and assembled from parts: a clear head on round shoulders.
3. **Denser, utilitarian detail.** More small objects per room, and the infrastructure visible: cable trays between racks, pipes for liquid cooling, power lines to the panels. The datacenter should look like a machine you plumbed together.
4. **A blueprint state.** Planned walls and objects show as outlines on a blueprint tint until they are built, which also makes Construct mode readable.
5. **Muted ground, bright status.** Floors and ground go a little more muted, so role colours, LEDs and overlay colours carry the information.

Principle 1 (flat shapes, one ink) and the ban on gradients and 3D perspective still hold. Floors may use a simple repeating pattern drawn from flat shapes.

## Not allowed

- AI-generated images in shipped builds (placeholders and exploration only).
- Real logos, chip names, lab names or likenesses.
- Gradients, bevels, photo textures, 3D perspective.
