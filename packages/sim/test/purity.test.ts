import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The sim must stay deterministic and platform-free. This scans its source
 * for APIs that break that. dmath.ts is the one place allowed to mention the
 * Math functions it replaces (in comments).
 */
const srcDir = resolve(dirname(fileURLToPath(import.meta.url)), "../src");

const BANNED: { pattern: RegExp; why: string }[] = [
  { pattern: /Math\.random/, why: "use Prng" },
  { pattern: /Math\.(exp|expm1|log|log1p|log2|log10|pow|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|cbrt|hypot)\b/, why: "engine-dependent; use dmath" },
  { pattern: /\*\*/, why: "the ** operator is engine-dependent; use dmath.pow" },
  { pattern: /\bDate\b|performance\.|setTimeout|setInterval|requestAnimationFrame/, why: "the sim has no real time" },
  { pattern: /\b(window|document|navigator|localStorage|indexedDB|fetch|XMLHttpRequest)\b/, why: "no DOM or network in the sim" },
  { pattern: /from\s+["']node:|require\(/, why: "no Node APIs in the sim" },
  { pattern: /toLocale|Intl\./, why: "locale-dependent output" },
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : full.endsWith(".ts") ? [full] : [];
  });
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");
}

describe("sim purity", () => {
  for (const file of files(srcDir)) {
    const name = relative(srcDir, file).split("\\").join("/");
    it(`${name} uses no banned APIs`, () => {
      const code = stripComments(readFileSync(file, "utf8"));
      const hits: string[] = [];
      code.split("\n").forEach((line, i) => {
        for (const { pattern, why } of BANNED) {
          if (pattern.test(line)) hits.push(`${name}:${i + 1}: ${line.trim()}  (${why})`);
        }
      });
      expect(hits).toEqual([]);
    });
  }
});
