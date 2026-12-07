import "server-only";
import type { Anthropic } from "@anthropic-ai/sdk";
import { TUTOR_REPLY_FORMAT } from "./response";

export const DEFAULT_TUTOR_MODEL = "claude-haiku-4-5";
export const TUTOR_OUTPUT_TOKENS = 400;
const FORMAT_BYTES = Buffer.byteLength(JSON.stringify(TUTOR_REPLY_FORMAT));

interface Pricing {
  /** USD per million tokens, equivalently microdollars per token. */
  input: number;
  output: number;
  usSurcharge: boolean;
}

// Direct Claude API standard tier. https://platform.claude.com/docs/en/about-claude/pricing
const haiku = { input: 1, output: 5, usSurcharge: false };
const prices = new Map<string, Pricing>([
  ["claude-haiku-4-5", haiku],
  ["claude-haiku-4-5-20251001", haiku],
  ["claude-sonnet-4-6", { input: 3, output: 15, usSurcharge: true }],
  ["claude-opus-4-7", { input: 5, output: 25, usSurcharge: true }],
]);

export function tutorPricing(model: string): Pricing | undefined {
  return prices.get(model);
}

export function parseBudgetMicros(value: string | undefined): number | null {
  const amount = value?.trim() || "5";
  if (!/^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(amount)) return null;
  const [dollars, fraction = ""] = amount.split(".");
  const micros = Number(dollars) * 1_000_000 + Number(fraction.padEnd(6, "0"));
  return micros > 0 && Number.isSafeInteger(micros) ? micros : null;
}

function costMicros(pricing: Pricing, input: number, output: number, surcharge: boolean) {
  const base = pricing.input * input + pricing.output * output;
  return surcharge ? Math.ceil((base * 11) / 10) : base;
}

/** Reserve one token per UTF-8 byte, plus headroom for framing and format instructions. */
export function estimateCostMicros(pricing: Pricing, system: string, messages: readonly Anthropic.MessageParam[]): number {
  const input = Buffer.byteLength(system) + Buffer.byteLength(JSON.stringify(messages)) + FORMAT_BYTES + 2_048;
  return costMicros(pricing, input, TUTOR_OUTPUT_TOKENS, pricing.usSurcharge);
}

/** Account for the uncached text request sent by the tutor. */
export function meteredCostMicros(pricing: Pricing, usage: Anthropic.Usage | undefined): number | null {
  if (!usage) return null;
  const { input_tokens: input, output_tokens: output } = usage;
  if (![input, output].every((tokens) => Number.isSafeInteger(tokens) && tokens >= 0)) return null;
  if (usage.cache_creation_input_tokens || usage.cache_read_input_tokens ||
      (usage.service_tier && usage.service_tier !== "standard") ||
      usage.server_tool_use?.web_fetch_requests || usage.server_tool_use?.web_search_requests) return null;

  // If geography is missing, keep the higher rate for models that support it.
  const micros = costMicros(pricing, input, output, pricing.usSurcharge && usage.inference_geo !== "global");
  return Number.isSafeInteger(micros) ? micros : null;
}
