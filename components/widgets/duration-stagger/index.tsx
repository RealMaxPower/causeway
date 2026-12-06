"use client";

import { useId, useMemo, useState } from "react";
import styles from "./duration-stagger.module.css";
import { RateChart, ReturnChart } from "./charts";
import { ChartData } from "../chart-data";
import {
  DEFAULT_INPUTS,
  SCENARIOS,
  findScenario,
  simulateAll,
  type Inputs,
  type ScenarioId,
  type StrategyResult,
} from "./model";

export function DurationStagger() {
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);

  const startId = useId();
  const targetId = useId();
  const carryId = useId();
  const titleId = useId();

  const scenario = findScenario(inputs.scenarioId);
  const results = useMemo(() => simulateAll(inputs), [inputs]);
  const yieldPath = (scenario?.rateChanges ?? []).reduce(
    (path, change) => [...path, path[path.length - 1] + change], [0],
  );

  function update<K extends keyof Inputs>(key: K, value: Inputs[K]) {
    setInputs((p) => ({ ...p, [key]: value }));
  }

  function setScenario(id: ScenarioId) {
    setInputs((p) => ({ ...p, scenarioId: id }));
  }

  return (
    <section className={styles.widget} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.head}>Compare four bond-duration choices</h3>

      <div className={styles.controls}>
        <div className={styles.controlGroup}>
          <div className={styles.controlLabel}>Bond-yield path</div>
          <div className={styles.scenarioRow}>
            {SCENARIOS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setScenario(s.id)}
                className={`${styles.scenario} ${
                  inputs.scenarioId === s.id ? styles.scenarioActive : ""
                }`}
                aria-pressed={inputs.scenarioId === s.id}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.controlGroup}>
          <div className={styles.controlLabel}>Portfolio inputs</div>
          <div className={styles.inputsInline}>
            <div className={styles.field}>
              <label htmlFor={startId} className={styles.fieldLabel}>
                Start duration (y)
              </label>
              <input
                id={startId}
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={inputs.startDuration}
                onChange={(e) =>
                  update("startDuration", Math.min(30, Math.max(0, parseFloat(e.target.value) || 0)))
                }
                className={styles.input}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor={targetId} className={styles.fieldLabel}>
                Target duration (y)
              </label>
              <input
                id={targetId}
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={inputs.targetDuration}
                onChange={(e) =>
                  update("targetDuration", Math.min(30, Math.max(0, parseFloat(e.target.value) || 0)))
                }
                className={styles.input}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor={carryId} className={styles.fieldLabel}>
                Carry (% / yr)
              </label>
              <input
                id={carryId}
                type="number"
                min={0}
                max={15}
                step={0.1}
                value={inputs.carryPct}
                onChange={(e) =>
                  update("carryPct", Math.min(15, Math.max(0, parseFloat(e.target.value) || 0)))
                }
                className={styles.input}
              />
            </div>
          </div>
        </div>
      </div>

      {scenario && (
        <div className={styles.blurb}>
          {scenario.blurb}{" "}
          {scenario.confirmMonth === null
            ? "The wait schedule keeps its starting duration throughout."
            : `Bond yields first fall at the end of month ${scenario.confirmMonth}. The waiting schedule starts changing duration the next month.`}
        </div>
      )}

      <div className={styles.charts}>
        <div>
          <div className={styles.chartHead}>
            <span>Bond-yield path · cumulative change (pp)</span>
            <span style={{ color: "var(--ink-3)" }}>24 months →</span>
          </div>
          {scenario && <RateChart rateChanges={scenario.rateChanges} />}
        </div>
        <div>
          <div className={styles.chartHead}>
            <span>Additive cumulative return (%)</span>
            <span style={{ color: "var(--ink-3)" }}>24 months →</span>
          </div>
          <ReturnChart results={results} />
        </div>
      </div>

      <ChartData
        caption="Monthly bond-yield changes and additive strategy returns"
        columns={["Month", "Cumulative yield change (pp)", ...results.map((r) => `${r.strategy.name} return (%)`)]}
        rows={yieldPath.map((yieldChange, month) => [
          month, yieldChange.toFixed(2),
          ...results.map((r) => (month === 0 ? 0 : r.points[month - 1].cumReturn).toFixed(2)),
        ])}
      />

      <div className={styles.results}>
        <table className={styles.resultsTable}>
          <caption className={styles.resultsHead}>Outcomes over 24 months</caption>
          <thead><tr>
            <th scope="col" className={styles.resultsCellHead}>Schedule</th>
            <th scope="col" className={styles.resultsCellHead}>Additive return</th>
            <th scope="col" className={styles.resultsCellHead}>Max drawdown</th>
            <th scope="col" className={styles.resultsCellHead}>Final duration</th>
          </tr></thead>
          <tbody>
            {results.map((result) => <ResultRow key={result.strategy.id} result={result} />)}
          </tbody>
        </table>
      </div>

      <div className={styles.foot}>
        <span className={styles.footLabel}>Model assumptions ▸</span>
        <span>
          Monthly contribution (%) ≈ carry ÷ 12 − duration × yield change in
          percentage points. Contributions are added without compounding;
          every strategy receives the same fixed carry. Duration measures price
          sensitivity, not maturity. This illustration assumes parallel yield
          changes and ignores convexity, fees and changing coupons. Drawdown is
          the largest percentage fall from prior peak wealth, starting at 100.
          Staggering uses quarter steps at months 0, 3, 6 and 9; it does not
          guarantee the best return or the smallest loss.
        </span>
      </div>
    </section>
  );
}

function ResultRow({ result }: { result: StrategyResult }) {
  const ret = result.totalReturn;
  const tone = ret >= 0 ? styles.resultsCellGreen : styles.resultsCellRed;
  return (
    <tr>
      <th scope="row" className={`${styles.resultsCell} ${styles.resultsCellLabel}`}>{result.strategy.name}</th>
      <td className={`${styles.resultsCell} ${tone}`}>{ret > 0 ? "+" : ""}{ret.toFixed(1)}%</td>
      <td className={styles.resultsCell}>{result.maxDrawdown.toFixed(1)}%</td>
      <td className={styles.resultsCell}>{result.finalDuration.toFixed(1)}y</td>
    </tr>
  );
}
