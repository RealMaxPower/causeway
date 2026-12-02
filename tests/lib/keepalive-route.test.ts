import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/keepalive/route";

const redisEndpoint = "https://redis.example";
const checkInEndpoint = "https://monitor.example/api/1/cron/keepalive/fixture/";
const cronSecret = "fixture-cron-secret";

const redis = vi.fn(async (commands: unknown[][]) =>
  Response.json([{ result: "OK" }, { result: commands[0]?.[2] }]),
);
const checkIns = vi.fn<(url: URL, init?: RequestInit) => Promise<Response>>(
  async () => new Response(null, { status: 202 }),
);

function cronRequest(secret: string | null = cronSecret) {
  const headers = secret ? { Authorization: `Bearer ${secret}` } : undefined;
  return new Request("https://causeway.example/api/cron/keepalive", { headers });
}

function checkInStatuses() {
  return checkIns.mock.calls.map(([url]) => url.searchParams.get("status"));
}

beforeEach(() => {
  const env = {
    UPSTASH_REDIS_REST_URL: redisEndpoint,
    UPSTASH_REDIS_REST_TOKEN: "fixture",
    KV_REST_API_URL: "",
    KV_REST_API_TOKEN: "",
    CRON_SECRET: cronSecret,
    KEEPALIVE_CHECKIN_URL: checkInEndpoint,
    VERCEL: "",
  };
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    if (url.href === `${redisEndpoint}/multi-exec`) return redis(JSON.parse(String(init?.body)));
    if (url.href.startsWith(checkInEndpoint)) return checkIns(url, init);
    throw new Error("This test accepts only the mocked Redis and monitor.");
  });
});

afterEach(() => {
  redis.mockClear();
  checkIns.mockReset();
  checkIns.mockImplementation(async () => new Response(null, { status: 202 }));
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("writes and reads one expiring key atomically, then reports ok", async () => {
  const response = await GET(cronRequest());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });

  expect(redis).toHaveBeenCalledTimes(1);
  const [[set, get]] = redis.mock.lastCall!;
  expect(set).toEqual(["set", "keepalive:v1", expect.any(String), "ex", 45 * 86_400]);
  expect(new Date(String(set[2])).toISOString()).toBe(set[2]);
  expect(get).toEqual(["get", "keepalive:v1"]);
  expect(checkInStatuses()).toEqual(["ok"]);
  expect(checkIns).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ redirect: "error" }));
});

it("rejects callers without the cron secret before touching Redis or the monitor", async () => {
  for (const secret of [null, "wrong"]) {
    const response = await GET(cronRequest(secret));
    expect(response.status).toBe(401);
  }
  expect(redis).not.toHaveBeenCalled();
  expect(checkIns).not.toHaveBeenCalled();
});

it.each([["NODE_ENV", "production"], ["VERCEL", "1"]])(
  "requires a cron secret with %s set to %s",
  async (name, value) => {
    vi.stubEnv(name, value);
    vi.stubEnv("CRON_SECRET", " ");
    const response = await GET(cronRequest(null));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: "cron_not_configured" });
    expect(redis).not.toHaveBeenCalled();
    expect(checkIns).not.toHaveBeenCalled();
  },
);

it("reports Redis failures as errors without logging provider details", async () => {
  redis.mockRejectedValueOnce(new Error("Fixture store detail"));
  const response = await GET(cronRequest());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ ok: false, error: "keepalive_failed" });
  expect(console.error).toHaveBeenCalledWith("keepalive: Redis check failed");
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("Fixture store detail");
  expect(checkInStatuses()).toEqual(["error"]);
});

it("fails when the key does not read back", async () => {
  redis.mockResolvedValueOnce(Response.json([{ result: "OK" }, { result: null }]));
  const response = await GET(cronRequest());
  expect(response.status).toBe(503);
  expect(checkInStatuses()).toEqual(["error"]);
});

it("reports missing Redis settings as an error when a cron secret is set", async () => {
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  const response = await GET(cronRequest());
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ ok: false, error: "redis_not_configured" });
  expect(checkInStatuses()).toEqual(["error"]);
});

it("skips locally with no Redis settings and no cron secret", async () => {
  for (const name of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "CRON_SECRET"]) {
    vi.stubEnv(name, "");
  }
  const response = await GET(cronRequest(null));
  expect(await response.json()).toEqual({ ok: true, skipped: "upstash_not_configured" });
  expect(redis).not.toHaveBeenCalled();
  expect(checkIns).not.toHaveBeenCalled();
});

it("can check local Redis without sending an unauthenticated monitor check-in", async () => {
  vi.stubEnv("CRON_SECRET", "");
  const response = await GET(cronRequest(null));
  expect(response.status).toBe(200);
  expect(redis).toHaveBeenCalledTimes(1);
  expect(checkIns).not.toHaveBeenCalled();
});

it.each([
  ["a rejected check-in", () => checkIns.mockResolvedValueOnce(new Response(null, { status: 429 }))],
  ["an unreachable monitor", () => checkIns.mockRejectedValueOnce(new Error("Fixture monitor detail"))],
])("keeps a successful keepalive after %s", async (_label, arrange) => {
  arrange();
  const response = await GET(cronRequest());
  expect(response.status).toBe(200);
  expect(console.error).toHaveBeenCalledWith("keepalive: monitor check-in unavailable");
});

it("does not call the monitor when no check-in URL is set", async () => {
  vi.stubEnv("KEEPALIVE_CHECKIN_URL", "");
  const response = await GET(cronRequest());
  expect(response.status).toBe(200);
  expect(checkIns).not.toHaveBeenCalled();
});

it("refuses a check-in URL with credentials or a query", async () => {
  const credentialUrl = new URL(checkInEndpoint);
  credentialUrl.username = "fixture";
  for (const endpoint of [credentialUrl.href, `${checkInEndpoint}?status=ok`]) {
    vi.stubEnv("KEEPALIVE_CHECKIN_URL", endpoint);
    const response = await GET(cronRequest());
    expect(response.status).toBe(200);
  }
  expect(checkIns).not.toHaveBeenCalled();
  expect(console.error).toHaveBeenCalledWith("keepalive: monitor check-in unavailable");
});
