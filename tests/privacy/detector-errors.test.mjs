import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { basename } from "node:path";
import { fixture, canary } from "./detector-fixture.mjs";

const genericMessage = "Sensitive-data detector failed; publication is blocked.";
const hash = (value) => createHash("sha256").update(value).digest("hex");
const input = { id: "synthetic-record", path: `synthetic/${canary}.txt`, content: canary, sha256: hash(canary) };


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
  ["Python invalid finding", "pii", { invalidFinding: true }, "pii", "invalid-output"],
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
