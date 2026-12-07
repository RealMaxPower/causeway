import { createProcessor } from "@mdx-js/mdx";

const parser = createProcessor();

export const literal = (node) => node?.type === "Literal" ? node.value : undefined;

export function property(object, key) {
  return object?.properties?.find((item) => item.type === "Property" && !item.computed &&
    (item.key.name ?? item.key.value) === key)?.value;
}

export function attribute(element, name) {
  const attr = element.attributes.find((item) => item.type === "JSXAttribute" && item.name.name === name);
  if (!attr) return undefined;
  return attr.value?.type === "JSXExpressionContainer"
    ? attr.value.expression
    : attr.value ?? { type: "Literal", value: true };
}

export function walk(node, visit) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
  } else if (node && typeof node.type === "string") {
    visit(node);
    for (const child of Object.values(node)) walk(child, visit);
  }
}

export function readLessonExports(source) {
  const statements = parser.parse(source).children
    .filter((child) => child.type === "mdxjsEsm")
    .flatMap((child) => child.data.estree.body);
  return new Map(statements
    .filter((statement) => statement.type === "ExportNamedDeclaration")
    .flatMap((statement) => statement.declaration?.declarations ?? [])
    .map((declaration) => [declaration.id.name, declaration.init]));
}
