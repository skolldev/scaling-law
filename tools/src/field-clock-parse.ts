export interface FieldClockRow {
  year: number;
  name: string;
  unlocks: string;
  speculative: boolean;
}

/** Reads the "Appendix: the field clock" table out of the GDD markdown. */
export function parseFieldClock(markdown: string): FieldClockRow[] {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s.*field clock/i.test(l) && /appendix/i.test(l));
  if (start < 0) throw new Error("GDD appendix 'the field clock' not found");
  const rows: FieldClockRow[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = (lines[i] ?? "").trim();
    if (line.startsWith("## ")) break;
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    const [yearCell, name, unlocks] = cells;
    if (!yearCell || !name || !/^\d{4}/.test(yearCell)) continue; // header and separator rows
    rows.push({
      year: Number.parseInt(yearCell, 10),
      name,
      unlocks: unlocks ?? "",
      speculative: yearCell.includes("+"),
    });
  }
  return rows;
}
