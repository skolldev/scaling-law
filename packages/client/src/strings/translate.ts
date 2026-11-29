/**
 * String tables (ADR 0016). Every player-facing text is an entry in a table,
 * looked up by key. An entry is either one template or plural forms keyed by
 * CLDR plural category ("one", "other", and for some languages "few",
 * "many"...), chosen from the `count` variable.
 *
 * Templates use `{name}` placeholders. Values are inserted as given, so
 * numbers, money and dates are formatted before they are passed in.
 */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Entry = string | PluralForms;
export type Table<K extends string = string> = Record<K, Entry>;
export type Vars = Record<string, string | number>;
export type Translate<K extends string> = (key: K, vars?: Vars) => string;

const PLACEHOLDER = /\{(\w+)\}/g;

function fill(template: string, vars: Vars | undefined): string {
  if (!vars) return template;
  return template.replace(PLACEHOLDER, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

/** Placeholder names a template uses, for checking translations against the base table. */
export function placeholders(entry: Entry): string[] {
  const texts = typeof entry === "string" ? [entry] : Object.values(entry);
  const names = new Set<string>();
  for (const text of texts) for (const m of text.matchAll(PLACEHOLDER)) names.add(m[1] as string);
  return [...names].sort();
}

/**
 * A lookup function over one language's table. Keys missing from `table`
 * come from `fallback` (the English base table), so a partial translation
 * still shows every text.
 */
export function createTranslator<K extends string>(
  table: Partial<Table<K>>,
  locale: string,
  fallback?: Table<K>,
): Translate<K> {
  const plural = new Intl.PluralRules(locale);
  return (key, vars) => {
    const entry = table[key] ?? fallback?.[key];
    if (entry === undefined) return key;
    if (typeof entry === "string") return fill(entry, vars);
    const count = typeof vars?.count === "number" ? vars.count : 0;
    return fill(entry[plural.select(count)] ?? entry.other, vars);
  };
}
