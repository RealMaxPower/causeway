"use client";

import { useId, useState } from "react";
import { DEFAULT_INPUTS, PRESETS, compute, formatPct, type Inputs } from "./model";
import styles from "./trade-balance.module.css";

const FIELDS = [
  { key: "exports", label: "Exports", min: 0, max: 50 },
  { key: "imports", label: "Imports", min: 0, max: 50 },
  { key: "netIncomeAndTransfers", label: "Net income and transfers", min: -10, max: 10 },
] as const;

export function TradeBalance() {
  const id = useId();
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [preset, setPreset] = useState(PRESETS[0].name);
  const { tradeBalance, currentAccount, financialAccount } = compute(inputs);
  const position = currentAccount < 0 ? "Net borrowing" : currentAccount > 0 ? "Net lending" : "Balanced net position";

  return (
    <section className={styles.widget} aria-labelledby={`${id}-title`}>
      <header className={styles.head}>
        <h3 id={`${id}-title`}>Build the external accounts</h3>
        <div className={styles.presets}>
          {PRESETS.map((item) => (
            <button
              key={item.name}
              type="button"
              className={styles.preset}
              aria-pressed={preset === item.name}
              onClick={() => {
                setInputs(item.inputs);
                setPreset(item.name);
              }}
            >
              {item.name}
            </button>
          ))}
        </div>
      </header>

      <div className={styles.body}>
        <div className={styles.inputs}>
          {FIELDS.map(({ key, label, min, max }) => (
            <div key={key} className={styles.field}>
              <div className={styles.sliderHead}>
                <label htmlFor={`${id}-${key}`}>{label}</label>
                <span>{formatPct(inputs[key])}</span>
              </div>
              <input
                id={`${id}-${key}`}
                type="range"
                min={min}
                max={max}
                step={1}
                value={inputs[key]}
                aria-valuetext={`${inputs[key]} percent of GDP`}
                onChange={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  setInputs((current) => ({ ...current, [key]: value }));
                  setPreset("");
                }}
              />
            </div>
          ))}
          <p>All amounts are shares of GDP. Income and transfers can add to or subtract from the trade balance.</p>
        </div>

        <div className={styles.result} role="status">
          <dl className={styles.balances}>
            <Balance label="Trade balance" value={tradeBalance} />
            <Balance label="Current account" value={currentAccount} />
            <Balance label="Financial account" value={financialAccount} />
          </dl>
          <p><strong>{position}</strong> · Saving minus investment is {formatPct(currentAccount)} of GDP.</p>
        </div>
      </div>
      <p className={styles.foot}>This example sets the separate capital account and reporting differences to zero.</p>
    </section>
  );
}

function Balance({ label, value }: { label: string; value: number }) {
  // The controls allow balances between −60 and +60 percent of GDP.
  const width = `${Math.abs(value) * 50 / 60}%`;

  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <strong>{formatPct(value)}</strong>
        <div className={styles.bar} aria-hidden="true">
          <span className={value < 0 ? styles.barNegative : styles.barPositive} style={{ width }} />
        </div>
      </dd>
    </div>
  );
}
