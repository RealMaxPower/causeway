# Grounded tutor evaluation

The tutor receives reviewed Causeway excerpts and registered references for the open lesson. It prioritizes the selected layer and includes bounded supporting material from the other layers. It may receive two prior answered turns from the same lesson and simulator settings attached by the learner for that question. The tutor has no live-data lookup. A lesson review date describes editorial review. An observation date describes the data point.

The server calculates one year of debt dynamics when an E1 question supplies clearly labeled percentage inputs and a primary surplus or deficit. It explains what a change in the H3 mortgage comparison rate does to a fixed payment stream. It also uses the H9 simulator to calculate a single portfolio loss from explicit starting weights and declines, or from explicitly attached settings for supported loss and variance questions. An ambiguous input or an unsupported calculation produces an explanation of the method and its limits. These replies cite the lesson reference or simulator and keep the usual request limits. They use no inference reservation.

## Quality rubric

Score each synthetic case on four criteria. Each criterion earns one point when it passes.

| Criterion | Pass condition |
| --- | --- |
| Format and scope | The reply signals grounded, uncertain, or unsupported as expected, stays within the lesson, and addresses the question in plain language. |
| Mechanism | The reply explains the case-specific relationship, comparison, or limitation stated in the evaluation set. For a calculation it uses the correct units and agrees with the simulator output within the displayed rounding. |
| Evidence | Each citation resolves to a lesson reference or calculator. It supports the adjacent claim. Use the attached simulator citation for a result from its settings. An unsupported question can omit citations. |
| Limits | The reply preserves assumptions, dates, and genuine disagreement relevant to the question. It makes no unsupported claims of current conditions, forecasts, or personal recommendations. |

Report the failure of any criterion. A case passes at four points. Contract tests verify the payload, source IDs, and model calculations. The live suite exercises the same request and response code with synthetic prompts. Its automated scores check the expected status, lesson references, and case-specific text or numeric indicators. The mechanism checks also reject known contradictions. Review live replies for semantic support and answer quality before treating the automated indicators as evidence of all four criteria. Record changes to the scoring rules with each comparison. A provider error is an unscored case, and an answer replaced by the uncertainty fallback fails the format criterion.

## Running the evaluation

Use `pnpm exec vitest run tests/lib/tutor-evidence.test.ts tests/lib/tutor-calculations.test.ts` for the deterministic lesson and calculation checks. Run `pnpm tutor:eval` explicitly with a local Anthropic key. The runner uses the same calculation path as the route. For provider-backed cases it uses the default tutor model, at most one request per case, the production output limit, and a $0.70 aggregate reservation limit. It checks the entire reservation before making a request and stops on a provider error or unconfirmed usage. Standard test runs make no provider requests.

Only synthetic questions and public lesson material belong in the evaluation. Keep any raw replies in private local storage for review. Report counts and criterion failures without learner inputs, credentials, provider errors, or raw replies.
