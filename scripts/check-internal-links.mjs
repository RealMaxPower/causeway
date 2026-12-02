#!/usr/bin/env node
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createProcessor } from "@mdx-js/mdx";
import { assessmentId, DEFAULT_ASSESSMENT_KEY, isEvidenceDate } from "../lib/learning.ts";
import { SOURCES } from "../lib/sources.ts";
import { TRACK_ORDER, TRACKS } from "../lib/tracks.ts";

const parser = createProcessor();
const layers = [1, 2, 3];
const nodeRef = /\/nodes\/([A-Za-z0-9_-]+)/g;
const text = (value) => typeof value === "string" && value.trim().length > 0;
const literal = (node) => node?.type === "Literal" ? node.value : undefined;

function literalObject(node) {
  if (node?.type !== "ObjectExpression" || node.properties.some((prop) => prop.type !== "Property" || prop.computed)) {
    return false;
  }
  const keys = node.properties.map((prop) => String(prop.key.name ?? prop.key.value));
  return new Set(keys).size === keys.length;
}

function property(object, key) {
  return object?.properties?.find((item) => item.type === "Property" && !item.computed &&
    (item.key.name ?? item.key.value) === key)?.value;
}

function attribute(element, name) {
  const attr = element.attributes.find((item) => item.type === "JSXAttribute" && item.name.name === name);
  if (!attr) return undefined;
  return attr.value?.type === "JSXExpressionContainer"
    ? attr.value.expression
    : attr.value ?? { type: "Literal", value: true };
}

function walk(node, visit) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
  } else if (node && typeof node.type === "string") {
    visit(node);
    for (const child of Object.values(node)) walk(child, visit);
  }
}

export function validateLesson(source, { id, nodeIds, sourceIds, ready = true }) {
  const issues = [];
  const report = (message, node) => issues.push({ line: node?.loc?.start.line, message });
  let doc;
  try {
    doc = parser.parse(source);
  } catch (error) {
    return [{ line: error.line, message: "MDX could not be parsed." }];
  }

  const statements = doc.children
    .filter((child) => child.type === "mdxjsEsm")
    .flatMap((child) => child.data.estree.body);
  const exports = new Map(statements
    .filter((statement) => statement.type === "ExportNamedDeclaration")
    .flatMap((statement) => statement.declaration?.declarations ?? [])
    .map((declaration) => [declaration.id.name, declaration.init]));
  const meta = exports.get("meta");
  if ((ready || exports.has("meta")) && !literalObject(meta)) {
    report("Export a literal meta object.", meta);
  }
  for (const layer of layers) {
    const name = `L${layer}Body`;
    if (!ready && !exports.has(name)) continue;
    const body = exports.get(name);
    if (body?.type !== "JSXElement" || body.openingElement.name.name !== `L${layer}`) {
      report(`${name} must export an L${layer} element.`, body);
    } else if (!text(literal(attribute(body.openingElement, "title"))) ||
      attribute(body.openingElement, "time") !== undefined) {
      report(`L${layer} needs a title and uses timing from the catalog.`, body);
    }
  }

  function checkIds(array, known, label) {
    if (array.type !== "ArrayExpression") {
      report(`${label} must be a literal array of IDs.`, array);
      return;
    }
    const ids = array.elements.map(literal);
    if (ids.some((ref) => !text(ref) || !known.has(ref))) {
      report(`${label} references an unknown ID.`, array);
    }
  }

  const related = property(meta, "relatedNodes");
  if (related) checkIds(related, nodeIds, "meta.relatedNodes");
  const prereq = property(meta, "prereq");
  if (prereq && (!nodeIds.has(literal(prereq)) || literal(prereq) === id)) {
    report("meta.prereq must name another registered lesson.", prereq);
  }
  const reviewed = property(meta, "reviewedOn");
  if (reviewed && !isEvidenceDate(literal(reviewed))) report("meta.reviewedOn requires a valid ISO date.", reviewed);
  for (const [link, ref] of source.matchAll(nodeRef)) {
    if (!nodeIds.has(ref.toUpperCase())) report(`Unknown lesson link ${link}.`);
  }

  const assessments = new Set();
  let checkCount = 0;
  walk(layers.map((layer) => exports.get(`L${layer}Body`)), (node) => {
    if (node.type !== "JSXOpeningElement") return;
    if (node.name.name === "Cite") {
      if (!sourceIds.has(literal(attribute(node, "id")))) report("Cite references an unknown source.", node);
      const asOf = attribute(node, "asOf");
      if (asOf && !isEvidenceDate(literal(asOf))) report("Cite.asOf requires a valid ISO date.", asOf);
    }
    if (node.name.name === "Sources") {
      const ids = attribute(node, "ids");
      if (ids) checkIds(ids, sourceIds, "Sources.ids");
    }
    if (node.name.name !== "Check") return;
    checkCount++;
    const key = attribute(node, "assessmentKey");
    const value = key ? literal(key) : DEFAULT_ASSESSMENT_KEY;
    const stableId = typeof value === "string" ? assessmentId(id, value) : null;
    if (!stableId || assessments.has(stableId)) {
      report("Each Check needs a unique, versioned assessment key within its lesson.", node);
    } else {
      assessments.add(stableId);
    }
    const options = attribute(node, "options");
    const choices = options?.type === "ArrayExpression" ? options.elements : [];
    const labels = choices.map((choice) => literal(property(choice, "label")));
    const correct = choices.map((choice) => property(choice, "correct"));
    if (!text(literal(attribute(node, "question"))) || labels.length < 2 || choices.some((choice) => !literalObject(choice)) ||
      labels.some((label) => !text(label)) ||
      new Set(labels.map((label) => label?.trim().toLowerCase())).size !== labels.length ||
      choices.some((choice) => !text(literal(property(choice, "explain")))) ||
      correct.some((flag) => flag && typeof literal(flag) !== "boolean") ||
      correct.filter((flag) => literal(flag) === true).length !== 1) {
      report("Check needs a question, distinct explained options, and exactly one correct answer.", node);
    }
  });
  if (ready && checkCount === 0) report("A ready lesson needs at least one Check.");
  return issues;
}

function main() {
  const directory = new URL("../content/nodes/", import.meta.url);
  const files = readdirSync(directory).filter((file) => file.endsWith(".mdx"));
  const nodes = TRACK_ORDER.flatMap((letter) => TRACKS[letter].nodes);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const nodeIds = new Set(byId.keys());
  const sourceIds = new Set(Object.keys(SOURCES));
  const fileIds = new Set(files.map((file) => file.slice(0, -4)));
  const failures = [];
  if (nodeIds.size !== nodes.length) failures.push("The lesson catalog contains duplicate IDs.");
  for (const node of nodes) {
    if (!/^[A-H][1-9]\d{0,2}$/.test(node.id) ||
      !layers.every((layer) => Number.isSafeInteger(node.layerSeconds?.[layer]) && node.layerSeconds[layer] > 0) ||
      !text(node.learningObjective) || !text(node.interactionObjective)) {
      failures.push(`${node.id} needs a valid ID, positive layer times, and both objectives.`);
    }
    if (node.status === "ready" && !fileIds.has(node.id)) failures.push(`${node.id} has no lesson file.`);
  }
  for (const file of files) {
    const id = file.slice(0, -4);
    if (!byId.has(id)) {
      failures.push(`${file} is missing from the lesson catalog.`);
      continue;
    }
    const lesson = readFileSync(new URL(file, directory), "utf8");
    const issues = validateLesson(lesson, {
      id, nodeIds, sourceIds, ready: byId.get(id).status === "ready",
    });
    for (const { line, message } of issues) failures.push(`${file}${line ? `:${line}` : ""} ${message}`);
  }
  for (const [key, source] of Object.entries(SOURCES)) {
    const url = URL.parse(source.url);
    if (source.id !== key || !/^[a-z0-9-]+$/.test(key) || !text(source.title) ||
      !url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      failures.push(`Invalid canonical source entry ${key}.`);
    }
  }

  for (const issue of failures) console.error(`[FAIL] ${issue}`);
  console.log(`Checked ${files.length} lessons and ${sourceIds.size} sources. ${failures.length} issues.`);
  process.exitCode = failures.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
