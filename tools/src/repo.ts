import { readdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ContentFile } from "@scaling-law/sim";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const dataDir = resolve(repoRoot, "data");

/** Resolves a path the user typed, relative to where they ran pnpm. */
export function userPath(p: string): string {
  if (isAbsolute(p)) return p;
  return resolve(process.env.INIT_CWD ?? process.cwd(), p);
}

export function displayPath(p: string): string {
  return relative(repoRoot, p).split("\\").join("/");
}

/** Reads every .toml file in each directory, in directory order then name order. */
export function readContentDirs(dirs: string[] = [dataDir]): ContentFile[] {
  const files: ContentFile[] = [];
  for (const dir of dirs) {
    const names = readdirSync(dir)
      .filter((n) => n.endsWith(".toml"))
      .sort();
    for (const name of names) {
      const full = resolve(dir, name);
      files.push({ path: displayPath(full), text: readFileSync(full, "utf8") });
    }
  }
  return files;
}

/** Minimal --flag value parser. Flags without a value are "true". */
export function parseArgs(argv: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    const value = next !== undefined && !next.startsWith("--") ? (i++, next) : "true";
    out.set(key, [...(out.get(key) ?? []), value]);
  }
  return out;
}

export function arg(args: Map<string, string[]>, key: string): string | undefined {
  return args.get(key)?.at(-1);
}
