import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

/**
 * M0 exit criterion: the same seed and command list produce byte-identical
 * saves in Node and in two browser engines. Each browser runs the scenario
 * on determinism.html; the fingerprints must equal the Node run.
 */
const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../out/determinism");
let node: { save: string; math: string };

test.beforeAll(() => {
  mkdirSync(outDir, { recursive: true });
  const file = resolve(outDir, "node-e2e.json");
  execSync(`pnpm --silent determinism --out "${file}"`, { cwd: resolve(here, ".."), stdio: "pipe" });
  node = JSON.parse(readFileSync(file, "utf8"));
});

test("browser run matches Node bit for bit", async ({ page, browserName }) => {
  await page.goto("/determinism.html");
  const report = await page.waitForFunction(() => window.__determinism, null, { timeout: 60_000 });
  const value = (await report.jsonValue()) as { save: string; math: string };
  writeFileSync(resolve(outDir, `browser-${browserName}.json`), JSON.stringify(value, null, 2));
  expect(value.math).toBe(node.math);
  expect(value.save).toBe(node.save);
});

declare global {
  interface Window {
    __determinism?: { save: string; math: string };
  }
}
