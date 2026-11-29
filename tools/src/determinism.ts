/**
 * Runs the fixed determinism scenario and prints fingerprints of the final
 * save and of the deterministic math functions.
 *
 *   pnpm determinism                     print the report
 *   pnpm determinism --out out/linux.json    also write it to a file
 *   pnpm determinism --compare out/      check that every report in a folder matches
 *
 * CI runs it on Linux, Windows and macOS and compares the results; the
 * Playwright test does the same in Chromium and Firefox.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { determinismReport, loadContentOrThrow, type DeterminismReport } from "@scaling-law/sim";
import { arg, parseArgs, readContentDirs, userPath } from "./repo.js";

const args = parseArgs(process.argv.slice(2));
const compareDir = arg(args, "compare");

if (compareDir) {
  const dir = userPath(compareDir);
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".json"));
  if (files.length < 2) {
    console.error(`need at least two reports in ${dir}, found ${files.length}`);
    process.exit(1);
  }
  const reports = files.map((f) => ({
    file: f,
    report: JSON.parse(readFileSync(resolve(dir, f), "utf8")) as DeterminismReport & { platform?: string },
  }));
  const first = reports[0]!;
  let ok = true;
  for (const r of reports) {
    const same = r.report.save === first.report.save && r.report.math === first.report.math;
    console.log(`${same ? "same" : "DIFF"}  save ${r.report.save}  math ${r.report.math}  ${r.file}`);
    ok &&= same;
  }
  if (!ok) {
    console.error("\nDeterminism check failed: platforms produced different results.");
    process.exit(1);
  }
  console.log(`\nDeterminism OK across ${reports.length} reports.`);
} else {
  const content = loadContentOrThrow(readContentDirs());
  const started = performance.now();
  const report = { ...determinismReport(content), platform: `node-${process.version}-${process.platform}-${process.arch}` };
  const ms = Math.round(performance.now() - started);
  console.log(JSON.stringify(report, null, 2));
  console.log(`(${ms} ms)`);
  const out = arg(args, "out");
  if (out) {
    const path = userPath(out);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(report, null, 2) + "\n");
  }
}
