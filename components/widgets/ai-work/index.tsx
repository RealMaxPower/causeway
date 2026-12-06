"use client";

import { useId, useState } from "react";
import { ScenarioOptions } from "@/components/widgets/scenario-options";
import { compareWork, WORKFLOWS, WORKLOADS, type Inputs } from "./model";
import styles from "./ai-work.module.css";

export function AiWork() {
  const id = useId();
  const [inputs, setInputs] = useState<Inputs>({ workflow: "automate", workload: "steady" });
  const result = compareWork(inputs);

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <div className={styles.setup}>
        <h3 id={id + "-title"}>Change the workflow and the workload</h3>
        <p>A hypothetical support team uses AI. Choose which tasks it takes on and how many customer cases arrive.</p>
        <div className={styles.controls}>
          <ScenarioOptions legend="Use of AI" options={WORKFLOWS} value={inputs.workflow}
            onChange={(workflow) => setInputs((current) => ({ ...current, workflow }))} />
          <ScenarioOptions legend="Customer demand" options={WORKLOADS} value={inputs.workload}
            onChange={(workload) => setInputs((current) => ({ ...current, workload }))} />
        </div>
      </div>
      <div className={styles.reading} role="status">
        <dl>
          <div><dt>Who does the work</dt><dd>{result.task}</dd></div>
          <div><dt>What can happen to staff hours</dt><dd>{result.hours}</dd></div>
          <div><dt>What to measure</dt><dd>{result.measure}</dd></div>
        </dl>
      </div>
    </section>
  );
}
