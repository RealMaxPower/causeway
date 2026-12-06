import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { fixture, canary } from "./detector-fixture.mjs";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const record = (id, content, path = `synthetic/${id}.txt`) => ({ id, path, content, sha256: hash(content) });
const mib = 1024 * 1024;
const exec = promisify(execFile);
const policyPath = "scripts/sensitive-data/policy.json";

// A synthetic Python replacement records exactly what the unchanged production
// detector sends. It emits independently reproducible whole-record offsets.
const workerSource = String.raw`
  const {createHash} = require("node:crypto");
  const hash = value => createHash("sha256").update(value).digest("hex");
  const records = JSON.parse(input), config = responses.pii ?? {};
  fs.writeFileSync(path.join(__dirname, "worker-" + process.pid + ".json"), JSON.stringify({
    pid: process.pid, payloadBytes: Buffer.byteLength(input), records: records.map(record => ({
      id: record.id, path: record.path, sha256: record.sha256, actualSha256: hash(record.content),
      bytes: Buffer.byteLength(record.content), machinePolicy: record.machinePolicy,
      machineGitNer: record.machineGitNer, machineGitPhone: record.machineGitPhone,
    })),
  }));
  if (config.lateFailure && records.some(record => record.id === "fail")) {
    for (let attempt = 0; attempt < 300 && !fs.existsSync(path.join(__dirname, "completed.json")); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    if (!fs.existsSync(path.join(__dirname, "completed.json"))) process.exit(8);
    await new Promise(resolve => setTimeout(resolve, 100));
    process.stdout.write(config.canary);
    return;
  }
  if (config.failure && records.some(record => record.id === "hang")) {
    const child = require("node:child_process").spawn(process.execPath,
      ["-e", "setInterval(() => {}, 1000)"], {stdio: "ignore"});
    child.once("spawn", () => fs.writeFileSync(path.join(__dirname, "hanging.json"),
      JSON.stringify({parent: process.pid, child: child.pid})));
    setInterval(() => {}, 1000);
    return;
  }
  if (config.failure && records.some(record => record.id === "fail")) {
    for (let attempt = 0; attempt < 300 && !fs.existsSync(path.join(__dirname, "hanging.json")); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    if (!fs.existsSync(path.join(__dirname, "hanging.json"))) process.exit(8);
    const finding = {recordId: records[0].id, detector: "presidio", rule: "EMAIL_ADDRESS", line: 1, fingerprint: "a".repeat(64)};
    if (config.failure === "exit") { process.stdout.write("[]"); process.exitCode = 7; return; }
    if (config.failure === "stderr") { process.stderr.write(config.canary); process.stdout.write("[]"); return; }
    if (config.failure === "json") { process.stdout.write(config.canary); return; }
    if (config.failure === "array") { process.stdout.write("{}"); return; }
    if (config.failure === "foreign") finding.recordId = "hang";
    if (config.failure === "detector") finding.detector = "gitleaks";
    if (config.failure === "rule") finding.rule = "UNKNOWN_RULE";
    if (config.failure === "finding") finding.fingerprint = config.canary;
    process.stdout.write(JSON.stringify([finding]));
    return;
  }
  if (records.some(record => record.id === config.delayId)) await new Promise(resolve => setTimeout(resolve, 80));
  const findings = [];
  for (const record of [...records].reverse()) {
    for (const marker of ["second-marker", "first-marker"]) {
      const index = record.content.indexOf(marker);
      if (index < 0) continue;
      const prefix = record.content.slice(0, index), start = [...prefix].length, end = start + marker.length;
      findings.push({recordId: record.id, detector: "presidio", rule: "EMAIL_ADDRESS",
        line: prefix.split("\n").length,
        fingerprint: hash([record.sha256, "presidio", "EMAIL_ADDRESS", start, end].join(":"))});
    }
  }
  process.stdout.write(JSON.stringify(findings), () => {
    if (config.lateFailure) fs.writeFileSync(path.join(__dirname, "completed.json"), JSON.stringify({findings: findings.length}));
  });
`;

const setup = (t, config = {}, limits = {}, beforeCleanup) => fixture(t, { pii: config }, { piiSource: workerSource, limits, beforeCleanup });
async function receipts(f) {
  const names = (await readdir(f.root)).filter(name => /^worker-\d+\.json$/.test(name));
  return Promise.all(names.map(async name => JSON.parse(await readFile(join(f.root, name), "utf8"))));
}
function expected(record, marker, start, line) {
  return { recordId: record.id, detector: "presidio", rule: "EMAIL_ADDRESS", line,
    fingerprint: hash([record.sha256, "presidio", "EMAIL_ADDRESS", start, start + marker.length].join(":")) };
}
function canonicalRecord(value) {
  return { ...value, machinePolicy: false, machineGitNer: false, machineGitPhone: false };
}

// Includes a marker at the former Python overlap boundary, Unicode, and CRLF.
// The integration contract is complete-record delivery; Python's actual NLP
// overlap behavior has its own independently calculated oracle tests.
const prefix = "\ufeffπ 🌊\r\n";
const largeText = prefix + "x".repeat(48990) + "first-marker\nsecond-marker" + "x".repeat(530000);

test("two workers preserve complete bytes, derived flags, candidate identities and original record order", async (t) => {
  const f = await setup(t, { delayId: "copy-one" });
  const policy = JSON.stringify({ version: 2, exceptions: [], artifacts: [] });
  const inputs = [
    record("small", "first-marker"), record("copy-one", largeText), record("policy", policy, policyPath),
    record("copy-two", largeText), record("path:" + hash(policyPath), policyPath, policyPath),
    record("metadata:oid", "parent " + "a".repeat(40) + "\n", "@git/commit/header/parent"),
    { ...record("forged", "second-marker"), machinePolicy: true, machineGitNer: true, machineGitPhone: true },
  ];
  const findings = await f.scanTextRecords(inputs, { root: f.root });
  const batches = await receipts(f);
  assert.equal(batches.length, 2, "the large multi-record scan must actually execute two workers");
  assert.notEqual(batches.findIndex(batch => batch.records.some(r => r.id === "copy-one")),
    batches.findIndex(batch => batch.records.some(r => r.id === "copy-two")), "equal large records belong to different workers");
  const delivered = batches.flatMap(batch => batch.records);
  assert.equal(delivered.length, inputs.length);
  assert.deepEqual(delivered.map(r => r.id).sort(), inputs.map(r => r.id).sort());
  for (const input of inputs) {
    const actual = delivered.find(r => r.id === input.id);
    assert.equal(actual.path, input.path);
    assert.equal(actual.sha256, input.sha256);
    assert.equal(actual.actualSha256, input.sha256, "content must not be trimmed, normalized or split");
    assert.equal(actual.bytes, Buffer.byteLength(input.content));
    assert.equal(actual.machinePolicy, input.id === "policy");
    assert.equal(actual.machineGitNer, input.id === "metadata:oid");
    assert.equal(actual.machineGitPhone, input.id === "metadata:oid");
  }
  // Six code points precede the padding, despite the astral character's two
  // UTF-16 units. This expectation does not use the child's offset algorithm.
  const first = 6 + 48990, second = first + "first-marker\n".length;
  assert.deepEqual(findings, [expected(inputs[0], "first-marker", 0, 1),
    expected(inputs[1], "second-marker", second, 3), expected(inputs[1], "first-marker", first, 2),
    expected(inputs[3], "second-marker", second, 3), expected(inputs[3], "first-marker", first, 2),
    expected(inputs[6], "second-marker", 0, 1)]);
  assert.equal(findings[1].fingerprint, findings[3].fingerprint, "same-content records retain distinct findings with equal fingerprints");
});

for (const [name, inputs, workers] of [
  ["empty", [], 0],
  ["small multi-record", [record("a", "first-marker"), record("b", "second-marker")], 1],
  ["large single-record", [record("single", "x".repeat(mib + 1))], 1],
  ["below parallel threshold", [record("a", "x".repeat(mib / 2)), record("b", "x".repeat(mib / 2 - 1))], 1],
  ["exact parallel threshold", [record("a", "x".repeat(mib / 2)), record("b", "x".repeat(mib / 2))], 2],
]) {
  test(`${name} input uses the bounded worker count`, async (t) => {
    const f = await setup(t);
    await f.scanTextRecords(inputs, { root: f.root });
    assert.equal((await receipts(f)).length, workers);
    assert.ok(f.output.some(line => JSON.parse(line).stage === "pii-check"), "tool checks remain required even for empty input");
  });
}

const invalidInputs = [
  ["record count", [record("a", "a"), record("b", "b")], { maxRecords: 1 }],
  ["aggregate content bytes", [record("a", "x".repeat(6)), record("b", "x".repeat(6))], { maxTotalBytes: 10 }],
  ["per-record bytes", [record("a", "xxxx")], { maxRecordBytes: 3 }],
  ["cross-bucket duplicate IDs", [record("same", largeText), record("same", largeText)], {}],
  ["hash mismatch", [{ ...record("a", "text"), sha256: "0".repeat(64) }], {}],
  ["null byte", [record("a", "a\0b")], {}],
  ["lone surrogate", [record("a", "\ud800")], {}],
];
for (const [name, inputs, limits] of invalidInputs) {
  test(`${name} is rejected globally before a worker starts`, async (t) => {
    const f = await setup(t, {}, limits);
    await assert.rejects(f.scanTextRecords(inputs, { root: f.root }), error => {
      assert.equal(error.stage, "input-validation");
      assert.equal(error.reason, "invalid-input");
      return true;
    });
    assert.deepEqual(await receipts(f), []);
  });
}

function atSerializedLimit(extraBytes = 0) {
  const inputs = [record("a", "x".repeat(mib / 2)), record("b", "x".repeat(mib / 2))];
  const current = Buffer.byteLength(JSON.stringify(inputs.map(canonicalRecord)));
  inputs[0].path += "x".repeat(mib * 3 - current + extraBytes);
  assert.equal(Buffer.byteLength(JSON.stringify(inputs.map(canonicalRecord))), mib * 3 + extraBytes);
  return inputs;
}

test("an exact global serialized-input boundary uses one worker without expanding the allowance", async (t) => {
  const f = await setup(t, {}, { maxTotalBytes: mib });
  await f.scanTextRecords(atSerializedLimit(), { root: f.root });
  const batches = await receipts(f);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].payloadBytes, mib * 3);
});

test("aggregate serialized metadata over the original stdin bound cannot be hidden in two workers", async (t) => {
  const f = await setup(t, {}, { maxTotalBytes: mib });
  await assert.rejects(f.scanTextRecords(atSerializedLimit(1), { root: f.root }), error => {
    assert.equal(error.stage, "pii");
    assert.equal(error.reason, "invalid-input");
    return true;
  });
  assert.deepEqual(await receipts(f), []);
});

async function processState(pid) {
  try {
    const { stdout } = await exec("/bin/ps", ["-o", "pgid=,stat=", "-p", String(pid)], { timeout: 1000 });
    const [group, state] = stdout.trim().split(/\s+/);
    return state ? { group: Number(group), running: !state.startsWith("Z") } : null;
  } catch (error) { if (error.code === 1) return null; throw error; }
}

for (const [index, [failure, reason]] of [
  ["exit", "process-exit"], ["stderr", "stderr"], ["json", "invalid-output"], ["array", "invalid-output"],
  ["foreign", "invalid-output"], ["detector", "invalid-output"], ["finding", "invalid-output"],
  ["rule", "invalid-output"],
].entries()) {
  test(`${failure} from worker ${index % 2 + 1} rejects all findings and terminates its hanging peer and descendant`, { timeout: 15000 }, async (t) => {
    let ids;
    const beforeCleanup = async (root) => {
      if (!ids) { try { ids = JSON.parse(await readFile(join(root, "hanging.json"))); } catch { return; } }
      for (const pid of [ids.parent, ids.child]) {
        const state = await processState(pid);
        if (state?.running && state.group === ids.parent) {
          try { process.kill(pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; }
        }
      }
    };
    const f = await setup(t, { failure, canary }, { timeoutMs: 5000 }, beforeCleanup);
    const inputs = [record("fail", largeText), record("hang", largeText)];
    if (index % 2) inputs.reverse();
    await assert.rejects(f.scanTextRecords(inputs, { root: f.root }), error => {
      assert.equal(error.stage, "pii");
      assert.equal(error.reason, reason);
      assert.equal(error.message, "Sensitive-data detector failed; publication is blocked.");
      assert.ok(error.elapsedMs < 4000, "the failure must cancel the peer rather than waiting for its deadline");
      assert.ok(!JSON.stringify(error).includes(canary));
      return true;
    });
    ids = JSON.parse(await readFile(join(f.root, "hanging.json")));
    assert.equal((await receipts(f)).length, 2);
    for (let attempt = 0; attempt < 80; attempt++) {
      if (!(await processState(ids.parent))?.running && !(await processState(ids.child))?.running) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.ok(!(await processState(ids.parent))?.running, "peer worker must terminate");
    assert.ok(!(await processState(ids.child))?.running, "peer descendant must terminate");
    assert.ok(!f.output.join("").includes(canary));
    assert.ok(!f.output.join("").includes(f.root));
  });
}


test("a completed sibling cannot publish partial findings before a later worker rejects", async (t) => {
  const f = await setup(t, { lateFailure: true, canary }, { timeoutMs: 5000 });
  await assert.rejects(f.scanTextRecords([record("good", largeText), record("fail", largeText)], { root: f.root }), error => {
    assert.equal(error.stage, "pii");
    assert.equal(error.reason, "invalid-output");
    return true;
  });
  assert.equal((await receipts(f)).length, 2);
  assert.equal(JSON.parse(await readFile(join(f.root, "completed.json"))).findings, 2);
  assert.ok(!f.output.join("").includes(canary));
});

test("full history accepts complete PII results after the routine deadline", async (t) => {
  const f = await fixture(t, {}, { limits: { timeoutMs: 1000 }, piiSource: `
    const [record] = JSON.parse(input);
    await new Promise(resolve => setTimeout(resolve, 1200));
    process.stdout.write(JSON.stringify([{recordId: record.id, detector: "presidio",
      rule: "EMAIL_ADDRESS", line: 1, fingerprint: "a".repeat(64)}]));
  ` });
  const inputs = [record("history", "Synthetic history fixture.")];
  await assert.rejects(f.scanTextRecords(inputs, { root: f.root }), { stage: "pii", reason: "timeout" });
  const findings = await f.scanTextRecords(inputs, { root: f.root, fullHistory: true });
  assert.deepEqual(findings, [{ recordId: "history", detector: "presidio", rule: "EMAIL_ADDRESS", line: 1, fingerprint: "a".repeat(64) }]);
});
