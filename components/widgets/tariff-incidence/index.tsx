"use client";

import { useId, useState } from "react";
import { compute, DUTY, INITIAL_BUYER_PRICE, INITIAL_EXPORTER_PRICE, SCENARIOS } from "./model";
import styles from "./tariff-incidence.module.css";

export function TariffIncidence() {
  const id = useId();
  const [scenario, setScenario] = useState<(typeof SCENARIOS)[number]>(SCENARIOS[0]);
  const result = compute(scenario);
  const rows = [
    { label: "Buyer pays", amount: result.buyerPrice, cost: result.buyerBurden, color: styles.buyer },
    { label: "Importer margin", amount: result.importerMargin, cost: result.importerBurden, color: styles.importer },
    { label: "Exporter receives", amount: result.exporterReceipt, cost: result.exporterBurden, color: styles.exporter },
  ];

  return (
    <section className={styles.widget} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Who bears the ${DUTY} duty?</h3>
      <p>
        Before the duty, the importer pays the exporter ${INITIAL_EXPORTER_PRICE} and sells one unit for ${INITIAL_BUYER_PRICE}.
        In every case below, the importer pays ${DUTY} to customs.
      </p>
      <fieldset className={styles.controls}>
        <legend>Compare how prices respond</legend>
        <div className={styles.options}>
          {SCENARIOS.map((item) => (
            <label className={styles.option} key={item.id}>
              <input
                type="radio"
                name={`${id}-response`}
                checked={scenario === item}
                onChange={() => setScenario(item)}
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.result} role="status">
        <p><strong>Share of the ${DUTY} cost per unit</strong></p>
        <div className={styles.bar} aria-hidden="true">
          {rows.map((row) => (
            <span key={row.label} className={row.color} style={{ width: `${100 * row.cost / DUTY}%` }} />
          ))}
        </div>
        <dl>
          {rows.map((row) => (
            <div key={row.label}>
              <dt><span className={row.color} aria-hidden="true" />{row.label}</dt>
              <dd><strong>${row.amount}</strong><span>${row.cost} of the duty</span></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
