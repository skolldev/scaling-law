import { parse, TomlError } from "smol-toml";
import { z } from "zod";
import { TICKS_PER_DAY } from "../constants.js";
import { buildLineIndex, lineFor, pathToString, type LineIndex } from "./locate.js";
import {
  CONTENT_FILES,
  type Content,
  type ContentFileName,
  type FrontierPoint,
  type Names,
} from "./schema.js";

/**
 * Loads and validates content from TOML text. Pure: it takes file contents,
 * not paths, so the same loader runs in Node (tools, tests), in the Web
 * Worker (bundled data) and later on mod folders.
 *
 * Files are applied in order. A later file with an entry of the same id
 * replaces the earlier one, which is how mods override base content.
 */
export interface ContentFile {
  /** Shown in errors, for example "data/techniques.toml". */
  path: string;
  text: string;
}

export interface ContentIssue {
  file: string;
  line?: number;
  column?: number;
  /** Value path, for example `technique[3] (transformer).field_year`. */
  field?: string;
  message: string;
}

export type LoadResult =
  | { ok: true; content: Content; issues: [] }
  | { ok: false; issues: ContentIssue[] };

export function formatIssue(issue: ContentIssue): string {
  const pos =
    issue.line !== undefined
      ? `:${issue.line}${issue.column !== undefined ? `:${issue.column}` : ""}`
      : "";
  const field = issue.field ? ` ${issue.field}:` : "";
  return `${issue.file}${pos}:${field} ${issue.message}`;
}

export class ContentLoadError extends Error {
  override name = "ContentLoadError";
  constructor(readonly issues: ContentIssue[]) {
    super(`Content failed to load:\n${issues.map(formatIssue).join("\n")}`);
  }
}

interface Origin {
  file: string;
  key: string;
  index: number;
  lines: LineIndex;
}

type ListName = Exclude<keyof Content, "names">;

const LIST_TARGET: Record<string, ListName> = {
  technique: "techniques",
  chip: "chips",
  capability: "capabilities",
  data_source: "dataSources",
  trait: "traits",
  rival: "rivals",
  era: "eras",
  frontier: "frontier",
};

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function loadContent(files: readonly ContentFile[]): LoadResult {
  const issues: ContentIssue[] = [];
  const origins = new Map<object, Origin>();
  const lists: Record<ListName, Map<string, { id: string }>> = {
    techniques: new Map(),
    chips: new Map(),
    capabilities: new Map(),
    dataSources: new Map(),
    traits: new Map(),
    rivals: new Map(),
    eras: new Map(),
    frontier: new Map(),
  };
  const names: Names = { first: [], last: [], labs: [] };
  let sawNames = false;

  for (const file of files) {
    const name = baseName(file.path);
    const spec = CONTENT_FILES[name as ContentFileName];
    if (!spec) {
      issues.push({
        file: file.path,
        message: `unknown content file. Expected one of: ${Object.keys(CONTENT_FILES).join(", ")}`,
      });
      continue;
    }

    let doc: Record<string, unknown>;
    try {
      doc = parse(file.text) as Record<string, unknown>;
    } catch (err) {
      if (err instanceof TomlError) {
        issues.push({
          file: file.path,
          line: err.line,
          column: err.column,
          message: `TOML syntax error: ${err.message.split("\n")[0]}`,
        });
      } else {
        issues.push({ file: file.path, message: String(err) });
      }
      continue;
    }

    const lines = buildLineIndex(file.text);
    for (const key of Object.keys(doc)) {
      if (key !== spec.key) {
        issues.push({
          file: file.path,
          line: lineFor(lines, key),
          field: key,
          message: `unexpected top-level key. This file holds [${spec.list ? "[" : ""}${spec.key}${spec.list ? "]" : ""}] tables only`,
        });
      }
    }

    const raw = doc[spec.key] ?? (spec.list ? [] : undefined);
    const schema = spec.list ? z.array(spec.schema as z.ZodTypeAny) : spec.schema;
    const parsed = (schema as z.ZodTypeAny).safeParse(raw);
    if (!parsed.success) {
      for (const zi of parsed.error.issues) {
        const fullPath = [spec.key, ...zi.path];
        issues.push({
          file: file.path,
          line: lineFor(lines, pathToString(fullPath)),
          field: describePath(fullPath, raw),
          message: zi.message,
        });
      }
      continue;
    }

    if (!spec.list) {
      const n = parsed.data as Names;
      names.first.push(...n.first);
      names.last.push(...n.last);
      names.labs.push(...n.labs);
      sawNames = true;
      continue;
    }

    const target = lists[LIST_TARGET[spec.key] as ListName];
    const seenInFile = new Set<string>();
    (parsed.data as { id: string }[]).forEach((item, index) => {
      const origin: Origin = { file: file.path, key: spec.key, index, lines };
      if (seenInFile.has(item.id)) {
        issues.push(issueAt(origin, "id", `duplicate id "${item.id}" in this file`, item.id));
        return;
      }
      seenInFile.add(item.id);
      target.set(item.id, item); // later files override earlier ones
      origins.set(item, origin);
    });
  }

  if (!sawNames) {
    issues.push({ file: "names.toml", message: "missing: the sim needs at least one names file" });
  }

  const content = {
    techniques: [...lists.techniques.values()],
    chips: [...lists.chips.values()],
    capabilities: [...lists.capabilities.values()],
    dataSources: [...lists.dataSources.values()],
    traits: [...lists.traits.values()],
    rivals: [...lists.rivals.values()],
    eras: [...lists.eras.values()],
    frontier: ([...lists.frontier.values()] as unknown as FrontierPoint[]).sort((a, b) => a.year - b.year),
    names,
  } as Content;

  if (issues.length === 0) checkReferences(content, origins, issues);

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, content, issues: [] };
}

export function loadContentOrThrow(files: readonly ContentFile[]): Content {
  const result = loadContent(files);
  if (!result.ok) throw new ContentLoadError(result.issues);
  return result.content;
}

function describePath(path: readonly (string | number)[], raw: unknown): string {
  // Adds the entry's id after its index so errors read "technique[3] (transformer).field".
  if (typeof path[1] === "number" && Array.isArray(raw)) {
    const entry = raw[path[1]] as { id?: unknown } | undefined;
    const id = typeof entry?.id === "string" ? ` (${entry.id})` : "";
    return `${String(path[0])}[${path[1]}]${id}${path.length > 2 ? "." + pathToString(path.slice(2)) : ""}`;
  }
  return pathToString(path);
}

function issueAt(origin: Origin, field: string, message: string, id?: string): ContentIssue {
  const base = `${origin.key}[${origin.index}]`;
  return {
    file: origin.file,
    line: lineFor(origin.lines, `${base}.${field}`),
    field: `${base}${id ? ` (${id})` : ""}.${field}`,
    message,
  };
}

function checkReferences(
  content: Content,
  origins: Map<object, Origin>,
  issues: ContentIssue[],
): void {
  const ids = (list: { id: string }[]) => new Set(list.map((x) => x.id));
  const techniques = ids(content.techniques);
  const data = ids(content.dataSources);
  const capabilities = ids(content.capabilities);
  const traits = ids(content.traits);

  const at = (item: { id: string }, field: string, message: string) => {
    const origin = origins.get(item);
    if (origin) issues.push(issueAt(origin, field, message, item.id));
  };
  const refs = (item: { id: string }, field: string, values: string[], known: Set<string>, kind: string) => {
    for (const v of values) if (!known.has(v)) at(item, field, `unknown ${kind} "${v}"`);
  };

  for (const t of content.techniques) {
    refs(t, "prerequisites", t.prerequisites, techniques, "technique");
    if (t.prerequisites.includes(t.id)) at(t, "prerequisites", "a technique cannot require itself");
  }
  const cycle = findCycle(content.techniques);
  if (cycle) {
    const first = content.techniques.find((t) => t.id === cycle[0]);
    if (first) at(first, "prerequisites", `prerequisite cycle: ${cycle.join(" -> ")}`);
  }

  for (const c of content.capabilities) {
    refs(c, "required_techniques", c.required_techniques, techniques, "technique");
    refs(c, "required_data", c.required_data, data, "data source");
    refs(c, "required_capabilities", c.required_capabilities, capabilities, "capability");
  }
  for (const d of content.dataSources) {
    if (d.unlock_technique) refs(d, "unlock_technique", [d.unlock_technique], techniques, "technique");
  }
  for (const t of content.traits) {
    refs(t, "clashes_with", t.clashes_with, traits, "trait");
  }

  if (content.frontier.length === 0) {
    issues.push({ file: "frontier.toml", message: "missing: at least one frontier point is required" });
  }
  content.frontier.forEach((point, i) => {
    const prev = content.frontier[i - 1];
    if (prev && prev.year === point.year) at(point, "year", `two frontier points for ${point.year}`);
  });

  const eras = [...content.eras].sort((a, b) => a.start_year - b.start_year);
  if (eras.length === 0) {
    issues.push({ file: "eras.toml", message: "missing: at least one era is required" });
  }
  eras.forEach((era, i) => {
    if (era.end_year < era.start_year) at(era, "end_year", "end_year is before start_year");
    const prev = eras[i - 1];
    if (prev && era.start_year !== prev.end_year + 1) {
      at(era, "start_year", `eras must be contiguous: previous era "${prev.id}" ends in ${prev.end_year}`);
    }
    const ticks = TICKS_PER_DAY * era.game_days_per_month;
    // 1/3 is not exact in binary, so allow rounding noise.
    if (Math.abs(ticks - Math.round(ticks)) > 0.01) {
      at(era, "game_days_per_month", `must give a whole number of ticks per month (${TICKS_PER_DAY} ticks per day)`);
    }
  });
}

function findCycle(techniques: { id: string; prerequisites: string[] }[]): string[] | null {
  const byId = new Map(techniques.map((t) => [t.id, t]));
  const state = new Map<string, 1 | 2>(); // 1 visiting, 2 done
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    const s = state.get(id);
    if (s === 2) return null;
    if (s === 1) return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 1);
    stack.push(id);
    for (const p of byId.get(id)?.prerequisites ?? []) {
      if (!byId.has(p)) continue;
      const c = visit(p);
      if (c) return c;
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const t of techniques) {
    const c = visit(t.id);
    if (c) return c;
  }
  return null;
}
