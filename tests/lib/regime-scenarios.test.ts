import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildShareUrl, decodeRegimeFromUrl, encodeRegimeForUrl, exportScenariosToJson,
  importScenariosFromJson, loadScenariosState, MAX_IMPORT_BYTES, MAX_SCENARIOS,
  MAX_SCENARIO_NAME_LENGTH, normaliseScenarios, parseRegimeInputs, readSharedRegime,
  readSharedRegimeLocation, saveScenarios, withoutSharedRegime, type RegimeScenario,
} from "@/lib/regime-scenarios";
import { DEFAULT_REGIME, loadRegimeState, saveRegime } from "@/lib/regime-store";
import { base64UrlEncode } from "@/lib/url-encoding";

const inputs = { inflation: 6.25, fedFunds: 6.5, unemployment: 7, sloos: 35 };
function scenario(id = "synthetic-one"): RegimeScenario {
  return { id, name: "Synthetic scenario", inputs: { ...inputs },
    createdAt: "2026-01-01T00:00:00.000Z", lastUsedAt: "2026-01-02T00:00:00.000Z" };
}
const envelope = (scenarios: unknown) => JSON.stringify({ version: 1, scenarios });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("Lab shared values", () => {
  it("round trips all axes and boundary values without clamping or rounding", () => {
    for (const value of [inputs,
      { inflation: -5, fedFunds: 0, unemployment: 2, sloos: -50 },
      { inflation: 20, fedFunds: 20, unemployment: 15, sloos: 100 },
    ]) expect(decodeRegimeFromUrl(encodeRegimeForUrl(value))).toEqual(value);
  });

  it.each([null, [], true, "scenario", {}, { inflation: 6 },
    { ...inputs, fedFunds: "6.5" }, { ...inputs, unemployment: null },
    { ...inputs, fedFunds: 20.01 }, { ...inputs, sloos: -50.01 },
  ])("rejects incomplete or invalid external state rather than a default: %j", (value) => {
    expect(decodeRegimeFromUrl(base64UrlEncode(JSON.stringify(value)))).toBeNull();
  });

  it("rejects nonfinite values before encoding", () => {
    expect(parseRegimeInputs({ ...inputs, inflation: NaN })).toBeNull();
    expect(parseRegimeInputs({ ...inputs, inflation: Infinity })).toBeNull();
    expect(() => encodeRegimeForUrl({ ...inputs, fedFunds: Infinity })).toThrow("Invalid scenario");
  });

  it("rejects malformed and oversized encodings", () => {
    for (const value of ["", "!not-base64!", "a".repeat(2049), base64UrlEncode("{broken")]) {
      expect(decodeRegimeFromUrl(value)).toBeNull();
    }
  });

  it("places values and Unicode names only in the fragment of new share URLs", () => {
    const url = new URL(buildShareUrl(inputs, "Synthetic 測試 & scenario", "https://example.test"));
    expect(url.pathname).toBe("/lab");
    expect(url.search).toBe("");
    const fragment = new URLSearchParams(url.hash.slice(1));
    expect(readSharedRegime(fragment)).toEqual({ inputs, name: "Synthetic 測試 & scenario" });
    expect(`${url.origin}${url.pathname}${url.search}`).toBe("https://example.test/lab");
  });

  it("accepts legacy v1 query payloads and rejects duplicate or mixed ownership", () => {
    const payload = encodeRegimeForUrl(inputs);
    expect(readSharedRegimeLocation(`?regime=${payload}`, "#results")).toEqual({ inputs, name: "Shared scenario" });
    expect(readSharedRegimeLocation("?view=fixture", `#regime=${payload}`)).toEqual({ inputs, name: "Shared scenario" });
    expect(readSharedRegimeLocation(`?regime=${payload}`, `#regime=${payload}`)).toBe("invalid");
    expect(readSharedRegime(new URLSearchParams(`regime=${payload}&regime=${payload}`))).toBe("invalid");
    expect(readSharedRegime(new URLSearchParams(`regime=${payload}&name=one&name=two`))).toBe("invalid");
    expect(readSharedRegime(new URLSearchParams("regime="))).toBe("invalid");
    expect(readSharedRegime(new URLSearchParams("view=fixture"))).toBeNull();
  });

  it("settles only owned share fields while preserving unrelated URL state", () => {
    expect(withoutSharedRegime("https://example.test/lab?view=one&regime=value&name=Synthetic#results"))
      .toBe("/lab?view=one#results");
    expect(withoutSharedRegime("https://example.test/lab?view=one&name=filter#regime=value&name=Synthetic&section=results"))
      .toBe("/lab?view=one&name=filter#section=results");
    expect(withoutSharedRegime("https://example.test/lab?regime=one&regime=two#regime=three"))
      .toBe("/lab");
  });
});

describe("Pinned scenario v1 import/export", () => {
  it("round trips complete records, stable IDs, dates and order through v1 and bare arrays", () => {
    const original = [scenario("synthetic-two"), { ...scenario(), name: "Synthetic 測試" }];
    const raw = exportScenariosToJson(original);
    expect(JSON.parse(raw).version).toBe(1);
    expect(importScenariosFromJson(raw)).toEqual(original);
    expect(importScenariosFromJson(JSON.stringify(original))).toEqual(original);
    expect(importScenariosFromJson(raw)?.[0].inputs).not.toBe(original[0].inputs);
  });

  it("round trips the full supported collection with maximum-length Unicode names", () => {
    const original = Array.from({ length: MAX_SCENARIOS }, (_, index) => ({
      ...scenario(`synthetic-${index}`), name: "測".repeat(MAX_SCENARIO_NAME_LENGTH),
    }));
    expect(importScenariosFromJson(exportScenariosToJson(original))).toEqual(original);
  });

  it("rejects unknown or malformed envelopes", () => {
    for (const value of [null, {}, { scenarios: [scenario()] }, { version: 2, scenarios: [scenario()] },
      { version: "1", scenarios: [scenario()] }, { version: 1, scenarios: {} }]) {
      expect(importScenariosFromJson(JSON.stringify(value))).toBeNull();
    }
    expect(importScenariosFromJson("{broken")).toBeNull();
  });

  it.each([
    { name: " " }, { id: "" }, { inputs: {} }, { inputs: { ...inputs, inflation: "6" } },
    { inputs: { ...inputs, inflation: 21 } }, { createdAt: "not-a-date" },
    { createdAt: "2026-02-30T00:00:00.000Z" }, { lastUsedAt: 10 },
  ])("rejects an entire import containing a corrupt record: %j", (patch) => {
    const corrupt = { ...scenario("synthetic-invalid"), ...patch };
    expect(importScenariosFromJson(envelope([scenario(), corrupt]))).toBeNull();
  });

  it("rejects duplicate identities and excess entries instead of silently dropping them", () => {
    expect(importScenariosFromJson(envelope([scenario(), scenario()]))).toBeNull();
    const excess = Array.from({ length: MAX_SCENARIOS + 1 }, (_, i) => scenario(`synthetic-${i}`));
    expect(importScenariosFromJson(envelope(excess))).toBeNull();
    expect(() => exportScenariosToJson(excess)).toThrow("Invalid scenarios");
  });

  it("enforces the UTF-8 size bound on import and export so a successful export can be reimported", () => {
    const oversized = [{ ...scenario(), name: "測".repeat(MAX_IMPORT_BYTES / 2) }];
    expect(importScenariosFromJson(envelope(oversized))).toBeNull();
    expect(() => exportScenariosToJson(oversized)).toThrow("Shorten scenario names");
  });

  it("uses compact v1 at the exact export limit and rejects an import that cannot be re-exported", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    const baseline = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(),
      scenarios: [{ ...scenario(), name: "" }] });
    const boundary = [{ ...scenario(), name: "A".repeat(MAX_IMPORT_BYTES - baseline.length) }];
    const imported = importScenariosFromJson(JSON.stringify(boundary));
    expect(imported).toEqual(boundary);
    const exported = exportScenariosToJson(imported!);
    expect(new TextEncoder().encode(exported).byteLength).toBe(MAX_IMPORT_BYTES);
    expect(importScenariosFromJson(exported)).toEqual(boundary);
    const excess = [{ ...boundary[0], name: `${boundary[0].name}A` }];
    expect(new TextEncoder().encode(JSON.stringify(excess)).byteLength).toBeLessThan(MAX_IMPORT_BYTES);
    expect(importScenariosFromJson(JSON.stringify(excess))).toBeNull();
  });

  it("recovers intact local records without inventing or duplicating identities", () => {
    const valid = scenario();
    expect(normaliseScenarios([valid, valid, { ...valid, id: "synthetic-bad", inputs: null },
      { ...valid, id: undefined }])).toEqual([valid]);
  });
});

describe("Lab storage results", () => {
  it("reports unavailable storage on the server without throwing", () => {
    vi.stubGlobal("window", undefined);
    expect(loadRegimeState()).toEqual({ inputs: DEFAULT_REGIME, status: "unavailable" });
    expect(loadScenariosState()).toEqual({ scenarios: [], status: "unavailable" });
    expect(saveRegime(inputs)).toBe(false);
    expect(saveScenarios([scenario()])).toBe(false);
  });

  it("loads valid v1 values without writing or changing the saved bytes", () => {
    const values = new Map([
      ["causeway.regime.v1", JSON.stringify(inputs)],
      ["causeway.regime.scenarios.v1", JSON.stringify([scenario()])],
    ]);
    const setItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => values.get(key) ?? null, setItem } });
    expect(loadRegimeState()).toEqual({ inputs, status: "available" });
    expect(loadScenariosState()).toEqual({ scenarios: [scenario()], status: "available" });
    expect(setItem).not.toHaveBeenCalled();
  });

  it("reports repaired axes and recovered pins as corrupt without overwriting their originals", () => {
    const setItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => key === "causeway.regime.v1"
      ? JSON.stringify({ ...inputs, fedFunds: "invalid" })
      : JSON.stringify([scenario(), { name: "Synthetic corrupt record" }]), setItem } });
    expect(loadRegimeState()).toEqual({ inputs: { ...inputs, fedFunds: DEFAULT_REGIME.fedFunds }, status: "invalid" });
    expect(loadScenariosState()).toEqual({ scenarios: [scenario()], status: "invalid" });
    expect(setItem).not.toHaveBeenCalled();
  });

  it("identifies malformed persisted JSON and partial objects", () => {
    for (const raw of ["{broken", "[]", "null", "{}"] ) {
      vi.stubGlobal("window", { localStorage: { getItem: () => raw } });
      expect(loadRegimeState().status).toBe("invalid");
    }
  });

  it("handles blocked localStorage access and quota failures with explicit unsuccessful results", () => {
    vi.stubGlobal("window", { get localStorage() { throw new Error("Synthetic denial"); } });
    expect(loadRegimeState().status).toBe("unavailable");
    expect(loadScenariosState().status).toBe("unavailable");
    expect(saveRegime(inputs)).toBe(false);
    expect(saveScenarios([scenario()])).toBe(false);
    const before = JSON.stringify([scenario()]);
    vi.stubGlobal("window", { localStorage: { getItem: () => before, setItem: () => { throw new Error("Synthetic quota"); } } });
    expect(saveScenarios([scenario("synthetic-replacement")])).toBe(false);
    expect(loadScenariosState().scenarios).toEqual([scenario()]);
  });

  it("saves the v1 formats and refuses invalid replacements before writing", () => {
    const setItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { setItem } });
    expect(saveRegime(inputs)).toBe(true);
    expect(setItem).toHaveBeenLastCalledWith("causeway.regime.v1", JSON.stringify(inputs));
    expect(saveScenarios([scenario()])).toBe(true);
    expect(setItem).toHaveBeenLastCalledWith("causeway.regime.scenarios.v1", JSON.stringify([scenario()]));
    setItem.mockClear();
    expect(saveScenarios([scenario(), scenario()])).toBe(false);
    expect(setItem).not.toHaveBeenCalled();
  });
});
