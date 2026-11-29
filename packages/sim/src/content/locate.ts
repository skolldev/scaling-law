/**
 * Maps value paths such as "technique[3].field_year" to source line numbers.
 * TOML parsers do not report positions for values, so this scans the source
 * for table headers and keys. It handles the subset our data files use:
 * [[array]] tables, [table] and [array.sub] headers, and `key = value` lines.
 */
export type LineIndex = Map<string, number>;

function stripComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === "\\" && quote === '"') i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "#") {
      return line.slice(0, i);
    }
  }
  return line;
}

function unquote(key: string): string {
  const k = key.trim();
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) {
    return k.slice(1, -1);
  }
  return k;
}

function splitDotted(key: string): string[] {
  return key.split(".").map(unquote);
}

export function buildLineIndex(text: string): LineIndex {
  const index: LineIndex = new Map();
  const arrayCounts = new Map<string, number>();
  let prefix = "";
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = stripComment(lines[i] ?? "").trim();
    if (!line) continue;
    const lineNo = i + 1;

    let m = /^\[\[\s*(.+?)\s*\]\]$/.exec(line);
    if (m) {
      const name = splitDotted(m[1] ?? "").join(".");
      const n = arrayCounts.get(name) ?? 0;
      arrayCounts.set(name, n + 1);
      prefix = `${name}[${n}]`;
      index.set(prefix, lineNo);
      continue;
    }

    m = /^\[\s*(.+?)\s*\]$/.exec(line);
    if (m) {
      const parts = splitDotted(m[1] ?? "");
      const head = parts[0] ?? "";
      const count = arrayCounts.get(head);
      const rest = parts.slice(1);
      prefix =
        count !== undefined
          ? `${head}[${count - 1}]${rest.length ? "." + rest.join(".") : ""}`
          : parts.join(".");
      index.set(prefix, lineNo);
      continue;
    }

    m = /^("[^"]*"|'[^']*'|[A-Za-z0-9_.-]+)\s*=/.exec(line);
    if (m) {
      const key = splitDotted(m[1] ?? "").join(".");
      const path = prefix ? `${prefix}.${key}` : key;
      if (!index.has(path)) index.set(path, lineNo);
    }
  }
  return index;
}

/** Joins a schema path like ["technique", 3, "field_year"] into index form. */
export function pathToString(path: readonly (string | number)[]): string {
  let out = "";
  for (const part of path) {
    if (typeof part === "number") out += `[${part}]`;
    else out += out ? `.${part}` : part;
  }
  return out;
}

/** Finds the line for a path, falling back to the nearest parent that has one. */
export function lineFor(index: LineIndex, path: string): number | undefined {
  let p = path;
  while (p) {
    const line = index.get(p);
    if (line !== undefined) return line;
    const cut = Math.max(p.lastIndexOf("."), p.lastIndexOf("["));
    if (cut <= 0) break;
    p = p.slice(0, cut);
  }
  return index.get(p);
}
