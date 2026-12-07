import { describe, expect, it } from "vitest";
import { simulateH3, PRESETS } from "@/components/widgets/rent-vs-own/model";
import { findNode } from "@/lib/tracks";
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

  it("leaves other lesson questions on the provider path", () => {
    expect(answer("A3", "What changes when a bank makes a loan?")).toBeUndefined();
    expect(answer("E1", "What was the Treasury-Fed Accord? ")).toBeUndefined();
    expect(answer("H3", "Why do a buyer and a lender receive different disclosures?")).toBeUndefined();
  });
});
