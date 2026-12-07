import "server-only";
import type { Anthropic } from "@anthropic-ai/sdk";
import { z } from "zod";
import { compose, INPUT_BOUNDS } from "@/components/widgets/regime-composer/model";
import { compute as leverageStress, inputsForAsset } from "@/components/widgets/leverage-stress/model";
import { compute as cryptoStress, DEFAULT_INPUTS as CRYPTO_DEFAULTS } from "@/components/widgets/crypto-sizer/model";
import type { findNode } from "@/lib/tracks";
import { verifiedTutorCalculation } from "./calculations";
import {
  MAX_TUTOR_HISTORY_TEXT,
  MAX_TUTOR_HISTORY_TURNS,
  MAX_TUTOR_QUESTION,
  TUTOR_SIMULATOR_SOURCE_ID,
  TUTOR_WIDGETS,
  type TutorWidgetContext,
} from "./contract";
import { lessonEvidence } from "./evidence";
import { buildSystemPrompt } from "./prompt";

const number = (min: number, max: number) => z.number().min(min).max(max);
const regimeInputs = z.strictObject({
  inflation: number(...INPUT_BOUNDS.inflation),
  fedFunds: number(...INPUT_BOUNDS.fedFunds),
  unemployment: number(...INPUT_BOUNDS.unemployment),
  sloos: number(...INPUT_BOUNDS.sloos),
});
const widget = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("regime"), inputs: regimeInputs, earlier: regimeInputs.optional() }),
  z.strictObject({ kind: z.literal("leverage"), inputs: z.strictObject({
    kind: z.enum(["primary-home", "rental-property", "margin-loan", "consumer"]),
    rateType: z.enum(["fixed", "floating"]),
    rateStressBp: number(0, 500),
    assetStressPct: number(0, 50),
    incomeStressPct: number(0, 60),
  }) }),
  z.strictObject({ kind: z.literal("crypto"), inputs: z.strictObject({
    allocationPct: number(0, 25),
    tailReturnPct: number(-50, 20),
    tailVolPct: number(20, 150),
    reserveReturnPct: number(0, 60),
    reserveVolPct: number(20, 120),
    drawdownPct: number(0, 100),
    restDrawdownPct: number(0, 100),
    restVolPct: z.literal(CRYPTO_DEFAULTS.restVolPct),
  }) }),
]);

const historyText = z.string().max(MAX_TUTOR_HISTORY_TEXT).trim().min(1);
export const TutorBody = z.object({
  nodeId: z.string().regex(/^[A-Ha-h][0-9]{1,3}$/).transform((id) => id.toUpperCase()),
  question: z.string().max(MAX_TUTOR_QUESTION).trim().min(1),
  layer: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  history: z.array(z.strictObject({ question: historyText, answer: historyText }))
    .max(MAX_TUTOR_HISTORY_TURNS).default([]),
  widget: widget.optional(),
}).refine((body) => !body.widget ||
  (body.layer === 2 && TUTOR_WIDGETS[body.widget.kind].nodeId === body.nodeId));

function simulatorEvidence(context: TutorWidgetContext): string {
  const inputs = JSON.stringify(context.inputs);
  switch (context.kind) {
    case "regime": {
      const { axes, detail } = compose(context.inputs, context.earlier);
      const readings = axes.map(({ label, value, level, comparison }) =>
        `${label}: ${value}% (${level})${comparison ? `, earlier ${comparison.earlier}%, change ${comparison.points.toFixed(1)} percentage points` : ""}`,
      ).join("\n");
      return `Hypothetical regime inputs: ${inputs}\n${readings}\n${detail}`;
    }
    case "leverage": {
      const sample = { ...inputsForAsset(context.inputs.kind), ...context.inputs };
      const result = leverageStress(sample);
      return `Shocks and rate type applied to the widget's standard illustrative position: ${inputs}
Model example starting APR: ${sample.apr}%
Model example stressed APR: ${result.effectiveStressedApr}%
Model example monthly payments: $${result.basePayment.toFixed(2)} before, $${result.stressedPayment.toFixed(2)} after
Model example remaining equity: ${result.stressedEquityPct.toFixed(1)}%. Maintenance margin breached: ${result.marginCall}.
${result.assumptions}`;
    }
    case "crypto": {
      const { stress, tail, reserve } = cryptoStress({ ...context.inputs, portfolio: CRYPTO_DEFAULTS.portfolio });
      return `Hypothetical bitcoin allocation and scenario inputs: ${inputs}
One-time stress loss: ${stress.portfolioLossPct.toFixed(1)}% of the portfolio. Modelled bitcoin variance share: ${tail.riskSharePct.toFixed(1)}% in the tail-risk reading and ${reserve.riskSharePct.toFixed(1)}% in the reserve-asset reading. The variance calculation assumes zero correlation. The stress applies both losses at the starting weights. Return, volatility and loss assumptions are illustrative.`;
    }
  }
}

export function prepareTutorRequest(found: NonNullable<ReturnType<typeof findNode>>, body: z.output<typeof TutorBody>) {
  const evidence = lessonEvidence(found.node.id, body.layer);
  if (!evidence) return null;
  if (body.widget) {
    evidence.simulator = {
      source: { id: TUTOR_SIMULATOR_SOURCE_ID, label: "Attached simulator", url: `/nodes/${found.node.id}?l=2` },
      result: simulatorEvidence(body.widget),
    };
  }
  const system = buildSystemPrompt(found, evidence);
  const messages: Anthropic.MessageParam[] = [];
  for (const turn of body.history) {
    messages.push({ role: "user", content: turn.question }, { role: "assistant", content: turn.answer });
  }
  messages.push({ role: "user", content: body.question });
  const calculatedReply = verifiedTutorCalculation(found.node.id, body.question, body.history, evidence, body.widget);
  return { system, messages, evidence, calculatedReply };
}
