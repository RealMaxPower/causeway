"use client";

import { useId, useMemo, useState } from "react";
import styles from "./bubble-meter.module.css";
import { CREDIT_THRESHOLD, DEFAULT_INPUTS, INDICATORS, PRESETS, compute, type Inputs } from "./model";

function barTone(v: number): string {
  return v >= 70 ? "var(--cw-red)" : v >= 40 ? "var(--gold-deep)" : "var(--cw-green)";
}

export function BubbleMeter() {
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [presetId, setPresetId] = useState<string>("");

  const r = useMemo(() => compute(inputs), [inputs]);
  const activePreset = PRESETS.find((p) => p.id === presetId);

  function applyPreset(id: string) {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPresetId(id);
    setInputs(p.inputs);
  }
  function update<K extends keyof Inputs>(key: K, value: Inputs[K]) {
    setInputs((p) => ({ ...p, [key]: value }));
    setPresetId("");
  }

  const toneClass = r.tone === "red" ? styles.red : r.tone === "gold" ? styles.gold : styles.green;

  return (
    <section className={styles.widget} aria-label="Compare bubble risk signals">
      <div className={styles.head}>
        <h3 className={styles.headTitle}>Compare bubble risk signals</h3>
        <div className={styles.presets}>
          {PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => applyPreset(p.id)} aria-pressed={presetId === p.id}
              className={`${styles.preset} ${presetId === p.id ? styles.presetActive : ""}`}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {activePreset && <div className={styles.blurb}>{activePreset.blurb}</div>}

      <div className={styles.body}>
        <div className={styles.vizCol}>
          <div className={styles.gaugeRow} role="status">
            <div className={styles.score}>{r.score.toFixed(1)}</div>
            <div className={styles.gaugeMeta}>
              <span className={`${styles.bandChip} ${toneClass}`}>{r.band}</span>
              {r.creditPressure && <span className={styles.creditFlag}>Credit pressure</span>}
              <div className={styles.scoreLabel}>Teaching index · 0–100</div>
            </div>
          </div>
          <div className={styles.gaugeTrack}>
            <div className={styles.gaugeFill} style={{ width: `${r.score}%`, background: barTone(r.score) }} />
          </div>

          <div className={styles.bars}>
            {r.indicators.map((ind) => (
              <div key={ind.key} className={styles.barRow}>
                <span className={styles.barLabel}>{ind.label}</span>
                <div className={styles.barTrack}>
                  <div className={styles.barFill} style={{ width: `${ind.value}%`, background: barTone(ind.value) }} />
                </div>
                <span className={styles.barVal}>{Math.round(ind.value)}</span>
              </div>
            ))}
          </div>

          <div className={styles.readVerdict}>{r.reading}</div>
        </div>

        <div className={styles.controls}>
          {INDICATORS.map(({ key, label }) => (
            <SliderField key={key} label={label} value={inputs[key]} onChange={(value) => update(key, value)} />
          ))}
        </div>
      </div>

      <details className={styles.foot}>
        <summary>How the index is calculated</summary>
        <p>Rate each signal from low (0) to high (100) for the hypothetical market. The inputs are judgment scores.</p>
        <p>Weights are {INDICATORS.map(({ label, weight }) => label.toLowerCase() + " " + weight + "%").join(", ")}.</p>
        <p>The four bands begin at 0, 30, 55, and 75. The separate credit pressure flag uses an average of leverage and credit growth above {CREDIT_THRESHOLD}. Both scales are teaching conventions.</p>
      </details>
    </section>
  );
}

function SliderField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <div className={styles.sliderHead}>
        <label htmlFor={id} className={styles.fieldLabel}>{label}</label>
        <span className={styles.sliderValue}>{Math.round(value)}</span>
      </div>
      <input id={id} type="range" min={0} max={100} step={1} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))} className={styles.range} />
    </div>
  );
}
