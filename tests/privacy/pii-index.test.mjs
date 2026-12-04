import test, { before } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { promisify } from "node:util";
import { verifyInstallation } from "../../scripts/sensitive-data/installation.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
let installation;
before(async () => { installation = await verifyInstallation(root); });

async function python(body) {
  const setup = String.raw`
import hashlib, importlib.util, json, sys
spec = importlib.util.spec_from_file_location("scanner", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
assert sys.flags.isolated and sys.dont_write_bytecode
`;
  const { stdout, stderr } = await promisify(execFile)(installation.python,
    ["-I", "-B", "-c", setup + body, path.join(root, "scripts/sensitive-data/pii_scan.py")],
    { cwd: root, env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8", LC_ALL: "C.UTF-8" }, timeout: 30000, maxBuffer: 1048576 });
  assert.equal(stderr, "");
  return JSON.parse(stdout);
}

test("indexed containment matches single-token semantics for adversarial and exhaustive intervals", async () => {
  const result = await python(String.raw`
from itertools import combinations
import random

def check(spans, candidates):
    original = list(spans)
    index = module.span_index(spans)
    assert list(spans) == original
    for start, end in candidates:
        expected = any(left <= start and end <= right for left, right in spans)
        assert module.contains_span(index, start, end) == expected
    return len(candidates)

# Union merging and nearest-start-only lookup both produce incorrect answers.
assert module.contains_span(module.span_index([(0, 100), (10, 11)]), 20, 30)
assert not module.contains_span(module.span_index([(0, 5), (5, 10)]), 4, 6)
assert not module.contains_span(module.span_index([(0, 6), (4, 10)]), 2, 8)
adversarial = [
    ([], [(0, 0), (0, 1), (-1, 0)]),
    ([(0, 100), (10, 11)], [(20, 30), (11, 90), (-1, 1), (99, 101)]),
    ([(0, 6), (4, 10)], [(2, 8), (4, 6), (0, 10), (6, 10)]),
    ([(0, 5), (5, 10)], [(4, 6), (0, 10), (0, 5), (5, 10), (5, 5)]),
    ([(0, 2), (0, 10), (0, 10), (5, 10)], [(0, 10), (0, 11), (1, 10), (10, 10)]),
    ([(10, 10), (-5, 2), (4, 8), (0, 0)], [(-5, 2), (-6, 2), (0, 0), (9, 10), (10, 10)]),
    ([(48995, 49005), (49995, 50005)], [(48999, 49001), (49004, 49996), (49999, 50001)]),
]
checks = sum(check(spans, candidates) for spans, candidates in adversarial)
intervals = [(left, right) for left in range(-3, 5) for right in range(-3, 5) if left <= right]
sets = 0
for size in range(4):
    for spans in combinations(intervals, size):
        checks += check(spans, intervals)
        sets += 1
rng = random.Random(472901)
for _ in range(400):
    spans = []
    for _ in range(rng.randrange(101)):
        left = rng.randrange(-500, 1001)
        spans.append((left, left + rng.randrange(301)))
    rng.shuffle(spans)
    candidates = []
    for _ in range(80):
        start = rng.randrange(-600, 1401)
        candidates.append((start, start + rng.randrange(351)))
    checks += check(spans, candidates)
print(json.dumps({"checks": checks, "sets": sets, "adversarial": len(adversarial)}))
`);
  assert.deepEqual(result, { checks: 313080, sets: 7807, adversarial: 7 });
});

test("indexed scanning preserves full candidate identities, chunk overlap and non-phone findings", async () => {
  const result = await python(String.raw`
from types import SimpleNamespace

# Include a multibyte character: recognizer coordinates remain character offsets.
chars = list(" " * 100100)
chars[0] = "ø"
for position in [1, 31, 48000, 49001, 50020, 97000, 98001]:
    chars[position] = "\n"
for position, value in [(48965, "sha256: " + "a" * 64), (49965, "sha256: " + "b" * 64), (98995, "2026-11-26")]:
    chars[position:position + len(value)] = value
text = "".join(chars)
digest = hashlib.sha256(text.encode()).hexdigest()
spans = module.nonphone_spans(text)
assert spans == [(48973, 49037), (49973, 50037), (98995, 99005)]
# Some candidates occur in both overlapping chunks; others cross a chunk end.
candidates = [
    (48960, 48975, "PHONE_NUMBER", "SyntheticRecognizer"),
    (48973, 49037, "PHONE_NUMBER", "SyntheticRecognizer"),
    (48990, 49010, "PHONE_NUMBER", "SyntheticRecognizer"),
    (48990, 49010, "PERSON", "SpacyRecognizer"),
    (49500, 49512, "PHONE_NUMBER", "SyntheticRecognizer"),
    (49998, 50012, "PHONE_NUMBER", "SyntheticRecognizer"),
    (49998, 50012, "LOCATION", "SpacyRecognizer"),
    (50030, 50045, "PHONE_NUMBER", "SyntheticRecognizer"),
    (75000, 75012, "PHONE_NUMBER", "SyntheticRecognizer"),
    (76000, 76010, "PERSON", "SyntheticRecognizer"),
    (98994, 99006, "PHONE_NUMBER", "SyntheticRecognizer"),
    (98995, 99005, "PHONE_NUMBER", "SyntheticRecognizer"),
    (98998, 99003, "EMAIL_ADDRESS", "SyntheticRecognizer"),
]
records = [{"id": name, "content": text, "sha256": digest, **flags} for name, flags in [
    ("ordinary", {}), ("policy", {"machinePolicy": True}),
    ("git-ner", {"machineGitNer": True}), ("git-phone", {"machineGitPhone": True}),
]]
manifest = json.loads((module.SCRIPTS / "tools.json").read_text())
calls = []
class Analyzer:
    def analyze(self, text, language, score_threshold):
        offset = (len(calls) % 3) * 49000
        assert text == records[0]["content"][offset:offset + 50000]
        assert language == "en" and score_threshold == 0.35
        calls.append(offset)
        return [SimpleNamespace(start=start-offset, end=end-offset, entity_type=rule,
                recognition_metadata={"recognizer_name": recognizer})
                for start, end, rule, recognizer in candidates
                if offset <= start and end <= offset + len(text)]
module.engine = lambda _manifest: Analyzer()
original_index = module.span_index
builds = []
def counted_index(spans):
    builds.append(1)
    return original_index(spans)
module.span_index = counted_index
indexed = module.scan(records, manifest)
assert builds == [1] * len(records)
assert calls == [0, 49000, 98000]

# Replay the scan with the original linear predicate; no detector output changes.
calls.clear()
module.span_index = lambda spans: spans
module.contains_span = lambda spans, start, end: any(left <= start and end <= right for left, right in spans)
baseline = module.scan(records, manifest)
assert indexed == baseline
assert calls == [0, 49000, 98000]

# Independently construct every expected record/rule/line/fingerprint tuple.
expected = []
newlines = [i for i, character in enumerate(text) if character == "\n"]
for record in records:
    for start, end, rule, recognizer in candidates:
        if rule == "PHONE_NUMBER" and (record.get("machineGitPhone") or any(left <= start and end <= right for left, right in spans)):
            continue
        if (record.get("machinePolicy") or record.get("machineGitNer")) and rule in {"PERSON", "LOCATION"} and recognizer == "SpacyRecognizer":
            continue
        identity = f"{digest}:presidio:{rule}:{start}:{end}"
        expected.append({"recordId": record["id"], "detector": "presidio", "rule": rule,
            "line": 1 + sum(position < start for position in newlines),
            "fingerprint": hashlib.sha256(identity.encode()).hexdigest()})
key = lambda finding: (finding["recordId"], finding["rule"], finding["fingerprint"])
assert sorted(indexed, key=key) == sorted(expected, key=key)
assert len(indexed) == len({key(item) for item in indexed})
print(json.dumps({"findings": len(indexed), "records": len(records), "chunks": len(calls),
    "ordinaryRules": sorted(item["rule"] for item in indexed if item["recordId"] == "ordinary")}))
`);
  assert.deepEqual(result, {
    findings: 27, records: 4, chunks: 3,
    ordinaryRules: ["EMAIL_ADDRESS", "LOCATION", "PERSON", "PERSON", ...Array(5).fill("PHONE_NUMBER")],
  });
});

test("identical chunks keep the offsets, lines, and fingerprints of each record", async () => {
  const result = await python(String.raw`
from types import SimpleNamespace

marker = "sample marker"
chunk = ("ø\n" + marker).ljust(50000)
prefix = "\n" + " " * 48998 + "\n"
different = chunk.replace(marker, "sample phrase")
contents = [("first", chunk), ("shifted", prefix + chunk), ("different", prefix + different)]
records = [{"id": name, "content": text, "sha256": hashlib.sha256(text.encode()).hexdigest()}
           for name, text in contents]
calls = []

class Analyzer:
    def analyze(self, text, language, score_threshold):
        calls.append(text)
        if text == chunk:
            return [SimpleNamespace(start=2, end=2 + len(marker), entity_type="PERSON", recognition_metadata=None)]
        return []

module.engine = lambda _manifest: Analyzer()
manifest = json.loads((module.SCRIPTS / "tools.json").read_text())
findings = module.scan(records, manifest)
assert calls.count(chunk) == 1 and calls.count(different) == 1
expected = []
for record, start, line in [(records[0], 2, 2), (records[1], 49002, 4)]:
    identity = f"{record['sha256']}:presidio:PERSON:{start}:{start + len(marker)}"
    expected.append({"recordId": record["id"], "detector": "presidio", "rule": "PERSON",
                     "line": line, "fingerprint": hashlib.sha256(identity.encode()).hexdigest()})
assert findings == expected
print(json.dumps(len(findings)))
`);
  assert.equal(result, 2);
});
