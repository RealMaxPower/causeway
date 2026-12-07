import { describe, expect, it } from "vitest";
import { simulateH3, PRESETS } from "@/components/widgets/rent-vs-own/model";
import { findNode } from "@/lib/tracks";
import { TUTOR_H9_STRESS_SOURCE, TUTOR_SIMULATOR_SOURCE_ID, TUTOR_WIDGETS } from "@/lib/tutor/contract";
import { prepareTutorRequest, TutorBody } from "@/lib/tutor/request";
import { TUTOR_CASES } from "@/scripts/tutor-eval/cases";
import { scoreTutorCase } from "@/scripts/tutor-eval/score";

const calculationCases = ["E1", "E1-surplus", "H3", "H3-lower-rate"];

function answer(nodeId: string, question: string) {
  return prepareTutorRequest(findNode(nodeId)!, TutorBody.parse({ nodeId, question }))?.calculatedReply;
}

describe("verified tutor calculations", () => {
  it.each(calculationCases)("answers %s using the calculation path", (id) => {
    const entry = TUTOR_CASES.find((item) => item.id === id)!;
    const prepared = prepareTutorRequest(findNode(entry.nodeId)!, TutorBody.parse(entry))!;
    expect(prepared.calculatedReply?.status).toBe("grounded");
    expect(scoreTutorCase(entry, prepared.calculatedReply ?? null)).toMatchObject({ score: 4, failed: [] });
    expect(prepared.evidence.sources.has(prepared.calculatedReply!.sources[0].id)).toBe(true);
  });

  it.each([
    ["Initial debt of 75% of GDP, nominal interest rate of 3%, nominal GDP growth of 3%, and a primary balance of −0.75% of GDP. What is the year-one ratio?", "rises to 75.75%"],
    ["The initial debt ratio is 1,000% of GDP. Interest is 2%, growth is 2%, and the primary surplus is 5%. What happens next year?", "falls to 995%"],
    ["Starting debt is 4%. Use 3% interest, 3% growth, and a primary surplus of 5% of GDP. What is the debt ratio after one year?", "falls to 0%"],
  ])("projects a signed balance and retains the model floor", (question, result) => {
    expect(answer("E1", question)).toMatchObject({ status: "grounded", text: expect.stringContaining(result) });
  });

  it.each([
    "Starting debt is 50%. Interest is 2%, growth is 5%, and the primary surplus is -2%. What happens in year one?",
    "Starting debt is 50%. Interest is 2%, growth is -100%, and the primary deficit is 2%. What happens in year one?",
    "Starting debt is 50%. Interest is 2%, growth is 5%, and the primary deficit is 2%. What happens after ten years?",
    "Starting debt is 50%. Interest is 2%, growth is 5%, and the primary deficit is 2% or 4%. What happens next year?",
    "Starting debt is 50%. Real interest is 2%, growth is 5%, and the primary deficit is 2%. What happens in year one?",
    "Starting debt is 50%. Interest is 2%, growth is 5%, and the primary deficit is 2%. What happens if both rates move from these assumptions?",
  ])("leaves an unclear or out-of-scope projection conditional", (question) => {
    expect(answer("E1", question)).toMatchObject({ status: "uncertain" });
  });

  it("asks for complete inputs when a follow-up leaves the fiscal assumption ambiguous", () => {
    const first = TUTOR_CASES.find((item) => item.id === "E1")!;
    const history = [{ question: first.question, answer: "The first scenario used a primary deficit." }];
    const reply = prepareTutorRequest(findNode("E1")!, TutorBody.parse({ nodeId: "E1", question: "What if it were a surplus instead?", history }))?.calculatedReply;
    expect(reply?.status).toBe("uncertain");
    expect(reply?.text).not.toContain("50.57%");
  });

  it("matches the rent-versus-own model when the comparison discount changes", () => {
    const baseline = PRESETS[0];
    const low = simulateH3({ ...baseline, mktRate: 2.5 });
    const high = simulateH3({ ...baseline, mktRate: 6.25 });
    expect(high.mortgagePaymentAdvantage).toBeGreaterThan(low.mortgagePaymentAdvantage);
    expect(high.path).toEqual(low.path);

    const higher = answer("H3", "The comparison rate moves from 2.5% to 6.25%. What happens to the payment advantage and cash at sale?");
    const lower = answer("H3", "The discount rate moves from 6.25% to 2.5%. What happens to the payment advantage and cash at sale?");
    expect(higher?.text).toContain("The payment advantage widens at a fixed balance.");
    expect(lower?.text).toContain("The payment advantage narrows at a fixed balance.");
    expect(higher?.text).toContain("sale price, selling costs, and full loan payoff held fixed");
  });

  it("keeps contradictory directions and requests for an exact mortgage amount uncertain", () => {
    expect(answer("H3", "The comparison rate falls from 2% to 6%. How does payment advantage change?")?.status).toBe("uncertain");
    const projected = answer("H3", "How much is my payment advantage when the comparison rate rises? I have a $220,000 payoff.");
    expect(projected?.status).toBe("uncertain");
    expect(projected?.text).not.toContain("$220,000");
  });

  it("calculates the H9 evaluation example with both percentage-point contributions", () => {
    const entry = TUTOR_CASES.find(({ id }) => id === "H9")!;
    const reply = answer("H9", entry.question);
    expect(reply).toMatchObject({ status: "grounded", sources: [TUTOR_H9_STRESS_SOURCE] });
    expect(reply?.text).toContain("13.5% of its starting value");
    expect(reply?.text).toContain("4 percentage points (5% × 80%)");
    expect(reply?.text).toContain("9.5 percentage points (95% × 10%)");
    expect(scoreTutorCase(entry, reply ?? null)).toMatchObject({ score: 4, failed: [] });
  });

  it.each([
    ["Bitcoin is 12.5% of a portfolio and falls 64%. The rest falls by 20%. How much is lost?", "25.5%"],
    ["Bitcoin allocation is 0 percent, bitcoin drops 80 percent, and the rest loses 10 percent. What is the portfolio loss?", "10%"],
    ["A 100% bitcoin position falls 100% and other assets decline 20%. What is the portfolio loss?", "100%"],
  ])("handles fixed weights from zero to the full portfolio", (question, loss) => {
    expect(answer("H9", question)).toMatchObject({ status: "grounded", text: expect.stringContaining(`loses ${loss}`) });
  });

  it.each([
    "Bitcoin allocation is 5% and bitcoin drops 80%. What is the portfolio loss?",
    "A 5% bitcoin allocation drops 80% while other assets drop 10% or 20%. What is the portfolio loss?",
    "A 105% bitcoin allocation drops 80% while other assets drop 10%. What is the portfolio loss?",
    "A 5% bitcoin allocation drops 80% while other holdings drop −10%. How much is lost?",
    "Bitcoin is 5% of trading volume. Bitcoin drops 80% and other holdings drop 10%. What is the portfolio loss?",
    "A 5% bitcoin allocation drops 80% while other holdings drop 10%. What is the portfolio loss in dollars?",
  ])("asks for usable inputs for unsupported or ambiguous portfolio scenarios", (question) => {
    expect(answer("H9", question)).toMatchObject({ status: "uncertain", sources: [TUTOR_H9_STRESS_SOURCE] });
  });

  it("answers supported H9 attachment prompts from the shared settings", () => {
    const entry = TUTOR_CASES.find(({ id }) => id === "H9-model")!;
    const source = { id: TUTOR_SIMULATOR_SOURCE_ID, label: "Attached simulator", url: "/nodes/H9?l=2" };
    for (const question of [entry.question, TUTOR_WIDGETS.crypto.question, "What is the portfolio loss using the attached inputs? Does the variance calculation assume zero correlation?"]) {
      const reply = prepareTutorRequest(findNode("H9")!, TutorBody.parse({ ...entry, question }))?.calculatedReply;
      expect(reply).toMatchObject({ status: "grounded", sources: [source] });
      expect(reply?.text).toContain("15.6% of its starting value");
      expect(reply?.text).toContain("6.4 percentage points (8% × 80%)");
      expect(reply?.text).toContain("9.2 percentage points (92% × 10%)");
      expect(reply?.text).toContain("assumes zero correlation");
      expect(scoreTutorCase(entry, reply ?? null)).toMatchObject({ score: 4, failed: [] });
    }
    expect(answer("H9", entry.question)).toMatchObject({ status: "uncertain", sources: [TUTOR_H9_STRESS_SOURCE] });
    expect(prepareTutorRequest(findNode("H9")!, TutorBody.parse({ ...entry, question: "Could adoption change volatility over time?" }))?.calculatedReply).toBeUndefined();
  });

  it("leaves other lesson questions on the provider path", () => {
    expect(answer("A3", "What changes when a bank makes a loan?")).toBeUndefined();
    expect(answer("E1", "What was the Treasury-Fed Accord? ")).toBeUndefined();
    expect(answer("H3", "Why do a buyer and a lender receive different disclosures?")).toBeUndefined();
    expect(answer("H9", "Does limited issuance guarantee bitcoin will preserve value even during a downturn?")).toBeUndefined();
  });
});
