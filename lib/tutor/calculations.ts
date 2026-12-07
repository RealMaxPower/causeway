import "server-only";
import { compute as computeCrypto, computeStressLoss, DEFAULT_INPUTS as CRYPTO_DEFAULTS, type StressInputs } from "@/components/widgets/crypto-sizer/model";
import { compute } from "@/components/widgets/debt-dynamics/model";
import { TUTOR_H9_STRESS_SOURCE, TUTOR_WIDGETS, type TutorReply, type TutorSource, type TutorTurn, type TutorWidgetContext } from "./contract";
import type { LessonEvidence } from "./evidence";

const DECIMAL = String.raw`[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)`;
const PERCENT = String.raw`(${DECIMAL})\s*(?:%|percent\b)`;
const percentPattern = new RegExp(String.raw`(?:^|[^\w.,+-])${PERCENT}`, "gi");

function labelled(label: string) {
  return {
    before: new RegExp(String.raw`\b(?:${label})\s*(?:(?:is|are|of|at|equals)\s+|[:=]\s*)?$`, "i"),
    after: new RegExp(String.raw`^\s*(?:${label})\b`, "i"),
  };
}

const fields = {
  interest: labelled(String.raw`(?:nominal\s+)?interest(?:\s+rates?)?`),
  growth: labelled(String.raw`(?:nominal\s+)?(?:gdp\s+)?growth(?:\s+rates?)?|grows?`),
  deficit: labelled(String.raw`primary\s+deficit`),
  surplus: labelled(String.raw`primary\s+surplus`),
  balance: labelled(String.raw`primary\s+balance`),
  debt: labelled(String.raw`(?:initial|starting)\s+(?:gross\s+)?debt(?:[- ]to[- ]gdp)?(?:\s+ratios?)?|(?:debt\s+ratios?\s+)?start(?:s|ing)?|start(?:s|ing)?\s+with\s+(?:a\s+)?debt\s+ratio`),
} as const;
type Field = keyof typeof fields;

function readDebtScenario(question: string) {
  const values = new Map<Field, number>();
  const startingDebt: number[] = [];
  let priorDebtEnd = -1;

  const figures = [...question.matchAll(percentPattern)];
  if (figures.length < 4 || figures.length > 7 || figures.length !== [...question.matchAll(/%|\bpercent\b/gi)].length) return null;
  for (const match of figures) {
    const start = match.index! + match[0].indexOf(match[1]);
    const end = match.index! + match[0].length;
    const value = Number(match[1].replaceAll(",", ""));
    if (!Number.isFinite(value) || Math.abs(value) > 100_000) return null;
    const before = question.slice(0, start);
    const after = question.slice(end);
    const roles = (Object.keys(fields) as Field[]).filter((key) =>
      fields[key].before.test(before) || fields[key].after.test(after),
    );
    if (!roles.length && priorDebtEnd >= 0 && /^(?:\s+of GDP)?\s*(?:,\s*(?:and\s+)?|and\s+(?:the other\s+with\s+)?)$/i.test(question.slice(priorDebtEnd, start))) {
      roles.push("debt");
    }
    if (roles.length !== 1) return null;

    const [role] = roles;
    if (role === "debt") {
      if (value < 0 || startingDebt.length >= 4) return null;
      startingDebt.push(value);
      priorDebtEnd = end;
    } else {
      if (values.has(role)) return null;
      values.set(role, value);
    }
  }

  const r = values.get("interest");
  const g = values.get("growth");
  if (r === undefined || g === undefined || r <= -100 || g <= -100 || !startingDebt.length) return null;
  const fiscal = (["deficit", "surplus", "balance"] as const).filter((key) => values.has(key));
  if (fiscal.length !== 1) return null;
  const [kind] = fiscal;
  const amount = values.get(kind)!;
  if (kind !== "balance" && amount < 0) return null;
  return { r, g, pb: kind === "deficit" ? -amount : amount, startingDebt };
}

const formatPercent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const DEBT_SOURCE = "imf-debt-projection-guide-2021";
const MORTGAGE_SOURCE = "fhfa-mortgage-lock-in-2024";

function citedReply(source: TutorSource, status: TutorReply["status"], statements: string[]): TutorReply {
  return {
    status,
    text: `${statements.join("\n\n")} [Source: ${source.id}]`,
    sources: [source],
  };
}

function replyWithSource(evidence: LessonEvidence, id: string, status: TutorReply["status"], statements: string[]): TutorReply {
  const source = evidence.sources.get(id);
  if (!source) return { status: "uncertain", text: "Consult the lesson for the calculation and its assumptions.", sources: [] };
  return citedReply({ id, label: `${source.who} (${source.year})`, url: source.url }, status, statements);
}

function asksDebtProjection(question: string) {
  return /\b(?:first year|year one|year 1|next year|1[- ]year|one[- ]year)\b/i.test(question) ||
    /\b(?:debt(?:[- ]to[- ]GDP)?|ratios?)\b/i.test(question) && (
      /\b(?:calculate|compute|project|how much)\b/i.test(question) ||
      /\b(?:interest|growth|primary (?:deficit|surplus|balance))\b/i.test(question) && /\d\s*(?:%|percent\b)/i.test(question)
    );
}

function debtReply(question: string, evidence: LessonEvidence): TutorReply {
  const scenario = readDebtScenario(question);
  const differentAssumptions = /\b(?:real (?:interest|growth|GDP)|long[- ](?:run|term)|steady state|(?:second|third|fourth) year|(?:two|three|four|five|ten|several|many)[- ]years?|decades?|(?:both |the )?rates? (?:move|rise|fall|vary|change))\b/i.test(question) ||
    [...question.matchAll(/\b(?:(\d+)[- ]years?|year\s+(\d+))\b/gi)].some((match) => Number(match[1] ?? match[2]) !== 1);
  if (!scenario || differentAssumptions) {
    return replyWithSource(evidence, DEBT_SOURCE, "uncertain", [
      "For a one-year example, give the starting debt-to-GDP ratio, nominal interest rate, nominal GDP growth, and the primary surplus or deficit. Use percentages and state whether the primary balance is a surplus or a deficit.",
      "The lesson model scales existing debt by the interest and growth rates, then adds a primary deficit or subtracts a primary surplus.",
    ]);
  }

  const { r, g, pb, startingDebt } = scenario;
  const projections = startingDebt.map((d0) => ({ d0, model: compute({ r, g, pb, d0 }) }));
  const results = projections.map(({ d0, model }) => {
    const direction = Math.abs(model.firstYearChange) < 1e-8 ? "stays at" : model.firstYearChange > 0 ? "rises to" : "falls to";
    return `From ${formatPercent.format(d0)}% of GDP, the ratio ${direction} ${formatPercent.format(model.path[1].debt)}% of GDP.`;
  });
  const balance = pb === 0 ? "a balanced primary budget" :
    `a primary ${pb > 0 ? "surplus" : "deficit"} of ${formatPercent.format(Math.abs(pb))}% of GDP`;
  const adjustment = pb === 0 ? "applies no primary adjustment" : pb > 0 ? "subtracts the surplus" : "adds the deficit";
  return replyWithSource(evidence, DEBT_SOURCE, "grounded", [
    `With ${formatPercent.format(r)}% nominal interest, ${formatPercent.format(g)}% nominal GDP growth, and ${balance}, the model gives these year-one ratios.`,
    ...results,
    `The calculation scales the starting ratio by (1 + nominal interest) ÷ (1 + nominal growth), then ${adjustment}. Gross debt has a floor of zero in the model.`,
  ]);
}

const comparisonRate = String.raw`(?:comparison|discount)\s+rate`;
const ratePair = new RegExp(String.raw`\b${comparisonRate}\s+(?:(?:rises|falls|moves|changes|goes)\s+)?from\s+${PERCENT}\s+to\s+${PERCENT}`, "gi");
const increase = new RegExp(String.raw`\b(?:${comparisonRate}\s+(?:rises|increases|goes up|is higher)|higher\s+${comparisonRate}|(?:raise|increase|raising|increasing)\s+(?:the\s+)?${comparisonRate})\b`, "i");
const decrease = new RegExp(String.raw`\b(?:${comparisonRate}\s+(?:falls|decreases|drops|goes down|is lower)|lower\s+${comparisonRate}|(?:lower|decrease|lowering|decreasing)\s+(?:the\s+)?${comparisonRate})\b`, "i");
const comparisonQuestion = /\b(?:(?:comparison|discount)\s+rate|payment advantage|present value)\b/i;

function mortgageReply(question: string, evidence: LessonEvidence): TutorReply {
  const directions = new Set<number>();
  if (increase.test(question)) directions.add(1);
  if (decrease.test(question)) directions.add(-1);
  for (const match of question.matchAll(ratePair)) {
    const [before, after] = [Number(match[1].replaceAll(",", "")), Number(match[2].replaceAll(",", ""))];
    if (Number.isFinite(before) && Number.isFinite(after) && before >= 0 && after >= 0) directions.add(Math.sign(after - before));
  }

  const formula = "The payment advantage is the remaining loan balance minus the present value of its scheduled payments.";
  const cash = "With the sale price, selling costs, and full loan payoff held fixed, cash at sale stays the same.";
  const needsAmount = /\b(?:how much|calculate|what (?:is|would be) (?:the )?(?:dollar|exact|new) (?:amount|value|payment advantage)|(?:dollar|exact) (?:amount|value))\b/i.test(question);
  const ambiguous = /\b(?:rises? or falls?|higher or lower|increas(?:e|es) or decreas(?:e|es)|(?:variable|adjustable|floating)[- ]rate)\b/i.test(question);
  if (directions.size !== 1 || needsAmount || ambiguous) {
    return replyWithSource(evidence, MORTGAGE_SOURCE, "uncertain", [
      formula,
      "For a fixed schedule of positive payments, a higher comparison rate lowers present value and widens the advantage. A lower comparison rate raises present value and narrows the advantage.",
      needsAmount ? "Use the lesson calculator with the fixed payment schedule, remaining term, current payoff, and comparison rates to get the amount." : cash,
    ]);
  }

  const [direction] = directions;
  // At a fixed payoff, the gap moves in the opposite direction to the value of the same payment stream.
  const change = direction === 1 ? "A higher comparison rate lowers the present value of the fixed payments. The payment advantage widens at a fixed balance." :
    direction === -1 ? "The present value of the fixed payments rises when the comparison rate falls. The payment advantage narrows at a fixed balance." :
      "With the same comparison rate and payment schedule, the present value and payment advantage stay the same.";
  return replyWithSource(evidence, MORTGAGE_SOURCE, "grounded", [formula, change, cash]);
}

const bitcoin = String.raw`(?:bitcoin|btc)`;
const portfolio = String.raw`(?:(?:a|the|my|this)\s+)?portfolio`;
const lossVerb = String.raw`(?:falls?|drops?|declines?|loses?)\s+(?:by\s+)?`;
const allocation = labelled(String.raw`${bitcoin}\s+(?:allocation|weight|position)|(?:allocation|weight)\s+(?:in|to)\s+${bitcoin}`);
const shareBefore = new RegExp(String.raw`\b${bitcoin}\s+(?:is|makes up|represents)\s+$`, "i");
const shareAfter = new RegExp(String.raw`^\s+(?:in|to)\s+${bitcoin}\b`, "i");
const ofPortfolio = new RegExp(String.raw`^\s+of\s+${portfolio}\b`, "i");
const bitcoinLossBefore = new RegExp(String.raw`\b${bitcoin}(?:\s+(?:allocation|position))?(?:\s+(?:is|makes up|represents)\s+${PERCENT}(?:\s+of\s+${portfolio})?,?\s+and)?\s+${lossVerb}$`, "i");
const otherLossBefore = new RegExp(String.raw`\b(?:rest(?:\s+of\s+${portfolio})?|(?:other|remaining|non-bitcoin)\s+(?:holdings|assets))\s+${lossVerb}$`, "i");

function readStressScenario(question: string): StressInputs | null {
  const figures = [...question.matchAll(percentPattern)];
  if (figures.length !== 3 || [...question.matchAll(/\d\s*(?:%|percent\b)/gi)].length !== 3) return null;
  const values: Partial<StressInputs> = {};
  for (const match of figures) {
    const start = match.index! + match[0].indexOf(match[1]);
    const before = question.slice(0, start);
    const after = question.slice(match.index! + match[0].length);
    const value = Number(match[1].replaceAll(",", ""));
    if (!Number.isFinite(value) || value < 0 || value > 100) return null;
    const roles: (keyof StressInputs)[] = [];
    if (allocation.before.test(before) || allocation.after.test(after) || shareAfter.test(after) ||
        (shareBefore.test(before) && ofPortfolio.test(after))) {
      roles.push("allocationPct");
    }
    if (bitcoinLossBefore.test(before)) roles.push("drawdownPct");
    if (otherLossBefore.test(before)) roles.push("restDrawdownPct");
    if (roles.length !== 1 || roles[0] in values) return null;
    values[roles[0]] = value;
  }
  const { allocationPct, drawdownPct, restDrawdownPct } = values;
  if (allocationPct === undefined || drawdownPct === undefined || restDrawdownPct === undefined) return null;
  return { allocationPct, drawdownPct, restDrawdownPct };
}

const asksStressLoss = /\b(?:(?:total (?:stress )?|combined |stress |portfolio )(?:loss|drawdown)|(?:how much|what percent(?:age)?)\b[^.!?]{0,80}\b(?:loses?|lost|loss))\b/i;
const asksAttachedStress = /^(?:what is|what's) (?:the )?(?:total )?(?:stress|portfolio) loss (?:with|using|under) (?:these|the attached) (?:settings|assumptions|inputs)\??(?:\s+(?:what|does|is)\b[^.!?]{0,70}\b(?:correlation|variance)\b[^.!?]{0,70}\?)?$/i;
const needsDifferentModel = /\b(?:in dollars?|dollar (?:amount|loss)|how many dollars?|after rebalanc\w*|with (?:borrowing|leverage|fees)|should I|each (?:day|month|year))\b/i;

function cryptoReply(question: string, evidence: LessonEvidence, widget?: TutorWidgetContext): TutorReply | undefined {
  const attached = widget?.kind === "crypto" ? evidence.simulator : undefined;
  if (widget?.kind === "crypto" && (!attached || (question !== TUTOR_WIDGETS.crypto.question && !asksAttachedStress.test(question)))) return;
  if (!attached && !asksStressLoss.test(question)) return;
  const inputs = widget?.kind === "crypto" ? widget.inputs : readStressScenario(question);
  if (!inputs || needsDifferentModel.test(question)) {
    return citedReply(TUTOR_H9_STRESS_SOURCE, "uncertain", [
      "For a one-time loss as a percentage of the portfolio, state the starting bitcoin weight and the percentage declines in bitcoin and the other holdings.",
      "The model multiplies each starting weight by its decline and adds the contributions. It holds the starting positions fixed during the shock.",
    ]);
  }

  const stress = computeStressLoss(inputs);
  const { allocationPct, drawdownPct, restDrawdownPct } = inputs;
  const statements = [
    `In this one-time stress scenario, the portfolio loses ${formatPercent.format(stress.portfolioLossPct)}% of its starting value.`,
    `Bitcoin contributes ${formatPercent.format(stress.cryptoLossPct)} percentage points (${formatPercent.format(allocationPct)}% × ${formatPercent.format(drawdownPct)}%). The other holdings contribute ${formatPercent.format(stress.otherLossPct)} percentage points (${formatPercent.format(100 - allocationPct)}% × ${formatPercent.format(restDrawdownPct)}%).`,
    "Both declines apply to the same starting holdings. The model adds the contributions before rounding them for display.",
  ];
  if (widget?.kind === "crypto" && /\b(?:variance|correlation)\b/i.test(question)) {
    const { tail, reserve } = computeCrypto({ ...CRYPTO_DEFAULTS, ...widget.inputs });
    statements.push(`The separate variance estimate assumes zero correlation. Bitcoin represents ${formatPercent.format(tail.riskSharePct)}% of portfolio variance under the tail-risk assumptions and ${formatPercent.format(reserve.riskSharePct)}% under the reserve-asset assumptions.`);
  }
  return citedReply(attached?.source ?? TUTOR_H9_STRESS_SOURCE, "grounded", statements);
}

export function verifiedTutorCalculation(nodeId: string, question: string, history: readonly TutorTurn[], evidence: LessonEvidence, widget?: TutorWidgetContext): TutorReply | undefined {
  const normalized = question.replace(/−/g, "-");
  const followUp = /\b(?:what if|instead|same inputs|same scenario|what about)\b/i.test(normalized);
  if (nodeId === "E1" && (asksDebtProjection(normalized) || followUp && history.some((turn) => asksDebtProjection(turn.question)))) {
    return debtReply(normalized, evidence);
  }
  if (nodeId === "H3" && (comparisonQuestion.test(normalized) || followUp && history.some((turn) => comparisonQuestion.test(turn.question)))) {
    return mortgageReply(normalized, evidence);
  }
  if (nodeId === "H9") return cryptoReply(normalized, evidence, widget);
}
