"use client";

import { useId, useState } from "react";
import { compute, IMPORTER_CASH, ORDER_COST, SCENARIOS } from "./model";
import styles from "./trade-finance.module.css";

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function TradeFinance() {
  const id = useId();
  const [scenario, setScenario] = useState<(typeof SCENARIOS)[number]>(SCENARIOS[0]);
  const result = compute(scenario);

  return (
    <section className={styles.widget} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Can the order ship?</h3>
      <p>
        The importer has {money.format(IMPORTER_CASH)} in cash for a {money.format(ORDER_COST)} order.
        The goods are ready and there is room on the ship. Change the financing before payment.
      </p>
      <fieldset className={styles.controls}>
        <legend>Choose the financing terms</legend>
        <div className={styles.options}>
          {SCENARIOS.map((item) => (
            <label className={styles.option} key={item.id}>
              <input
                type="radio"
                name={`${id}-financing`}
                checked={scenario === item}
                onChange={() => setScenario(item)}
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.result} role="status">
        <p><strong>{result.ships ? "Order can ship" : "Order waits for financing"}</strong></p>
        <p>
          {result.ships
            ? "Compare who receives cash today and who is waiting to be repaid."
            : `The importer is ${money.format(result.shortfall)} short. No payment or shipment takes place.`}
        </p>
        <dl>
          <div><dt>Exporter receives now</dt><dd>{money.format(result.exporterReceives)}</dd></div>
          <div><dt>Importer owes the bank</dt><dd>{money.format(result.owedToBank)}</dd></div>
          <div><dt>Importer owes the exporter</dt><dd>{money.format(result.owedToExporter)}</dd></div>
        </dl>
      </div>
    </section>
  );
}
