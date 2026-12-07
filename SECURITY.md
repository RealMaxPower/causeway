# Security Policy

Causeway is an open-source, MIT-licensed interactive learning site with no
user accounts and one AI-backed API route. This document describes the scope
of security reports, how to submit them, and the controls the app relies on.

## Reporting a vulnerability

Please do **not** open a public GitHub issue for security reports.

Report privately by opening a
[GitHub Security Advisory](https://github.com/RealMaxPower/causeway/security/advisories/new)
on this repository. This is the primary channel for security reports.

When reporting, include:

1. A short description of the issue and the impact you believe it has.
2. Steps to reproduce, or a minimal proof-of-concept.
3. The commit SHA or deployed URL you tested against.
4. Whether you have shared the finding elsewhere.

We aim to acknowledge reports within **3 business days** and to ship a fix or
mitigation within **30 days** for high-severity issues. Researchers acting in
good faith under this policy will not be subject to legal action; please give
us a reasonable window to remediate before public disclosure.

## Supported versions

Only the current `main` branch and the latest deployed release receive security
fixes. The v0 prototype that seeded the project is not part of this repository.

## Scope

In scope:

- The Next.js application in this repository (`app/`, `components/`, `lib/`).
- The tutor API route (`app/api/tutor/route.ts`) and its supporting code in
  `lib/tutor/`.
- Build scripts under `scripts/` that run during CI or `pnpm build`.
- Dependency vulnerabilities that have a realistic attack path in this app.

Out of scope:

- Findings that require a compromised maintainer machine or stolen credentials.
- Self-XSS, clickjacking on pages without sensitive actions, missing
  best-practice headers without a concrete exploit.
- Denial-of-service via high-volume traffic against the public site — rate
  limiting at the edge is the deployment's responsibility, not the app's.
- Social-engineering of maintainers or third-party services.
- Vulnerabilities only reproducible in the v0 prototype that seeded the project
  (not part of this repository).

## Threat model

Causeway is a content site with one server action: forwarding short questions
to Anthropic. The realistic risks are:

1. **Secret exfiltration.** Keep the Anthropic and Redis credentials, the
   rate-limit and cron secrets, and the keepalive check-in URL on the server.
2. **Cost abuse of the tutor endpoint.** An attacker scripting `/api/tutor`
   could run up an Anthropic bill.
3. **Prompt injection of the tutor.** A crafted question could try to override
   the system prompt, exfiltrate it, or coerce the model into off-topic output.
   The tutor sends one question at a time, has no tools, and renders replies
   as Markdown without interpreting raw HTML.
4. **Supply-chain compromise.** A malicious dependency could exfiltrate the
   API key at build or runtime.
5. **Content tampering.** MDX content is authored in-repo; the risk is a
   contributor adding a malicious `<script>`-equivalent payload that survives
   MDX rendering.

## Controls already in the codebase

- **Server-only secrets.** The tutor runs in the Node.js route handler.
  The Redis and tutor accounting modules use `server-only` to block
  accidental client imports.
- **Input validation.** The tutor accepts existing lesson IDs and nonblank
  questions of up to 2,000 characters. Invalid requests stop before Redis
  checks or inference.
- **Request limits.** Redis enforces sliding windows of 10 requests per minute
  and 200 per day per client digest. A limit returns `429 rate_limited` with
  a `minute` or `day` scope and a `Retry-After` header. If Redis cannot
  confirm admission, the tutor returns 503 before answering. Verified lesson
  calculations use the same request limits and skip the inference reservation.
- **Origin allowlist (optional).** Set `TUTOR_ALLOWED_ORIGINS` to a
  comma-separated list of allowed Origin header values; browser requests
  from any other origin are rejected with `403 forbidden_origin`. Requests
  with no Origin header (curl, server-to-server) are not blocked.
- **Baseline security headers.** `next.config.ts` sets
  `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  `Permissions-Policy`, and HSTS on every response. A full nonce-based CSP
  is left to deployers because the inline theme-bootstrap script in
  `app/layout.tsx` needs per-request nonces.
- **Scoped system prompt.** The tutor uses reviewed excerpts and registered
  sources from the active lesson. Causeway validates source IDs against that
  lesson and resolves links through the source registry.
- **Tutor data.** For provider-backed answers, Causeway sends the current question, up to two answered
  turns from the current lesson and layer, reviewed lesson context, and
  explicitly attached simulator settings to Anthropic. Playbook data and
  entered simulator balances stay in the browser. The app leaves questions,
  replies, raw IP addresses, and upstream
  error details out of application logs. Vercel supplies the client address
  used to derive a keyed rate-limit digest. Redis stores the digest and counts
  in expiring buckets for up to two days plus one second. Upstash limiter
  analytics are disabled. Requests without a trusted address share one bucket.
  See the [usage disclosure](app/about/usage/page.tsx) and
  [Vercel request headers](https://vercel.com/docs/headers/request-headers).
- **Publication checks.** Local secret and PII scans check staged content,
  commit messages and identities, outgoing history, and publication artifacts.
  Findings and scanner failures block publication. Agents must obtain the
  user's explicit approval of the diff and redacted scan summary before any
  repository commit or GitHub publication. See
  [the sensitive-data workflow](docs/SENSITIVE_DATA.md) for installation,
  narrow review exceptions, and detection limits. Local hooks can be bypassed;
  a passing CI job is not permission to skip the required local checks.
- **CI checks.** Every PR runs lint, typecheck, unit tests, search-corpus drift,
  internal-link checks, OSV dependency scanning, and production-build E2E.
  The privacy job verifies the pinned local detectors, runs guard regression
  tests on Linux and macOS, and scans available Git history. External source
  URL checks run on the weekly schedule or manual dispatch and are non-blocking.
  Raw browser traces and scanner findings are not automatically uploaded.

## Tutor budget

Set `TUTOR_DAILY_BUDGET_USD` to a positive decimal USD amount with up to six
decimal places. The default is $5. An unknown model, invalid budget, or missing
production credentials makes the tutor unavailable. Redis accepts a complete
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` pair, or a complete
`KV_REST_API_URL` and `KV_REST_API_TOKEN` pair from the Vercel integration.
The explicit Upstash pair takes precedence. `TUTOR_BUDGET_MODE=memory` enables a
process-local budget only with `pnpm dev` off Vercel and no Redis settings.

Before inference, an atomic Redis operation reserves an estimated charge in
integer microdollars. It includes one input token per UTF-8 byte plus framing
headroom, up to 400 output tokens, and a residency surcharge where applicable.
The price table uses [standard Claude API rates](https://platform.claude.com/docs/en/about-claude/pricing).
The check counts settled charges and outstanding reservations together across
instances using the same Redis database. A request that would exceed the cap
returns `429 daily_budget_exceeded` and `Retry-After` until the next UTC day.
Token estimates and provider billing can differ. Set a provider spending limit
for the billing account as well.

Confirmed usage replaces the estimate in the original day's bucket exactly
once. A confirmed provider rejection releases the reservation. A timeout,
uncertain response, or interrupted invocation leaves the estimate charged for
that day. The next UTC day has its own budget, and the old bucket expires five
minutes after midnight to allow late settlement. Inference uses a 15-second
timeout with no automatic retry. If accounting fails after an answer arrives,
the tutor returns the answer and logs a fixed event. The estimate remains
charged if the update did not commit. Cost telemetry records the model and
calculated cost in stdout.

## What we ask deployers to add

These belong to the hosting environment rather than the repo, but a production
deployment of Causeway should:

- Apply rate limits at the CDN or WAF to catch excess traffic before it reaches
  the route. Use one Redis database and consistent budget settings across
  replicas. Use separate Redis and provider workspaces to isolate preview and
  production spending.
- Keep the keyed digest secret consistent across replicas. It defaults to the
  Anthropic key, or you can set a separate `TUTOR_RATE_LIMIT_SECRET`.
- Set `TUTOR_ALLOWED_ORIGINS` to the public origin(s) of the deployment so
  cross-site browsers can't drive the tutor endpoint.
- Add a nonce-based CSP via `proxy.ts` if you need strict CSP; the inline
  theme-bootstrap script in `app/layout.tsx` will need the per-request nonce.
- Restrict the Anthropic API key to the minimum scopes required and rotate it
  on a schedule (suggested: every 90 days).
- Monitor the app's `[tutor.cost]` and `[tutor]` events for budget settlement
  issues and provider errors. Keep any older rate-limit analytics in mind when
  setting retention for the Redis database.
- Set `CRON_SECRET` for the daily Redis keepalive. The route checks authorization
  before it writes and reads the `keepalive:v1` timestamp in one transaction.
  The timestamp expires after 45 days. To alert on failed or missed runs, set the
  server-only `KEEPALIVE_CHECKIN_URL` for Production and configure a matching
  monitor schedule and alert rule. The check-in reports `ok` or `error`.
  [Sentry cron monitor setup](https://docs.sentry.io/product/monitors-and-alerts/monitors/crons/getting-started/http/)

## Secrets and configuration

Secrets live in environment variables. See `.env.example` for the full list.
The repository ignores `.env`, `.env.local`, and legacy local cost logs
under `data/`. If you believe a secret has been committed:

1. Treat it as compromised and rotate immediately at the provider.
2. Remove it from history (`git filter-repo` or BFG) and force-push.
3. Open a private advisory describing the exposure window.

## Dependencies

- Dependabot security updates are enabled for npm dependencies.
- High- and critical-severity advisories block release; medium and below are
  triaged on the next maintenance cycle.
- Review the OSV lockfile scan before tagging a release. Lockfile churn from
  transitive dependencies should be reviewed, not blindly accepted. Privacy
  scanner dependencies are separately pinned and hash-checked during bootstrap.

## Disclosure

Once a fix has shipped to `main` and the deployed site, we will publish a
GitHub Security Advisory describing the issue, affected versions, and the
remediation. Reporters who wish to be credited will be named in the advisory.
