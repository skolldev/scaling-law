/**
 * Adds a save to the library in packages/sim/test/saves. Every save there
 * must keep loading (through migrations) for the life of the project; CI
 * checks it. Run this at the end of each milestone, or whenever SAVE_VERSION
 * changes, before changing the state shape further.
 *
 *   pnpm --filter @scaling-law/tools make-save-fixture --name m0
 */
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DETERMINISM_SCENARIO, SAVE_VERSION, loadContentOrThrow, runScenario, saveGame } from "@scaling-law/sim";
import { arg, parseArgs, readContentDirs, repoRoot } from "./repo.js";

const args = parseArgs(process.argv.slice(2));
const name = arg(args, "name") ?? "fixture";
const content = loadContentOrThrow(readContentDirs());
const sim = runScenario(content, { ...DETERMINISM_SCENARIO, ticks: 6_000 });
const path = resolve(repoRoot, `packages/sim/test/saves/v${SAVE_VERSION}-${name}.slsave`);
if (existsSync(path) && arg(args, "force") !== "true") {
  console.error(`${path} exists. Saves in the library are never replaced; pick a new --name.`);
  process.exit(1);
}
writeFileSync(path, saveGame(sim.state));
console.log(`wrote ${path}`);
