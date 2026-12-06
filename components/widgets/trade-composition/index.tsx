"use client";

import { useId, useState } from "react";
import { ScenarioOptions } from "@/components/widgets/scenario-options";
import { BASELINE, SCENARIOS, summarizeSupply } from "./model";
import styles from "./trade-composition.module.css";

const baseline = summarizeSupply(BASELINE);
const percent = (share: number | null) => share === null ? "No imports" : Math.round(share) + "%";

export function TradeComposition() {
  const id = useId();
  const [selection, setSelection] = useState<(typeof SCENARIOS)[number]["id"]>("switch");
  const scenario = SCENARIOS.find((item) => item.id === selection) ?? SCENARIOS[0];
  const result = summarizeSupply(scenario.supply);
  const rows = [
    ["Imports from A", baseline.fromA, result.fromA],
    ["Imports from B", baseline.fromB, result.fromB],
    ["Total imports", baseline.imports, result.imports],
    ["A’s share of imports", percent(baseline.shareFromA), percent(result.shareFromA)],
    ["Domestic output", baseline.madeAtHome, result.madeAtHome],
    ["Total used at home", baseline.usedAtHome, result.usedAtHome],
  ];

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <div className={styles.setup}>
        <h3 id={id + "-title"}>Compare suppliers, imports, and domestic output</h3>
        <p>Track the same fictional product across two periods. The example counts units and assumes no exports or changes in stocks.</p>
        <ScenarioOptions legend="What changes?" options={SCENARIOS} value={selection} onChange={setSelection} />
      </div>
      <div className={styles.results}>
        <table>
          <caption>Physical units except where shown as a share</caption>
          <thead><tr><th scope="col">Measure</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
          <tbody>
            {rows.map(([label, before, after]) => (
              <tr key={label}><th scope="row">{label}</th><td>{before}</td><td>{after}</td></tr>
            ))}
          </tbody>
        </table>
        <p role="status">{scenario.reading}</p>
      </div>
    </section>
  );
}
