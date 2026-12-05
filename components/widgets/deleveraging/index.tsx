"use client";

import { useId, useState } from "react";
import styles from "./deleveraging.module.css";
import { DEFAULT_INPUTS, FIELDS, PRESETS, START_DEBT, START_INCOME, compute, type Inputs } from "./model";

export function Deleveraging() {
  const id = useId();
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [presetId, setPresetId] = useState("");
  const result = compute(inputs);

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <div className={styles.head}>
        <h3 id={id + "-title"}>Compare debt and money left to spend</h3>
        <p>Start with {START_DEBT} units of debt and {START_INCOME} units of annual income.</p>
        <div className={styles.presets} role="group" aria-label="Choose a scenario">
          {PRESETS.map((preset) => (
            <button key={preset.id} type="button" aria-pressed={presetId === preset.id} onClick={() => {
              setPresetId(preset.id);
              setInputs(preset.inputs);
            }}>
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.controls}>
          {FIELDS.map(({ key, label, min, max, unit }) => (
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
                step={1}
                value={inputs[key]}
                aria-valuetext={inputs[key] + " " + unit}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setInputs((current) => ({ ...current, [key]: value }));
                  setPresetId("");
                }}
              />
            </div>
          ))}
        </div>

        <div className={styles.result} role="status">
          <h4>End of the year</h4>
          <dl>
            <div><dt>Principal outstanding</dt><dd>{result.debt.toFixed(0)} units</dd></div>
            <div><dt>Nominal income</dt><dd>{result.income.toFixed(0)} units</dd></div>
            <div><dt>Debt to income</dt><dd>{result.debtToIncome.toFixed(1)}%</dd></div>
            <div><dt>Cash after repayment</dt><dd>{result.availableCash.toFixed(0)} units</dd></div>
            <div><dt>Spending room at starting prices</dt><dd>{result.realSpendingRoom.toFixed(1)} units</dd></div>
          </dl>
        </div>
      </div>
      <p className={styles.assumptions}>This one-year example sets interest, taxes, and new borrowing to zero. Cash after repayment sets the spending limit.</p>
    </section>
  );
}
