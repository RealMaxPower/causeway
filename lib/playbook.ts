/**
 * Causeway · personal playbook state + helpers.
 *
 * The /playbook route hosts a structured Q&A across the eight Track H
 * axes. This module owns the typed shape, localStorage persistence,
 * URL-encoded sharing, and the per-axis guidance derivation.
 *
 * All helpers are SSR-safe: `loadState` returns the empty state on the
 * server, and `saveState` is a no-op when `window` is undefined.
 */

import { base64UrlDecode, base64UrlEncode } from "./url-encoding";
import { describeStress, parsePlaybookScenario, type PlaybookScenario } from "./playbook-scenario";
import { explainDecision } from "./playbook-guidance";
import { REGIME_AXES, REGIME_FIELDS, observedInput, scenarioLabel } from "./regime-context";

export type RegimeChoice = "easing" | "neutral" | "tightening";
export type SavingStance =
  | "aggressive-cash"
  | "balanced"
  | "extending-duration";
export type HousingDecision =
  | "renting-watching"
  | "buying-soon"
  | "owner-locked"
  | "owner-trading-up";
export type CareerPhase = "early" | "mid" | "late" | "counter-cyclical";
export type BigPurchaseWindow =
  | "buy-now"
  | "wait-6mo"
  | "wait-12mo"
  | "no-window";
export type CurrencyStance =
  | "domestic-only"
  | "modest-fx"
  | "active-hedger";
export type DebtStance = "conservative" | "moderate" | "leveraged";
export type PortfolioDuration = "short" | "balanced" | "long";

export const REASONING_FIELDS = {
  exposure: "Exposure",
  assumptions: "Assumptions",
  consequences: "Expected consequences",
  stress: "Stress case",
  rationale: "Rationale",
  revisit: "Revisit trigger",
} as const;
export type ReasoningField = keyof typeof REASONING_FIELDS;
export type DecisionReasoning = Partial<Record<ReasoningField, string>>;
export const REASONING_KEYS = Object.keys(REASONING_FIELDS) as ReasoningField[];
export const MAX_REASONING_LENGTH = 240;

export interface PlaybookState {
  regime: RegimeChoice | null;
  saving: SavingStance | null;
  housing: HousingDecision | null;
  career: CareerPhase | null;
  purchases: BigPurchaseWindow | null;
  currency: CurrencyStance | null;
  debt: DebtStance | null;
  portfolio: PortfolioDuration | null;
  reasoning?: Partial<Record<PlaybookAxis, DecisionReasoning>>;
  scenario?: PlaybookScenario;
  notes: string;
  lastEditedAt: string | null;
}

export function emptyState(): PlaybookState {
  return {
    regime: null,
    saving: null,
    housing: null,
    career: null,
    purchases: null,
    currency: null,
    debt: null,
    portfolio: null,
    notes: "",
    lastEditedAt: null,
  };
}

const STORAGE_KEY = "causeway.playbook.v1";
const PLAYBOOK_VERSION = 2;
const MAX_SHARED_LENGTH = 65_536;

export function loadState(): PlaybookState {
  return loadSavedState().state;
}

export function loadSavedState(): {
  state: PlaybookState;
  status: "available" | "unavailable" | "invalid";
} {
  if (typeof window === "undefined") return { state: emptyState(), status: "unavailable" };
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return { state: emptyState(), status: "unavailable" };
  }
  if (raw === null) return { state: emptyState(), status: "available" };
  try {
    const state = parseState(JSON.parse(raw));
    return state
      ? { state, status: "available" }
      : { state: emptyState(), status: "invalid" };
  } catch {
    return { state: emptyState(), status: "invalid" };
  }
}

export function saveState(s: PlaybookState): boolean {
  if (typeof window === "undefined") return false;
  try {
    const withTs: PlaybookState = { ...s, lastEditedAt: new Date().toISOString() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...withTs, version: PLAYBOOK_VERSION }));
    return true;
  } catch {
    // localStorage disabled (incognito Safari, quota, etc.). The user can
    // still complete the form in-session and use the share-link.
    return false;
  }
}

export function clearState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Defensive parse: missing keys default to null/empty, unknown values reset
 * to null so a schema drift in v1 → v2 doesn't crash the form.
 */
export function normaliseState(parsed: unknown): PlaybookState {
  const empty = emptyState();
  if (!parsed || typeof parsed !== "object") return empty;
  const p = parsed as Record<string, unknown>;
  const scenario = parsePlaybookScenario(p.scenario);
  const reasoning = parseReasoning(p.reasoning);
  return {
    regime: enumOrNull(p.regime, REGIME_OPTIONS),
    saving: enumOrNull(p.saving, SAVING_OPTIONS),
    housing: enumOrNull(p.housing, HOUSING_OPTIONS),
    career: enumOrNull(p.career, CAREER_OPTIONS),
    purchases: enumOrNull(p.purchases, PURCHASE_OPTIONS),
    currency: enumOrNull(p.currency, CURRENCY_OPTIONS),
    debt: enumOrNull(p.debt, DEBT_OPTIONS),
    portfolio: enumOrNull(p.portfolio, PORTFOLIO_OPTIONS),
    ...(reasoning ? { reasoning } : {}),
    ...(scenario ? { scenario } : {}),
    notes: typeof p.notes === "string" ? p.notes : "",
    lastEditedAt:
      typeof p.lastEditedAt === "string" ? p.lastEditedAt : null,
  };
}

function enumOrNull<T extends string>(
  v: unknown,
  options: ReadonlyArray<{ value: T }>,
): T | null {
  if (typeof v !== "string") return null;
  return options.some((o) => o.value === v) ? (v as T) : null;
}

/** Legacy records migrate on the next explicit write. Validate before offering an import. */
function parseState(parsed: unknown): PlaybookState | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const p = parsed as Record<string, unknown>;
  if ("version" in p && p.version !== 1 && p.version !== PLAYBOOK_VERSION) return null;
  if (!Object.keys(emptyState()).some((key) => Object.hasOwn(p, key))) return null;
  for (const [key, { options }] of Object.entries(PLAYBOOK_AXES)) {
    if (Object.hasOwn(p, key) && p[key] !== null &&
        !options.some((option) => option.value === p[key])) return null;
  }
  if (Object.hasOwn(p, "notes") && typeof p.notes !== "string") return null;
  if (Object.hasOwn(p, "scenario") && !parsePlaybookScenario(p.scenario)) return null;
  if (Object.hasOwn(p, "reasoning") && !parseReasoning(p.reasoning)) return null;
  if (Object.hasOwn(p, "lastEditedAt") && p.lastEditedAt !== null &&
      (typeof p.lastEditedAt !== "string" || !Number.isFinite(Date.parse(p.lastEditedAt)))) return null;
  return normaliseState(p);
}

function parseReasoning(value: unknown): PlaybookState["reasoning"] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const reasoning: NonNullable<PlaybookState["reasoning"]> = {};
  for (const [axis, entry] of Object.entries(value)) {
    if (!Object.hasOwn(PLAYBOOK_AXES, axis) || !entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const decision: DecisionReasoning = {};
    for (const [key, field] of Object.entries(entry)) {
      if (!Object.hasOwn(REASONING_FIELDS, key) || typeof field !== "string" || field.length > MAX_REASONING_LENGTH) return null;
      decision[key as ReasoningField] = field;
    }
    reasoning[axis as PlaybookAxis] = decision;
  }
  return reasoning;
}

/* ----------------------------- URL sharing ----------------------------- */

/**
 * Encode versioned state as UTF-8 base64url for `/playbook#state=…`.
 * The client-only fragment keeps answers and notes out of the HTTP request.
 * Existing query-based links remain readable by the Playbook UI.
 */
export function encodeShareable(s: PlaybookState): string {
  const encoded = base64UrlEncode(JSON.stringify({ ...s, version: PLAYBOOK_VERSION }));
  if (encoded.length > MAX_SHARED_LENGTH) throw new Error("This playbook is too long for a share link. Download it as a CSV to keep a full copy.");
  return encoded;
}

export function decodeShareable(b64: string): PlaybookState | null {
  if (!b64 || b64.length > MAX_SHARED_LENGTH || !/^[A-Za-z0-9_-]+$/.test(b64)) return null;
  try {
    const json = base64UrlDecode(b64);
    return parseState(JSON.parse(json));
  } catch {
    return null;
  }
}

/* --------------------------- Option catalogues ------------------------ */

export interface Option<T extends string> {
  value: T;
  label: string;
}

export const REGIME_OPTIONS: ReadonlyArray<Option<RegimeChoice>> = [
  { value: "easing", label: "Easing — cuts in the pipeline" },
  { value: "neutral", label: "Neutral — policy near the long-run rate" },
  { value: "tightening", label: "Tightening — hikes still ahead" },
];

export const SAVING_OPTIONS: ReadonlyArray<Option<SavingStance>> = [
  { value: "aggressive-cash", label: "Hold cash · short Treasuries" },
  { value: "balanced", label: "Balanced · mix of cash and duration" },
  { value: "extending-duration", label: "Extend duration · 5-10y Treasuries" },
];

export const HOUSING_OPTIONS: ReadonlyArray<Option<HousingDecision>> = [
  { value: "renting-watching", label: "Renting · watching for the window" },
  { value: "buying-soon", label: "Buying in the next 12 months" },
  { value: "owner-locked", label: "Own · locked-in at low rate" },
  { value: "owner-trading-up", label: "Own · trading up or relocating" },
];

export const CAREER_OPTIONS: ReadonlyArray<Option<CareerPhase>> = [
  { value: "early", label: "Early-cycle sector · leads up and down" },
  { value: "mid", label: "Mid-cycle sector · peak leverage now" },
  { value: "late", label: "Late-cycle sector · bonuses peak before they vanish" },
  { value: "counter-cyclical", label: "Counter-cyclical sector · stable through cycles" },
];

export const PURCHASE_OPTIONS: ReadonlyArray<Option<BigPurchaseWindow>> = [
  { value: "buy-now", label: "Buy now · supply window is open" },
  { value: "wait-6mo", label: "Wait 6 months · expect cheaper" },
  { value: "wait-12mo", label: "Wait 12+ months · cycle still turning" },
  { value: "no-window", label: "No window · structural need" },
];

export const CURRENCY_OPTIONS: ReadonlyArray<Option<CurrencyStance>> = [
  { value: "domestic-only", label: "Domestic only · no FX exposure" },
  { value: "modest-fx", label: "Modest FX · holiday + future spend" },
  { value: "active-hedger", label: "Active hedger · multi-currency assets" },
];

export const DEBT_OPTIONS: ReadonlyArray<Option<DebtStance>> = [
  { value: "conservative", label: "Conservative · no consumer debt" },
  { value: "moderate", label: "Moderate · mortgage only" },
  { value: "leveraged", label: "Leveraged · margin or BTL property" },
];

export const PORTFOLIO_OPTIONS: ReadonlyArray<Option<PortfolioDuration>> = [
  { value: "short", label: "Short duration · cash-heavy" },
  { value: "balanced", label: "Balanced · stocks + bonds mix" },
  { value: "long", label: "Long duration · stocks + long bonds" },
];

export const PLAYBOOK_AXES = {
  regime: { title: "Policy direction you’re testing", lesson: "Regime read", node: "H1", options: REGIME_OPTIONS },
  saving: { title: "Saving stance", lesson: "Saving stance", node: "H2", options: SAVING_OPTIONS },
  housing: { title: "Housing decision", lesson: "Housing decision", node: "H3", options: HOUSING_OPTIONS },
  career: { title: "Career phase", lesson: "Career phase", node: "H4", options: CAREER_OPTIONS },
  purchases: { title: "Big-purchase window", lesson: "Big-purchase window", node: "H5", options: PURCHASE_OPTIONS },
  currency: { title: "Currency stance", lesson: "Currency stance", node: "H6", options: CURRENCY_OPTIONS },
  debt: { title: "Debt structure", lesson: "Debt structure", node: "H7", options: DEBT_OPTIONS },
  portfolio: { title: "Portfolio duration", lesson: "Portfolio duration", node: "H8", options: PORTFOLIO_OPTIONS },
} as const;
export type PlaybookAxis = keyof typeof PLAYBOOK_AXES;
export const PLAYBOOK_AXIS_KEYS = Object.keys(PLAYBOOK_AXES) as PlaybookAxis[];

export function isReasoned(reasoning: DecisionReasoning | undefined): boolean {
  return REASONING_KEYS.every((key) => Boolean(reasoning?.[key]?.trim()));
}

export function isCompletePlaybook(state: PlaybookState): boolean {
  return PLAYBOOK_AXIS_KEYS.every((axis) => state[axis] !== null && isReasoned(state.reasoning?.[axis]));
}

export function withoutWriting(s: PlaybookState): PlaybookState {
  const share = { ...s, notes: "", lastEditedAt: null };
  delete share.reasoning;
  return share;
}

export function deriveGuidance(s: PlaybookState) {
  const bullets = PLAYBOOK_AXIS_KEYS.flatMap((key) => {
    const { lesson, node, options } = PLAYBOOK_AXES[key];
    const choice = options.find(({ value }) => value === s[key]);
    if (!choice) return [];
    return [{
      axis: `${node} · ${lesson}`, nodeRef: `/nodes/${node}`, choiceLabel: choice.label,
      explanation: explainDecision(key, s), reasoning: s.reasoning?.[key],
    }];
  });
  return {
    bullets, completed: bullets.length, total: PLAYBOOK_AXIS_KEYS.length,
    reasoned: bullets.filter((bullet) => isReasoned(bullet.reasoning)).length,
  };
}

function scenarioLines(s: PlaybookState): string[] {
  if (!s.scenario) return [];
  const snapshot = s.scenario;
  const lines = [scenarioLabel(snapshot), ...REGIME_FIELDS.map((field) => {
    const { label, series } = REGIME_AXES[field];
    const reference = snapshot.evidence?.[field];
    const input = `${label} · ${snapshot.inputs[field]}% (${observedInput(snapshot, field) ? "observation" : "assumption"})`;
    if (!reference) return input;
    const source = reference.source === "fred" ? `FRED ${series}` : "offline illustration";
    return `${input} · ${source}, ${reference.asOf}, ${reference.value}%`;
  })];
  if (snapshot.stress) lines.push(describeStress(snapshot.stress));
  return lines;
}

/** Keep the original four columns and append the reasoning fields. */
export function buildCsv(s: PlaybookState): string {
  const escape = (value: string) => {
    const text = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = [["Axis", "Node", "Choice", "Guidance", ...Object.values(REASONING_FIELDS)]];
  for (const b of deriveGuidance(s).bullets) {
    rows.push([b.axis, b.nodeRef, b.choiceLabel, b.explanation, ...REASONING_KEYS.map((key) => b.reasoning?.[key] ?? "")]);
  }
  for (const line of scenarioLines(s)) rows.push(["Scenario", "", "", line]);
  if (s.notes.trim()) rows.push(["Notes", "", "", s.notes]);
  return rows.map((row) => rows[0].map((_, i) => escape(row[i] ?? "")).join(",")).join("\n") + "\n";
}

export function buildMailto(s: PlaybookState, shareUrl?: string): string {
  const lines = ["Your Causeway playbook", "", ...scenarioLines(s), ""];
  for (const b of deriveGuidance(s).bullets) {
    lines.push(`• ${b.axis} — ${b.choiceLabel}`, `    ${b.explanation}`);
    for (const key of REASONING_KEYS) {
      const value = b.reasoning?.[key]?.trim();
      if (value) lines.push(`    ${REASONING_FIELDS[key]} · ${value}`);
    }
    lines.push("");
  }
  if (s.notes.trim()) lines.push("Notes", s.notes, "");
  if (shareUrl) lines.push("Playbook link", shareUrl, "");
  lines.push("Scenario exercise · Causeway");
  const subject = encodeURIComponent("My Causeway playbook");
  const body = encodeURIComponent(lines.join("\n"));
  return `mailto:?subject=${subject}&body=${body}`;
}
