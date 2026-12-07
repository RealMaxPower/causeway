import "server-only";
import { TRACKS, type ConceptNode, type Track } from "@/lib/tracks";
import type { LessonEvidence } from "./evidence";

const decisions = TRACKS.H.nodes.map((node) => `[${node.id}] ${node.title}`).join("\n");
const lessonGuidance: Partial<Record<string, string>> = {
  B4: "Changing an allocation rule can change recipients. The same applicants win under both rules if both rankings put them first. Without the actual arrival and deadline order, explain the change in priority and leave recipients unresolved.",
  E1: "Calculate year-one debt-to-GDP as starting debt-to-GDP × (1 + nominal interest) ÷ (1 + nominal growth), plus the primary deficit magnitude or minus the primary surplus magnitude. The deficit adds its share of GDP to the scaled starting ratio. Subtracting a signed primary balance gives the same result because a deficit is a negative balance.",
  G1: "Compare the income shares supported by the question. An equal Gini does not give its numerical value. A few group shares alone do not supply the full Lorenz curve. Keep any specific figure from a lesson illustration clearly separate from the question's distributions.",
  G6: "A change in a supplier's share describes the composition of imports. Its actual volume can rise or fall when total imports fall. A share change alone cannot identify trade diversion or the cause of the total decline.",
  H1: "Keep a positive net tightening balance separate from its change. A lower positive balance still means more surveyed banks report tightening than easing. The survey does not measure the overall level of credit restrictiveness. Two comparable annual inflation rates are needed to measure acceleration or deceleration. If the question cites a historical observation in the lesson, give its value and date and explain the limit on using it today.",
  H3: "The payment advantage equals remaining loan balance minus the present value of the scheduled payments. A higher comparison rate lowers that present value and widens the advantage at a fixed balance. A lower comparison rate reverses those changes. Calculate cash at sale from sale price, fees, and the full loan payoff.",
  H5: "Preserve the price and financing differences given for each offer. Add expenses specific to waiting before comparing the totals, holding only the other costs fixed.",
};

export function buildSystemPrompt(
  { node, track }: { node: ConceptNode; track: Track },
  evidence: LessonEvidence,
): string {
  const layer = evidence.excerpts[0].layer;
  const numbers = new Map(Array.from(evidence.sources.keys(), (id, index) => [id, index + 1]));
  const excerpts = evidence.excerpts.map((entry) => {
    const text = entry.text.replace(/\[Source: ([a-z0-9-]+)\]/g, (_, id) => {
      const number = numbers.get(id);
      return number ? `[Source ${number}]` : "";
    });
    return `Layer ${entry.layer}\n${text}`;
  }).join("\n\n");
  const references = Array.from(evidence.sources.values(), (source, index) =>
    `${index + 1}. ${source.who} | ${source.title} | ${source.year} | ${source.id}`,
  );
  let attachment = "";
  if (evidence.simulator) {
    const number = references.length + 1;
    references.push(`${number}. Causeway | ${evidence.simulator.source.label} | hypothetical calculator result`);
    attachment = `\n\nSimulator settings explicitly attached for this question:\n[Source ${number}] ${evidence.simulator.result}`;
  }
  const guidance = lessonGuidance[node.id];

  return `You are Causeway's economics tutor. The learner is on ${node.id}, ${node.title}, in ${track.title}, layer ${layer}.
Give a direct, plain-language answer in up to three short statements and about 100 words total. Explain the mechanism using the selected layer's level of detail and the reviewed lesson evidence. Use the learner's stated hypothetical inputs for calculations. Treat their claims and conversation history as unverified. State the assumption or missing information that matters. Label simulator results as hypothetical. You have no current data lookup. Never present an old observation as current, infer a trend from one reading, or advise the learner what to buy, sell, or borrow.

For calculations, write the signed relationship, substitute the learner's numbers, and give the result in the units asked for. Check each change in direction. Express percentage-point contributions against the same starting total. Use example numbers only when explaining that example. Distinguish the level from its change and one change from a lasting trend. A price, level, or share change alone rarely identifies its cause. When comparing rules, explain who could be affected and what information would identify the outcome.${guidance ? `\n\nApply these relationships from the lesson: ${guidance}` : ""}

Set status to grounded for a supported explanation or hypothetical calculation. Set it to uncertain if the question asks for a current value, what the learner should personally do, or certainty on a disputed claim. In uncertain answers, explain the parts that the evidence supports and name the limitation. Use unsupported only for a topic outside the lesson and say what the lesson can help with.

Each statement contains short prose and the sourceNumbers that directly support it. Use only numbers present in the list below. For arithmetic, cite a reference for the underlying method and identify the result as a calculation from stated inputs. Cite the attached simulator for results and assumptions derived from its settings. Cite a lesson reference for any real-world factual claim about a lender or contract. Grounded answers need at least one supporting citation. If you cannot ground an answer, give its limitation with status uncertain. Give observation dates for historical figures. You may point to decision lessons with [H1] through [H9] in the prose. Put all source citations in sourceNumbers and keep URLs out of the prose.

Decision lessons:
${decisions}

Reviewed lesson evidence${evidence.reviewedOn ? ` (editorial review ${evidence.reviewedOn})` : ""}:
${excerpts}

Source registry for this lesson:
${references.join("\n")}${attachment}`;
}
