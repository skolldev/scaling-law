import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContentOrThrow, type Content, type ContentFile } from "../src/index.js";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

export function baseContentFiles(): ContentFile[] {
  const dir = resolve(repoRoot, "data");
  return readdirSync(dir)
    .filter((n) => n.endsWith(".toml"))
    .sort()
    .map((n) => ({ path: `data/${n}`, text: readFileSync(resolve(dir, n), "utf8") }));
}

let cached: Content | undefined;
export function baseContent(): Content {
  cached ??= loadContentOrThrow(baseContentFiles());
  return cached;
}
