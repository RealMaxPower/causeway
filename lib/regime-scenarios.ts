/** Pinned Lab scenarios and share URLs, including dated scenario references. */
import { base64UrlDecode, base64UrlEncode } from "./url-encoding";
import { parseRegimeEvidence, parseRegimeInputs, parseRegimeSnapshot, type RegimeEvidence, type RegimeSnapshot } from "./regime-context";
import type { RegimeInputs, StorageStatus } from "./regime-store";
export { parseRegimeInputs } from "./regime-context";

export interface RegimeScenario extends RegimeSnapshot {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string;
}

export interface SharedRegime extends RegimeSnapshot {
  name: string;
}

const STORAGE_KEY = "causeway.regime.scenarios.v1";
export const MAX_SCENARIOS = 20;
export const MAX_IMPORT_BYTES = 256 * 1024;
export const MAX_SCENARIO_NAME_LENGTH = 120;

function parseScenario(value: unknown): RegimeScenario | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const snapshot = parseRegimeSnapshot(r);
  if (!snapshot || typeof r.id !== "string" || !r.id.trim() ||
    typeof r.name !== "string" || !r.name.trim() ||
    !validTimestamp(r.createdAt) || !validTimestamp(r.lastUsedAt)) return null;
  return { id: r.id, name: r.name.trim(), ...snapshot, createdAt: r.createdAt, lastUsedAt: r.lastUsedAt };
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
}

/** Recover intact saved records without inventing values or duplicate identities. */
export function normaliseScenarios(parsed: unknown): RegimeScenario[] {
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const result: RegimeScenario[] = [];
  for (const value of parsed) {
    const scenario = parseScenario(value);
    if (!scenario || seen.has(scenario.id)) continue;
    seen.add(scenario.id);
    result.push(scenario);
    if (result.length === MAX_SCENARIOS) break;
  }
  return result;
}

export function loadScenariosState(): { scenarios: RegimeScenario[]; status: StorageStatus } {
  if (typeof window === "undefined") return { scenarios: [], status: "unavailable" };
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return { scenarios: [], status: "unavailable" };
  }
  if (!raw) return { scenarios: [], status: "available" };
  try {
    const parsed: unknown = JSON.parse(raw);
    const scenarios = normaliseScenarios(parsed);
    const complete = Array.isArray(parsed) && parsed.length === scenarios.length;
    return { scenarios, status: complete ? "available" : "invalid" };
  } catch {
    return { scenarios: [], status: "invalid" };
  }
}

export function loadScenarios(): RegimeScenario[] {
  return loadScenariosState().scenarios;
}

export function saveScenarios(list: RegimeScenario[]): boolean {
  if (typeof window === "undefined") return false;
  const normalised = normaliseScenarios(list);
  if (normalised.length !== list.length) return false;
  try {
    const raw = JSON.stringify(normalised);
    if (new TextEncoder().encode(raw).byteLength > MAX_IMPORT_BYTES) return false;
    window.localStorage.setItem(STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

export function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `s${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export function encodeRegimeForUrl(inputs: RegimeInputs): string {
  const parsed = parseRegimeInputs(inputs);
  if (!parsed) throw new Error("Invalid scenario values.");
  return base64UrlEncode(JSON.stringify(parsed));
}

export function decodeRegimeFromUrl(b64: string): RegimeInputs | null {
  if (!b64 || b64.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(b64)) return null;
  try {
    return parseRegimeInputs(JSON.parse(base64UrlDecode(b64)));
  } catch {
    return null;
  }
}

export function readSharedRegime(params: URLSearchParams): SharedRegime | "invalid" | null {
  if (!params.has("regime")) return null;
  if (params.getAll("regime").length !== 1 || params.getAll("name").length > 1 ||
      params.getAll("evidence").length > 1) return "invalid";
  const inputs = decodeRegimeFromUrl(params.get("regime") ?? "");
  if (!inputs) return "invalid";
  const name = params.get("name")?.trim() || "Shared scenario";
  const encoded = params.get("evidence");
  if (encoded === null) return { inputs, name };
  if (encoded.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(encoded)) return "invalid";
  try {
    const evidence = parseRegimeEvidence(JSON.parse(base64UrlDecode(encoded)));
    return evidence ? { inputs, name, evidence } : "invalid";
  } catch {
    return "invalid";
  }
}

/** Fragments keep newly shared values and names out of requests; query links remain readable. */
export function readSharedRegimeLocation(search: string, hash: string): SharedRegime | "invalid" | null {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  if (query.has("regime") && fragment.has("regime")) return "invalid";
  return readSharedRegime(fragment.has("regime") ? fragment : query);
}

/** Remove only the Lab share fields; retain other query parameters and the fragment. */
export function withoutSharedRegime(href: string): string {
  const url = new URL(href);
  if (url.searchParams.has("regime")) {
    url.searchParams.delete("regime");
    url.searchParams.delete("name");
    url.searchParams.delete("evidence");
  }
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (fragment.has("regime")) {
    fragment.delete("regime");
    fragment.delete("name");
    fragment.delete("evidence");
    url.hash = fragment.toString();
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function buildShareUrl(inputs: RegimeInputs, name?: string, origin = "", evidence?: RegimeEvidence): string {
  const params = new URLSearchParams({ regime: encodeRegimeForUrl(inputs) });
  if (name) params.set("name", name);
  if (evidence) params.set("evidence", base64UrlEncode(JSON.stringify(evidence)));
  return `${origin}/lab#${params.toString()}`;
}

export function exportScenariosToJson(list: RegimeScenario[]): string {
  const scenarios = normaliseScenarios(list);
  if (scenarios.length !== list.length) throw new Error("Invalid scenarios cannot be exported.");
  const envelope = { version: 1, exportedAt: new Date().toISOString(), scenarios };
  let raw = JSON.stringify(envelope, null, 2);
  if (new TextEncoder().encode(raw).byteLength > MAX_IMPORT_BYTES) raw = JSON.stringify(envelope);
  if (new TextEncoder().encode(raw).byteLength > MAX_IMPORT_BYTES) {
    throw new Error("Shorten scenario names or remove scenarios before exporting this large collection.");
  }
  return raw;
}

/** Import atomically: an unknown version or one corrupt entry must not erase saved work. */
export function importScenariosFromJson(raw: string): RegimeScenario[] | null {
  if (new TextEncoder().encode(raw).byteLength > MAX_IMPORT_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    let values: unknown;
    if (Array.isArray(parsed)) values = parsed; // Original bare-array v1 files.
    else if (parsed && typeof parsed === "object" &&
      (parsed as { version?: unknown }).version === 1) values = (parsed as { scenarios?: unknown }).scenarios;
    else return null;
    if (!Array.isArray(values) || values.length > MAX_SCENARIOS) return null;
    const scenarios = normaliseScenarios(values);
    if (scenarios.length !== values.length) return null;
    // A compact legacy array may fit while its versioned export envelope does not.
    exportScenariosToJson(scenarios);
    return scenarios;
  } catch {
    return null;
  }
}

export function suggestedExportFilename(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `causeway-scenarios-${y}-${m}-${d}.json`;
}
