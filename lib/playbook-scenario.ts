import { ASSET_TEMPLATES, type AssetKind, type RateType, type Result } from "@/components/widgets/leverage-stress/model";
import { parseRegimeSnapshot, type RegimeSnapshot } from "./regime-context";
import { base64UrlDecode, base64UrlEncode } from "./url-encoding";

/** The stress case keeps the shocks and result without copying household balances. */
export interface StressCase {
  kind: AssetKind;
  rateType: RateType;
  rateBp: number;
  assetPct: number;
  incomePct: number;
  verdict: Result["verdict"];
}

export interface PlaybookScenario extends RegimeSnapshot {
  stress?: StressCase;
}

export function parsePlaybookScenario(value: unknown): PlaybookScenario | null {
  const snapshot = parseRegimeSnapshot(value);
  if (!snapshot) return null;
  const record = value as Record<string, unknown>;
  if (!Object.hasOwn(record, "stress")) return snapshot;
  const stress = record.stress as Partial<StressCase> | null;
  if (!stress || typeof stress !== "object" || !ASSET_TEMPLATES.some(({ kind }) => kind === stress.kind) ||
      (stress.rateType !== "fixed" && stress.rateType !== "floating") ||
      !validShock(stress.rateBp, 2150) || !validShock(stress.assetPct, 50) || !validShock(stress.incomePct, 60) ||
      (stress.verdict !== "well-structured" && stress.verdict !== "tight" && stress.verdict !== "broken")) return null;
  return { ...snapshot, stress: {
    kind: stress.kind!, rateType: stress.rateType, rateBp: stress.rateBp, assetPct: stress.assetPct,
    incomePct: stress.incomePct, verdict: stress.verdict,
  } };
}

function validShock(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
}

export function playbookScenarioHref(snapshot: RegimeSnapshot, stress?: StressCase): string {
  const { inputs, evidence } = snapshot;
  const encoded = base64UrlEncode(JSON.stringify({ inputs, evidence, stress }));
  return `/playbook#scenario=${encoded}`;
}

export function decodePlaybookScenario(encoded: string): PlaybookScenario | null {
  if (!encoded || encoded.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    return parsePlaybookScenario(JSON.parse(base64UrlDecode(encoded)));
  } catch {
    return null;
  }
}

export function describeStress(stress: StressCase): string {
  const asset = ASSET_TEMPLATES.find(({ kind }) => kind === stress.kind)!.label;
  const result = stress.verdict === "broken" ? "Stress threshold crossed"
    : stress.verdict === "tight" ? "Limited cushion" : "Within example thresholds";
  return `${asset} · ${stress.rateType} rate · +${stress.rateBp} bp rate shock, ${stress.assetPct}% asset decline, ${stress.incomePct}% income decline. ${result}.`;
}
