import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CAREER_OPTIONS,
  DEBT_OPTIONS,
  REGIME_OPTIONS,
  decodeShareable,
  deriveGuidance,
  emptyState,
  encodeShareable,
  loadState,
  loadSavedState,
  normaliseState,
  saveState,
  type PlaybookState,
} from "@/lib/playbook";

afterEach(() => vi.unstubAllGlobals());

const SAMPLE: PlaybookState = {
  regime: "easing",
  saving: "extending-duration",
  housing: "buying-soon",
  career: "mid",
  purchases: "wait-6mo",
  currency: "modest-fx",
  debt: "moderate",
  portfolio: "long",
  notes: "Watching the 10y–30y spread before locking the mortgage rate.",
  lastEditedAt: "2026-05-13T00:00:00.000Z",
};

describe("emptyState", () => {
  it("returns null for every choice axis", () => {
    const s = emptyState();
    expect(s.regime).toBeNull();
    expect(s.saving).toBeNull();
    expect(s.notes).toBe("");
    expect(s.lastEditedAt).toBeNull();
  });
});

describe("normaliseState", () => {
  it("accepts a well-formed PlaybookState verbatim", () => {
    expect(normaliseState(SAMPLE)).toEqual(SAMPLE);
  });

  it("returns emptyState when given garbage", () => {
    expect(normaliseState(null)).toEqual(emptyState());
    expect(normaliseState("not an object")).toEqual(emptyState());
    expect(normaliseState({ regime: 123 })).toEqual(emptyState());
  });

  it("resets unknown enum values to null but keeps valid ones", () => {
    const malformed = { ...SAMPLE, regime: "bogus" };
    const n = normaliseState(malformed);
    expect(n.regime).toBeNull();
    expect(n.saving).toBe("extending-duration"); // still valid
  });

  it("preserves notes string but trims to empty if not a string", () => {
    expect(normaliseState({ ...SAMPLE, notes: 42 }).notes).toBe("");
  });
});

describe("loadState · SSR safety", () => {
  it("returns the empty state when window is undefined", () => {
    // The test environment is Node (no DOM). loadState must not throw.
    const s = loadState();
    expect(s).toEqual(emptyState());
  });
});

describe("encodeShareable / decodeShareable", () => {
  it("roundtrips a full state", () => {
    const enc = encodeShareable(SAMPLE);
    const dec = decodeShareable(enc);
    expect(dec).toEqual(SAMPLE);
  });

  it("roundtrips the empty state", () => {
    const enc = encodeShareable(emptyState());
    expect(decodeShareable(enc)).toEqual(emptyState());
  });

  it("returns null for malformed input", () => {
    expect(decodeShareable("not-base64!@#")).toBeNull();
    expect(decodeShareable("")).toBeNull();
  });

  it.each([null, [], {}, 7, { notes: 7 }, { regime: "unknown" }, { version: 2, notes: "future" }])(
    "rejects JSON that is not a supported playbook: %j",
    (value) => {
      const encoded = Buffer.from(JSON.stringify(value)).toString("base64url");
      expect(decodeShareable(encoded)).toBeNull();
    },
  );

  it("accepts a partial v1 record and preserves Unicode notes", () => {
    const encoded = Buffer.from(JSON.stringify({ notes: "Synthetic note · café 🌱" })).toString("base64url");
    expect(decodeShareable(encoded)).toEqual({ ...emptyState(), notes: "Synthetic note · café 🌱" });
  });

  it("encodes to a URL-safe alphabet (no +, /, =)", () => {
    const enc = encodeShareable(SAMPLE);
    expect(enc).not.toMatch(/[+/=]/);
  });
});

describe("saved playbook storage", () => {
  it("loads existing v1 data without rewriting it", () => {
    const getItem = vi.fn(() => JSON.stringify(SAMPLE));
    const setItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { getItem, setItem } });
    expect(loadSavedState()).toEqual({ state: SAMPLE, status: "available" });
    expect(setItem).not.toHaveBeenCalled();
  });

  it("reports corrupt storage without replacing the original bytes", () => {
    const setItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { getItem: () => "{broken", setItem } });
    expect(loadSavedState()).toEqual({ state: emptyState(), status: "invalid" });
    expect(setItem).not.toHaveBeenCalled();
  });

  it("reports blocked reads and failed writes without pretending they persisted", () => {
    vi.stubGlobal("window", {
      get localStorage() { throw new Error("Synthetic storage failure"); },
    });
    expect(loadSavedState()).toEqual({ state: emptyState(), status: "unavailable" });
    expect(saveState(SAMPLE)).toBe(false);
  });

  it("preserves old saved data if a new write exceeds quota", () => {
    const original = JSON.stringify(SAMPLE);
    vi.stubGlobal("window", { localStorage: {
      getItem: () => original,
      setItem: () => { throw new Error("Synthetic quota failure"); },
    } });
    expect(saveState({ ...SAMPLE, notes: "Replacement fixture" })).toBe(false);
    expect(loadState()).toEqual(SAMPLE);
  });

  it("saves edits and an empty reset in the existing v1 format", () => {
    let saved: string | null = null;
    vi.stubGlobal("window", { localStorage: {
      getItem: () => saved,
      setItem: (_key: string, value: string) => { saved = value; },
    } });
    expect(saveState(SAMPLE)).toBe(true);
    expect(loadState()).toMatchObject({ regime: "easing", notes: SAMPLE.notes });
    expect(saveState(emptyState())).toBe(true);
    expect(loadState()).toMatchObject({ regime: null, notes: "" });
    expect(JSON.parse(saved!)).not.toHaveProperty("version");
  });
});

describe("deriveGuidance", () => {
  it("returns no bullets for an empty state and completion = 0/8", () => {
    const g = deriveGuidance(emptyState());
    expect(g.bullets).toHaveLength(0);
    expect(g.completed).toBe(0);
    expect(g.total).toBe(8);
  });

  it("returns one bullet per answered axis with the correct blurb", () => {
    const g = deriveGuidance(SAMPLE);
    expect(g.bullets).toHaveLength(8);
    const regimeBullet = g.bullets.find((b) => b.nodeRef === "/nodes/H1");
    expect(regimeBullet?.choiceLabel).toBe(REGIME_OPTIONS[0].label);
  });

  it("omits axes with null choices instead of bulleting them", () => {
    const partial: PlaybookState = {
      ...emptyState(),
      regime: "easing",
      debt: "leveraged",
    };
    const g = deriveGuidance(partial);
    expect(g.bullets.map((b) => b.nodeRef)).toEqual(["/nodes/H1", "/nodes/H7"]);
    expect(g.completed).toBe(2);
  });

  it("blurb text comes from the chosen option, not a generic placeholder", () => {
    const partial: PlaybookState = { ...emptyState(), career: "counter-cyclical" };
    const g = deriveGuidance(partial);
    expect(g.bullets[0].blurb).toBe(
      CAREER_OPTIONS.find((o) => o.value === "counter-cyclical")!.blurb,
    );
  });

  it("debt 'leveraged' produces the leverage warning blurb", () => {
    const partial: PlaybookState = { ...emptyState(), debt: "leveraged" };
    const g = deriveGuidance(partial);
    expect(g.bullets[0].blurb).toContain(
      DEBT_OPTIONS.find((o) => o.value === "leveraged")!.blurb.slice(0, 20),
    );
  });
});
