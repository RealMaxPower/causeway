"use client";

import { useId, useState } from "react";
import { CASES, INSTITUTIONS, evaluate, type Institution } from "./model";
import styles from "./institution-cases.module.css";

export function InstitutionCases() {
  const id = useId();
  const [scenario, setScenario] = useState(CASES[0]);
  const [selection, setSelection] = useState<Institution | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const feedback = submitted && selection ? evaluate(scenario, selection) : null;

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <h3 id={id + "-title"}>Match the request to an institution</h3>
      <div className={styles.cases} role="group" aria-label="Choose a case">
        {CASES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item === scenario}
            onClick={() => {
              setScenario(item);
              setSelection(null);
              setSubmitted(false);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <p id={id + "-request"} className={styles.request}>{scenario.request}</p>
      <form onSubmit={(event) => { event.preventDefault(); if (selection) setSubmitted(true); }}>
        <fieldset className={styles.choices} aria-describedby={id + "-request"}>
          <legend>Which institution fits this request?</legend>
          <div>
            {INSTITUTIONS.map((item) => (
              <label key={item.id}>
                <input
                  type="radio"
                  name={id + "-institution"}
                  checked={item === selection}
                  onChange={() => {
                    setSelection(item);
                    setSubmitted(false);
                  }}
                />
                {item.name}
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className={styles.submit} disabled={!selection}>Check answer</button>
      </form>

      <div className={styles.feedback} role="status">
        {feedback && (
          <p><strong>{feedback.correct ? "Correct." : "Try another institution."}</strong> {feedback.explanation}</p>
        )}
      </div>
    </section>
  );
}
