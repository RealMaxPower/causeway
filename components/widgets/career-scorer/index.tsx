"use client";

import { useId, useState } from "react";
import { ScenarioOptions } from "@/components/widgets/scenario-options";
import styles from "./career-scorer.module.css";
import { DEFAULT_INPUTS, SECTORS, SIGNALS, compareCareerOptions, type Inputs } from "./model";

export function CareerOptions() {
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const titleId = useId();
  const sectorId = useId();
  const result = compareCareerOptions(inputs);

  function update<K extends keyof Inputs>(key: K, value: Inputs[K]) {
    setInputs((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <section className={styles.widget} aria-labelledby={titleId}>
      <div className={styles.setup}>
        <h3 id={titleId}>Compare hiring evidence and search options</h3>
        <p>Choose a sector and assume the openings and hires refer to the same area and comparable periods. The exercise uses hypothetical evidence.</p>
      </div>
      <div className={styles.body}>
        <div className={styles.controls}>
          <div>
            <label htmlFor={sectorId}>Target sector</label>
            <select id={sectorId} value={inputs.sectorId} onChange={(event) => update("sectorId", event.target.value)}>
              {SECTORS.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
            </select>
          </div>
          <ScenarioOptions legend="Assumed hiring evidence" options={SIGNALS}
            value={inputs.signal} onChange={(signal) => update("signal", signal)} />
          <fieldset className={styles.routes}>
            <legend>Feasible search options</legend>
            <label>
              <input type="checkbox" checked={inputs.adjacentRoles}
                onChange={(event) => update("adjacentRoles", event.target.checked)} />
              <span>Adjacent roles use a skill I can demonstrate</span>
            </label>
            <label>
              <input type="checkbox" checked={inputs.widerArea}
                onChange={(event) => update("widerArea", event.target.checked)} />
              <span>Remote work or another area is feasible</span>
            </label>
          </fieldset>
        </div>

        <div className={styles.summary} role="status">
          <h4>What the evidence supports</h4>
          <p>{result.interpretation}</p>
          <h4>What to check in {result.sector.name.toLowerCase()}</h4>
          <p>{result.sector.indicator}</p>
          <h4>Search routes to test</h4>
          <ul>{result.routes.map((route) => <li key={route}>{route}</li>)}</ul>
        </div>
      </div>

      <p className={styles.foot}>Openings count positions available at a point in time. Hires count people added to payroll over a period. Offers depend on the employer, job, and applicant.</p>
    </section>
  );
}
