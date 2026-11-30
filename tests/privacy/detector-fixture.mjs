import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const source = fileURLToPath(new URL("../../scripts/sensitive-data/", import.meta.url));
export const canary = ["private", "detector", "fixture"].join("-");

// Only installation discovery is replaced, inside a disposable module fixture.
// The real detector pipeline and subprocess runner are copied without changes.
export async function fixture(t, responses = {}, { limits = {}, piiSource = "", beforeCleanup } = {}) {
  const root = await fs.mkdtemp(join(tmpdir(), "causeway-detector-errors-"));
  t.after(async () => {
    try { await beforeCleanup?.(root); } finally { await fs.rm(root, { recursive: true, force: true }); }
  });
  for (const name of ["detectors.mjs", "process.mjs", "policy.mjs", "rules.mjs", "machine-fields.mjs", "signature-packets.mjs"]) {
    await fs.copyFile(join(source, name), join(root, name));
  }
  await fs.writeFile(join(root, "responses.json"), JSON.stringify(responses));
  await fs.writeFile(join(root, "installation.mjs"), `
    import path from "node:path";
    export async function verifyInstallation(root) {
      return { scripts: root, tools: root, gitleaks: path.join(root, "gitleaks.cjs"),
        python: path.join(root, "python.cjs"), manifest: {
          gitleaks: { version: "synthetic" }, presidio: "synthetic", spacy: "synthetic",
          model: { version: "synthetic" }, limits: {
            maxRecords: ${limits.maxRecords ?? 12000}, maxRecordBytes: ${limits.maxRecordBytes ?? 2097152}, maxTotalBytes: ${limits.maxTotalBytes ?? 67108864},
            timeoutMs: ${limits.timeoutMs ?? 300000}, maxOutputBytes: ${limits.maxOutputBytes ?? 33554432},
          },
        } };
    }
  `);
  const executable = `#!${process.execPath}
    const fs = require("node:fs"), path = require("node:path");
    const responses = JSON.parse(fs.readFileSync(path.join(__dirname, "responses.json"), "utf8"));
    const tool = path.basename(__filename).startsWith("gitleaks") ? "gitleaks" : "pii";
    const args = process.argv.slice(2);
    if (tool === "gitleaks" && args[0] === "version") {
      process.stdout.write("synthetic\\n");
    } else if (tool === "pii" && args.includes("--check")) {
      process.stdout.write(JSON.stringify({ presidio: "synthetic", spacy: "synthetic", model: "synthetic" }));
    } else {
      let input = "";
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", chunk => { input += chunk; });
      process.stdin.on("end", async () => {
        if (tool === "pii" && ${Boolean(piiSource)}) { ${piiSource} return; }
        const response = responses[tool] ?? {};
        let output = response.stdout ?? "[]";
        if (response.finding) {
          const file = fs.readdirSync(args[1])[0];
          output = JSON.stringify([{ File: file, RuleID: "generic-api-key",
            StartLine: 1, StartColumn: 1, EndLine: 1, EndColumn: 7,
            Secret: ${JSON.stringify(canary)}, Match: ${JSON.stringify(canary)} }]);
        }
        if (response.invalidFinding) {
          const records = JSON.parse(input);
          output = JSON.stringify([{ recordId: records[0].id, detector: "presidio",
            rule: "PHONE_NUMBER", line: 1, fingerprint: ${JSON.stringify(canary)} }]);
        }
        if (response.stderr) process.stderr.write(response.stderr);
        process.stdout.write(output);
        process.exitCode = response.code ?? 0;
      });
    }
  `;
  for (const name of ["gitleaks.cjs", "python.cjs"]) {
    await fs.writeFile(join(root, name), executable, { mode: 0o700 });
  }
  const detectors = await import(pathToFileURL(join(root, "detectors.mjs")));
  const runner = await import(pathToFileURL(join(root, "process.mjs")));
  const output = [];
  t.mock.method(process.stderr, "write", (chunk) => { output.push(String(chunk)); return true; });
  return { root, ...detectors, ...runner, output };
}

