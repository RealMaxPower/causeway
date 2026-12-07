import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/tutor/route";
import { getSource } from "@/lib/sources";
import { MAX_TUTOR_BODY_BYTES } from "@/lib/tutor/contract";
import { estimateCostMicros, tutorPricing } from "@/lib/tutor/cost";
import { lessonEvidence } from "@/lib/tutor/evidence";
import type { Anthropic } from "@anthropic-ai/sdk";

const question = "What changes when a bank makes a loan?";
const source = getSource("boe-money-creation-2014")!;
const example = "A loan creates a matching deposit.";
const sourceNumber = [...lessonEvidence("A3", 1)!.sources.keys()].indexOf(source.id) + 1;
const answer = `${example} [Source: ${source.id}]`;
const groundedAnswer = { text: answer, status: "grounded", sources: [{
  id: source.id, label: `${source.who} (${source.year})`, url: source.url,
}] };
const redisEndpoint = "https://redis.example";
const tutorEndpoint = "https://causeway.example/api/tutor";

function request(body: unknown = { nodeId: "a3", question }, headers?: HeadersInit) {
  return new Request(tutorEndpoint, { method: "POST", body: JSON.stringify(body), headers });
}

function redisResult(result: number | number[] | string) {
  return Response.json({ result });
}

const redis = vi.fn(async (command: unknown[]) => {
  const key = String(command[3]);
  if (key.startsWith("tutor:rate:v2:minute:")) return redisResult([9, 10]);
  if (key.startsWith("tutor:rate:v2:day:")) return redisResult([199, 200]);
  if (key.startsWith("tutor:budget:v1:")) return redisResult(1);
  throw new Error("Unexpected Redis command.");
});
const provider = vi.fn<(body: unknown, signal: AbortSignal | null | undefined) => Promise<Response>>(async () => Response.json({
  content: [{ type: "text", text: JSON.stringify({ status: "grounded", statements: [{ text: example, sourceNumbers: [sourceNumber] }] }) }],
  stop_reason: "end_turn",
  usage: { input_tokens: 100, output_tokens: 20 },
}));

function budgetCommands() {
  return redis.mock.calls.map(([command]) => command)
    .filter((command) => String(command[3]).startsWith("tutor:budget:v1:"));
}

beforeEach(() => {
  const env = {
    NODE_ENV: "production",
    ANTHROPIC_API_KEY: "fixture",
    TUTOR_MODEL: "",
    TUTOR_DAILY_BUDGET_USD: "",
    TUTOR_RATE_LIMIT_SECRET: "",
    TUTOR_ALLOWED_ORIGINS: "",
    TUTOR_BUDGET_MODE: "",
    UPSTASH_REDIS_REST_URL: redisEndpoint,
    UPSTASH_REDIS_REST_TOKEN: "fixture",
    KV_REST_API_URL: "",
    KV_REST_API_TOKEN: "",
    VERCEL: "",
  };
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    const body: unknown = JSON.parse(String(init?.body));
    if (url.origin === redisEndpoint && Array.isArray(body)) return redis(body);
    if (url.href === "https://api.anthropic.com/v1/messages") return provider(body, init?.signal);
    throw new Error("This test accepts only the two mocked providers.");
  });
});

afterEach(() => {
  redis.mockReset();
  provider.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("POST /api/tutor", () => {
  it("rejects missing lessons and blank or oversized questions before external calls", async () => {
    for (const [body, error] of [
      [{ nodeId: "A999", question }, "unknown_node"],
      [{ nodeId: "A3", question: "   " }, "invalid_body"],
      [{ nodeId: "A3", question: "a".repeat(2_001) }, "invalid_body"],
    ] as const) {
      const response = await POST(request(body));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error });
    }
    expect(redis).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it("rejects an oversized transfer before Redis and inference", async () => {
    const response = await POST(request({ nodeId: "A3", question, padding: "x".repeat(MAX_TUTOR_BODY_BYTES) }));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "invalid_body" });
    expect(redis).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it("sends only explicit scoped context and reserves for the exact prepared message history", async () => {
    const history = [{ question: "What does a loan create?", answer: "A deposit." }];
    const response = await POST(request({ nodeId: "A3", layer: 2, question, history, playbookNotes: "fixture private note" }));
    expect(response.status).toBe(200);
    const sent = provider.mock.calls[0][0] as { system: string; messages: Anthropic.MessageParam[] };
    expect(sent.system).toContain("layer 2");
    expect(sent.system).toContain("boe-money-creation-2014");
    expect(sent.messages).toEqual([
      { role: "user", content: history[0].question },
      { role: "assistant", content: history[0].answer },
      { role: "user", content: question },
    ]);
    expect(JSON.stringify(sent)).not.toContain("fixture private note");
    const pricing = tutorPricing("claude-haiku-4-5")!;
    expect(budgetCommands()[0][5]).toBe(estimateCostMicros(pricing, sent.system, sent.messages));
    expect(budgetCommands()[0][5]).toBeGreaterThan(estimateCostMicros(pricing, sent.system, sent.messages.slice(-1)));
  });

  it("reports uncertainty when the provider cites a source outside the lesson", async () => {
    provider.mockResolvedValueOnce(Response.json({
      content: [{ type: "text", text: JSON.stringify({ status: "grounded", statements: [{ text: "Sample answer.", sourceNumbers: [99] }] }) }],
      stop_reason: "end_turn",
      usage: { input_tokens: 100, output_tokens: 20 },
    }));
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "uncertain", sources: [] });
    expect(budgetCommands()).toHaveLength(2);
  });

  it.each([
    { nodeId: "E1", question: "Nominal interest is 5%, nominal GDP growth is 2%, and the primary surplus is 2%. Compare debt ratios starting at 30% and 100% in year one.", expected: "falls to 28.88%" },
    { nodeId: "H3", question: "The comparison rate rises while the sale price, fees and payoff are unchanged. What happens to the payment advantage and cash at sale?", expected: "The payment advantage widens" },
    { nodeId: "H9", question: "A 5% bitcoin allocation drops 80% while other holdings drop 10%. How much is lost at the starting weights?", expected: "the portfolio loses 13.5% of its starting value" },
  ])("answers $nodeId only after rate checks and before any inference reservation", async ({ nodeId, question, expected }) => {
    const response = await POST(request({ nodeId, layer: 3, question }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "grounded", text: expect.stringContaining(expected) });
    expect(redis).toHaveBeenCalledTimes(2);
    expect(budgetCommands()).toHaveLength(0);
    expect(provider).not.toHaveBeenCalled();
  });

  it("returns an incomplete calculation to the learner without asking the provider to fill in values", async () => {
    const response = await POST(request({ nodeId: "E1", question: "What happens in year one with a 3% primary surplus?" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "uncertain", text: expect.stringContaining("starting debt-to-GDP ratio") });
    expect(redis).toHaveBeenCalledTimes(2);
    expect(budgetCommands()).toHaveLength(0);
    expect(provider).not.toHaveBeenCalled();
  });

  it("applies the minute limit to a verified calculation", async () => {
    redis.mockResolvedValueOnce(redisResult([-1, 10]));
    const response = await POST(request({ nodeId: "H3", question: "What changes when the comparison rate rises?" }));
    expect(response.status).toBe(429);
    expect(budgetCommands()).toHaveLength(0);
    expect(provider).not.toHaveBeenCalled();
  });

  it.each([
    ["ANTHROPIC_API_KEY", "  "],
    ["TUTOR_MODEL", "unknown-model"],
    ["TUTOR_DAILY_BUDGET_USD", "0"],
  ])("rejects unusable configuration for %s", async (name, value) => {
    vi.stubEnv(name, value);
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "tutor_misconfigured" });
    expect(redis).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it.each([
    { environment: "production", vercel: "", redisUrl: "", expected: 503 },
    { environment: "development", vercel: "1", redisUrl: "", expected: 503 },
    { environment: "development", vercel: "", redisUrl: redisEndpoint, expected: 503 },
    { environment: "development", vercel: "", redisUrl: " ", expected: 200 },
  ] as const)("only allows memory mode in local development with no Redis settings ($expected)", async ({
    environment, vercel, redisUrl, expected,
  }) => {
    vi.stubEnv("TUTOR_BUDGET_MODE", "memory");
    vi.stubEnv("NODE_ENV", environment);
    vi.stubEnv("VERCEL", vercel);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", redisUrl);
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    const response = await POST(request());
    expect(response.status).toBe(expected);
    expect(redis).not.toHaveBeenCalled();
    expect(provider).toHaveBeenCalledTimes(expected === 200 ? 1 : 0);
  });

  it("handles a malformed Redis endpoint without echoing it", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "invalid-endpoint");
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "tutor_unavailable" });
    expect(provider).not.toHaveBeenCalled();
  });

  it.each(["minute", "day"] as const)("returns the %s request limit and retry time", async (scope) => {
    if (scope === "day") redis.mockResolvedValueOnce(redisResult([9, 10]));
    redis.mockResolvedValueOnce(redisResult([-1, scope === "day" ? 200 : 10]));
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "rate_limited", scope });
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(budgetCommands()).toHaveLength(0);
    expect(provider).not.toHaveBeenCalled();
  });

  it("reports an exhausted shared budget before inference", async () => {
    redis.mockResolvedValueOnce(redisResult([9, 10]))
      .mockResolvedValueOnce(redisResult([199, 200]))
      .mockResolvedValueOnce(redisResult(0));
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "daily_budget_exceeded" });
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(provider).not.toHaveBeenCalled();
  });

  it.each(["limiter", "budget"])("stops without calling the provider if the Redis %s is unavailable", async (stage) => {
    if (stage === "budget") {
      redis.mockResolvedValueOnce(redisResult([9, 10]))
        .mockResolvedValueOnce(redisResult([199, 200]));
    }
    redis.mockRejectedValueOnce(new DOMException("Fixture store detail", "TimeoutError"));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "tutor_unavailable" });
    expect(redis).toHaveBeenCalledTimes(stage === "budget" ? 3 : 1);
    expect(provider).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls).includes("Fixture store detail")).toBe(false);
  });

  it("uses a keyed digest for Redis and settles the provider usage to the same reservation", async () => {
    vi.stubEnv("VERCEL", "1");
    const address = [192, 0, 2, 4].join(".");
    const response = await POST(request(undefined, { "x-vercel-forwarded-for": address }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(groundedAnswer);
    const [minuteCommand, dayCommand] = redis.mock.calls.map(([command]) => command);
    const minuteKey = String(minuteCommand[3]);
    const dayKey = String(dayCommand[3]);
    expect(minuteKey).toMatch(/^tutor:rate:v2:minute:[a-f0-9]{64}:\d+$/);
    expect(dayKey.split(":")[4]).toBe(minuteKey.split(":")[4]);
    expect(JSON.stringify(redis.mock.calls).includes(address)).toBe(false);
    expect(JSON.stringify(redis.mock.calls).includes(question)).toBe(false);

    const [hold, settlement] = budgetCommands();
    expect(redis.mock.invocationCallOrder[2]).toBeLessThan(provider.mock.invocationCallOrder[0]);
    expect(settlement.slice(3)).toEqual([hold[3], hold[4], 200]);
    expect(provider.mock.calls[0][0]).toMatchObject({
      model: "claude-haiku-4-5",
      max_tokens: 400,
      service_tier: "standard_only",
      output_config: { format: { type: "json_schema" } },
      messages: [{ role: "user", content: question }],
    });
    expect(JSON.stringify(vi.mocked(console.log).mock.calls)).not.toContain(question);
  });

  it("releases a reservation on a confirmed provider rejection", async () => {
    provider.mockResolvedValueOnce(Response.json({
      type: "error", error: { type: "rate_limit_error", message: "Fixture provider detail" },
    }, { status: 429 }));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "tutor_unavailable" });
    const [hold, settlement] = budgetCommands();
    expect(settlement.slice(3)).toEqual([hold[3], hold[4], 0]);
    expect(provider).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("Fixture provider detail");
  });

  it("keeps an uncertain reservation when the provider body stalls after headers", async () => {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), ms);
      return controller.signal;
    });
    provider.mockImplementationOnce(async (_body, signal) => new Response(
      new ReadableStream({
        start(controller) {
          signal?.addEventListener("abort", () => controller.error(signal.reason), { once: true });
        },
      }),
      { headers: { "Content-Type": "application/json" } },
    ));
    const pending = POST(request());
    await vi.advanceTimersByTimeAsync(0);
    expect(provider).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await pending).status).toBe(503);
    expect(budgetCommands()).toHaveLength(1);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it("leaves an uncertain reservation for a provider server failure", async () => {
    provider.mockResolvedValueOnce(Response.json({ type: "error" }, { status: 500 }));
    const response = await POST(request());
    expect(response.status).toBe(503);
    expect(budgetCommands()).toHaveLength(1);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it("returns a generated answer when settlement cannot be confirmed", async () => {
    redis.mockResolvedValueOnce(redisResult([9, 10]))
      .mockResolvedValueOnce(redisResult([199, 200]))
      .mockResolvedValueOnce(redisResult(1))
      .mockRejectedValueOnce(new Error("Fixture settlement detail"));
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(groundedAnswer);
    expect(console.warn).toHaveBeenCalledWith("[tutor]", "budget_settlement_unconfirmed");
    expect(provider).toHaveBeenCalledTimes(1);
  });
});
