"use client";

import { useId, useMemo, useState } from "react";
import styles from "./demographics.module.css";
import { DEFAULT_INPUTS, FIELDS, PRESETS, compute, type Inputs } from "./model";

const AGE_GROUPS = {
  young: { label: "0–14", color: "var(--gold-deep)" },
  working: { label: "15–64", color: "var(--cw-green)" },
  older: { label: "65+", color: "var(--ink-2)" },
} as const;
const SCALE_MAX = 50;

export function Demographics() {
  const id = useId();
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [preset, setPreset] = useState("starting");
  const profile = useMemo(() => compute(inputs), [inputs]);

  return (
    <section className={styles.widget} aria-labelledby={id + "-heading"}>
      <div className={styles.head}>
        <h3 id={id + "-heading"}>Compare population age profiles</h3>
        <p>Change the assumptions for a hypothetical population.</p>
        <div className={styles.presets} role="group" aria-label="Choose age profile assumptions">
          {PRESETS.map((scenario) => (
            <button key={scenario.id} type="button" aria-pressed={scenario.id === preset} onClick={() => {
              setInputs(scenario.inputs);
              setPreset(scenario.id);
            }}>
              {scenario.name}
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

        <div className={styles.results}>
          <h4>Share at each age</h4>
          <div className={styles.bars} role="group" aria-label="Population shares by age band">
            <div className={styles.row} aria-hidden="true">
              <span />
              <div className={styles.scale}><span>0%</span><span>25%</span><span>50%</span></div>
            </div>
            {[...profile.bands].reverse().map((band) => (
              <div className={styles.row} key={band.label}>
                <span>{band.label}</span>
                <div className={styles.track} aria-hidden="true">
                  <div style={{ width: (100 * band.share / SCALE_MAX) + "%", background: AGE_GROUPS[band.group].color }} />
                </div>
                <span>{band.share.toFixed(1)}%</span>
              </div>
            ))}
          </div>
          <ul className={styles.legend} aria-label="Age group colors">
            {Object.values(AGE_GROUPS).map(({ label, color }) => (
              <li key={label}><span style={{ background: color }} aria-hidden="true" />{label}</li>
            ))}
          </ul>

          <dl className={styles.ratios} role="status">
            <div>
              <dt>Total dependency ratio</dt>
              <dd>{profile.dependencyRatio.toFixed(1)} <span>aged 0–14 or 65+ per 100 aged 15–64</span></dd>
            </div>
            <div>
              <dt>Old-age dependency ratio</dt>
              <dd>{profile.oldAgeDependency.toFixed(1)} <span>aged 65+ per 100 aged 15–64</span></dd>
            </div>
            <div>
              <dt>Age support ratio</dt>
              <dd>{profile.supportRatio.toFixed(1)} <span>aged 15–64 per person aged 65+</span></dd>
            </div>
          </dl>
        </div>
      </div>

      <details className={styles.assumptions}>
        <summary>Model assumptions</summary>
        <p>The fertility setting tilts the size of birth cohorts assuming a 30-year generation. At the half-survival age, the simplified survival curve reaches 50%. The exercise spreads the added residents evenly across ages 20–45 as a single change to the age profile.</p>
        <p>The outputs compare age groups under different assumptions without assigning calendar years. Employment, tax revenue, and pension costs require separate information.</p>
      </details>
    </section>
  );
}
