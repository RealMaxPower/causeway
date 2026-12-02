import "server-only";
import { randomUUID } from "node:crypto";
import type { Redis } from "@upstash/redis";

const DAY_SECONDS = 86_400;
const SETTLEMENT_GRACE_SECONDS = 300;

type Reservation = { key: string; id: string };
type Admission =
  | { allowed: true; reservation: Reservation }
  | { allowed: false; resetAt: number };

export interface TutorBudget {
  reserve(estimate: number, cap: number): Promise<Admission>;
  settle(reservation: Reservation, charge: number): Promise<boolean>;
}

function currentDay(now: number) {
  const day = Math.floor(now / (DAY_SECONDS * 1_000));
  return {
    key: `tutor:budget:v1:${day}`,
    resetAt: (day + 1) * DAY_SECONDS * 1_000,
  };
}

// One hash per UTC day holds the charged total plus unsettled estimates.
// Reserve and settle on the same primary key, so concurrent callers cannot
// observe spare budget that another invocation has already taken.
const RESERVE = `
local key, id = KEYS[1], ARGV[1]
local estimate, cap, resetAt = tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])
local now = tonumber(redis.call("TIME")[1])
if now >= resetAt or now < resetAt - ${DAY_SECONDS} then return -1 end
if redis.call("HEXISTS", key, id) == 1 then return -1 end
local total = tonumber(redis.call("HGET", key, "total") or "0")
if estimate > cap - total then return 0 end
redis.call("HINCRBY", key, "total", estimate)
redis.call("HSET", key, id, estimate)
redis.call("EXPIREAT", key, resetAt + ${SETTLEMENT_GRACE_SECONDS})
return 1
`;

const SETTLE = `
local key, id = KEYS[1], ARGV[1]
local estimate = redis.call("HGET", key, id)
if not estimate then return 0 end
redis.call("HINCRBY", key, "total", tonumber(ARGV[2]) - tonumber(estimate))
redis.call("HDEL", key, id)
return 1
`;

export function redisTutorBudget(redis: Pick<Redis, "eval">): TutorBudget {
  return {
    async reserve(estimate, cap) {
      const { key, resetAt } = currentDay(Date.now());
      const id = randomUUID();
      const result = await redis.eval(RESERVE, [key], [id, estimate, cap, resetAt / 1_000]);
      if (result === 1) return { allowed: true, reservation: { key, id } };
      if (result === 0) return { allowed: false, resetAt };
      throw new Error("Redis could not confirm tutor budget admission.");
    },
    async settle({ key, id }, charge) {
      const result = await redis.eval(SETTLE, [key], [id, charge]);
      if (result === 1 || result === 0) return result === 1;
      throw new Error("Redis could not confirm tutor budget settlement.");
    },
  };
}

/** Used only by an explicitly enabled local development server. */
export function createMemoryTutorBudget(): TutorBudget {
  const days = new Map<string, { total: number; expiresAt: number; pending: Map<string, number> }>();

  function expireDays(now: number) {
    for (const [key, day] of days) {
      if (day.expiresAt <= now) days.delete(key);
    }
  }

  return {
    async reserve(estimate, cap) {
      const now = Date.now();
      expireDays(now);
      const { key, resetAt } = currentDay(now);
      const day = days.get(key) ?? {
        total: 0,
        expiresAt: resetAt + SETTLEMENT_GRACE_SECONDS * 1_000,
        pending: new Map<string, number>(),
      };
      if (estimate > cap - day.total) return { allowed: false, resetAt };

      const id = randomUUID();
      day.total += estimate;
      day.pending.set(id, estimate);
      days.set(key, day);
      return { allowed: true, reservation: { key, id } };
    },
    async settle({ key, id }, charge) {
      expireDays(Date.now());
      const day = days.get(key);
      const estimate = day?.pending.get(id);
      if (!day || estimate === undefined) return false;
      day.total += charge - estimate;
      day.pending.delete(id);
      return true;
    },
  };
}
