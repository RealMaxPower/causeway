"use client";

import { useId, useMemo, useState } from "react";
import styles from "./price-discovery.module.css";
import {
  DEFAULT_INPUTS,
  PRESETS,
  discover,
  formatPrice,
  type Inputs,
} from "./model";

const W = 520;
const H = 280;
const PAD = 48;

/**
 * Price as information (B2 hero).
 *
 * Compare a price formed from bids and offers with the same model at zero noise.
 */
export function PriceDiscovery() {
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [presetId, setPresetId] = useState<string>("deep");

  const result = useMemo(() => discover(inputs), [inputs]);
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

  const { book, cleanPrice } = result;
  const { clearingPrice, quantity } = book;
  const n = book.demand.length;

  // Chart scaling.
  const prices = [...book.demand, ...book.supply];
  if (cleanPrice !== null) prices.push(cleanPrice);
  const yMin = Math.min(...prices) - 3;
  const yMax = Math.max(...prices) + 3;
  const xFor = (q: number) => PAD + (q / n) * (W - 2 * PAD);
  const yFor = (p: number) => H - PAD - ((p - yMin) / (yMax - yMin)) * (H - 2 * PAD);

  // Step-curve path: order i occupies x ∈ [i, i+1] at its price.
  const stairs = (arr: number[]) => {
    let d = `M ${xFor(0)} ${yFor(arr[0])}`;
    for (let i = 0; i < arr.length; i++) {
      d += ` L ${xFor(i + 1)} ${yFor(arr[i])}`;
      if (i + 1 < arr.length) d += ` L ${xFor(i + 1)} ${yFor(arr[i + 1])}`;
    }
    return d;
  };

  return (
    <div className={styles.widget}>
      <div className={styles.head}>
        <span className={styles.headTitle}>
          Price discovery from bids and offers
        </span>
        <div className={styles.presets}>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={presetId === p.id}
              onClick={() => applyPreset(p.id)}
              className={`${styles.preset} ${presetId === p.id ? styles.presetActive : ""}`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {activePreset && <div className={styles.blurb}>{activePreset.blurb}</div>}

      <div className={styles.body}>
        <div className={styles.chartCol}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Supply and demand order book with clearing price">
            {/* axes */}
            <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="var(--ink-2)" />
            <line x1={PAD} y1={H - PAD} x2={PAD} y2={PAD} stroke="var(--ink-2)" />

            {/* price gridlines */}
            {[0, 0.5, 1].map((t) => {
              const v = yMin + t * (yMax - yMin);
              return (
                <g key={t}>
                  <line
                    x1={PAD}
                    x2={W - PAD}
                    y1={yFor(v)}
                    y2={yFor(v)}
                    stroke="var(--rule)"
                    strokeDasharray={t === 0 || t === 1 ? "0" : "2 3"}
                  />
                  <text x={PAD - 6} y={yFor(v) + 3} textAnchor="end" fontSize="9.5" fontFamily="var(--cw-mono)" fill="var(--ink-3)">
                    {formatPrice(v)}
                  </text>
                </g>
              );
            })}

            {cleanPrice !== null && (
              <line
                x1={PAD}
                x2={W - PAD}
                y1={yFor(cleanPrice)}
                y2={yFor(cleanPrice)}
                stroke="var(--ink-3)"
                strokeDasharray="4 3"
              />
            )}

            {/* supply + demand staircases */}
            <path d={stairs(book.demand)} stroke="var(--cw-green)" strokeWidth="2.25" fill="none" />
            <path d={stairs(book.supply)} stroke="var(--cw-red)" strokeWidth="2.25" fill="none" />

            {/* clearing point */}
            {clearingPrice !== null && (
              <>
                <line
                  x1={xFor(quantity)}
                  x2={xFor(quantity)}
                  y1={H - PAD}
                  y2={yFor(clearingPrice)}
                  stroke="var(--gold-deep)"
                  strokeDasharray="3 3"
                />
                <circle cx={xFor(quantity)} cy={yFor(clearingPrice)} r="4.5" fill="var(--gold-deep)" />
              </>
            )}

            {/* axis labels + curve labels */}
            <text x={W / 2} y={H - 6} textAnchor="middle" fontSize="10.5" fontFamily="var(--cw-mono)" fill="var(--ink-2)">
              Quantity (units)
            </text>
            <text x="14" y={H / 2} textAnchor="middle" fontSize="10.5" fontFamily="var(--cw-mono)" fill="var(--ink-2)" transform={`rotate(-90 14 ${H / 2})`}>
              Price
            </text>
            <text x={PAD + 6} y={PAD + 2} fontSize="10" fontFamily="var(--cw-mono)" fill="var(--cw-green)">
              demand (bids)
            </text>
            <text x={W - PAD} y={H - PAD - 6} textAnchor="end" fontSize="10" fontFamily="var(--cw-mono)" fill="var(--cw-red)">
              supply (asks)
            </text>
          </svg>

          <div className={styles.readPanel} role="status">
            <div className={styles.readHead}>
              {clearingPrice === null ? "No trade" : (
                <>
                  <span className={styles.clearing}>Clearing price {formatPrice(clearingPrice)}</span>
                  <span className={styles.qty}>{quantity} of {n} possible trades fill</span>
                </>
              )}
            </div>
            {cleanPrice !== null && (
              <div className={styles.benchmark}>
                Zero-noise benchmark {formatPrice(cleanPrice)} (dashed line)
              </div>
            )}
          </div>
        </div>

        <div className={styles.controls}>
          <SliderField
            label="Change in each bid"
            value={inputs.demandShift}
            min={-20}
            max={20}
            step={1}
            fmt={(v) => (v > 0 ? `+$${v}` : v < 0 ? `−$${-v}` : "none")}
            boundLeft="lower"
            boundRight="higher"
            onChange={(v) => update("demandShift", v)}
          />
          <SliderField
            label="Order noise"
            value={inputs.infoNoise}
            min={0}
            max={30}
            step={1}
            fmt={(v) => `±$${v}`}
            boundLeft="none"
            boundRight="more"
            onChange={(v) => update("infoNoise", v)}
          />
          <SliderField
            label="Traders per side"
            value={inputs.traders}
            min={4}
            max={40}
            step={1}
            fmt={(v) => String(v)}
            boundLeft="fewer"
            boundRight="more"
            onChange={(v) => update("traders", v)}
          />
        </div>
      </div>

      <div className={styles.foot}>
        <span>
          Each trader requests or offers one unit. The model changes each
          order by up to the selected noise amount using the same draws each
          time, with a minimum order price of $0. The dashed line shows where
          the orders would clear at zero noise.
        </span>
      </div>
    </div>
  );
}

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  fmt: (v: number) => string;
  boundLeft: string;
  boundRight: string;
  onChange: (v: number) => void;
}

function SliderField({ label, value, min, max, step, fmt, boundLeft, boundRight, onChange }: SliderFieldProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <div className={styles.sliderHead}>
        <label htmlFor={id} className={styles.fieldLabel}>
          {label}
        </label>
        <span className={styles.sliderValue}>{fmt(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={styles.range}
      />
      <div className={styles.sliderBounds}>
        <span>{boundLeft}</span>
        <span>{boundRight}</span>
      </div>
    </div>
  );
}
