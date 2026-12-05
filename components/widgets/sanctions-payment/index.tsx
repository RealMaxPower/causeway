"use client";

import { useId, useState } from "react";
import { PAYMENT_CASES } from "./model";
import styles from "./sanctions-payment.module.css";

export function SanctionsPayment() {
  const id = useId();
  const [payment, setPayment] = useState<(typeof PAYMENT_CASES)[number]>(PAYMENT_CASES[0]);

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <h3 id={id + "-title"}>Follow one payment through a U.S. correspondent</h3>
      <fieldset className={styles.controls}>
        <legend>Which rule applies in this example?</legend>
        <div className={styles.options}>
          {PAYMENT_CASES.map((item) => (
            <label key={item.id}>
              <input type="radio" name={id + "-case"} checked={item === payment} onChange={() => setPayment(item)} />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div role="status">
        <ol className={styles.stages}>
          <li>
            <h4>Payment instruction</h4>
            <p>The sending bank asks the U.S. correspondent to pay the supplier’s bank. The message arrives in every case.</p>
          </li>
          <li>
            <h4>Legal review</h4>
            <p>{payment.review}</p>
          </li>
          <li>
            <h4>{payment.title}</h4>
            <p>{payment.outcome}</p>
          </li>
        </ol>
      </div>
    </section>
  );
}
