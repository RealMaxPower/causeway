#!/usr/bin/env node
/**
 * Build the search and tutor corpora from the same MDX lesson exports.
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
import { attribute, literal, property, readLessonExports, walk } from "./lesson-exports.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const NODES_DIR = join(ROOT, "content/nodes");
const OUT = join(ROOT, "lib/search-corpus.generated.ts");
const TUTOR_OUT = join(ROOT, "lib/tutor/evidence.generated.ts");
const LAYERS = ["L1Body", "L2Body", "L3Body"];

function readProse(node, cite = () => "") {
  if (node?.type === "JSXText") return node.value;
  if (node?.type === "JSXExpressionContainer" && node.expression.type === "Literal") {
    return typeof node.expression.value === "string" ? node.expression.value : "";
  }
  if (node?.openingElement?.name.name === "Cite") return cite(node.openingElement);
  return node?.children?.map((child) => readProse(child, cite)).join(" ") ?? "";
}

const collapse = (text) => text.replace(/\s+/g, " ").trim();

function indexLayer(layer) {
  const sources = [];
  const marked = readProse(layer, (element) => {
    const id = literal(attribute(element, "id"));
    const date = literal(attribute(element, "asOf"));
    const index = sources.push(date ? [id, date] : [id]) - 1;
    return `\0${index}\0`;
  });
  const marker = /\0(\d+)\0/g;
  const text = collapse(marked.replace(marker, ""));
  const citations = [...marked.matchAll(marker)].map((match) => [
    collapse(marked.slice(0, match.index).replace(marker, "")).length,
    ...sources[Number(match[1])],
  ]);
  return { text, citations };
}

function indexLesson(exports) {
  const layers = LAYERS.map((layer) => exports.get(layer));
  const indexed = layers.map(indexLayer);
  const sourceIds = new Set();
  walk(layers, (node) => {
    if (node.type !== "JSXOpeningElement") return;
    if (node.name.name === "Cite") sourceIds.add(literal(attribute(node, "id")));
    if (node.name.name === "Sources") {
      for (const id of attribute(node, "ids")?.elements ?? []) sourceIds.add(literal(id));
    }
  });
  return {
    text: indexed.map((layer) => layer.text).filter(Boolean).join(" "),
    evidence: {
      reviewedOn: literal(property(exports.get("meta"), "reviewedOn")) ?? null,
      layers: indexed.map(({ text, citations }) => [text.length, citations]),
      sourceIds: [...sourceIds],
    },
  };
}

function main() {
  const files = readdirSync(NODES_DIR)
    .filter((f) => f.endsWith(".mdx"))
    .sort();

  const corpus = {};
  const evidence = {};
  let totalChars = 0;
  for (const file of files) {
    const id = file.replace(/\.mdx$/, "");
    const src = readFileSync(join(NODES_DIR, file), "utf8");
    const { text, evidence: indexed } = indexLesson(readLessonExports(src));
    corpus[id] = text;
    evidence[id] = indexed;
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
  const tutorEntries = Object.entries(evidence)
    .map(([id, entry]) => `  "${id}": ${JSON.stringify(entry)},`)
    .join("\n");
  writeFileSync(TUTOR_OUT, `// Generated from lesson MDX by pnpm build:corpus.\nimport type { AuthoredTutorEvidence } from "./evidence";\n\nexport const TUTOR_EVIDENCE: Readonly<Record<string, AuthoredTutorEvidence>> = {\n${tutorEntries}\n};\n`);
  console.log(
    `✓ built search and tutor corpora — ${files.length} nodes, ${totalChars.toLocaleString()} search chars`,
  );
}

main();
