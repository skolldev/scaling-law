/**
 * Field-clock checker: compares data/techniques.toml with the appendix table
 * in docs/llm-lab-gdd.md (section 21), which is the design source for field
 * years. It catches typos and drift between the design and the data. It does
 * not verify the years against primary sources; that is gate G1.
 *
 *   pnpm field-clock
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadContentOrThrow } from "@scaling-law/sim";
import { readContentDirs, repoRoot } from "./repo.js";
import { parseFieldClock } from "./field-clock-parse.js";

const gdd = readFileSync(resolve(repoRoot, "docs/llm-lab-gdd.md"), "utf8");
const appendix = parseFieldClock(gdd);
const content = loadContentOrThrow(readContentDirs());

const norm = (s: string) => s.trim().toLowerCase();
const byName = new Map(content.techniques.map((t) => [norm(t.name), t]));
const problems: string[] = [];
const warnings: string[] = [];

for (const row of appendix) {
  if (row.speculative) continue;
  const t = byName.get(norm(row.name));
  if (!t) {
    problems.push(`missing in data: "${row.name}" (${row.year})`);
    continue;
  }
  if (t.field_year !== row.year) {
    problems.push(`year mismatch: "${row.name}" is ${t.field_year} in data, ${row.year} in the GDD`);
  }
  byName.delete(norm(row.name));
}
for (const t of byName.values()) {
  warnings.push(`not in the GDD appendix: "${t.name}" (${t.id}, ${t.field_year})`);
}

for (const w of warnings) console.warn(`warning: ${w}`);
for (const p of problems) console.error(`error: ${p}`);
if (problems.length > 0) {
  console.error(`\n${problems.length} field-clock problem(s).`);
  process.exit(1);
}
console.log(`Field clock OK: ${appendix.filter((r) => !r.speculative).length} appendix entries match data.`);
