import { createProcessor } from "@mdx-js/mdx";

const parser = createProcessor();

export function readLessonExports(source) {
  const statements = parser.parse(source).children
    .filter((child) => child.type === "mdxjsEsm")
    .flatMap((child) => child.data.estree.body);
  return new Map(statements
    .filter((statement) => statement.type === "ExportNamedDeclaration")
    .flatMap((statement) => statement.declaration?.declarations ?? [])
    .map((declaration) => [declaration.id.name, declaration.init]));
}
