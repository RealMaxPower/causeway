"use client";

import { useId, useState } from "react";
import { SCENARIOS } from "./model";
import styles from "./monetary-mandates.module.css";

export function MonetaryMandates() {
  const id = useId();
  const [scenario, setScenario] = useState<(typeof SCENARIOS)[number]>(SCENARIOS[0]);

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <h3 id={id + "-title"}>Weigh the same signals at two central banks</h3>
      <fieldset className={styles.controls}>
        <legend>Choose a hypothetical scenario</legend>
        <div className={styles.options}>
          {SCENARIOS.map((item) => (
            <label key={item.id}>
              <input type="radio" name={id + "-scenario"} checked={item === scenario} onChange={() => setScenario(item)} />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.result} role="status">
        <dl className={styles.signals}>
          <div><dt>Inflation</dt><dd>{scenario.inflation}</dd></div>
          <div><dt>Employment</dt><dd>{scenario.employment}</dd></div>
        </dl>
        <div className={styles.comparison}>
          <div><h4>Federal Reserve</h4><p>{scenario.fed}</p></div>
          <div><h4>European Central Bank</h4><p>{scenario.ecb}</p></div>
        </div>
        <p className={styles.evidence}><strong>Evidence to look for</strong> {scenario.evidence}</p>
      </div>
    </section>
  );
}
