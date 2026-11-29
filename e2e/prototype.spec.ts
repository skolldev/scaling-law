import { expect, test } from "@playwright/test";

/**
 * Smoke test for the M1 prototype page: a playtester opens the link, buys
 * chips, looks at the plan options (and the custom sliders), starts the Best
 * quality plan and watches it train. In 2017 post-training cannot add
 * anything yet, so the new base model's Post-train button is disabled. The
 * Goals panel names the first investor milestone.
 */
test("a run can be planned, started and trained", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/prototype.html");

  await expect(page.getByRole("heading", { name: /Plan a base model/ })).toBeVisible();
  const goals = page.getByRole("region", { name: "Goals" });
  await expect(goals.getByRole("heading", { name: "Next: Series A" })).toBeVisible();
  await expect(goals.getByText("Train a model that writes Fluent text.")).toBeVisible();
  await page.getByRole("button", { name: /^Buy for/ }).click();
  await expect(page.getByText("peak FLOP/s")).toBeVisible();
  const plans = page.getByRole("group", { name: "Plan options" });
  // In 2017 the lab does not know Compute-optimal scaling, so the first plan is its rule of thumb.
  const best = plans.getByRole("button", { name: /^Biggest model/ });
  const cheap = plans.getByRole("button", { name: /^Cheap to serve/ });
  await expect(best).toHaveAttribute("aria-pressed", "true");
  await expect(best.getByText("Rule of thumb")).toBeVisible();
  await cheap.click();
  await expect(cheap).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Custom size" }).click();
  await expect(page.getByRole("slider", { name: "Parameters" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the plans" }).click();
  await best.click();
  await page.getByRole("button", { name: "Start training" }).click();
  await expect(page.getByRole("heading", { name: /Training: Model 1/ })).toBeVisible();

  await page.getByRole("button", { name: "4×", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Models" })).toBeVisible({ timeout: 30_000 });
  const row = page.getByRole("row", { name: /Model 1/ });
  await expect(row).toBeVisible();
  await expect(row.getByRole("button", { name: "Post-train" })).toBeDisabled();
  expect(errors).toEqual([]);
});
