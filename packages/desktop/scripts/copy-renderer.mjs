// Copies the built web client into the desktop package so electron-builder
// can bundle it. Run `pnpm build` at the repo root first.
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const from = resolve(here, "../../client/dist");
const to = resolve(here, "../renderer");

if (!existsSync(resolve(from, "index.html"))) {
  console.error(`No client build at ${from}. Run "pnpm build" at the repo root first.`);
  process.exit(1);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log(`Copied client build to ${to}`);
