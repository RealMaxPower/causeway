"use client";

import { useId, useState } from "react";
import { CASES, MECHANISMS, type Mechanism } from "./model";
import styles from "./market-failures.module.css";

export function MarketFailures() {
  const id = useId();
  const [example, setExample] = useState(CASES[0]);
  const [answer, setAnswer] = useState<Mechanism | null>(null);

  return (
    <section className={styles.widget} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Diagnose the market failure</h3>
      <fieldset className={styles.controls}>
        <legend>Choose a case</legend>
        <div className={styles.options}>
          {CASES.map((item) => (
            <label className={styles.option} key={item.id}>
              <input
                type="radio"
                name={`${id}-case`}
                checked={example === item}
                onChange={() => {
                  setExample(item);
                  setAnswer(null);
                }}
              />
              {item.title}
            </label>
          ))}
        </div>
      </fieldset>

      <p className={styles.prompt} aria-live="polite">{example.prompt}</p>

      <fieldset className={styles.controls} aria-describedby={`${id}-feedback`}>
        <legend>Which mechanism best explains the outcome?</legend>
        <div className={styles.options}>
          {(Object.keys(MECHANISMS) as Mechanism[]).map((mechanism) => (
            <label className={styles.option} key={mechanism}>
              <input
                type="radio"
                name={`${id}-mechanism`}
                checked={answer === mechanism}
                onChange={() => setAnswer(mechanism)}
              />
              {MECHANISMS[mechanism]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.feedback} id={`${id}-feedback`} role="status">
        {answer && (answer === example.mechanism
          ? <p><strong>Correct.</strong> {example.explanation}</p>
          : <p><strong>Try again.</strong> {example.hint}</p>)}
      </div>
    </section>
  );
}
