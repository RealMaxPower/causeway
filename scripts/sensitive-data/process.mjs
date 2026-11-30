import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";

const stages = new Set([
  "installation", "gitleaks-version", "pii-check", "input-validation",
  "gitleaks", "pii", "findings-validation", "cleanup",
]);
const reasons = new Set([
  "timeout", "output-limit", "spawn-error", "process-exit", "stderr",
  "invalid-output", "invalid-input", "integrity", "cleanup", "unknown",
]);
const details = new WeakMap();
const MAX_TIMEOUT = 300000;
const MAX_OUTPUT = 33554432;
const MAX_ELAPSED = 86400000;
const message = "Sensitive-data detector failed; publication is blocked.";

// No inherited scanner configuration, Python path, proxy, or credentials.
const environment = Object.freeze({
  PATH: "/usr/bin:/bin", LANG: "C.UTF-8", LC_ALL: "C.UTF-8", TOKENIZERS_PARALLELISM: "false",
});
const validElapsed = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_ELAPSED;

/** Only closed enum values and a bounded duration can cross the CLI boundary. */
export class DetectorFailure extends Error {
  constructor(stage, reason, elapsedMs = 0) {
    super(message);
    const valid = stages.has(stage) && reasons.has(reason) && validElapsed(elapsedMs);
    const safe = Object.freeze(valid
      ? { stage, reason, elapsedMs: Math.floor(elapsedMs) }
      : { stage: "input-validation", reason: "invalid-input", elapsedMs: 0 });
    details.set(this, safe);
    for (const [key, value] of Object.entries(safe)) {
      Object.defineProperty(this, key, { value, enumerable: true });
    }
    Object.freeze(this);
  }
}

/** Never inspect arbitrary error properties, messages, causes, or stacks. */
export function emitDetectorDiagnostic(error) {
  const safe = details.get(error) ?? { stage: "input-validation", reason: "unknown", elapsedMs: 0 };
  process.stderr.write(JSON.stringify({ event: "privacy-detector-failure", ...safe }) + "\n");
}

/** Timing output cannot carry filenames, match data, or arbitrary caller fields. */
export function emitDetectorTiming(stage, elapsedMs) {
  if (!stages.has(stage) || !validElapsed(elapsedMs)) throw new DetectorFailure("input-validation", "invalid-input");
  process.stderr.write(JSON.stringify({ event: "privacy-detector-timing", stage, elapsedMs: Math.floor(elapsedMs) }) + "\n");
}

/**
 * Run one detector with bounded time and combined stdout/stderr bytes.
 * Ordinary exit codes and stderr presence are returned for caller interpretation:
 * Gitleaks, for example, legitimately returns 1 when it finds a candidate.
 */
export async function executeDetector(command, args, options = {}) {
  let cwd, input, timeout, maxOutput, stage;
  try {
    ({ cwd, input, timeout = MAX_TIMEOUT, maxOutput = MAX_OUTPUT, stage } = options);
    // The pinned toolchain supports these POSIX hosts. Windows cannot provide
    // equivalent group termination here, so it must fail before spawning.
    if (!["darwin", "linux"].includes(process.platform) ||
        !stages.has(stage) || typeof command !== "string" || !command || command.includes("\0") ||
        !Array.isArray(args) || !args.every((arg) => typeof arg === "string" && !arg.includes("\0")) ||
        (cwd !== undefined && (typeof cwd !== "string" || cwd.includes("\0"))) ||
        (input !== undefined && typeof input !== "string" && !Buffer.isBuffer(input) && !(input instanceof Uint8Array)) ||
        !Number.isSafeInteger(timeout) || timeout <= 0 || timeout > MAX_TIMEOUT ||
        !Number.isSafeInteger(maxOutput) || maxOutput <= 0 || maxOutput > MAX_OUTPUT) {
      throw new DetectorFailure("input-validation", "invalid-input");
    }
  } catch {
    throw new DetectorFailure("input-validation", "invalid-input");
  }

  const started = performance.now();
  return new Promise((resolve, reject) => {
    let child, timer, groupId, settled = false, outputBytes = 0, hasStderr = false;
    const stdout = [];
    const elapsed = () => Math.max(0, Math.floor(performance.now() - started));
    const closePipes = () => {
      child?.stdin?.destroy();
      child?.stdout?.destroy();
      child?.stderr?.destroy();
    };
    const killGroup = () => {
      const ownedGroup = groupId;
      groupId = undefined;
      if (ownedGroup === undefined) return true;
      try { process.kill(-ownedGroup, "SIGKILL"); return true; }
      catch (error) { return error.code === "ESRCH"; }
    };
    const groupRemains = () => {
      if (groupId === undefined) return false;
      try { process.kill(-groupId, 0); return true; }
      catch (error) {
        if (error.code !== "ESRCH") throw new DetectorFailure(stage, "cleanup", elapsed());
        groupId = undefined;
        return false;
      }
    };
    const fail = (reason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      stdout.length = 0;
      // Signal only the separate group created by this spawn, never an
      // inherited group. Closing pipes also bounds settlement if a descendant
      // escaped the group; these are pinned tools, not arbitrary process trees.
      const cleaned = killGroup();
      closePipes();
      reject(new DetectorFailure(stage, cleaned ? reason : "cleanup", elapsed()));
    };
    try {
      // On supported POSIX hosts detached:true creates a new session whose
      // process-group ID is this child's PID. No unref: the child remains owned.
      child = spawn(command, args, { cwd, env: environment, detached: true, stdio: ["pipe", "pipe", "pipe"] });
      if (Number.isSafeInteger(child.pid) && child.pid > 1 && child.pid !== process.pid) groupId = child.pid;
    } catch {
      fail("spawn-error");
      return;
    }

    const collect = (chunk, isStderr) => {
      if (settled) return;
      outputBytes += chunk.length;
      if (outputBytes > maxOutput) { fail("output-limit"); return; }
      if (isStderr) hasStderr ||= chunk.length > 0;
      else stdout.push(chunk);
    };
    child.stdout.on("data", (chunk) => collect(chunk, false));
    child.stderr.on("data", (chunk) => collect(chunk, true));
    child.stdout.on("error", () => fail("invalid-output"));
    child.stderr.on("error", () => fail("invalid-output"));
    child.on("error", () => fail("spawn-error"));
    child.once("exit", (code) => {
      if (settled) return;
      if (!Number.isInteger(code) || code < 0) { fail("process-exit"); return; }
      // A direct child exiting successfully is insufficient if background
      // descendants survive it, whether or not they still hold our pipes.
      try { if (groupRemains()) fail("cleanup"); }
      catch { fail("cleanup"); }
    });
    // A detector can exit before consuming its input. Its close status decides
    // the result, while the deadline still bounds a child that never exits.
    child.stdin.on("error", () => {});
    child.once("close", (code) => {
      if (settled) return;
      if (!Number.isInteger(code) || code < 0) { fail("process-exit"); return; }
      settled = true;
      clearTimeout(timer);
      const result = { code, stdout: Buffer.concat(stdout).toString("utf8"), hasStderr, outputBytes };
      stdout.length = 0;
      closePipes();
      resolve(result);
    });
    timer = setTimeout(() => fail("timeout"), timeout);
    try { child.stdin.end(input); } catch { fail("invalid-input"); }
  });
}
