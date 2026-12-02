#!/usr/bin/env node
/**
 * scripts/check-sources.mjs
 *
 * Checks every registry URL with bounded HEAD and GET requests.
 * Exits non-zero when any source is unreachable so CI can gate on it.
 *
 * Usage: pnpm check:sources
 */
import { pathToFileURL } from "node:url";
import { allSources } from "../lib/sources.ts";

const REQUEST_TIMEOUT_MS = 8_000;

// Send a real-looking User-Agent. Several official-data hosts (FRED notably)
// reject default-fetch requests with no UA; this avoids false negatives.
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (compatible; Causeway/0.3; +https://github.com/RealMaxPower/Causeway)",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
};

// Hosts that issue a 403 (or refuse the connection outright, returning
// status 0 with `fetch failed`) to any automated request as anti-scraping.
// Treat such responses from these hosts as "reachable but blocked" —
// surfacing a softer warning instead of failing the whole check. Status 0
// for these hosts is usually Cloudflare/Akamai dropping the TLS handshake
// when the User-Agent looks like Node's default fetch.
const ANTI_BOT_HOSTS = new Set([
  "www.jstor.org",
  "www.piie.com",
  "crsreports.congress.gov",
  "www.oecd.org",
  "www.mhpbooks.com",
  "www.bls.gov",
  "www.simonandschuster.com",
  "academic.oup.com",
  "mitpress.mit.edu",
  "www.iea.org",
  // Round 6 additions
  "www.nber.org",
  "www.aeaweb.org",
  "www.imf.org",
  "www.wto.org",
  "www.bis.org",
  "www.cambridge.org",
  "press.uchicago.edu",
  "www.sciencedirect.com",
  "www.conference-board.org",
  "corporate.vanguard.com",
  "www.pm-research.com",
  "thenewpress.com",
  "www.edmunds.com",
  "vaclavsmil.com",
  "www.hup.harvard.edu",
  "www.cbo.gov",
  "www.worldcat.org",
  "www.aqr.com",
  // Round 7: think-tank pages that 403 GitHub Actions' cloud IPs but
  // resolve 200 for browsers.
  "www.bruegel.org",
  // Round 8: Cloudflare bot challenge (`cf-mitigated: challenge`) for any
  // automated request, including from a desktop machine.
  "press.princeton.edu",
  // 403 to GitHub Actions' cloud IPs, 200 for the same request from a
  // desktop (seen on the Sims homepage).
  "www.princeton.edu",
]);

// A 503 or 429 that carries Retry-After is the server saying "down for now,
// come back later" (e.g. maintenance), not that the URL is gone. Warn
// instead of failing; a URL that is really dead stops sending it.
const TEMPORARY_STATUSES = new Set([429, 503]);

function classify(res, url, id) {
  if (res.ok) return { id, url, ok: true, status: res.status };
  if (res.status === 403 && ANTI_BOT_HOSTS.has(new URL(url).host)) {
    return { id, url, ok: true, status: res.status, antiBot: true };
  }
  if (TEMPORARY_STATUSES.has(res.status) && res.headers.has("retry-after")) {
    return { id, url, ok: true, status: res.status, temporary: true };
  }
  return { id, url, ok: false, status: res.status };
}

export async function checkSource({ url, id }, { fetchImpl = fetch, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const request = (method) => fetchImpl(url, {
    method, redirect: "follow", headers: HEADERS, signal: AbortSignal.timeout(timeoutMs),
  });
  try {
    const head = await request("HEAD");
    if (head.ok) return classify(head, url, id);
  } catch {
    // Try GET once even if HEAD failed at the transport layer.
  }
  try {
    const response = await request("GET");
    await response.body?.cancel().catch(() => {});
    return classify(response, url, id);
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return { id, url, ok: false, status: 0, error: `GET timed out after ${timeoutMs} ms` };
    }
    if (ANTI_BOT_HOSTS.has(URL.parse(url)?.host)) {
      return { id, url, ok: true, status: 0, antiBot: true };
    }
    return { id, url, ok: false, status: 0, error: error instanceof Error ? error.message : String(error) };
  }
}

async function main() {
  const sources = allSources();
  if (sources.length === 0) throw new Error("Source registry is empty.");
  console.log(`Checking ${sources.length} source URLs…\n`);
  const concurrency = 8;
  const results = [];
  for (let i = 0; i < sources.length; i += concurrency) {
    const batch = sources.slice(i, i + concurrency);
    results.push(...await Promise.all(batch.map((source) => checkSource(source))));
  }

  let failed = 0;
  let antiBot = 0;
  let temporary = 0;
  for (const r of results) {
    const tag = r.antiBot || r.temporary ? "WARN" : r.ok ? "  ok" : "FAIL";
    const detail = r.error
      ? ` (${r.error})`
      : r.antiBot
        ? " (anti-bot · skipped)"
        : r.temporary
          ? " (temporarily unavailable · Retry-After)"
          : "";
    console.log(`[${tag}] ${String(r.status).padStart(3, " ")}  ${r.id}  ${r.url}${detail}`);
    if (!r.ok) failed++;
    if (r.antiBot) antiBot++;
    if (r.temporary) temporary++;
  }
  console.log(`\n${results.length - failed} ok (${antiBot} anti-bot, ${temporary} temporarily down), ${failed} broken.`);
  process.exitCode = failed === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
