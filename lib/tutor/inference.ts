import "server-only";
import { Anthropic } from "@anthropic-ai/sdk";
import { TUTOR_OUTPUT_TOKENS } from "./cost";
import { TUTOR_REPLY_FORMAT } from "./response";

const INFERENCE_TIMEOUT_MS = 15_000;

export function requestTutorInference(
  apiKey: string,
  model: string,
  { system, messages }: { system: string; messages: Anthropic.MessageParam[] },
  signal?: AbortSignal,
) {
  // The deadline covers both the SDK's request and the response body.
  const timeout = AbortSignal.timeout(INFERENCE_TIMEOUT_MS);
  const client = new Anthropic({
    apiKey,
    authToken: null,
    baseURL: "https://api.anthropic.com",
    maxRetries: 0,
    timeout: INFERENCE_TIMEOUT_MS,
    logLevel: "off",
  });
  return client.messages.create({
    model,
    max_tokens: TUTOR_OUTPUT_TOKENS,
    service_tier: "standard_only",
    thinking: { type: "disabled" },
    output_config: { format: TUTOR_REPLY_FORMAT },
    system,
    messages,
  }, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
}
