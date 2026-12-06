"use client";

import { useEffect, useId, useMemo, useState } from "react";
import styles from "./sudden-stop.module.css";
import { PRESETS, simulate, STARTING_RATE } from "./model";
import { ChartData } from "../chart-data";

const W = 540;
const H = 200;
const LEFT = 44;
const RIGHT = W - 18;
const FLOW_LIMIT = 60;
const PERIODS = PRESETS[0].sentimentPath.length;
const LAST_STEP = PERIODS - 1;

const xFor = (t: number) => LEFT + t / LAST_STEP * (RIGHT - LEFT);
const yFor = (value: number, min: number, max: number) =>
  H - 18 - (value - min) / (max - min) * (H - 30);

export function SuddenStop() {
  const id = useId();
  const [preset, setPreset] = useState(PRESETS[0]);
  const [defend, setDefend] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(LAST_STEP);
  const series = useMemo(() => simulate(preset.sentimentPath, defend, STARTING_RATE), [preset, defend]);
  const running = playing && step < LAST_STEP;
  const visible = series.slice(0, step + 1);
  const latest = series[step];
  const flowZero = yFor(0, -FLOW_LIMIT, FLOW_LIMIT);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setStep((current) => Math.min(current + 1, LAST_STEP)), 650);
    return () => window.clearInterval(timer);
  }, [running]);

  function lineFor(key: "fx" | "gdp" | "reserves", min: number, max: number, color: string, dashed = false) {
    const points = visible.map((period) => `${xFor(period.t)},${yFor(period[key], min, max)}`).join(" ");
    return <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeDasharray={dashed ? "4 2" : undefined} />;
  }

  return (
    <section className={styles.widget} aria-labelledby={`${id}-title`}>
      <div className={styles.head}>
        <h3 id={`${id}-title`} className={styles.headTitle}>Compare responses to a funding reversal</h3>
        <div className={styles.presets} aria-label="Funding scenario" role="group">
          {PRESETS.map((item) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={preset === item}
              className={`${styles.preset} ${preset === item ? styles.presetActive : ""}`}
              onClick={() => {
                setPreset(item);
                setStep(LAST_STEP);
                setPlaying(false);
              }}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.charts}>
          <p className={styles.scenarioNote}>{preset.label}</p>
          <fieldset className={styles.policy}>
            <legend>Currency response</legend>
            <label><input type="radio" name={`${id}-response`} checked={!defend} onChange={() => setDefend(false)} /> Let the currency move</label>
            <label><input type="radio" name={`${id}-response`} checked={defend} onChange={() => setDefend(true)} /> Sell reserves and raise rates</label>
          </fieldset>

          <div className={styles.toolbar}>
            <button
              type="button"
              className={styles.playBtn}
              data-model-action={!running || undefined}
              onClick={() => {
                if (!running && step === LAST_STEP) setStep(0);
                setPlaying(!running);
              }}
            >
              {running ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              className={styles.resetBtn}
              data-model-action={step !== LAST_STEP || undefined}
              onClick={() => {
                setStep(LAST_STEP);
                setPlaying(false);
              }}
            >
              Show all
            </button>
            <label htmlFor={`${id}-step`} className={styles.scrubberLabel}>Simulation period</label>
            <input
              id={`${id}-step`}
              type="range"
              min={0}
              max={LAST_STEP}
              step={1}
              value={step}
              aria-valuetext={`Period ${step + 1} of ${PERIODS}`}
              onChange={(event) => {
                setPlaying(false);
                setStep(event.currentTarget.valueAsNumber);
              }}
              className={styles.scrubber}
            />
            <span className={styles.scrubberLabel}>{step + 1}/{PERIODS}</span>
          </div>

          <div className={styles.chartBlock}>
            <div className={styles.chartLabel}>Net funding flow (model units)</div>
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Net funding flow by period">
              <line x1={LEFT} x2={RIGHT} y1={flowZero} y2={flowZero} stroke="var(--rule)" />
              {visible.map((period) => {
                const y = yFor(period.flow, -FLOW_LIMIT, FLOW_LIMIT);
                return (
                  <rect key={period.t} x={xFor(period.t) - 8} y={Math.min(flowZero, y)}
                    width="16" height={Math.abs(y - flowZero)} fill={period.flow >= 0 ? "var(--cw-green)" : "var(--cw-red)"} />
                );
              })}
              <text x="4" y="16" fontSize="10" fontFamily="var(--cw-mono)" fill="var(--ink-3)">+60</text>
              <text x="4" y={flowZero + 4} fontSize="10" fontFamily="var(--cw-mono)" fill="var(--ink-3)">0</text>
              <text x="4" y={H - 14} fontSize="10" fontFamily="var(--cw-mono)" fill="var(--ink-3)">−60</text>
            </svg>
          </div>

          <div className={styles.chartBlock}>
            <div className={styles.chartLabel}>Currency value (gold), output (green), reserves (dashed blue)</div>
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Currency value, output, and reserves by period on separate scales">
              {[0, 0.5, 1].map((level) => (
                <line key={level} x1={LEFT} x2={RIGHT} y1={yFor(level, 0, 1)} y2={yFor(level, 0, 1)}
                  stroke="var(--rule)" strokeDasharray="2 3" />
              ))}
              {lineFor("fx", 0.25, 2, "var(--gold-deep)")}
              {lineFor("gdp", 80, 115, "var(--cw-green)")}
              {lineFor("reserves", 0, 30, "var(--cw-blue)", true)}
            </svg>
            <p className={styles.scenarioNote}>The lines use separate scales. Read the table for levels.</p>
          </div>
          <ChartData
            caption={`Plotted values through period ${step + 1}`}
            columns={["Period", "Net flow (units)", "Currency index", "Output index", "Reserves (units)"]}
            rows={visible.map((period) => [
              period.t + 1, period.flow.toFixed(1), period.fx.toFixed(2), period.gdp.toFixed(1), period.reserves.toFixed(1),
            ])}
          />
        </div>

        <dl className={styles.readout} role="status">
          <div className={styles.metric}><dt className={styles.metricEyebrow}>Net funding flow</dt><dd className={styles.metricValue}>{latest.flow.toFixed(1)} units</dd></div>
          <div className={styles.metric}><dt className={styles.metricEyebrow}>Currency index</dt><dd className={`${styles.metricValue} ${styles.metricValueGold}`}>{latest.fx.toFixed(2)}</dd></div>
          <div className={styles.metric}><dt className={styles.metricEyebrow}>Output index</dt><dd className={`${styles.metricValue} ${styles.metricValueGreen}`}>{latest.gdp.toFixed(1)}</dd></div>
          <div className={styles.metric}><dt className={styles.metricEyebrow}>Reserves</dt><dd className={`${styles.metricValue} ${styles.metricValueBlue}`}>{latest.reserves.toFixed(1)} units</dd></div>
          <div className={styles.metric}><dt className={styles.metricEyebrow}>Policy rate</dt><dd className={styles.metricValue}>{latest.rate.toFixed(1)}%</dd></div>
        </dl>
      </div>

      <div className={styles.foot}>
        The funding path is fixed for each scenario. Reserve sales cushion the currency in this model,
        and large outflows under defense trigger automatic rate increases.
      </div>
    </section>
  );
}
