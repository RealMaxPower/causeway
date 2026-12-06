import { createHash, randomUUID } from "node:crypto";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { verifyInstallation } from "./installation.mjs";
import { isPolicyPath, parsePolicy } from "./policy.mjs";
import { classifyGitMachineFields } from "./machine-fields.mjs";
import { isKnownRule } from "./rules.mjs";
import {
  DetectorFailure, createDetectorScope, createFullHistoryPiiScope, executeDetector, emitDetectorDiagnostic, emitDetectorTiming,
} from "./process.mjs";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const fail = () => new Error("Sensitive-data detector failed; publication is blocked.");

/** Keep failure diagnostics independent of input, paths, and subprocess streams. */
async function timed(stage, reason, operation) {
  const started = performance.now();
  try {
    const result = await operation(() => performance.now() - started);
    emitDetectorTiming(stage, performance.now() - started);
    return result;
  } catch (error) {
    if (error instanceof DetectorFailure) throw error;
    throw new DetectorFailure(stage, reason, performance.now() - started);
  }
}

async function checkTools(tools) {
  await timed("gitleaks-version", "invalid-output", async (elapsed) => {
    const version = await executeDetector(tools.gitleaks, ["version"], { cwd: tools.tools, timeout: 15000, stage: "gitleaks-version" });
    if (version.code !== 0) throw new DetectorFailure("gitleaks-version", "process-exit", elapsed());
    if (version.hasStderr) throw new DetectorFailure("gitleaks-version", "stderr", elapsed());
    if (version.stdout.trim() !== tools.manifest.gitleaks.version) throw fail();
  });
  return timed("pii-check", "invalid-output", async (elapsed) => {
    const check = await executeDetector(tools.python, ["-I", "-B", path.join(tools.scripts, "pii_scan.py"), "--check"], { cwd: tools.tools, stage: "pii-check" });
    if (check.code !== 0) throw new DetectorFailure("pii-check", "process-exit", elapsed());
    if (check.hasStderr) throw new DetectorFailure("pii-check", "stderr", elapsed());
    const reported = JSON.parse(check.stdout);
    if (reported.presidio !== tools.manifest.presidio || reported.spacy !== tools.manifest.spacy || reported.model !== tools.manifest.model.version) throw fail();
    return { gitleaks: tools.manifest.gitleaks.version, presidio: reported.presidio, spacy: reported.spacy, model: reported.model };
  });
}

/** Verify pinned tools without inspecting repository content. */
export async function verifyTools(root) {
  const tools = await timed("installation", "integrity", () => verifyInstallation(root));
  return checkTools(tools);
}

function validateRecords(records, limits) {
  if (!Array.isArray(records) || records.length > limits.maxRecords) throw fail();
  const ids = new Set();
  let total = 0;
  for (const record of records) {
    if (!record || typeof record.id !== "string" || typeof record.path !== "string" || typeof record.content !== "string") throw fail();
    const length = Buffer.byteLength(record.content);
    total += length;
    if (length > limits.maxRecordBytes || total > limits.maxTotalBytes || ids.has(record.id) || hash(record.content) !== record.sha256) throw fail();
    // Nulls and lone UTF-16 surrogates cannot safely be normalized as text.
    if (record.content.includes("\0") || !record.content.isWellFormed()) throw fail();
    ids.add(record.id);
  }
}

function validateFinding(finding, records) {
  if (!finding || !records.has(finding.recordId) || !["gitleaks", "presidio"].includes(finding.detector)
    || typeof finding.rule !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(finding.rule)
    || !isKnownRule(finding.detector, finding.rule)
    || !Number.isInteger(finding.line) || finding.line < 1 || !/^[a-f0-9]{64}$/.test(finding.fingerprint)) throw fail();
  // Copy only whitelisted fields, even if a subprocess changes its output.
  return { recordId: finding.recordId, detector: finding.detector, rule: finding.rule, line: finding.line, fingerprint: finding.fingerprint };
}

function partitionPiiRecords(records) {
  const weighted = records.map((record, index) => ({ record, index, bytes: Buffer.byteLength(record.content) }));
  if (records.length < 2 || weighted.reduce((sum, item) => sum + item.bytes, 0) < 1024 * 1024) return [records];
  const groups = [[], []], sizes = [0, 0];
  // Balance complete records. Text, flags, offsets, and Python chunking stay intact.
  for (const item of weighted.sort((a, b) => b.bytes - a.bytes || a.index - b.index)) {
    const slot = sizes[0] <= sizes[1] ? 0 : 1;
    groups[slot].push(item);
    sizes[slot] += item.bytes;
  }
  return groups.filter((group) => group.length).map((group) =>
    group.sort((a, b) => a.index - b.index).map((item) => item.record));
}

async function scanPiiRecords(records, tools, cwd, fullHistory) {
  const limits = tools.manifest.limits;
  const scope = fullHistory ? createFullHistoryPiiScope(limits.maxOutputBytes)
    : createDetectorScope({ stage: "pii", timeout: limits.timeoutMs, maxOutput: limits.maxOutputBytes });
  const tasks = [];
  try {
    // Python limits the original serialized payload too, including identifiers,
    // paths and JSON escaping. Partitioning cannot multiply that allowance.
    let payload = JSON.stringify(records);
    const inputLimit = limits.maxTotalBytes * 3;
    if (Buffer.byteLength(payload) > inputLimit) throw scope.fail("invalid-input");
    let groups = partitionPiiRecords(records);
    let inputs = groups.length === 1 ? [payload] : groups.map((group) => JSON.stringify(group));
    // Extra array framing at the boundary must not enlarge the aggregate limit
    // or reject a payload that the original single-process scan could accept.
    if (inputs.reduce((sum, input) => sum + Buffer.byteLength(input), 0) > inputLimit) {
      groups = [records];
      inputs = [payload];
    }
    payload = undefined;
    scope.check();
    for (let index = 0; index < groups.length; index++) {
      const group = groups[index], input = inputs[index];
      tasks.push((async () => {
        try {
          const result = await executeDetector(tools.python, ["-I", "-B", path.join(tools.scripts, "pii_scan.py")],
            { cwd, stage: "pii", scope, input });
          scope.check();
          if (result.code !== 0) throw scope.fail("process-exit");
          if (result.hasStderr) throw scope.fail("stderr");
          const parsed = JSON.parse(result.stdout);
          if (!Array.isArray(parsed)) throw scope.fail("invalid-output");
          const ids = new Set(group.map((record) => record.id));
          const findings = parsed.map((finding) => {
            if (finding?.detector !== "presidio") throw scope.fail("invalid-output");
            return validateFinding(finding, ids);
          });
          scope.check();
          return findings;
        } catch (error) {
          throw scope.fail(error instanceof DetectorFailure ? error.reason : "invalid-output");
        }
      })());
    }
    const outcomes = await Promise.allSettled(tasks);
    scope.check();
    if (outcomes.some((outcome) => outcome.status !== "fulfilled")) throw scope.fail("unknown");
    const order = new Map(records.map((record, index) => [record.id, index]));
    // Stable sorting retains each record's original candidate order and keeps
    // identical content with different record IDs as distinct findings.
    const findings = outcomes.flatMap((outcome) => outcome.value)
      .sort((a, b) => order.get(a.recordId) - order.get(b.recordId));
    scope.check();
    return findings;
  } catch (error) {
    throw scope.fail(error instanceof DetectorFailure ? error.reason : "invalid-output");
  } finally {
    // A failed task cancels its peers; settle them before cleaning input files.
    await Promise.allSettled(tasks);
    scope.finish();
  }
}

/** Raw redacted candidates only. Caller applies exact reviewed exceptions. */
export async function scanTextRecords(records, { root, fullHistory = false } = {}) {
  let temporary, failure;
  try {
    const tools = await timed("installation", "integrity", () => verifyInstallation(root));
    const piiRecords = await timed("input-validation", "invalid-input", () => {
      validateRecords(records, tools.manifest.limits);
      // Derive this classification ourselves; never forward caller-supplied flags.
      // The closed schema contains only known enums, digests, and review dates.
      return records.map(({ id, path: filePath, content, sha256 }) => {
        const filenameMetadata = id.startsWith("path:") && content === filePath && sha256 === hash(filePath);
        const machinePolicy = isPolicyPath(filePath) && !filenameMetadata;
        if (machinePolicy) parsePolicy(content);
        return { id, path: filePath, content, sha256, machinePolicy,
          ...classifyGitMachineFields({ id, path: filePath, content }) };
      });
    });
    // Reuse this invocation's verified installation; version and model checks
    // still run before any repository content reaches a detector.
    await checkTools(tools);
    if (!records.length) return [];
    temporary = await mkdtemp(path.join(tmpdir(), "causeway-sensitive-"));
    await chmod(temporary, 0o700);
    const source = path.join(temporary, "input"), ignores = path.join(temporary, "empty-ignores");
    await mkdir(source, { mode: 0o700 });
    await mkdir(ignores, { mode: 0o700 });
    const names = new Map();
    for (const record of records) {
      const name = `${randomUUID()}.txt`;
      names.set(name, record);
      await writeFile(path.join(source, name), record.content, { mode: 0o600, flag: "wx" });
    }
    const config = path.join(temporary, "scanner.toml");
    await writeFile(config, "[extend]\nuseDefault = true\n", { mode: 0o600 });
    const options = { cwd: temporary, timeout: tools.manifest.limits.timeoutMs, maxOutput: tools.manifest.limits.maxOutputBytes };
    const findings = await timed("gitleaks", "invalid-output", async (elapsed) => {
      const leak = await executeDetector(tools.gitleaks, [
        "dir", source, "--config", config, "--gitleaks-ignore-path", ignores,
        "--ignore-gitleaks-allow", "--redact=100", "--no-banner", "--no-color",
        "--log-level", "error", "--report-format", "json", "--report-path", "-",
        "--max-decode-depth", "5", "--max-target-megabytes", "0", "--timeout", "290",
      ], { ...options, stage: "gitleaks" });
      if (![0, 1].includes(leak.code)) throw new DetectorFailure("gitleaks", "process-exit", elapsed());
      if (leak.hasStderr) throw new DetectorFailure("gitleaks", "stderr", elapsed());
      const parsed = JSON.parse(leak.stdout);
      if (!Array.isArray(parsed) || (leak.code === 1 && parsed.length === 0)) throw fail();
      return parsed.map((item) => {
        const record = names.get(path.basename(item.File ?? ""));
        if (!record || !Number.isInteger(item.StartLine) || !Number.isInteger(item.StartColumn)
          || !Number.isInteger(item.EndLine) || !Number.isInteger(item.EndColumn)) throw fail();
        return {
          recordId: record.id, detector: "gitleaks", rule: item.RuleID, line: item.StartLine,
          fingerprint: hash(`${record.sha256}:gitleaks:${item.RuleID}:${item.StartLine}:${item.StartColumn}:${item.EndLine}:${item.EndColumn}`),
        };
      });
    });
    const piiFindings = await timed("pii", "invalid-output", () => scanPiiRecords(piiRecords, tools, temporary, fullHistory));
    return await timed("findings-validation", "invalid-output", () => {
      const ids = new Set(records.map((record) => record.id));
      return [...findings, ...piiFindings].map((finding) => validateFinding(finding, ids));
    });
  } catch (error) {
    failure = error instanceof DetectorFailure ? error : new DetectorFailure("input-validation", "unknown");
    throw failure;
  } finally {
    if (temporary) {
      try {
        await timed("cleanup", "cleanup", () => rm(temporary, { recursive: true, force: true }));
      } catch (cleanupFailure) {
        if (!failure) throw cleanupFailure;
        // Report both safe causes; cleanup must not erase the detector failure.
        emitDetectorDiagnostic(cleanupFailure);
      }
    }
  }
}
