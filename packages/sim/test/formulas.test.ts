import { describe, expect, it } from "vitest";
import { computeOptimal, scalingLoss, trainingFlops } from "../src/index.js";

describe("scaling formula", () => {
  // The table in milestone-plan.md (M1, "The calibration problem").
  it.each([
    [1e18, 3.54],
    [1e20, 2.61],
    [1e21, 2.34],
    [3e23, 1.96],
    [2e25, 1.84],
    [1e26, 1.8],
  ])("compute-optimal loss at %d FLOPs is about %d", (flops, loss) => {
    const { params, tokens } = computeOptimal(flops);
    expect(trainingFlops(params, tokens)).toBeCloseTo(flops, -Math.log10(flops) + 6);
    expect(scalingLoss(params, tokens)).toBeCloseTo(loss, 2);
  });
});
