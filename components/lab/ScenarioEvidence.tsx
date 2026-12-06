import { observedInput, REGIME_AXES, REGIME_FIELDS, scenarioLabel, type RegimeSnapshot } from "@/lib/regime-context";
import { formatEvidenceDate } from "@/lib/learning";

const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });

export function ScenarioEvidence({ snapshot, expanded }: { snapshot: RegimeSnapshot; expanded?: boolean }) {
  return (
    <details open={expanded} className="my-4 rounded-md border border-rule bg-paper-2/40 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">{scenarioLabel(snapshot)} · sources and assumptions</summary>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {REGIME_FIELDS.map((field) => {
          const reference = snapshot.evidence?.[field];
          return (
            <div key={field}>
              <dt className="font-medium">{REGIME_AXES[field].label}</dt>
              <dd>{percent.format(snapshot.inputs[field])}% · {observedInput(snapshot, field) ? "observation" : "model assumption"}</dd>
              {reference && (
                <dd className="text-xs text-ink-3">
                  {reference.source === "fred"
                    ? <a href={`https://fred.stlouisfed.org/series/${REGIME_AXES[field].series}`}>FRED reference</a>
                    : "Offline illustration"}
                  {` · ${formatEvidenceDate(reference.asOf)} · ${percent.format(reference.value)}%`}
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </details>
  );
}
