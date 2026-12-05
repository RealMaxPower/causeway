"use client";

import { useId, useState } from "react";
import { CURRENCIES, MEASURES } from "./model";
import styles from "./reserve-currency-evidence.module.css";

export function ReserveCurrencyEvidence() {
  const id = useId();
  const [measure, setMeasure] = useState<(typeof MEASURES)[number]>(MEASURES[0]);

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <h3 id={id + "-title"}>Compare four currencies across two measures</h3>
      <fieldset className={styles.controls}>
        <legend>Choose what to measure</legend>
        <div className={styles.options}>
          {MEASURES.map((item) => (
            <label key={item.id}>
              <input type="radio" name={id + "-measure"} checked={item === measure} onChange={() => setMeasure(item)} />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.reading} role="status">
        <p className={styles.source}>{measure.source}</p>
        <p>{measure.reading}</p>
      </div>
      <dl className={styles.shares} aria-label={measure.label + " by currency"}>
        {CURRENCIES.map((currency) => {
          const share = currency[measure.id];
          return (
            <div key={currency.name}>
              <dt>{currency.name}</dt>
              <dd>
                {share.toFixed(measure.precision)}%
                <span className={styles.track} aria-hidden="true">
                  <span style={{ width: share + "%" }} />
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
