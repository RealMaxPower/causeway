import { describe, expect, it } from "vitest";
import type { Anthropic } from "@anthropic-ai/sdk";
import { estimateCostMicros, meteredCostMicros, parseBudgetMicros, tutorPricing } from "@/lib/tutor/cost";
import { TUTOR_REPLY_FORMAT } from "@/lib/tutor/response";

const usage: Anthropic.Usage = {
  input_tokens: 1_000,
  output_tokens: 100,
  cache_creation: null,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
  inference_geo: "global",
  server_tool_use: null,
  service_tier: "standard",
};

describe("tutor cost", () => {
  it("charges known model rates in integer microdollars", () => {
    expect(meteredCostMicros(tutorPricing("claude-haiku-4-5")!, usage)).toBe(1_500);
    expect(meteredCostMicros(tutorPricing("claude-opus-4-7")!, usage)).toBe(7_500);
    expect(tutorPricing("constructor")).toBeUndefined();
    expect(tutorPricing("unknown-model")).toBeUndefined();
  });

  it("includes the residency surcharge for supported models", () => {
    const pricing = tutorPricing("claude-sonnet-4-6")!;
    expect(meteredCostMicros(pricing, usage)).toBe(4_500);
    expect(meteredCostMicros(pricing, { ...usage, inference_geo: "us" })).toBe(4_950);
    expect(meteredCostMicros(pricing, { ...usage, inference_geo: null })).toBe(4_950);
  });

  it("reserves for UTF-8 input and the full output limit", () => {
    const pricing = tutorPricing("claude-haiku-4-5")!;
    const messages = [{ role: "user", content: "€" }] as const;
    expect(estimateCostMicros(pricing, "abc", messages)).toBe(4_084 + Buffer.byteLength(JSON.stringify(TUTOR_REPLY_FORMAT)));
  });

  it("cannot settle absent, malformed, or unexpected usage as zero", () => {
    const pricing = tutorPricing("claude-haiku-4-5")!;
    expect(meteredCostMicros(pricing, undefined)).toBeNull();
    expect(meteredCostMicros(pricing, { ...usage, input_tokens: -1 })).toBeNull();
    expect(meteredCostMicros(pricing, { ...usage, output_tokens: NaN })).toBeNull();
    expect(meteredCostMicros(pricing, { ...usage, cache_creation_input_tokens: 10 })).toBeNull();
  });
});

describe("parseBudgetMicros", () => {
  it("defaults only when empty and preserves exact decimal amounts", () => {
    expect(parseBudgetMicros(undefined)).toBe(5_000_000);
    expect(parseBudgetMicros("  ")).toBe(5_000_000);
    expect(parseBudgetMicros(" 1.000001 ")).toBe(1_000_001);
    expect(parseBudgetMicros(".000001")).toBe(1);
  });

  it.each(["0", "-1", "1e4", "5 dollars", "0.0000001", "9999999999999999"])(
    "rejects an invalid budget %s",
    (value) => expect(parseBudgetMicros(value)).toBeNull(),
  );
});
