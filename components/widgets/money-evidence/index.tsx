"use client";

import { useId, useState } from "react";
import { EVIDENCE, type Evidence } from "./model";
import styles from "./money-evidence.module.css";

export function MoneyEvidence() {
  const id = useId();
  const [example, setExample] = useState<Evidence>(EVIDENCE[0]);

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <h3 id={id + "-title"}>Compare the evidence</h3>
      <fieldset className={styles.controls}>
        <legend>Choose an example</legend>
        <div className={styles.options}>
          {EVIDENCE.map((entry) => (
            <label className={styles.option} key={entry.id}>
              <input
                type="radio"
                name={id}
                checked={example.id === entry.id}
                onChange={() => setExample(entry)}
              />
              {entry.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className={styles.reading} aria-live="polite" aria-atomic="true">
        <p>{example.context}</p>
        <dl>
          <div><dt>What you observe</dt><dd>{example.observation}</dd></div>
          <div><dt>What follows</dt><dd>{example.supports}</dd></div>
          <div><dt>What remains open</dt><dd>{example.limits}</dd></div>
        </dl>
      </div>
    </section>
  );
}
