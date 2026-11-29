/**
 * The loss calibration table behind gate G0 (ADR 0010). For each year of the
 * historical compute frontier it shows the compute-optimal model, its hidden
 * loss and the quality score players see, with and without the techniques
 * public that year, so capability floors can be placed against history.
 *
 * It reads the same formula and content as the game, so it cannot drift from
 * it the way a separate spreadsheet would. Use --csv to open it in one.
 *
 *   pnpm calibration [--csv out.csv]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  computeOptimal,
  frontierFlops,
  loadContentOrThrow,
  qualityScore,
  recipeLoss,
  recipeQuality,
  scalingLoss,
} from "@scaling-law/sim";
import { arg, parseArgs, readContentDirs, userPath } from "./repo.js";

const args = parseArgs(process.argv.slice(2));
const content = loadContentOrThrow(readContentDirs());
const MIX = ["web_crawl", "code", "books_papers"];

const rows: (string | number)[][] = [
  ["year", "frontier_flops", "params", "tokens", "loss", "quality_formula_only", "loss_with_techniques", "quality_with_techniques"],
];
for (const point of content.frontier) {
  const flops = frontierFlops(content, point.year, 6);
  const { params, tokens } = computeOptimal(flops);
  const techniques = content.techniques.filter((t) => t.field_year <= point.year).map((t) => t.id);
  const loss = scalingLoss(params, tokens);
  const recipe = { params, tokens, techniques, data: MIX };
  rows.push([
    point.year,
    flops,
    params,
    tokens,
    loss,
    qualityScore(loss),
    recipeLoss(content, recipe),
    recipeQuality(content, recipe),
  ]);
}

const sci = (n: number) => n.toExponential(1).replace("e+", "e");
console.log("Year  Frontier  N        D        Loss   Quality | with techniques and data: Loss   Quality");
for (const r of rows.slice(1)) {
  const [year, flops, n, d, loss, q, loss2, q2] = r as number[];
  console.log(
    `${year}  ${sci(flops!).padEnd(8)}  ${sci(n!).padEnd(7)}  ${sci(d!).padEnd(7)}  ${loss!.toFixed(3)}  ${q!.toFixed(1).padStart(6)}  |                           ${loss2!.toFixed(3)}  ${q2!.toFixed(1).padStart(6)}`,
  );
}
console.log("\nCapability floors (min_quality)");
for (const c of content.capabilities) {
  if (c.min_quality !== undefined) console.log(`  ${String(c.min_quality).padStart(3)}  ${c.name}`);
}

const csv = arg(args, "csv");
if (csv) {
  const path = userPath(csv);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, rows.map((r) => r.join(",")).join("\n") + "\n");
  console.log(`\nCSV written to ${path}`);
}
