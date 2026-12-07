import { appendFileSync, existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { Anthropic } from "@anthropic-ai/sdk";
import { expect, test } from "vitest";
import { findNode } from "@/lib/tracks";
import { DEFAULT_TUTOR_MODEL, estimateCostMicros, meteredCostMicros, tutorPricing } from "@/lib/tutor/cost";
import { requestTutorInference } from "@/lib/tutor/inference";
import { prepareTutorRequest, TutorBody } from "@/lib/tutor/request";
import { parseTutorReply } from "@/lib/tutor/response";
import { TUTOR_CASES } from "./cases";
import { scoreTutorCase } from "./score";

const MAX_RESERVATION_MICROS = 700_000;

function evaluationKey() {
  const exported = process.env.TUTOR_EVAL_API_KEY?.trim() || process.env.ANTHROPIC_API_KEY?.trim();
  if (exported) return exported;
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    const entries = parseEnv(readFileSync(file, "utf8"));
    const key = entries.TUTOR_EVAL_API_KEY?.trim() || entries.ANTHROPIC_API_KEY?.trim();
    if (key) return key;
  }
  return "";
}

test("scores synthetic cases using the tutor's calculator and provider request paths", async () => {
  const apiKey = evaluationKey();
  if (!apiKey) throw new Error("Live tutor evaluation needs a local Anthropic key.");
  const model = DEFAULT_TUTOR_MODEL;
  const pricing = tutorPricing(model);
  if (!pricing) throw new Error("Live tutor evaluation has no approved price for this model.");

  const preparedCases = TUTOR_CASES.map((entry) => {
    const lesson = findNode(entry.nodeId);
    const body = TutorBody.safeParse(entry);
    const request = lesson && body.success ? prepareTutorRequest(lesson, body.data) : null;
    if (!request) throw new Error(`Invalid local evaluation case ${entry.id}.`);
    const estimate = request.calculatedReply ? 0 : estimateCostMicros(pricing, request.system, request.messages);
    return { entry, request, estimate };
  });
  const totalEstimate = preparedCases.reduce((sum, item) => sum + item.estimate, 0);
  if (totalEstimate > MAX_RESERVATION_MICROS) throw new Error("Live tutor case reservations exceed the fixed cap.");

  const reportPath = join(mkdtempSync(join(tmpdir(), "causeway-tutor-eval-")), "replies.jsonl");
  const scores: ReturnType<typeof scoreTutorCase>[] = [];
  let meteredMicros = 0;
  console.log(`Tutor evaluation | ${model} | ${preparedCases.length} cases | reserved $${(totalEstimate / 1_000_000).toFixed(6)}`);
  console.log(`Verified calculations | ${preparedCases.filter(({ request }) => request.calculatedReply).length}`);
  console.log(`Private local replies | ${reportPath}`);

  for (const { entry, request, estimate } of preparedCases) {
    if (request.calculatedReply) {
      const answer = request.calculatedReply;
      const score = scoreTutorCase(entry, answer);
      scores.push(score);
      appendFileSync(reportPath, `${JSON.stringify({ id: entry.id, score, status: answer.status, path: "calculator", cost: 0, answer })}\n`, { mode: 0o600 });
      console.log(`${score.id} | ${score.score}/4 | calculator${score.failed.length ? ` | ${score.failed.join(", ")}` : ""}`);
      continue;
    }
    let reply: Anthropic.Message;
    try {
      reply = await requestTutorInference(apiKey, model, request);
    } catch (error) {
      const providerStatus = error instanceof Anthropic.APIError ? error.status : undefined;
      console.log(`Tutor evaluation stopped | ${entry.id} | ${providerStatus ? `HTTP ${providerStatus}` : "request unconfirmed"} | ${scores.length} scored`);
      throw new Error("Provider request failed. See the redacted evaluation status.");
    }
    const cost = meteredCostMicros(pricing, reply.usage);
    if (cost === null || cost > estimate) throw new Error(`Tutor evaluation stopped on unexpected usage for ${entry.id}.`);
    meteredMicros += cost;
    const answer = parseTutorReply(reply, request.evidence);
    const score = scoreTutorCase(entry, answer);
    scores.push(score);
    appendFileSync(reportPath, `${JSON.stringify({ id: entry.id, score, status: answer?.status, stopReason: reply.stop_reason, cost, content: reply.content })}\n`, { mode: 0o600 });
    console.log(`${score.id} | ${score.score}/4${score.failed.length ? ` | ${score.failed.join(", ")}` : ""}`);
  }

  const failed = scores.filter((score) => score.failed.length > 0);
  console.log(`Tutor evaluation | ${scores.length - failed.length}/${scores.length} passed automated checks | metered $${(meteredMicros / 1_000_000).toFixed(6)}`);
  expect(failed).toEqual([]);
}, 900_000);
