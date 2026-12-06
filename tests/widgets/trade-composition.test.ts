import { describe, expect, it } from "vitest";
import { BASELINE, SCENARIOS, summarizeSupply } from "@/components/widgets/trade-composition/model";

describe("trade composition", () => {
  it("allows a supplier's volume to rise as its share falls", () => {
    const before = summarizeSupply(BASELINE);
    const growth = summarizeSupply(SCENARIOS[3].supply);
    expect(before).toMatchObject({ fromA: 60, shareFromA: 60, imports: 100 });
    expect(growth).toMatchObject({ fromA: 66, shareFromA: 55, imports: 120 });
  });

  it("distinguishes domestic replacement from weaker demand with the same import total", () => {
    const domestic = summarizeSupply(SCENARIOS[1].supply);
    const demand = summarizeSupply(SCENARIOS[2].supply);
    expect(domestic).toMatchObject({ imports: 70, madeAtHome: 80, usedAtHome: 150 });
    expect(demand).toMatchObject({ imports: 70, madeAtHome: 50, usedAtHome: 120 });
  });

  it("leaves import share unavailable when there are no imports", () => {
    const result = summarizeSupply({ fromA: 0, fromB: 0, madeAtHome: 50 });
    expect(result).toMatchObject({ imports: 0, shareFromA: null, usedAtHome: 50 });
  });
});
