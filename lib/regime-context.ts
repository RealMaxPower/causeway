import { DEFAULT_INPUTS, INPUT_BOUNDS, type Inputs } from "@/components/widgets/regime-composer/model";
import type { AxisRead } from "@/lib/data/regime";
import { isEvidenceDate } from "./learning";

export const REGIME_AXES = {
  inflation: { label: "CPI inflation (annual)", key: "inflation", series: "CPIAUCSL" },
  fedFunds: { label: "Effective federal funds rate", key: "money", series: "FEDFUNDS" },
  unemployment: { label: "Unemployment (U-3)", key: "labor", series: "UNRATE" },
  sloos: { label: "Banks tightening credit (net)", key: "credit", series: "DRTSCILM" },
} as const;

export const REGIME_FIELDS = Object.keys(REGIME_AXES) as (keyof Inputs)[];

export interface RegimeReference {
  value: number;
  asOf: string;
  source: "fred" | "example";
}

export type RegimeEvidence = Partial<Record<keyof Inputs, RegimeReference>>;

export interface RegimeSnapshot {
  inputs: Inputs;
  evidence?: RegimeEvidence;
}

function withinBounds(value: unknown, field: keyof Inputs): value is number {
  const [min, max] = INPUT_BOUNDS[field];
  return typeof value === "number" && value >= min && value <= max;
}

/** External snapshots must supply every bounded model input. */
export function parseRegimeInputs(value: unknown): Inputs | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { inflation, fedFunds, unemployment, sloos } = value as Record<keyof Inputs, unknown>;
  if (!withinBounds(inflation, "inflation") || !withinBounds(fedFunds, "fedFunds") ||
      !withinBounds(unemployment, "unemployment") || !withinBounds(sloos, "sloos")) return null;
  return { inflation, fedFunds, unemployment, sloos };
}

export function parseRegimeEvidence(value: unknown): RegimeEvidence | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const evidence: RegimeEvidence = {};
  for (const [field, entry] of Object.entries(value)) {
    if (!Object.hasOwn(REGIME_AXES, field) || !entry || typeof entry !== "object") return null;
    const { value: reading, asOf, source } = entry as Record<string, unknown>;
    if (typeof reading !== "number" || !Number.isFinite(reading) || !isEvidenceDate(asOf) ||
        (source !== "fred" && source !== "example")) return null;
    evidence[field as keyof Inputs] = { value: reading, asOf, source };
  }
  return evidence;
}

export function parseRegimeSnapshot(value: unknown): RegimeSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const inputs = parseRegimeInputs(record.inputs);
  if (!inputs) return null;
  if (!Object.hasOwn(record, "evidence")) return { inputs };
  const evidence = parseRegimeEvidence(record.evidence);
  return evidence ? { inputs, evidence } : null;
}

/** Keep an out-of-range reading as a reference and use an explicit model assumption. */
export function snapshotFromRead(axes: readonly Pick<AxisRead, "key" | "value" | "observationDate" | "source">[]): RegimeSnapshot {
  const inputs = { ...DEFAULT_INPUTS };
  const evidence: RegimeEvidence = {};
  for (const field of REGIME_FIELDS) {
    const axis = axes.find((item) => item.key === REGIME_AXES[field].key);
    if (!axis || axis.value === null || !Number.isFinite(axis.value) || !isEvidenceDate(axis.observationDate) ||
        (axis.source !== "fred" && axis.source !== "fallback")) continue;
    evidence[field] = { value: axis.value, asOf: axis.observationDate, source: axis.source === "fred" ? "fred" : "example" };
    if (withinBounds(axis.value, field)) inputs[field] = axis.value;
  }
  return { inputs, evidence };
}

export function observedInput(snapshot: RegimeSnapshot, field: keyof Inputs): boolean {
  const reference = snapshot.evidence?.[field];
  return reference?.source === "fred" && snapshot.inputs[field] === reference.value;
}

export function scenarioLabel(snapshot: RegimeSnapshot): string {
  const observed = REGIME_FIELDS.filter((field) => observedInput(snapshot, field)).length;
  if (observed === REGIME_FIELDS.length) return "Observed scenario";
  if (observed) return "Observed and hypothetical inputs";
  return "Hypothetical scenario";
}
