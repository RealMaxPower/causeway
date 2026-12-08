# Roadmap

Causeway teaches economics through a pocket answer, a working model, and a
deeper treatment with sources. Each lesson estimates its time by layer.
The eight tracks and 44 nodes that exist today are all
three-layer complete. The work from here is depth, polish, and the
cross-cutting tools that turn understanding into decisions.

See the [changelog](../CHANGELOG.md) for shipped work.

## Remediation program

The 22 planned PRs and the WebKit follow-up have shipped. The local PII and
secret scans and approval gates apply to future work.
[Remediation closeout](REMEDIATION_PLAN.md#closeout) ·
[Publication requirements](REMEDIATION_PLAN.md#publication-requirements)

## Next milestone

Run the consented usability exercise with five first-time learners. Give each
learner a fictional housing scenario. Observe whether they can explain how a
rate or income shock affects the decision and save their reasoning in the
Playbook. Record aggregate outcomes and use common points of confusion to
choose the next code change. [Usability exercise](LEARNING_JOURNEYS.md#consented-usability-exercise)

## Direction

Themes, not dated commitments — a solo project moves as time allows.

- **Pedagogy depth.** Use learner feedback to clarify lesson explanations and
  keep the "In your life" callout consistent across Tracks A–G.
- **Tutor quality.** Maintain the reviewed evidence and evaluate changes to the
  tutor's explanations, citations, and supported calculations.
  [Tutor evaluation](TUTOR_EVALUATION.md)
- **Authoring ergonomics.** A scaffold command for "new node + register its
  sources" so contributors spend their time on content, not boilerplate.

## Where to contribute

- **New or deeper nodes** — start at [docs/AUTHORING.md](AUTHORING.md).
- **New widgets** — start at [docs/WIDGETS.md](WIDGETS.md).
- **Citations** — add canonical-URL sources to `lib/sources.ts`; see
  [CONTRIBUTING.md](../CONTRIBUTING.md).
- Good first contributions: fill out one node's L3 sources rail, or do a
  mobile-polish pass on a single widget.

## Non-goals

Deliberately out of scope, to keep the project coherent:

- **User accounts / server-side auth.** Personal state — playbook, lab
  scenarios, reading progress — lives in the browser's local storage and
  travels by shareable URL. No login, no user database.
- **Personalized investment advice.** Track H teaches frameworks for thinking
  about decisions under a macro regime; it does not recommend positions.
- **Real-time market data.** Live feeds are macro-cadence (FRED, cached for
  hours), not tick-level market data.

The distribution model (free / freemium / B2B) is an open question, not a
non-goal — it's deliberately undecided.

## Maintenance

Causeway is solo-maintained as a learning project. Issues and PRs are welcome
and reviewed on a best-effort basis — there is no support SLA. Security reports
go through the private channel described in [SECURITY.md](../SECURITY.md).
