"use client";

import { useId, useState } from "react";
import { ScenarioOptions } from "@/components/widgets/scenario-options";
import { INSTRUMENTS, STEPS, tracePayment, type Inputs } from "./model";
import styles from "./digital-payments.module.css";

export function DigitalPayments() {
  const id = useId();
  const [inputs, setInputs] = useState<Inputs>({ instrument: "deposit", step: "pay" });
  const result = tracePayment(inputs);

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <div className={styles.setup}>
        <h3 id={id + "-title"}>Follow one payment in three forms</h3>
        <p>A shop sells a book for 40 units of the local currency. Compare three fictional payment designs.</p>
        <div className={styles.controls}>
          <ScenarioOptions legend="Form of money" options={INSTRUMENTS} value={inputs.instrument}
            onChange={(instrument) => setInputs((current) => ({ ...current, instrument }))} />
          <ScenarioOptions legend="Payment step" options={STEPS} value={inputs.step}
            onChange={(step) => setInputs((current) => ({ ...current, step }))} />
        </div>
      </div>
      <div role="status">
        <dl className={styles.reading}>
          <div><dt>Starting issuer</dt><dd>{result.issuer}</dd></div>
          <div><dt>Where the money goes</dt><dd>{result.movement}</dd></div>
          <div><dt>What the shop depends on</dt><dd>{result.condition}</dd></div>
          <div><dt>Who can see the payment</dt><dd>{result.data}</dd></div>
        </dl>
      </div>
    </section>
  );
}
