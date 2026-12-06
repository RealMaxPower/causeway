import type { LayerNumber } from "./layer";

export const DEFAULT_ASSESSMENT_KEY = "check-v1";

export function isAssessmentKey(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 && /^[a-z][a-z0-9-]*-v[1-9]\d{0,2}$/.test(value);
}

export function assessmentId(node: string, key = DEFAULT_ASSESSMENT_KEY): string | null {
  if (!/^[A-H][1-9]\d{0,2}$/.test(node) || !isAssessmentKey(key)) return null;
  return `${node}:${key}`;
}

/** Only authored identifiers and bounded outcomes belong in learning analytics. */
export type ModelSurface = "lesson" | "lab";
export type LearningEvent =
  | { name: "layer_change"; node: string; layer: LayerNumber }
  | { name: "check_attempt"; node: string; assessmentKey: string; correct: boolean }
  | { name: "model_opened" | "model_interaction"; node: string; surface: ModelSurface };

export function learningPayload(event: LearningEvent):
  | { node: string; layer: LayerNumber }
  | { node: string; assessment: string; correct: boolean }
  | { node: string; surface: ModelSurface }
  | null {
  if (typeof event.node !== "string" || !/^[A-H][1-9]\d{0,2}$/.test(event.node)) return null;
  if (event.name === "layer_change" && [1, 2, 3].includes(event.layer)) {
    return { layer: event.layer, node: event.node };
  }
  if (event.name === "check_attempt" && typeof event.correct === "boolean") {
    const assessment = assessmentId(event.node, event.assessmentKey);
    if (assessment) return { node: event.node, assessment, correct: event.correct };
  }
  if ((event.name === "model_opened" || event.name === "model_interaction") &&
      (event.surface === "lesson" || event.surface === "lab")) {
    return { node: event.node, surface: event.surface };
  }
  return null;
}

export function isEvidenceDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(`${value}T`);
}

const evidenceDateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export function formatEvidenceDate(date: string): string {
  return evidenceDateFormat.format(new Date(date));
}
