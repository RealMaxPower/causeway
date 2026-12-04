"use client";

import { useId, useState } from "react";
import { compute, OUTCOMES, SCENARIOS, type Outcome } from "./model";
import styles from "./unemployment-rate.module.css";

export function UnemploymentRate() {
  const id = useId();
  const [scenario, setScenario] = useState<(typeof SCENARIOS)[number]>(SCENARIOS[0]);
  const [outcome, setOutcome] = useState<Outcome>("baseline");
  const result = compute(outcome);

  return (
    <section className={styles.widget} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>What changed in the labor market?</h3>
      <p>Each fictional market starts with the same counts. Compare the evidence behind them.</p>

      <fieldset className={styles.controls}>
        <legend>Choose a labor market</legend>
        <div className={styles.options}>
          {SCENARIOS.map((item) => (
            <label className={styles.option} key={item.name}>
              <input
                type="radio"
                name={`${id}-scenario`}
                checked={scenario === item}
                onChange={() => setScenario(item)}
              />
              {item.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className={styles.evidence} aria-live="polite">
        <p>{scenario.evidence}</p>
        <p>{scenario.interpretation}</p>
      </div>

      <fieldset className={styles.controls}>
        <legend>Change what happens to the job seekers</legend>
        <div className={styles.options}>
          {(Object.keys(OUTCOMES) as Outcome[]).map((item) => (
            <label className={styles.option} key={item}>
              <input
                type="radio"
                name={`${id}-outcome`}
                checked={outcome === item}
                onChange={() => setOutcome(item)}
              />
              {OUTCOMES[item]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.result} role="status">
        <dl>
          <div><dt>Employed</dt><dd>{result.employed}</dd></div>
          <div><dt>Unemployed</dt><dd>{result.unemployed}</dd></div>
          <div><dt>Outside the labor force</dt><dd>{result.outside}</dd></div>
        </dl>
        <p><strong>Unemployment rate {result.unemploymentRate.toFixed(1)}%</strong> ({result.unemployed} of {result.laborForce} in the labor force)</p>
        <p><strong>Participation rate {result.participationRate.toFixed(1)}%</strong> ({result.laborForce} of {result.population} adults in the example)</p>
      </div>
    </section>
  );
}
