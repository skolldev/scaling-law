import type { ContentFile } from "@scaling-law/sim";

/**
 * Base content bundled into the build as raw TOML text. The sim parses it at
 * startup with the same loader the tools and mods use.
 */
const raw = import.meta.glob("../../../data/*.toml", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export const baseContentFiles: ContentFile[] = Object.keys(raw)
  .sort()
  .map((key) => ({ path: `data/${key.split("/").pop()}`, text: raw[key] as string }));
