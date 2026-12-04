"use client";

import { useId, useMemo, useState } from "react";
import { ChartData } from "../chart-data";
import styles from "./debt-dynamics.module.css";
import { DEFAULT_INPUTS, HORIZON, PRESETS, compute, formatPercent, formatPrimaryBalance, type Inputs } from "./model";

const W = 520;
const H = 290;
const PAD = 50;

const FIELDS = [
  { key: "r", label: "Nominal interest rate", min: 0, max: 8, step: 0.1, format: formatPercent },
  { key: "g", label: "Nominal GDP growth", min: 0, max: 8, step: 0.1, format: formatPercent },
  { key: "pb", label: "Primary balance (% of GDP)", min: -6, max: 6, step: 0.1, format: formatPrimaryBalance },
  { key: "d0", label: "Starting debt (% of GDP)", min: 20, max: 260, step: 5, format: formatPercent },
] as const;

export function DebtDynamics() {
  const id = useId();
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const result = useMemo(() => compute(inputs), [inputs]);

  const yMax = Math.max(120, Math.max(...result.path.map(({ debt }) => debt)) * 1.1);
  const xFor = (year: number) => PAD + (year / HORIZON) * (W - 2 * PAD);
  const yFor = (debt: number) => H - PAD - (debt / yMax) * (H - 2 * PAD);
  const points = result.path.map(({ year, debt }) => [xFor(year), yFor(debt)].join(",")).join(" ");

  const difference = result.final - inputs.d0;
  const direction = Math.abs(difference) < 1e-8 ? "holds steady" : difference > 0 ? "rises" : "falls";
  const yearChange = Number(result.firstYearChange.toFixed(1));

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <header className={styles.head}>
        <h3 id={id + "-title"}>Project the debt-to-GDP ratio</h3>
        <div className={styles.presets} role="group" aria-label="Debt scenarios">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={presetId === preset.id}
              className={styles.preset}
              onClick={() => {
                setInputs(preset.inputs);
                setPresetId(preset.id);
              }}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </header>

      <div className={styles.body}>
        <div className={styles.controls}>
          {FIELDS.map((field) => {
            const value = inputs[field.key];
            const fieldId = id + "-" + field.key;
            return (
              <div key={field.key} className={styles.field}>
                <div className={styles.sliderHead}>
                  <label htmlFor={fieldId}>{field.label}</label>
                  <span>{field.format(value)}</span>
                </div>
                <input
                  id={fieldId}
                  type="range"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  value={value}
                  aria-valuetext={field.format(value)}
                  onChange={(event) => {
                    const next = event.currentTarget.valueAsNumber;
                    setInputs((previous) => ({ ...previous, [field.key]: next }));
                    setPresetId("");
                  }}
                />
              </div>
            );
          })}
        </div>

        <div className={styles.chart}>
          <svg viewBox={["0", "0", W, H].join(" ")} role="img" aria-label="Debt-to-GDP by year">
            <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="var(--ink-2)" />
            <line x1={PAD} y1={H - PAD} x2={PAD} y2={PAD} stroke="var(--ink-2)" />
            {[0, yMax / 2, yMax].map((debt) => (
              <g key={debt}>
                <line x1={PAD} x2={W - PAD} y1={yFor(debt)} y2={yFor(debt)} stroke="var(--rule)" />
                <text x={PAD - 6} y={yFor(debt) + 4} textAnchor="end" fontSize="11" fill="var(--ink-2)">
                  {Math.round(debt)}%
                </text>
              </g>
            ))}
            <line x1={PAD} x2={W - PAD} y1={yFor(inputs.d0)} y2={yFor(inputs.d0)} stroke="var(--ink-2)" strokeDasharray="4 4" />
            <polyline points={points} stroke="var(--gold-deep)" strokeWidth="3" fill="none" />
            <circle cx={xFor(HORIZON)} cy={yFor(result.final)} r="4" fill="var(--gold-deep)" />
            {[0, HORIZON / 2, HORIZON].map((year) => (
              <text key={year} x={xFor(year)} y={H - PAD + 18} textAnchor="middle" fontSize="12" fill="var(--ink-2)">
                Year {year}
              </text>
            ))}
          </svg>
          <p className={styles.caption}>The dashed line marks the starting debt ratio.</p>
          <ChartData
            caption="Annual debt-to-GDP ratios"
            columns={["Year", "Debt (% of GDP)"]}
            rows={result.path.map(({ year, debt }) => [year, formatPercent(debt)])}
          />

          <div className={styles.readout} role="status">
            <h4>Debt ratio {direction}</h4>
            <dl>
              <div><dt>Year {HORIZON}</dt><dd>{formatPercent(result.final)}</dd></div>
              <div><dt>Year 1 change</dt><dd>{yearChange > 0 && "+"}{yearChange.toFixed(1)} points</dd></div>
              <div><dt>Primary balance to hold the starting ratio</dt><dd>{formatPrimaryBalance(result.stabilizingPB)}</dd></div>
              <div><dt>Long run under the same assumptions</dt><dd>{result.steadyState === null ? "Keeps rising" : formatPercent(result.steadyState)}</dd></div>
            </dl>
          </div>
        </div>
      </div>

      <p className={styles.foot}>
        Each path holds rates, growth, and the primary balance fixed. Gross debt stops at zero.
      </p>
    </section>
  );
}
