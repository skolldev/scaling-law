import { expect, test } from "@playwright/test";

/**
 * Smoke test for the M1 prototype page: a playtester opens the link, buys
 * chips, starts a run and watches it train.
 */
test("a run can be planned, started and trained", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/prototype.html");

  await expect(page.getByRole("heading", { name: /Plan a training run/ })).toBeVisible();
  await page.getByRole("button", { name: /^Buy for/ }).click();
  await expect(page.getByText("peak FLOP/s")).toBeVisible();
  await page.getByRole("button", { name: "Start training" }).click();
  await expect(page.getByRole("heading", { name: /Training: Model 1/ })).toBeVisible();

  await page.getByRole("button", { name: "4×", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Models" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("row", { name: /Model 1/ })).toBeVisible();
  expect(errors).toEqual([]);
});
