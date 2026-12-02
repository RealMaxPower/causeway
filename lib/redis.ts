import "server-only";
import { Redis } from "@upstash/redis";

const credentialPairs = [
  ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
  ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
] as const;

/** Prefer a complete explicit pair, then the Vercel Marketplace pair. */
export function resolveRedisCreds(
  env: Record<string, string | undefined> = process.env,
): { url: string; token: string } | null {
  for (const [urlName, tokenName] of credentialPairs) {
    const url = env[urlName]?.trim();
    const token = env[tokenName]?.trim();
    if (url && token) return { url, token };
  }
  return null;
}

export function hasRedisSettings(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return credentialPairs.some((pair) => pair.some((name) => Boolean(env[name]?.trim())));
}

/** Throws for an invalid endpoint. Callers handle this without logging its value. */
export function redisFromEnv(
  env: Record<string, string | undefined> = process.env,
): Redis | null {
  const creds = resolveRedisCreds(env);
  if (!creds) return null;
  const url = new URL(creds.url);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("Invalid Redis REST endpoint.");
  }
  return new Redis({
    ...creds,
    signal: () => AbortSignal.timeout(2_000),
    // A response can be lost after a write commits. Do not repeat the command.
    retry: { retries: 0 },
    enableAutoPipelining: false,
    enableTelemetry: false,
  });
}
