/**
 * Runs the historical bot and prints the year each capability unlocks, the
 * models it trained and what keeping up with the frontier cost.
 *
 *   pnpm bot:historical [--seed abc] [--start-year 2017] [--end-year 2024] [--json out.json]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { formatCents, loadContentOrThrow } from "@scaling-law/sim";
import { runHistoricalBot } from "./bots/historical.js";
import { arg, parseArgs, readContentDirs, userPath } from "./repo.js";

const args = parseArgs(process.argv.slice(2));
const content = loadContentOrThrow(readContentDirs());
const started = performance.now();
const report = runHistoricalBot(content, {
  seed: arg(args, "seed"),
  startYear: arg(args, "start-year") ? Number(arg(args, "start-year")) : undefined,
  endYear: arg(args, "end-year") ? Number(arg(args, "end-year")) : undefined,
});
const ms = performance.now() - started;

const names = Object.fromEntries(content.capabilities.map((c) => [c.id, c.name]));
const sci = (n: number) => n.toExponential(1).replace("e+", "e");

console.log("Capability unlocks");
for (const c of content.capabilities) {
  const u = report.unlocks[c.id];
  if (u) console.log(`  ${String(u.year)}-${String(u.month).padStart(2, "0")}  ${c.name}`);
}
console.log("\nModels");
for (const m of report.models) {
  const caps = m.capabilities.map((c) => names[c] ?? c).join(", ") || "none";
  console.log(
    `  ${m.year}-${String(m.month).padStart(2, "0")}  ${m.name.padEnd(18)} ${m.kind.padEnd(10)} N ${sci(m.params)}  D ${sci(m.tokens)}  quality ${m.quality.toFixed(1).padStart(5)}  ${caps}`,
  );
}
console.log("\nRival models");
for (const r of report.rivalModels) console.log(`  ${r.year}  ${r.name.padEnd(24)} quality ${r.quality.toFixed(1).padStart(5)}`);
console.log("\nInvestor milestones");
for (const m of report.milestones) {
  console.log(`  ${m.year}-${String(m.month).padStart(2, "0")}  ${m.round.padEnd(10)} ${formatCents(m.cents)}${m.late ? "  (late)" : ""}`);
}
console.log(`\nCash granted to keep up  ${formatCents(report.grantedCents)}`);
console.log(`API revenue              ${formatCents(report.apiRevenueCents)}`);
console.log(`Final cash               ${formatCents(report.finalCashCents)}`);
console.log(`Score (stake value)      ${formatCents(report.score)}`);
console.log(`Ran in                   ${ms.toFixed(0)} ms`);

const json = arg(args, "json");
if (json) {
  const path = userPath(json);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(report, null, 2));
  console.log(`Report written to        ${path}`);
}
