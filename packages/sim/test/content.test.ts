import { describe, expect, it } from "vitest";
import { buildLineIndex, formatIssue, lineFor, loadContent, type ContentFile } from "../src/index.js";
import { baseContentFiles } from "./helpers.js";

const base = baseContentFiles();

function withFile(path: string, text: string): ContentFile[] {
  const name = path.split("/").pop();
  return [...base.filter((f) => !f.path.endsWith(`/${name}`)), { path, text }];
}

function issuesOf(files: ContentFile[]) {
  const r = loadContent(files);
  if (r.ok) throw new Error("expected content to fail");
  return r.issues;
}

describe("base content", () => {
  it("loads without problems", () => {
    const r = loadContent(base);
    if (!r.ok) throw new Error(r.issues.map(formatIssue).join("\n"));
    expect(r.content.techniques.length).toBeGreaterThan(30);
    expect(r.content.eras.length).toBe(3);
    expect(r.content.traits.length).toBe(21);
    expect(r.content.chips.length).toBe(7);
  });

  it("includes the 20 vertical-slice techniques (2017-2023)", () => {
    const r = loadContent(base);
    if (!r.ok) throw new Error("base content failed");
    const slice = r.content.techniques.filter((t) => t.field_year >= 2017 && t.field_year <= 2023);
    expect(slice).toHaveLength(20);
  });
});

describe("error reporting", () => {
  it("reports TOML syntax errors with line and column", () => {
    const issues = issuesOf(withFile("data/chips.toml", '[[chip]]\nid = "x"\nname = \n'));
    expect(issues[0]).toMatchObject({ file: "data/chips.toml", line: 3 });
    expect(issues[0]?.message).toMatch(/TOML syntax error/);
  });

  it("reports schema errors with file, line and field", () => {
    const text = [
      "[[era]]",
      'id = "a"',
      'name = "A"',
      "start_year = 1990",
      "end_year = 2019",
      "game_days_per_month = 0.5",
      "",
      "[[era]]",
      'id = "b"',
      'name = "B"',
      'start_year = "2020"',
      "end_year = 2100",
      "game_days_per_month = 1",
    ].join("\n");
    const issues = issuesOf(withFile("data/eras.toml", text));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ file: "data/eras.toml", line: 11, field: "era[1] (b).start_year" });
    expect(formatIssue(issues[0]!)).toMatch(/^data\/eras\.toml:11: era\[1\] \(b\)\.start_year: Expected number/);
  });

  it("rejects unknown fields so typos do not pass silently", () => {
    const text = '[[rival]]\nid = "x"\nname = "X"\ndescription = "d"\nstart_year = 2011\nweigths = { compute = 1 }\n';
    const issues = issuesOf(withFile("data/rivals.toml", text));
    expect(issues.some((i) => /weigths/.test(i.message))).toBe(true);
  });

  it("reports unknown references", () => {
    const text = base.find((f) => f.path.endsWith("techniques.toml"))!.text.replace(
      'prerequisites = ["seq2seq_attention"]\nspecialization = "pretraining"\nunlocks = "Fast',
      'prerequisites = ["seq2seq_atention"]\nspecialization = "pretraining"\nunlocks = "Fast',
    );
    const issues = issuesOf(withFile("data/techniques.toml", text));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toBe('unknown technique "seq2seq_atention"');
    expect(issues[0]?.field).toMatch(/^technique\[\d+\] \(transformer\)\.prerequisites$/);
    expect(issues[0]?.line).toBeGreaterThan(1);
  });

  it("reports prerequisite cycles", () => {
    const text = [
      '[[technique]]\nid = "a"\nname = "A"\nfield = "data"\nfield_year = 2000\nresearch_cost = 1\nspecialization = "data"\nunlocks = "x"\nprerequisites = ["b"]',
      '[[technique]]\nid = "b"\nname = "B"\nfield = "data"\nfield_year = 2000\nresearch_cost = 1\nspecialization = "data"\nunlocks = "x"\nprerequisites = ["a"]',
    ].join("\n\n");
    const files = withFile("data/techniques.toml", text).filter(
      (f) => !/capabilities|data_sources/.test(f.path), // these reference real techniques
    );
    const issues = issuesOf(files);
    expect(issues.some((i) => /cycle: a -> b -> a/.test(i.message))).toBe(true);
  });

  it("reports duplicate ids in one file", () => {
    const text = '[[trait]]\nid = "a"\nname = "A"\nkind = "positive"\ndescription = "d"\n\n[[trait]]\nid = "a"\nname = "A2"\nkind = "positive"\ndescription = "d"\n';
    const issues = issuesOf(withFile("data/traits.toml", text));
    expect(issues.some((i) => /duplicate id "a"/.test(i.message) && i.line === 8)).toBe(true);
  });

  it("rejects eras with gaps", () => {
    const text = base
      .find((f) => f.path.endsWith("eras.toml"))!
      .text.replace("start_year = 2020", "start_year = 2021");
    const issues = issuesOf(withFile("data/eras.toml", text));
    expect(issues[0]?.message).toMatch(/contiguous/);
  });

  it("rejects unknown file names", () => {
    const issues = issuesOf([...base, { path: "mods/x/weapons.toml", text: "" }]);
    expect(issues[0]?.message).toMatch(/unknown content file/);
  });
});

describe("mods", () => {
  it("override base entries by id and add new ones", () => {
    const mod: ContentFile = {
      path: "mods/better-chips/chips.toml",
      text: [
        '[[chip]]\nid = "gen6"\nname = "Gen 6 Turbo"\nyear = 2022\ntflops = 999\nmemory_gb = 80\nwatts = 700\nprice = 1\ninterconnect = "fast_link"\ncooling = "liquid"',
        '[[chip]]\nid = "modchip"\nname = "Mod chip"\nyear = 2030\ntflops = 5000\nmemory_gb = 512\nwatts = 900\nprice = 1\ninterconnect = "rack_scale"\ncooling = "liquid"',
      ].join("\n\n"),
    };
    const r = loadContent([...base, mod]);
    if (!r.ok) throw new Error(r.issues.map(formatIssue).join("\n"));
    expect(r.content.chips.find((c) => c.id === "gen6")?.name).toBe("Gen 6 Turbo");
    expect(r.content.chips.at(-1)?.id).toBe("modchip");
    expect(r.content.chips).toHaveLength(8);
  });
});

describe("line index", () => {
  it("finds keys in arrays of tables, sub-tables and inline tables", () => {
    const text = '# c\n[[a]]\nid = "x" # trailing\n\n[[a]]\nid = "y"\nsub = { k = 1 }\n[a.more]\nz = 2\n[top]\nq = "#not a comment"\n';
    const idx = buildLineIndex(text);
    expect(lineFor(idx, "a[0].id")).toBe(3);
    expect(lineFor(idx, "a[1].id")).toBe(6);
    expect(lineFor(idx, "a[1].sub.k")).toBe(7);
    expect(lineFor(idx, "a[1].more.z")).toBe(9);
    expect(lineFor(idx, "top.q")).toBe(11);
    expect(lineFor(idx, "a[1].missing")).toBe(5);
  });
});
