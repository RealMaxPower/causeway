#!/usr/bin/env node
/**
 * Build a plain-text corpus of MDX node bodies for the Cmd-K search.
 *
 * Reads the JSX text children of each lesson's three exported layers,
 * collapses whitespace, and emits lib/search-corpus.generated.ts as a typed
 * Record<nodeId, string>.
 *
 * Run via `pnpm build:corpus` or as a prebuild step. The output is committed
 * so production builds don't need to run this script — it's only a tooling
 * shortcut.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readLessonExports } from "./lesson-exports.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const NODES_DIR = join(ROOT, "content/nodes");
const OUT = join(ROOT, "lib/search-corpus.generated.ts");

function readProse(node) {
  if (node?.type === "JSXText") return node.value;
  if (node?.type === "JSXExpressionContainer" && node.expression.type === "Literal") {
    return typeof node.expression.value === "string" ? node.expression.value : "";
  }
  return node?.children?.map(readProse).join(" ") ?? "";
}

function extractText(source) {
  const exports = readLessonExports(source);
  return ["L1Body", "L2Body", "L3Body"]
    .map((layer) => readProse(exports.get(layer)))
    .join(" ").replace(/\s+/g, " ").trim();
}

function main() {
  const files = readdirSync(NODES_DIR)
    .filter((f) => f.endsWith(".mdx"))
    .sort();

  const corpus = {};
  let totalChars = 0;
  for (const file of files) {
    const id = file.replace(/\.mdx$/, "");
    const src = readFileSync(join(NODES_DIR, file), "utf8");
    const text = extractText(src);
    corpus[id] = text;
    totalChars += text.length;
  }

  const banner = `/**
 * AUTO-GENERATED — do not edit.
 *
 * Plain-text bodies of every MDX node, used by lib/search.ts to extend
 * search past title + pocket + track name. Regenerate via:
 *
 *   pnpm build:corpus
 *
 * Committed to git so production builds (and CI) don't need to re-run
 * the extractor.
 */`;

  const entries = Object.entries(corpus)
    .map(([id, text]) => `  "${id}": ${JSON.stringify(text)},`)
    .join("\n");

  const body = `${banner}

export const SEARCH_CORPUS: Record<string, string> = {
${entries}
};
`;

  writeFileSync(OUT, body);
  console.log(
    `✓ wrote ${OUT.replace(ROOT + "/", "")} — ${files.length} nodes, ${totalChars.toLocaleString()} chars`,
  );
}

main();
