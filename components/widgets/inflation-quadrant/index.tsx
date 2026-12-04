"use client";

import { useMemo, useState, useId } from "react";
import styles from "./inflation-quadrant.module.css";
import {
  DEFAULT_DRIVERS,
  DRIVERS,
  PRESETS,
  classify,
  type Drivers,
  type Driver,
} from "./model";

const SIZE = 280;
const DOT_PADDING = 18;

/**
 * Compare the origin and persistence of illustrative inflation pressures.
 */
export function InflationQuadrant() {
  const [d, setD] = useState<Drivers>(DEFAULT_DRIVERS);
  const [presetName, setPresetName] = useState<string>(PRESETS[0].name);
  const r = useMemo(() => classify(d), [d]);
  const id = useId();
  const dotX = DOT_PADDING + (r.xPct / 100) * (SIZE - 2 * DOT_PADDING);
  const dotY = DOT_PADDING + (r.yPct / 100) * (SIZE - 2 * DOT_PADDING);

  function applyPreset(name: string) {
    const p = PRESETS.find((x) => x.name === name);
    if (!p) return;
    setD({
      demand: p.demand,
      supply: p.supply,
      expectations: p.expectations,
      fiscal: p.fiscal,
    });
    setPresetName(name);
  }

  function set(k: keyof Drivers, v: number) {
    setD((s) => ({ ...s, [k]: v }));
    setPresetName("");
  }

  return (
    <div className={styles.widget}>
      <div className={styles.head}>
        <div className={styles.headTitle}>
          Compare inflation pressures
        </div>
        <div className={styles.presets}>
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              aria-pressed={presetName === p.name}
              className={`${styles.preset} ${
                presetName === p.name ? styles.presetActive : ""
              }`}
              onClick={() => applyPreset(p.name)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.col}>
          <div className={styles.eyebrow}>Assumed pressures</div>
          <div className={styles.driverGroup}>
            {DRIVERS.map((drv) => (
              <DriverSlider
                key={drv.id}
                driver={drv}
                value={d[drv.id]}
                onChange={(v) => set(drv.id, v)}
                id={`${id}-${drv.id}`}
              />
            ))}
          </div>
        </div>

        <div className={`${styles.col} ${styles.quadrantCol}`}>
          <div className={styles.eyebrow} style={{ alignSelf: "stretch" }}>
            Origin and expectations
          </div>
          <svg
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className={styles.quadrantSvg}
            role="img"
            aria-label={`Inflation pressures: ${r.origin}, ${r.expectationsLabel.toLowerCase()}`}
          >
            <rect x="0" y="0" width={SIZE / 2} height={SIZE / 2} fill="oklch(0.55 0.13 80 / 0.08)" />
            <rect x={SIZE / 2} y="0" width={SIZE / 2} height={SIZE / 2} fill="oklch(0.55 0.13 25 / 0.08)" />
            <rect x="0" y={SIZE / 2} width={SIZE / 2} height={SIZE / 2} fill="oklch(0.50 0.13 285 / 0.08)" />
            <rect x={SIZE / 2} y={SIZE / 2} width={SIZE / 2} height={SIZE / 2} fill="oklch(0.50 0.13 145 / 0.08)" />

            <line x1="0" y1={SIZE / 2} x2={SIZE} y2={SIZE / 2} stroke="var(--rule-strong)" strokeWidth="1" />
            <line x1={SIZE / 2} y1="0" x2={SIZE / 2} y2={SIZE} stroke="var(--rule-strong)" strokeWidth="1" />

            <text x="70" y="14" fontSize="10" fontFamily="var(--cw-mono)" fill="var(--ink-2)" textAnchor="middle">SUPPLY-LED</text>
            <text x="210" y="14" fontSize="10" fontFamily="var(--cw-mono)" fill="var(--ink-2)" textAnchor="middle">DEMAND-LED</text>
            <text x={SIZE / 2} y="30" fontSize="9" fontFamily="var(--cw-mono)" fill="var(--ink-3)" textAnchor="middle">STABLE EXPECTATIONS</text>
            <text x={SIZE / 2} y={SIZE - 8} fontSize="9" fontFamily="var(--cw-mono)" fill="var(--ink-3)" textAnchor="middle">RISING EXPECTATIONS</text>

            <circle
              cx={dotX}
              cy={dotY}
              r="9"
              fill={r.color}
              stroke="var(--paper)"
              strokeWidth="2"
            />
            <circle
              cx={dotX}
              cy={dotY}
              r="18"
              fill="none"
              stroke={r.color}
              strokeWidth="1"
              opacity="0.4"
            />
          </svg>
        </div>

        <div className={`${styles.col} ${styles.readout}`} role="status">
          <div>
            <div className={styles.eyebrow}>Illustrative pressure score</div>
            <div className={styles.headline} style={{ color: r.color }}>
              {r.score}
            </div>
            <div className={styles.headlineSub}>
              Index from 0 to 100
            </div>
          </div>

          <div>
            <div className={styles.eyebrow}>What drives the score</div>
            <div className={styles.regime} style={{ color: r.color }}>
              {r.origin} · {r.expectationsLabel}
            </div>
          </div>

          <div>
            <p className={styles.cureBody}>{r.interpretation}</p>
          </div>

          <div>
            <div className={styles.eyebrow} style={{ marginBottom: 8 }}>
              Points by source
            </div>
            {DRIVERS.map((driver) => (
              <ContribBar key={driver.id} lbl={driver.label} v={r.points[driver.id]} color={driver.tone} />
            ))}
          </div>
        </div>
      </div>

      <div className={styles.foot}>
        The score averages four hypothetical inputs. Public support adds to
        spending pressure. The midpoint on the expectation scale is a teaching choice.
      </div>
    </div>
  );
}

interface DriverSliderProps {
  driver: Driver;
  value: number;
  onChange: (v: number) => void;
  id: string;
}

function DriverSlider({ driver, value, onChange, id }: DriverSliderProps) {
  return (
    <div className={styles.slider}>
      <div className={styles.sliderHead}>
        <label htmlFor={id} className={styles.sliderLabel}>
          {driver.label}
        </label>
        <span className={styles.sliderValue} style={{ color: driver.tone }}>
          {value}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className={styles.range}
        style={{ accentColor: driver.tone }}
      />
      <div className={styles.sliderBounds}>
        <span>{driver.lo}</span>
        <span>{driver.hi}</span>
      </div>
    </div>
  );
}

interface ContribBarProps {
  lbl: string;
  v: number;
  color: string;
}

function ContribBar({ lbl, v, color }: ContribBarProps) {
  return (
    <div className={styles.contribRow}>
      <div className={styles.contribLabel}>{lbl}</div>
      <div className={styles.contribBar}>
        <div
          className={styles.contribFill}
          style={{ width: `${v * 4}%`, background: color }}
        />
      </div>
      <div className={styles.contribValue}>{v}</div>
    </div>
  );
}
