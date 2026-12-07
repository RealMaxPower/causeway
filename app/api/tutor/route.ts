import { Anthropic } from "@anthropic-ai/sdk";
import { hasRedisSettings, redisFromEnv } from "@/lib/redis";
import { findNode } from "@/lib/tracks";
import { createMemoryTutorBudget, redisTutorBudget, type TutorBudget } from "@/lib/tutor/budget";
import { MAX_TUTOR_BODY_BYTES } from "@/lib/tutor/contract";
import {
  DEFAULT_TUTOR_MODEL,
  estimateCostMicros,
  meteredCostMicros,
  parseBudgetMicros,
  tutorPricing,
} from "@/lib/tutor/cost";
import { requestTutorInference } from "@/lib/tutor/inference";
import { checkTutorRateLimit } from "@/lib/tutor/rate-limit";
import { prepareTutorRequest, TutorBody } from "@/lib/tutor/request";
import { parseTutorReply, UNVERIFIED_TUTOR_REPLY } from "@/lib/tutor/response";

export const runtime = "nodejs";

const memoryBudget = createMemoryTutorBudget();

async function readTutorBody(req: Request): Promise<unknown> {
  if (Number(req.headers.get("content-length")) > MAX_TUTOR_BODY_BYTES) throw new RangeError();
  if (!req.body) throw new SyntaxError();
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      bytes += value.byteLength;
      if (bytes > MAX_TUTOR_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        throw new RangeError();
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function tooManyRequests(body: object, resetAt: number): Response {
  const seconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1_000));
  return Response.json(body, { status: 429, headers: { "Retry-After": String(seconds) } });
}

function unavailable(event: string, error = "tutor_unavailable"): Response {
  console.warn("[tutor]", event);
  return Response.json({ error }, { status: 503 });
}

async function settle(
  budget: TutorBudget,
  reservation: Parameters<TutorBudget["settle"]>[0],
  charge: number,
) {
  try {
    if (await budget.settle(reservation, charge)) return;
  } catch {
    // A lost reply may mean the update committed. The reservation is still
    // charged at its estimate if the update did not commit.
  }
  console.warn("[tutor]", "budget_settlement_unconfirmed");
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const allowedOrigins = (process.env.TUTOR_ALLOWED_ORIGINS ?? "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  if (origin && allowedOrigins.length && !allowedOrigins.includes(origin)) {
    return Response.json({ error: "forbidden_origin" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await readTutorBody(req);
  } catch (error) {
    if (error instanceof RangeError) return Response.json({ error: "invalid_body" }, { status: 413 });
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = TutorBody.safeParse(body);
  if (!parsed.success) return Response.json({ error: "invalid_body" }, { status: 400 });
  const found = findNode(parsed.data.nodeId);
  if (!found) return Response.json({ error: "unknown_node" }, { status: 400 });

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.TUTOR_MODEL?.trim() || DEFAULT_TUTOR_MODEL;
  const pricing = tutorPricing(model);
  const cap = parseBudgetMicros(process.env.TUTOR_DAILY_BUDGET_USD);
  if (!apiKey || !pricing || cap === null) {
    return unavailable("invalid_model_or_budget_configuration", "tutor_misconfigured");
  }

  const prepared = prepareTutorRequest(found, parsed.data);
  if (!prepared) return unavailable("lesson_evidence_missing");
  const estimate = prepared.calculatedReply ? 0 : estimateCostMicros(pricing, prepared.system, prepared.messages);
  let budget: TutorBudget;
  let admission: Awaited<ReturnType<TutorBudget["reserve"]>>;
  try {
    const redis = redisFromEnv();
    if (redis) {
      const secret = process.env.TUTOR_RATE_LIMIT_SECRET?.trim() || apiKey;
      const blocked = await checkTutorRateLimit(redis, req, secret);
      if (blocked) {
        return tooManyRequests({ error: "rate_limited", scope: blocked.scope }, blocked.resetAt);
      }
      budget = redisTutorBudget(redis);
    } else {
      const local = process.env.NODE_ENV === "development" && process.env.VERCEL !== "1" &&
        process.env.TUTOR_BUDGET_MODE === "memory";
      if (!local || hasRedisSettings()) {
        return unavailable("missing_redis_configuration", "tutor_misconfigured");
      }
      budget = memoryBudget;
    }
    if (prepared.calculatedReply) return Response.json(prepared.calculatedReply);
    admission = await budget.reserve(estimate, cap);
  } catch {
    return unavailable("admission_unavailable");
  }

  if (!admission.allowed) {
    return tooManyRequests({ error: "daily_budget_exceeded" }, admission.resetAt);
  }
  const { reservation } = admission;
  if (req.signal.aborted) {
    await settle(budget, reservation, 0);
    return unavailable("request_cancelled_before_inference");
  }

  let reply: Anthropic.Message;
  try {
    reply = await requestTutorInference(apiKey, model, prepared, req.signal);
  } catch (error) {
    if (error instanceof Anthropic.APIError && [400, 401, 403, 404, 413, 429].includes(error.status ?? 0)) {
      await settle(budget, reservation, 0);
      return unavailable("provider_rejected_request");
    }
    // With a transport error or timeout we cannot tell if inference ran.
    // Leave the estimate charged to the admission day.
    return unavailable("provider_result_unconfirmed");
  }

  const charge = meteredCostMicros(pricing, reply?.usage);
  if (charge !== null) {
    await settle(budget, reservation, charge);
    console.log("[tutor.cost]", JSON.stringify({ model, costUsd: charge / 1_000_000 }));
    if (charge > estimate) console.warn("[tutor]", "cost_estimate_exceeded");
  } else {
    console.warn("[tutor]", "provider_usage_unconfirmed");
  }

  return Response.json(parseTutorReply(reply, prepared.evidence) ?? UNVERIFIED_TUTOR_REPLY);
}
