import { describe, expect, it } from "vitest";
import {
  REGIME_PRESETS,
  regimeCaption,
  regimeName,
  smileFor,
} from "@/components/widgets/dollar-smile/model";

describe("dollar-smile model", () => {
  describe("smileFor", () => {
    it("allows stronger growth and higher stress to raise the score separately", () => {
      const middle = smileFor(0, 2);
      const usStrong = smileFor(2, 2);
      const riskOff = smileFor(0, 9);
      expect(usStrong).toBeGreaterThan(middle);
      expect(riskOff).toBeGreaterThan(middle);
    });

    it("reduces the calm adjustment as growth moves away from the middle", () => {
      const mild = smileFor(0, 1);
      const justOutside = smileFor(0.6, 1);
      expect(justOutside - mild).toBeGreaterThan(3);
    });

    it("pressure rises with US growth at fixed risk", () => {
      const r = 2;
      const at0 = smileFor(0, r);
      const at1 = smileFor(1, r);
      const at2 = smileFor(2, r);
      expect(at1).toBeGreaterThan(at0);
      expect(at2).toBeGreaterThan(at1);
      expect(smileFor(-0.4, r)).toBeGreaterThan(smileFor(-0.5, r));
    });

    it("pressure rises with risk at fixed growth", () => {
      const g = 1;
      const calm = smileFor(g, 0);
      const tense = smileFor(g, 5);
      const panic = smileFor(g, 10);
      expect(tense).toBeGreaterThan(calm);
      expect(panic).toBeGreaterThan(tense);
    });

    it("assigns more pressure to the combined 2022 scenario than to calm", () => {
      expect(smileFor(1.8, 6)).toBeGreaterThan(smileFor(0, 2));
    });
  });

  describe("regime presets", () => {
    it("includes six illustrative scenarios", () => {
      expect(REGIME_PRESETS).toHaveLength(6);
    });

    it("each preset has a name, growth, risk, and explanatory label", () => {
      for (const p of REGIME_PRESETS) {
        expect(p.name).toBeTruthy();
        expect(typeof p.growth).toBe("number");
        expect(typeof p.risk).toBe("number");
        expect(p.label.length).toBeGreaterThan(10);
      }
    });

    it("the COVID spike has the highest risk", () => {
      const sorted = [...REGIME_PRESETS].sort((a, b) => b.risk - a.risk);
      expect(sorted[0].name).toMatch(/COVID/);
    });
  });

  describe("regimeName", () => {
    it("identifies high stress when growth is modest or weak", () => {
      expect(regimeName(0, 7)).toBe("High global stress");
      expect(regimeName(-2, 9)).toBe("High global stress");
      expect(regimeName(2, 9)).toBe("Both channels");
    });

    it("identifies a US growth lead", () => {
      expect(regimeName(2, 3)).toBe("U.S. growth lead");
    });

    it("identifies weak relative growth when markets are calm", () => {
      expect(regimeName(-1, 2)).toBe("Weak relative growth");
    });

    it("classifies the middle as mixed pressures", () => {
      expect(regimeName(0, 3)).toBe("Mixed pressures");
    });
  });

  describe("regimeCaption", () => {
    it("returns non-empty descriptive text for every quadrant", () => {
      expect(regimeCaption(0, 9).length).toBeGreaterThan(20);
      expect(regimeCaption(2, 2).length).toBeGreaterThan(20);
      expect(regimeCaption(0, 2).length).toBeGreaterThan(20);
      expect(regimeCaption(2, 7).length).toBeGreaterThan(20);
    });
  });
});
