import { expect, test } from "@playwright/test";

/**
 * The game page (M2 step 1): one link runs the whole loop with the map on
 * screen. A new player sees the map and the docked panels, buys chips, hires,
 * plans and trains a model, and finds it on the Models tab. The map follows
 * the game: the hire walks in and the bought chips light racks.
 */
test("the whole loop runs on one page with the map", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await expect(page.locator(".map canvas")).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Game controls" })).toContainText("2017");
  const lab = page.getByRole("complementary", { name: "Lab" });
  await expect(lab.getByRole("heading", { name: "Next: Series A" })).toBeVisible();

  // The map draws the five starting staff and no lit racks; a hire and 100 chips change that.
  const map = page.locator(".map");
  await expect(map).toHaveAttribute("data-staff", "5");
  await expect(map).toHaveAttribute("data-lit-racks", "0");
  await lab.getByRole("button", { name: "Hire one more Researcher" }).click();
  await expect(page.getByRole("region", { name: "What happened" })).toContainText("joined as Researcher");
  await expect(map).toHaveAttribute("data-staff", "6");
  await lab.getByRole("button", { name: /^Buy for/ }).click();
  await expect(lab.getByText("peak FLOP/s")).toBeVisible();
  await expect(map).toHaveAttribute("data-lit-racks", "4");

  const work = page.getByRole("complementary", { name: "Training and market" });
  await expect(work.getByRole("tab", { name: "Training" })).toHaveAttribute("aria-selected", "true");
  await work.getByRole("button", { name: "Start training" }).click();
  await expect(work.getByRole("heading", { name: /Training: Model 1/ })).toBeVisible();

  await page.getByRole("button", { name: "4×", exact: true }).click();
  await expect(work.getByRole("heading", { name: /Training: Model 1/ })).toBeHidden({ timeout: 60_000 });
  await work.getByRole("tab", { name: /Models/ }).click();
  const card = work.getByRole("listitem", { name: "Model 1" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: "Run report for Model 1" })).toHaveAttribute("aria-expanded", "true");

  // The docks fold away to give the map room.
  await page.getByRole("button", { name: "Hide Lab" }).click();
  await expect(lab.getByRole("heading", { name: "Next: Series A" })).toBeHidden();
  await page.getByRole("button", { name: "Show Lab" }).click();
  await expect(lab.getByRole("heading", { name: "Next: Series A" })).toBeVisible();
  expect(errors).toEqual([]);
});
