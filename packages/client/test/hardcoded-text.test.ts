import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Player-facing text lives in string tables (src/strings, ADR 0016). This
 * scans the client's TSX for text written straight into JSX: text between
 * tags, text-bearing attributes (title, aria-label, ...) and string literals
 * inside JSX expressions. Symbols and numbers without letters are fine.
 */
const srcDir = resolve(dirname(fileURLToPath(import.meta.url)), "../src");

/** Attributes whose value a player reads or hears. Includes our own components' text props. */
const TEXT_ATTRIBUTES = new Set(["title", "aria-label", "placeholder", "alt", "label", "hint", "name", "aria-valuetext"]);
const LETTER = /\p{L}/u;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : full.endsWith(".tsx") ? [full] : [];
  });
}

/** Literal text a node spells out directly, if any. */
function literalText(node: ts.Node): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join("");
  return null;
}

/** Literal strings reachable from an expression without calling anything (ternaries, ||, ??). */
function literalsIn(node: ts.Expression): string[] {
  const text = literalText(node);
  if (text !== null) return [text];
  if (ts.isParenthesizedExpression(node)) return literalsIn(node.expression);
  if (ts.isConditionalExpression(node)) return [...literalsIn(node.whenTrue), ...literalsIn(node.whenFalse)];
  if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(node.operatorToken.kind)) {
    return [...literalsIn(node.left), ...literalsIn(node.right)];
  }
  return [];
}

function findHardcodedText(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const hits: string[] = [];
  const report = (node: ts.Node, text: string) => {
    const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    hits.push(`line ${line}: ${JSON.stringify(text.trim().slice(0, 60))}`);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node) && LETTER.test(node.text)) report(node, node.text);
    if (ts.isJsxAttribute(node) && TEXT_ATTRIBUTES.has(node.name.getText(source)) && node.initializer) {
      const init = node.initializer;
      const exprs = ts.isJsxExpression(init) ? (init.expression ? literalsIn(init.expression) : []) : (literalText(init) !== null ? [literalText(init) as string] : []);
      for (const text of exprs) if (LETTER.test(text)) report(node, text);
    }
    if (ts.isJsxExpression(node) && node.expression && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      for (const text of literalsIn(node.expression)) if (LETTER.test(text)) report(node, text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return hits;
}

describe("player-facing text is in string tables", () => {
  for (const file of files(srcDir)) {
    const name = relative(srcDir, file).split("\\").join("/");
    it(`${name} writes no text straight into JSX`, () => {
      expect(findHardcodedText(file)).toEqual([]);
    });
  }
});
