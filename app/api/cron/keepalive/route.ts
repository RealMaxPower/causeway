/**
 * Keepalive cron. Upstash can archive a free database after at least 30 days
 * without activity. Causeway's database was archived while the daily PING job
 * was configured. This job verifies a write and read of one expiring key.
 *
 * This runs inside the app on purpose: it reuses the same Redis credentials
 * the tutor route reads (via lib/redis, which accepts both UPSTASH_* and the
 * Upstash Marketplace integration's KV_* env names), so it adds no new
 * credential surface — the DB secrets stay only in Vercel.
 *
 * Scheduled by vercel.json → crons. Vercel issues a GET and, when CRON_SECRET
 * is set, attaches `Authorization: Bearer $CRON_SECRET`; we verify it so the
 * endpoint can't be hammered publicly to burn invocations. CRON_SECRET is a
 * self-generated token that lives only in Vercel — not a copy of the DB creds.
 *
 * Hosted runs require CRON_SECRET. Local development can skip the check when
 * Redis and cron authorization are both unset.
 *
 * When KEEPALIVE_CHECKIN_URL is set, each authorized run reports `ok` or
 * `error` to a Sentry cron monitor. The check-in carries only the result.
 */

import { hasRedisSettings, redisFromEnv } from "@/lib/redis";

export const runtime = "nodejs";

const KEEPALIVE_KEY = "keepalive:v1";
// The last timestamp expires if the daily job stops refreshing it.
const KEEPALIVE_TTL_SECONDS = 45 * 86_400;

type Outcome = { status: number; body: Record<string, unknown> };

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret && (process.env.NODE_ENV === "production" || process.env.VERCEL)) {
    console.error("keepalive: cron authorization not configured");
    return Response.json({ ok: false, error: "cron_not_configured" }, { status: 503 });
  }
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let outcome: Outcome;
  try {
    const redis = redisFromEnv();
    if (!redis) {
      if (!secret && !hasRedisSettings()) {
        return Response.json({ ok: true, skipped: "upstash_not_configured" });
      }
      console.error("keepalive: incomplete Redis configuration");
      outcome = { status: 503, body: { ok: false, error: "redis_not_configured" } };
    } else {
      const stamp = new Date().toISOString();
      // Two cron runs can overlap. The transaction reads its own write.
      const [written, stored] = await redis.multi()
        .set(KEEPALIVE_KEY, stamp, { ex: KEEPALIVE_TTL_SECONDS })
        .get(KEEPALIVE_KEY)
        .exec();
      if (written !== "OK" || stored !== stamp) {
        throw new Error("Unexpected keepalive transaction result.");
      }
      outcome = { status: 200, body: { ok: true } };
    }
  } catch {
    console.error("keepalive: Redis check failed");
    outcome = { status: 503, body: { ok: false, error: "keepalive_failed" } };
  }

  if (secret) await checkIn(outcome.status === 200 ? "ok" : "error");
  return Response.json(outcome.body, { status: outcome.status });
}

/** Report the run to the cron monitor. A failed check-in never changes the result. */
async function checkIn(status: "ok" | "error") {
  const endpoint = process.env.KEEPALIVE_CHECKIN_URL?.trim();
  if (!endpoint) return;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
      throw new Error("Invalid check-in endpoint.");
    }
    url.searchParams.set("status", status);
    const res = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2_000),
    });
    if (!res.ok) throw new Error("Check-in was not accepted.");
  } catch {
    // Sentry marks the run missed on its own if no check-in arrives.
    console.error("keepalive: monitor check-in unavailable");
  }
}
