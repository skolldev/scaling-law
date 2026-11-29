import { describe, expect, it } from "vitest";
import { createTranslator } from "../src/strings/translate.js";

describe("string table translator", () => {
  const table = {
    "hello": "Hello",
    "greet": "Hello, {name}. It is {year}.",
    "chips": { one: "{count} chip", other: "{count} chips" },
  };

  it("returns plain strings as written", () => {
    const t = createTranslator(table, "en");
    expect(t("hello")).toBe("Hello");
  });

  it("fills placeholders from vars", () => {
    const t = createTranslator(table, "en");
    expect(t("greet", { name: "Ada", year: 2017 })).toBe("Hello, Ada. It is 2017.");
  });

  it("picks the plural form from count", () => {
    const t = createTranslator(table, "en");
    expect(t("chips", { count: 1 })).toBe("1 chip");
    expect(t("chips", { count: 8 })).toBe("8 chips");
    expect(t("chips", { count: 0 })).toBe("0 chips");
  });

  it("leaves a missing placeholder visible so it gets noticed", () => {
    const t = createTranslator(table, "en");
    expect(t("greet", { name: "Ada" })).toBe("Hello, Ada. It is {year}.");
  });

  it("falls back to the base table for keys a translation lacks", () => {
    const t = createTranslator<keyof typeof table>({ hello: "Hallo" }, "de", table);
    expect(t("hello")).toBe("Hallo");
    expect(t("chips", { count: 2 })).toBe("2 chips");
  });
});
