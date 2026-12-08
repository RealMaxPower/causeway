"use client";

import { useId, useMemo, useState } from "react";
import { useRegime } from "@/components/providers/RegimeProvider";
import { TutorWidgetQuestion } from "@/components/tutor/TutorWidgetQuestion";
import styles from "./regime-composer.module.css";
import {
  DEFAULT_INPUTS,
  INPUT_BOUNDS,
  PRESETS,
  compose,
  type Inputs,
} from "./model";

const percentagePoints = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

/**
 * Regime composer (H1 hero + lab-mode writer).
 *
 * Dial four hypothetical values and compare their levels with the same
 * teaching references used on /regime. The lesson can compare two illustrations.
 *
 * When wrapped in a RegimeProvider (e.g. on `/lab`), this widget writes to
 * the shared regime context so reader widgets respond in real time. Outside
 * the provider (e.g. embedded in H1's MDX), it falls back to local state.
 */
export function RegimeComposer() {
  const regime = useRegime();

  const [localInputs, setLocalInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [localPresetId, setLocalPresetId] = useState<string>("current");
  const [earlierId, setEarlierId] = useState("");

  const inputs = regime?.inputs ?? localInputs;
  const presetId = regime?.presetId ?? localPresetId;
  const disabled = regime?.ready === false;

  const titleId = useId();
  const earlierFieldId = useId();
  const inflId = useId();
  const fedId = useId();
  const unempId = useId();
  const sloosId = useId();

  const earlier = regime ? undefined : PRESETS.find((p) => p.id === earlierId)?.inputs;
  const result = useMemo(() => compose(inputs, earlier), [inputs, earlier]);
  const activePreset = PRESETS.find((p) => p.id === presetId);

  function applyPreset(id: string) {
    if (regime) {
      regime.applyPreset(id);
      return;
    }
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setLocalPresetId(id);
    setLocalInputs(p.inputs);
  }

  function update<K extends keyof Inputs>(key: K, value: Inputs[K]) {
    if (regime) {
      regime.patch({ [key]: value } as Partial<Inputs>);
      return;
    }
    setLocalInputs((p) => ({ ...p, [key]: value }));
    setLocalPresetId(""); // dirty
  }

  return (
    <section className={styles.widget} aria-labelledby={titleId}>
      <div className={styles.head}>
        <h3 id={titleId} className={styles.headTitle}>Regime composer</h3>
        <TutorWidgetQuestion context={{ kind: "regime", inputs, earlier }} />
        <div className={styles.presets}>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={disabled}
              aria-pressed={presetId === p.id}
              onClick={() => applyPreset(p.id)}
              className={`${styles.preset} ${
                presetId === p.id ? styles.presetActive : ""
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {activePreset && (
        <div className={styles.blurb}>{activePreset.blurb}</div>
      )}

      <div className={styles.body}>
        <div className={styles.dials}>
          {!regime && (
            <div className={styles.field}>
              <label htmlFor={earlierFieldId} className={styles.fieldLabel}>Earlier hypothetical levels</label>
              <select id={earlierFieldId} className={styles.earlierSelect} value={earlierId}
                onChange={(event) => setEarlierId(event.target.value)}>
                <option value="">No earlier levels</option>
                {PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
              </select>
            </div>
          )}
          <SliderField
            id={inflId}
            label="Inflation · CPI YoY"
            value={inputs.inflation}
            disabled={disabled}
            min={INPUT_BOUNDS.inflation[0]}
            max={INPUT_BOUNDS.inflation[1]}
            step={0.1}
            unit="%"
            reference="2% CPI reference"
            onChange={(v) => update("inflation", v)}
          />
          <SliderField
            id={fedId}
            label="Money · Fed funds"
            value={inputs.fedFunds}
            disabled={disabled}
            min={INPUT_BOUNDS.fedFunds[0]}
            max={INPUT_BOUNDS.fedFunds[1]}
            step={0.1}
            unit="%"
            reference="3% teaching reference"
            onChange={(v) => update("fedFunds", v)}
          />
          <SliderField
            id={unempId}
            label="Labor · U-3 unemployment"
            value={inputs.unemployment}
            disabled={disabled}
            min={INPUT_BOUNDS.unemployment[0]}
            max={INPUT_BOUNDS.unemployment[1]}
            step={0.1}
            unit="%"
            reference="4.5–5.5% teaching band"
            onChange={(v) => update("unemployment", v)}
          />
          <SliderField
            id={sloosId}
            label="Credit · SLOOS net % tightening"
            value={inputs.sloos}
            disabled={disabled}
            min={INPUT_BOUNDS.sloos[0]}
            max={INPUT_BOUNDS.sloos[1]}
            step={1}
            unit="%"
            reference="0% net balance"
            onChange={(v) => update("sloos", v)}
          />
        </div>

        <div className={styles.composite} aria-live="polite">
          <div className={styles.headline}>{result.headline}</div>
          <div className={styles.detail}>{result.detail}</div>

          <div className={styles.axisGrid}>
            {result.axes.map((a) => {
              const tone = a.tone;
              const sigClass =
                tone === "red"
                  ? `${styles.axisSignal} ${styles.axisSignalRed}`
                  : tone === "gold"
                    ? `${styles.axisSignal} ${styles.axisSignalGold}`
                    : tone === "blue"
                      ? `${styles.axisSignal} ${styles.axisSignalBlue}`
                      : `${styles.axisSignal} ${styles.axisSignalGreen}`;
              return (
                <div key={a.key} className={styles.axisRow}>
                  <span className={styles.axisLabel}>
                    {a.label}: {a.value}
                    {a.unit}
                  </span>
                  <span className={sigClass}>{a.level.band}</span>
                  <span className={styles.axisVerdict}>{a.verdict}</span>
                  {a.comparison && (
                    <span className={styles.axisComparison}>
                      Earlier {a.comparison.earlier}% · Change {percentagePoints.format(a.comparison.points)} percentage points
                    </span>
                  )}
                  <span className={styles.axisReference}>{a.level.reference}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className={styles.foot}>
        <span>Presets are hypothetical. For dated provider observations, use the regime dashboard.</span>
      </div>
    </section>
  );
}

interface SliderFieldProps {
  id: string;
  label: string;
  value: number;
  disabled: boolean;
  min: number;
  max: number;
  step: number;
  unit: string;
  reference: string;
  onChange: (v: number) => void;
}

function SliderField({
  id,
  label,
  value,
  disabled,
  min,
  max,
  step,
  unit,
  reference,
  onChange,
}: SliderFieldProps) {
  return (
    <div className={styles.field}>
      <div className={styles.sliderHead}>
        <label htmlFor={id} className={styles.fieldLabel}>
          {label}
        </label>
        <span className={styles.sliderValue}>
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={styles.range}
      />
      <div className={styles.sliderBounds}>
        <span>{min}{unit}</span>
        <span>{reference}</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  );
}
