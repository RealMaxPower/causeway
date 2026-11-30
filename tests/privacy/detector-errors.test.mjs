import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const source = fileURLToPath(new URL("../../scripts/sensitive-data/", import.meta.url));
const canary = ["private", "detector", "fixture"].join("-");
const genericMessage = "Sensitive-data detector failed; publication is blocked.";
const hash = (value) => createHash("sha256").update(value).digest("hex");
const input = { id: "synthetic-record", path: `synthetic/${canary}.txt`, content: canary, sha256: hash(canary) };

// Only installation discovery is replaced, inside a disposable module fixture.
// The real detector pipeline and subprocess runner are copied without changes.
async function fixture(t, responses) {
  const root = await fs.mkdtemp(join(tmpdir(), "causeway-detector-errors-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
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
            maxRecords: 12000, maxRecordBytes: 2097152, maxTotalBytes: 67108864,
            timeoutMs: 300000, maxOutputBytes: 33554432,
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
      process.stdin.on("end", () => {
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

function assertSafe(f, error, stage, reason) {
  assert.ok(error instanceof f.DetectorFailure);
  assert.equal(error.message, genericMessage);
  assert.equal(error.stage, stage);
  assert.equal(error.reason, reason);
  assert.ok(Number.isSafeInteger(error.elapsedMs) && error.elapsedMs >= 0);
  assert.equal(error.cause, undefined);
  f.emitDetectorDiagnostic(error);
  const serialized = f.output.join("") + JSON.stringify(error);
  assert.ok(!serialized.includes(canary));
  assert.ok(!serialized.includes(f.root));
  const events = f.output.map((line) => JSON.parse(line));
  for (const event of events) {
    assert.deepEqual(Object.keys(event), event.event === "privacy-detector-failure"
      ? ["event", "stage", "reason", "elapsedMs"] : ["event", "stage", "elapsedMs"]);
  }
  assert.deepEqual(events.at(-1), { event: "privacy-detector-failure", stage, reason, elapsedMs: error.elapsedMs });
  return true;
}

const failures = [
  ["Gitleaks exit 1 without candidates", "gitleaks", { code: 1 }, "gitleaks", "invalid-output"],
  ["Gitleaks stderr", "gitleaks", { stderr: canary }, "gitleaks", "stderr"],
  ["Gitleaks nonzero error exit", "gitleaks", { code: 7, stdout: canary }, "gitleaks", "process-exit"],
  ["Gitleaks malformed JSON", "gitleaks", { stdout: canary }, "gitleaks", "invalid-output"],
  ["Python nonzero exit", "pii", { code: 7, stdout: canary }, "pii", "process-exit"],
  ["Python stderr", "pii", { stderr: canary }, "pii", "stderr"],
  ["Python malformed JSON", "pii", { stdout: canary }, "pii", "invalid-output"],
  ["Python non-array output", "pii", { stdout: "{}" }, "pii", "invalid-output"],
  ["Python invalid finding", "pii", { invalidFinding: true }, "findings-validation", "invalid-output"],
];
for (const [name, tool, response, stage, reason] of failures) {
  test(`${name} rejects the complete scan with a redacted stage and reason`, async (t) => {
    // Python failures must not return an already-produced Gitleaks candidate.
    const f = await fixture(t, { gitleaks: { code: 1, finding: true }, [tool]: response });
    await assert.rejects(f.scanTextRecords([input], { root: f.root }),
      (error) => assertSafe(f, error, stage, reason));
  });
}

test("Gitleaks exit 1 with a valid candidate succeeds and discards raw match fields", async (t) => {
  const f = await fixture(t, { gitleaks: { code: 1, finding: true } });
  const findings = await f.scanTextRecords([input], { root: f.root });
  assert.deepEqual(findings, [{ recordId: input.id, detector: "gitleaks", rule: "generic-api-key", line: 1,
    fingerprint: hash(`${input.sha256}:gitleaks:generic-api-key:1:1:1:7`) }]);
  assert.ok(!JSON.stringify(findings).includes(canary));
  assert.ok(!f.output.join("").includes(canary));
});

for (const primaryFailure of [false, true]) {
  test(`cleanup failure ${primaryFailure ? "preserves a prior detector failure" : "blocks an otherwise successful scan"}`, async (t) => {
    const f = await fixture(t, primaryFailure ? { pii: { stdout: canary } } : {});
    const originalRm = fs.rm;
    const pending = [];
    // This Node test process owns the fault injection. Production modules and
    // exports stay unchanged, and only this scan's temporary cleanup is denied.
    fs.rm = async (path, options) => {
      if (basename(path).startsWith("causeway-sensitive-")) {
        pending.push(path);
        throw new Error(canary);
      }
      return originalRm(path, options);
    };
    syncBuiltinESMExports();
    try {
      await assert.rejects(f.scanTextRecords([input], { root: f.root }), (error) =>
        assertSafe(f, error, primaryFailure ? "pii" : "cleanup", primaryFailure ? "invalid-output" : "cleanup"));
      const failures = f.output.map((line) => JSON.parse(line)).filter((event) => event.event === "privacy-detector-failure");
      assert.deepEqual(failures.map(({ stage, reason }) => ({ stage, reason })), primaryFailure
        ? [{ stage: "cleanup", reason: "cleanup" }, { stage: "pii", reason: "invalid-output" }]
        : [{ stage: "cleanup", reason: "cleanup" }]);
      assert.equal(pending.length, 1);
    } finally {
      fs.rm = originalRm;
      syncBuiltinESMExports();
      await Promise.all(pending.map((path) => originalRm(path, { recursive: true, force: true })));
    }
  });
}
