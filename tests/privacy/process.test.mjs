import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { getEventListeners } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import { createDetectorScope, DetectorFailure, emitDetectorDiagnostic, emitDetectorTiming, executeDetector } from "../../scripts/sensitive-data/process.mjs";

const exec = promisify(execFile);
const moduleUrl = new URL("../../scripts/sensitive-data/process.mjs", import.meta.url).href;
const sentinel = ["private", "process", "sentinel"].join("-");
const run = (source, options = {}) => executeDetector(process.execPath, ["-e", source], { stage: "pii", ...options });
const safeMessage = "Sensitive-data detector failed; publication is blocked.";

function assertFailure(error, reason, stage = "pii") {
  assert.ok(error instanceof DetectorFailure);
  assert.equal(error.message, safeMessage);
  assert.equal(error.stage, stage);
  assert.equal(error.reason, reason);
  assert.ok(Number.isSafeInteger(error.elapsedMs) && error.elapsedMs >= 0);
  assert.ok(!JSON.stringify(error).includes(sentinel));
  assert.equal(error.cause, undefined);
  return true;
}

test("detector input and UTF-8 output retain exact bytes with the sanitized environment", async (t) => {
  const keys = ["GITLEAKS_CONFIG", "PYTHONPATH", "HTTPS_PROXY", "CAUSEWAY_PROCESS_TEST_SECRET"];
  const previous = keys.map((key) => process.env[key]);
  for (const key of keys) process.env[key] = sentinel;
  t.after(() => keys.forEach((key, index) => {
    if (previous[index] === undefined) delete process.env[key];
    else process.env[key] = previous[index];
  }));
  const result = await run(`
    const keys = ${JSON.stringify(keys)};
    if (keys.some(key => process.env[key] !== undefined) || process.env.PATH !== "/usr/bin:/bin") process.exit(9);
    process.stdin.pipe(process.stdout);
  `, { input: "\ufeffsample €\n" });
  assert.deepEqual(result, { code: 0, stdout: "\ufeffsample €\n", hasStderr: false, outputBytes: Buffer.byteLength("\ufeffsample €\n") });
});

test("ordinary nonzero exits and stderr presence remain caller decisions without returning stderr", async () => {
  const result = await run(`process.stdout.write("[]"); process.stderr.write(${JSON.stringify(sentinel)}); process.exitCode = 1;`);
  assert.deepEqual(result, { code: 1, stdout: "[]", hasStderr: true, outputBytes: 2 + Buffer.byteLength(sentinel) });
  assert.ok(!JSON.stringify(result).includes(sentinel));
});

test("stdout and stderr share one byte limit, including the exact UTF-8 boundary", async () => {
  const exact = await run('process.stdout.write("€"); process.stderr.write("12345");', { maxOutput: 8 });
  assert.deepEqual(exact, { code: 0, stdout: "€", hasStderr: true, outputBytes: 8 });
  await assert.rejects(run('process.stdout.write("12345"); process.stderr.write("6789");', { maxOutput: 8 }),
    (error) => assertFailure(error, "output-limit"));
});

test("deadline kills the child, discards output, and reports a redacted timed failure", async (t) => {
  const temporary = await mkdtemp(join(tmpdir(), "causeway-process-test-"));
  const pidFile = join(temporary, "pid");
  t.after(() => rm(temporary, { recursive: true, force: true }));
  await assert.rejects(run(`
    require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
    process.stdout.write(${JSON.stringify(sentinel)});
    setInterval(() => {}, 1000);
  `, { timeout: 600 }), (error) => {
    assert.ok(error.elapsedMs >= 500 && error.elapsedMs < 3000);
    return assertFailure(error, "timeout");
  });
  const pid = Number(await readFile(pidFile, "utf8"));
  let alive = true;
  for (let attempt = 0; attempt < 40 && alive; attempt += 1) {
    try { process.kill(pid, 0); } catch (error) { if (error.code === "ESRCH") alive = false; else throw error; }
    if (alive) await new Promise((resolve) => setTimeout(resolve, 25));
  }
  if (alive) process.kill(pid, "SIGKILL");
  assert.equal(alive, false, "the timed-out child must be reaped");
});

async function processState(pid) {
  try {
    const { stdout } = await exec("/bin/ps", ["-o", "pgid=,stat=", "-p", String(pid)], { timeout: 1000 });
    const [group, state] = stdout.trim().split(/\s+/);
    return state ? { group: Number(group), running: !state.startsWith("Z") } : null;
  } catch (error) {
    if (error.code === 1) return null;
    throw error;
  }
}

for (const mode of ["timeout", "output-limit", "direct-success"]) {
  test(`${mode} terminates the isolated detector group without affecting a bystander`, async (t) => {
    const temporary = await mkdtemp(join(tmpdir(), "causeway-process-group-"));
    const idsFile = join(temporary, "ids.json");
    const bystander = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000);"], { stdio: "ignore" });
    t.after(async () => {
      if (bystander.exitCode === null && bystander.signalCode === null) {
        const closed = new Promise((resolve) => bystander.once("close", resolve));
        bystander.kill("SIGKILL");
        await closed;
      }
      try {
        const ids = JSON.parse(await readFile(idsFile, "utf8"));
        // If an assertion fails, clean only recorded fixture members that
        // still belong to the isolated group created for this test.
        for (const pid of [ids.parent, ids.child]) {
          const state = await processState(pid);
          if (state?.running && state.group === ids.parent) {
            try { process.kill(pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; }
          }
        }
      } catch (error) { if (error.code !== "ENOENT") throw error; }
      await rm(temporary, { recursive: true, force: true });
    });
    const source = `
      const {spawn} = require("node:child_process");
      const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000);"], {stdio: ["ignore", "inherit", "inherit"]});
      child.once("spawn", () => {
        require("node:fs").writeFileSync(${JSON.stringify(idsFile)}, JSON.stringify({parent: process.pid, child: child.pid}));
        if (${JSON.stringify(mode)} === "direct-success") process.exit(0);
        process.stdout.write(${JSON.stringify(mode)} === "output-limit" ? "x".repeat(64) : ${JSON.stringify(sentinel)});
        setInterval(() => {}, 1000);
      });
    `;
    const started = Date.now();
    await assert.rejects(run(source, { timeout: mode === "timeout" ? 600 : 2000, maxOutput: mode === "output-limit" ? 8 : 1024 }),
      (error) => assertFailure(error, mode === "direct-success" ? "cleanup" : mode));
    assert.ok(Date.now() - started < 3000, "retained descendant pipes must not extend the deadline");
    const ids = JSON.parse(await readFile(idsFile, "utf8"));
    assert.ok(ids.parent > 1 && ids.child > 1 && ids.parent !== process.pid && ids.child !== bystander.pid);
    let remaining = [];
    for (let attempt = 0; attempt < 40; attempt += 1) {
      remaining = (await Promise.all([processState(ids.parent), processState(ids.child)])).filter((state) => state?.running);
      if (remaining.length === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.equal(remaining.length, 0, "both the direct child and inherited-pipe descendant must terminate");
    const survivor = await processState(bystander.pid);
    assert.ok(survivor?.running && survivor.group !== ids.parent, "an unrelated process group must be untouched");
  });
}

test("spawn failures and signal exits never expose command paths or native errors", async () => {
  await assert.rejects(executeDetector("/missing-" + sentinel, [], { stage: "gitleaks" }),
    (error) => assertFailure(error, "spawn-error", "gitleaks"));
  await assert.rejects(run('process.kill(process.pid, "SIGKILL");'),
    (error) => assertFailure(error, "process-exit"));
});

test("early child exit handles a broken input pipe without an unhandled error", async () => {
  const result = await run("process.exit(0);", { input: Buffer.alloc(1024 * 1024, "x") });
  assert.deepEqual(result, { code: 0, stdout: "", hasStderr: false, outputBytes: 0 });
});

test("successful and failed children leave no deadline timer keeping a caller alive", async () => {
  for (const body of [
    'await executeDetector(process.execPath, ["-e", "process.exit(0)"], {stage:"pii",timeout:5000});',
    `try { await executeDetector(${JSON.stringify("/missing-" + sentinel)}, [], {stage:"pii",timeout:5000}); } catch {}`,
  ]) {
    const result = await exec(process.execPath, ["--input-type=module", "-e", `import { executeDetector } from ${JSON.stringify(moduleUrl)}; ${body}`], { timeout: 3000 });
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
  }
});

test("invalid runner options fail closed before spawning", async () => {
  for (const options of [
    { stage: sentinel }, { stage: { toString: () => sentinel } },
    { timeout: 0 }, { timeout: -1 }, { timeout: NaN }, { timeout: Infinity }, { timeout: 300001 }, { timeout: null },
    { maxOutput: 0 }, { maxOutput: 33554433 }, { maxOutput: 1.5 }, { maxOutput: null },
    { input: { secret: sentinel } }, { cwd: 7 },
  ]) {
    await assert.rejects(run("process.exit(0);", options),
      (error) => assertFailure(error, "invalid-input", "input-validation"));
  }
  await assert.rejects(executeDetector(process.execPath, [sentinel, 1], { stage: "pii" }),
    (error) => assertFailure(error, "invalid-input", "input-validation"));
});

test("a scope shares raw UTF-8 stdout and stderr bytes without refunding completed children", async () => {
  const exact = createDetectorScope({ stage: "pii", maxOutput: 8 });
  const results = await Promise.all([
    run('process.stdout.write(Buffer.from([0xe2])); setTimeout(() => {process.stdout.write(Buffer.from([0x82,0xac])); process.stderr.write("12");}, 10);', { scope: exact }),
    run('process.stdout.write("345");', { scope: exact }),
  ]);
  assert.equal(results.reduce((sum, result) => sum + result.outputBytes, 0), 8);
  assert.equal(results[0].stdout, "€");
  assert.equal(results[0].hasStderr, true);
  exact.finish();

  const exceeded = createDetectorScope({ stage: "pii", maxOutput: 8 });
  assert.equal((await run('process.stdout.write("12345");', { scope: exceeded })).outputBytes, 5);
  await assert.rejects(run('process.stderr.write("6789");', { scope: exceeded }),
    (error) => assertFailure(error, "output-limit"));
  assert.throws(() => exceeded.finish(), (error) => assertFailure(error, "output-limit"));

  const simultaneous = createDetectorScope({ stage: "pii", maxOutput: 8 });
  const failures = await Promise.allSettled([
    run('process.stdout.write("12345"); setInterval(() => {}, 1000);', { scope: simultaneous }),
    run('process.stderr.write("6789"); setInterval(() => {}, 1000);', { scope: simultaneous }),
  ]);
  assert.ok(failures.every((result) => result.status === "rejected"));
  assert.equal(failures[0].reason, failures[1].reason);
  assertFailure(failures[0].reason, "output-limit");
  assert.throws(() => simultaneous.finish(), (error) => error === failures[0].reason);
});

test("staggered children share the original deadline after an earlier child completes", async () => {
  const scope = createDetectorScope({ stage: "pii", timeout: 1000 });
  await run('process.exit(0);', { scope });
  await new Promise((resolve) => setTimeout(resolve, 600));
  const secondStarted = performance.now();
  await assert.rejects(run('setInterval(() => {}, 1000);', { scope }), (error) => {
    assert.ok(error.elapsedMs >= 900 && error.elapsedMs < 3000);
    assert.ok(performance.now() - secondStarted < 900, "a later child cannot receive a new full deadline");
    return assertFailure(error, "timeout");
  });
  assert.throws(() => scope.finish(), (error) => assertFailure(error, "timeout"));
});

test("scope checks enforce the deadline after synchronous validation before the timer can run", () => {
  const scope = createDetectorScope({ stage: "pii", timeout: 25 });
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40);
  assert.throws(() => scope.check(), (error) => assertFailure(error, "timeout"));
  assert.throws(() => scope.finish(), (error) => assertFailure(error, "timeout"));
});

test("caller failure terminates both isolated groups and descendants while preserving its safe cause", async (t) => {
  const temporary = await mkdtemp(join(tmpdir(), "causeway-shared-groups-"));
  const files = [join(temporary, "first.json"), join(temporary, "second.json")];
  const bystander = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000);"], { stdio: "ignore" });
  const scope = createDetectorScope({ stage: "pii", timeout: 4000 });
  t.after(async () => {
    scope.fail("cleanup");
    if (bystander.exitCode === null && bystander.signalCode === null) {
      const closed = new Promise((resolve) => bystander.once("close", resolve));
      bystander.kill("SIGKILL");
      await closed;
    }
    for (const file of files) {
      try {
        const ids = JSON.parse(await readFile(file, "utf8"));
        for (const pid of [ids.parent, ids.child]) {
          const state = await processState(pid);
          if (state?.running && state.group === ids.parent) {
            try { process.kill(pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; }
          }
        }
      } catch (error) { if (error.code !== "ENOENT") throw error; }
    }
    await rm(temporary, { recursive: true, force: true });
  });
  const settled = Promise.allSettled(files.map((file) => run(`
    const child = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000);"], {stdio:["ignore","inherit","inherit"]});
    child.once("spawn", () => require("node:fs").writeFileSync(${JSON.stringify(file)}, JSON.stringify({parent:process.pid,child:child.pid})));
    setInterval(() => {}, 1000);
  `, { scope })));
  let ids;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try { ids = await Promise.all(files.map(async (file) => JSON.parse(await readFile(file, "utf8")))); break; }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.equal(ids?.length, 2, "both fixture groups must be running before cancellation");
  const failure = scope.fail("invalid-output");
  assertFailure(failure, "invalid-output");
  assert.equal(scope.fail("stderr"), failure, "peer cancellation cannot replace the primary cause");
  const results = await settled;
  assert.ok(results.every((result) => result.status === "rejected" && result.reason === failure));
  assert.throws(() => scope.finish(), (error) => error === failure);
  let remaining;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    remaining = (await Promise.all(ids.flatMap(({ parent, child }) => [parent, child]).map(processState))).filter((state) => state?.running);
    if (!remaining.length) break;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.equal(remaining.length, 0, "every owned group member must terminate");
  assert.ok((await processState(bystander.pid))?.running, "an unrelated process must survive");
});

test("spawn failure cancels its peer and finish cannot disarm active children", async () => {
  const scope = createDetectorScope({ stage: "pii" });
  const failures = await Promise.allSettled([
    run('setInterval(() => {}, 1000);', { scope }),
    executeDetector("/missing-" + sentinel, [], { stage: "pii", scope }),
  ]);
  assert.ok(failures.every((result) => result.status === "rejected"));
  assert.equal(failures[0].reason, failures[1].reason);
  assertFailure(failures[0].reason, "spawn-error");
  assert.throws(() => scope.finish(), (error) => error === failures[0].reason);

  const active = createDetectorScope({ stage: "pii" });
  const child = run('setInterval(() => {}, 1000);', { scope: active });
  const rejected = assert.rejects(child, (error) => assertFailure(error, "cleanup"));
  assert.throws(() => active.finish(), (error) => assertFailure(error, "cleanup"));
  await rejected;
  await assert.rejects(run('process.exit(0);', { scope: active }), (error) => assertFailure(error, "cleanup"));
});

test("scope identity, limits, compatible options, and concurrency fail closed", async () => {
  for (const options of [{ stage: sentinel }, { stage: "pii", timeout: null }, { stage: "pii", timeout: 300001 },
    { stage: "pii", maxOutput: 33554433 }, { stage: "pii", maxOutput: NaN }]) {
    assert.throws(() => createDetectorScope(options), (error) => assertFailure(error, "invalid-input", "input-validation"));
  }
  const original = createDetectorScope({ stage: "pii" });
  assert.ok(Object.isFrozen(original));
  for (const scope of [{}, Object.create(original), { get signal() { throw new Error(sentinel); } }, null]) {
    await assert.rejects(run('process.exit(0);', { scope }), (error) => assertFailure(error, "invalid-input", "input-validation"));
  }
  original.finish();
  await assert.rejects(run('process.exit(0);', { scope: original }), (error) => assertFailure(error, "invalid-input", "input-validation"));
  assert.throws(() => original.finish(), (error) => assertFailure(error, "invalid-input", "input-validation"));
  for (const extra of [{ timeout: 300000 }, { maxOutput: 33554432 }, { stage: "gitleaks" }]) {
    const scope = createDetectorScope({ stage: "pii" });
    await assert.rejects(run('process.exit(0);', { scope, ...extra }), (error) => assertFailure(error, "invalid-input"));
    assert.throws(() => scope.finish(), (error) => assertFailure(error, "invalid-input"));
  }
  const crowded = createDetectorScope({ stage: "pii" });
  const pending = [run('setInterval(() => {}, 1000);', { scope: crowded }), run('setInterval(() => {}, 1000);', { scope: crowded })];
  pending.push(run('process.exit(0);', { scope: crowded }));
  const results = await Promise.allSettled(pending);
  assert.ok(results.every((result) => result.status === "rejected" && result.reason === results[0].reason));
  assertFailure(results[0].reason, "invalid-input");
  assert.throws(() => crowded.finish(), (error) => error === results[0].reason);
});

test("scope cancellation listeners and deadline timers are released on success and failure", async (t) => {
  const NativeAbortController = globalThis.AbortController;
  const signals = [];
  t.mock.method(globalThis, "AbortController", class extends NativeAbortController {
    constructor() { super(); signals.push(this.signal); }
  });
  const successful = createDetectorScope({ stage: "pii" });
  await run('process.exit(0);', { scope: successful });
  assert.equal(getEventListeners(signals.at(-1), "abort").length, 0);
  successful.finish();
  const failed = createDetectorScope({ stage: "pii" });
  const child = run('setInterval(() => {}, 1000);', { scope: failed });
  const rejected = assert.rejects(child, (error) => assertFailure(error, "invalid-input"));
  failed.fail({ toString() { throw new Error(sentinel); } });
  await rejected;
  assert.equal(getEventListeners(signals.at(-1), "abort").length, 0);
  assert.throws(() => failed.finish(), (error) => assertFailure(error, "invalid-input"));

  for (const body of [
    'await executeDetector(process.execPath,["-e","process.exit(0)"],{stage:"pii",scope}); scope.finish();',
    'const pending=executeDetector(process.execPath,["-e","setInterval(()=>{},1000)"],{stage:"pii",scope}); scope.fail("invalid-output"); try {await pending;} catch {} try {scope.finish();} catch {}',
  ]) {
    const result = await exec(process.execPath, ["--input-type=module", "-e", `import {createDetectorScope,executeDetector} from ${JSON.stringify(moduleUrl)}; const scope=createDetectorScope({stage:"pii",timeout:5000}); ${body}`], { timeout: 3000 });
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
  }
});

test("diagnostics expose only fixed enums and bounded time, never arbitrary errors or getters", (t) => {
  const output = [];
  t.mock.method(process.stderr, "write", (chunk) => { output.push(String(chunk)); return true; });
  const safe = new DetectorFailure("pii", "timeout", 123.9);
  assert.ok(Object.isFrozen(safe));
  emitDetectorDiagnostic(safe);
  emitDetectorDiagnostic(new Error(sentinel));
  emitDetectorDiagnostic({ get stage() { throw new Error(sentinel); }, toJSON: () => sentinel });
  emitDetectorDiagnostic(new DetectorFailure(sentinel, "timeout", 123));
  emitDetectorDiagnostic(new DetectorFailure("pii", sentinel, 123));
  emitDetectorDiagnostic(new DetectorFailure("pii", "timeout", Infinity));
  emitDetectorDiagnostic(Object.create(DetectorFailure.prototype));
  const records = output.map((line) => JSON.parse(line));
  assert.deepEqual(records[0], { event: "privacy-detector-failure", stage: "pii", reason: "timeout", elapsedMs: 123 });
  assert.deepEqual(records.slice(1, 3), Array(2).fill({ event: "privacy-detector-failure", stage: "input-validation", reason: "unknown", elapsedMs: 0 }));
  assert.deepEqual(records.slice(3, 6), Array(3).fill({ event: "privacy-detector-failure", stage: "input-validation", reason: "invalid-input", elapsedMs: 0 }));
  assert.deepEqual(records[6], { event: "privacy-detector-failure", stage: "input-validation", reason: "unknown", elapsedMs: 0 });
  for (const record of records) assert.deepEqual(Object.keys(record), ["event", "stage", "reason", "elapsedMs"]);
  assert.ok(!output.join("").includes(sentinel));
  assert.ok(!output.join("").includes(moduleUrl));
});

test("timing output accepts only declared stages and finite bounded durations", (t) => {
  const output = [];
  t.mock.method(process.stderr, "write", (chunk) => { output.push(String(chunk)); return true; });
  for (const stage of ["installation", "gitleaks-version", "pii-check", "input-validation", "gitleaks", "pii", "findings-validation", "cleanup"]) {
    emitDetectorTiming(stage, 10.8);
    assert.deepEqual(JSON.parse(output.at(-1)), { event: "privacy-detector-timing", stage, elapsedMs: 10 });
  }
  for (const [stage, duration] of [[sentinel, 1], ["pii", -1], ["pii", NaN], ["pii", Infinity], ["pii", 86400001], ["pii", "1"]]) {
    assert.throws(() => emitDetectorTiming(stage, duration), (error) => assertFailure(error, "invalid-input", "input-validation"));
  }
  assert.equal(output.length, 8);
  assert.ok(!output.join("").includes(sentinel));
});
