import { describe, expect, it } from "vitest";
import { rackLights } from "../src/map/racks.js";

/** Chip ids from oldest to newest, as content lists them. */
const ORDER = ["old", "mid", "new"];

describe("rack lights", () => {
  it("leaves every rack dark when the lab owns no chips", () => {
    expect(rackLights([], ORDER, 4)).toEqual([null, null, null, null]);
  });

  it("lights one rack for a handful of chips", () => {
    expect(rackLights([{ chip: "mid", count: 3 }], ORDER, 4)).toEqual(["mid", null, null, null]);
  });

  it("lights one more rack each time the chip count doubles", () => {
    const lit = (count: number) => rackLights([{ chip: "old", count }], ORDER, 8).filter((r) => r !== null).length;
    expect([1, 15, 16, 31, 32, 64, 128, 512, 1024, 100_000].map(lit)).toEqual([1, 1, 2, 2, 3, 4, 5, 7, 8, 8]);
  });

  it("splits lit racks between chip types by count, newest first", () => {
    const racks = rackLights(
      [
        { chip: "old", count: 32 },
        { chip: "new", count: 96 },
      ],
      ORDER,
      8,
    );
    // 128 chips light 5 racks: three quarters are the new chips.
    expect(racks).toEqual(["new", "new", "new", "new", "old", null, null, null]);
  });

  it("gives every chip type at least one rack while racks are lit", () => {
    const racks = rackLights(
      [
        { chip: "old", count: 1 },
        { chip: "new", count: 200 },
      ],
      ORDER,
      8,
    );
    // 201 chips light 5 racks. By count alone all five would be new chips.
    expect(racks).toEqual(["new", "new", "new", "new", "old", null, null, null]);
  });

  it("shows the newest chips when there are fewer lit racks than chip types", () => {
    const racks = rackLights(
      [
        { chip: "old", count: 2 },
        { chip: "mid", count: 2 },
        { chip: "new", count: 2 },
      ],
      ORDER,
      4,
    );
    expect(racks).toEqual(["new", null, null, null]);
  });
});
