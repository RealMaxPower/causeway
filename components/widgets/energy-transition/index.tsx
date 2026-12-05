"use client";

import { useId, useMemo, useState } from "react";
import styles from "./energy-transition.module.css";
import {
  ANNUAL_ENERGY, DEFAULT_INPUTS, FIELDS, FINANCING_YEARS, OPERATING_COST, PRESETS, compute, type Inputs,
} from "./model";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function EnergyTransition() {
  const id = useId();
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [preset, setPreset] = useState("starting");
  const costs = useMemo(() => compute(inputs), [inputs]);

  return (
    <section className={styles.widget} aria-labelledby={id + "-heading"}>
      <div className={styles.head}>
        <h3 id={id + "-heading"}>Compare electricity supply costs</h3>
        <p>Either option delivers {ANNUAL_ENERGY.toLocaleString("en-US")} MWh each year in this fictional example.</p>
        <div className={styles.presets} role="group" aria-label="Choose a cost scenario">
          {PRESETS.map((scenario) => (
            <button key={scenario.id} type="button" aria-pressed={scenario.id === preset} onClick={() => {
              setInputs(scenario.inputs);
              setPreset(scenario.id);
            }}>
              {scenario.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.controls}>
          {FIELDS.map(({ key, label, unit, min, max, step }) => (
            <div key={key} className={styles.field}>
              <div>
                <label htmlFor={id + "-" + key}>{label}</label>
                <span>{inputs[key]} {unit}</span>
              </div>
              <input
                id={id + "-" + key}
                type="range"
                min={min}
                max={max}
                step={step}
                value={inputs[key]}
                aria-valuetext={inputs[key] + " " + unit}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setInputs((current) => ({ ...current, [key]: value }));
                  setPreset("");
                }}
              />
            </div>
          ))}
        </div>

        <div className={styles.results} role="status">
          <table>
            <caption>Supply cost per delivered MWh</caption>
            <thead>
              <tr>
                <th scope="col">Period</th>
                <th scope="col">Keep existing supply</th>
                <th scope="col">Build low-fuel supply</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Years 1–{FINANCING_YEARS}</th>
                <td>{dollars.format(costs.existing)}</td>
                <td>{dollars.format(costs.duringRepayment)}</td>
              </tr>
              <tr>
                <th scope="row">After repayment</th>
                <td>{dollars.format(costs.existing)}</td>
                <td>{dollars.format(costs.afterRepayment)}</td>
              </tr>
            </tbody>
          </table>
          <p>Financing adds <strong>{dollars.format(costs.financingPerMWh)} per MWh</strong> to the new supply for {FINANCING_YEARS} years.</p>
        </div>
      </div>
      <details className={styles.assumptions}>
        <summary>Model assumptions</summary>
        <p>Both options have an operating cost of ${OPERATING_COST} per MWh. The existing supply pays for fuel. The new supply has no modeled fuel cost and includes the selected cost for delivery and backup.</p>
        <p>The new supply uses equal yearly payments for {FINANCING_YEARS} years. Prices are in constant dollars and the financing rate is expressed after inflation. Output and operating costs are fixed, and the model assumes the equipment lasts through the periods shown. Retail tariffs, emissions, and changes in other prices sit outside the comparison.</p>
      </details>
    </section>
  );
}
