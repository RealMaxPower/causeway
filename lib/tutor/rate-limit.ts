import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { Ratelimit } from "@upstash/ratelimit";
import type { Redis } from "@upstash/redis";

function limiterIdentifier(req: Request, secret: string): string {
  // Only use client addresses supplied by Vercel's trusted ingress.
  const address = process.env.VERCEL === "1"
    ? (req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-forwarded-for"))?.trim()
    : undefined;
  if (!address || !isIP(address)) return "shared";
  return createHmac("sha256", secret)
    .update("causeway:tutor:rate:v2\0")
    .update(address.toLowerCase())
    .digest("hex");
}

export async function checkTutorRateLimit(
  redis: Redis,
  req: Request,
  secret: string,
): Promise<{ scope: "minute" | "day"; resetAt: number } | null> {
  const identifier = limiterIdentifier(req, secret);
  const windows = [
    { scope: "minute", limit: Ratelimit.slidingWindow(10, "1 m") },
    { scope: "day", limit: Ratelimit.slidingWindow(200, "1 d") },
  ] as const;

  for (const { scope, limit } of windows) {
    const limiter = new Ratelimit({
      redis,
      limiter: limit,
      prefix: `tutor:rate:v2:${scope}`,
      analytics: false,
      ephemeralCache: false,
      // The Redis client bounds requests. The limiter's timeout can allow one.
      timeout: 0,
    });
    const result = await limiter.limit(identifier);
    if (result.reason === "timeout" || !Number.isFinite(result.remaining) ||
        !Number.isFinite(result.reset)) {
      throw new Error("Redis could not confirm tutor rate limit.");
    }
    if (!result.success) return { scope, resetAt: result.reset };
  }
  return null;
}
