import { describe, expect, it } from "vitest";
import type { AxisRead } from "@/lib/data/regime";
import { parseRegimeSnapshot, scenarioLabel, snapshotFromRead } from "@/lib/regime-context";
import { buildShareUrl, readSharedRegimeLocation } from "@/lib/regime-scenarios";
import { decodePlaybookScenario, playbookScenarioHref, type StressCase } from "@/lib/playbook-scenario";

const date = "2026-04-01";
const axes = [
  { key: "inflation", value: 3, source: "fred", observationDate: date },
  { key: "money", value: 4, source: "fred", observationDate: date },
  { key: "labor", value: 5, source: "fred", observationDate: date },
  { key: "credit", value: 6, source: "fred", observationDate: date },
] as const satisfies readonly Pick<AxisRead, "key" | "value" | "source" | "observationDate">[];

describe("scenario provenance", () => {
  it("carries observations through Lab and Playbook and labels an altered rate as hypothetical", () => {
    const observed = snapshotFromRead(axes);
    expect(scenarioLabel(observed)).toBe("Observed scenario");
    const href = new URL(buildShareUrl(observed.inputs, "Dashboard", "", observed.evidence), "https://causeway.example");
    expect(readSharedRegimeLocation(href.search, href.hash)).toEqual({ name: "Dashboard", ...observed });
    const altered = { ...observed, inputs: { ...observed.inputs, fedFunds: 5.5 } };
    expect(scenarioLabel(altered)).toBe("Observed and hypothetical inputs");
    const stress: StressCase = { kind: "primary-home", rateType: "floating", rateBp: 200, assetPct: 5, incomePct: 15, verdict: "tight" };
    const fragment = playbookScenarioHref(altered, stress).split("#scenario=")[1];
    expect(decodePlaybookScenario(fragment)).toEqual({ ...altered, stress });
  });

  it("uses a model assumption for an out-of-range observation and retains its dated reference", () => {
    const snapshot = snapshotFromRead([{ ...axes[1], value: 30 }, { ...axes[0], source: "fallback" }]);
    expect(scenarioLabel(snapshot)).toBe("Hypothetical scenario");
    expect(snapshot.inputs.fedFunds).toBe(4);
    expect(snapshot.evidence?.fedFunds).toEqual({ value: 30, asOf: date, source: "fred" });
    expect(snapshot.evidence?.inflation?.source).toBe("example");
  });

  it("rejects a forged date shape and duplicate reference parameters", () => {
    const observed = snapshotFromRead(axes);
    expect(parseRegimeSnapshot({ ...observed, evidence: { inflation: { value: 3, source: "fred", asOf: "2026-02-30" } } })).toBeNull();
    const href = buildShareUrl(observed.inputs, undefined, "", observed.evidence);
    expect(readSharedRegimeLocation("", `${href.split("#")[1]}&evidence=abc`)).toBe("invalid");
  });
});
