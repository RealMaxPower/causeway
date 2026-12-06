"use client";

import { useId, useMemo, useState } from "react";
import styles from "./purchase-calc.module.css";
import { DEFAULT_INPUTS, PRESETS, compute, formatMoney, type Inputs } from "./model";

export function PurchaseCalc() {
  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [reference, setReference] = useState<Inputs>(DEFAULT_INPUTS);
  const [presetId, setPresetId] = useState("balanced");
  const [waitingCost, setWaitingCost] = useState(0);

  const titleId = useId();
  const discountId = useId();
  const rateId = useId();
  const termId = useId();

  const saved = useMemo(() => compute(reference), [reference]);
  const edited = useMemo(() => compute(inputs), [inputs]);
  const comparisonCost = edited.allInCost + waitingCost;
  const difference = Math.round(comparisonCost) - Math.round(saved.allInCost);
  const financed = inputs.termMonths > 0;
  const rows = [
    ["List price", reference.listPrice, inputs.listPrice],
    ["Discounts and rebates", saved.totalDiscount, edited.totalDiscount],
    ["Price after discounts", saved.negotiatedPrice, edited.negotiatedPrice],
    ["Cash due at purchase", saved.cashDue, edited.cashDue],
    ["Amount financed", saved.amountFinanced, edited.amountFinanced],
    ["Monthly payment", saved.monthlyPayment, edited.monthlyPayment],
    ["Total interest", saved.totalInterest, edited.totalInterest],
    ["Extra cost of waiting", 0, waitingCost],
    ["Total modeled cost", saved.allInCost, comparisonCost],
  ] as const;

  function update<K extends keyof Inputs>(key: K, value: Inputs[K]) {
    setInputs((current) => ({ ...current, [key]: value }));
    setPresetId("");
  }

  function saveReference() {
    setReference(inputs);
    setWaitingCost(0);
  }

  return (
    <section className={styles.widget} aria-labelledby={titleId}>
      <div className={styles.head}>
        <h3 id={titleId} className={styles.headTitle}>Compare purchase offers</h3>
        <div className={styles.presets} aria-label="Example offers" role="group">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setInputs(preset.inputs);
                setPresetId(preset.id);
              }}
              aria-pressed={presetId === preset.id}
              className={`${styles.preset} ${presetId === preset.id ? styles.presetActive : ""}`}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {presetId && <p className={styles.blurb}>{PRESETS.find((preset) => preset.id === presetId)?.blurb}</p>}

      <div className={styles.body}>
        <div className={styles.inputs}>
          <MoneyInput label="List price" value={inputs.listPrice} max={1_000_000} step={100}
            onChange={(value) => update("listPrice", value)} />
          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={discountId} className={styles.fieldLabel}>Discount off list</label>
              <span className={styles.sliderValue}>{inputs.discountPct}%</span>
            </div>
            <input id={discountId} type="range" min={0} max={20} step={0.5}
              value={inputs.discountPct} aria-valuetext={inputs.discountPct + "%"}
              onChange={(event) => update("discountPct", event.currentTarget.valueAsNumber)} className={styles.range} />
          </div>
          <MoneyInput label="Cash rebate" value={inputs.incentive} max={20_000} step={100}
            onChange={(value) => update("incentive", value)} />
          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={termId} className={styles.fieldLabel}>Loan term</label>
              <span className={styles.sliderValue}>{financed ? inputs.termMonths + " mo" : "Cash"}</span>
            </div>
            <input id={termId} type="range" min={0} max={84} step={6}
              value={inputs.termMonths} aria-valuetext={financed ? inputs.termMonths + " months" : "Pay cash"}
              onChange={(event) => update("termMonths", event.currentTarget.valueAsNumber)} className={styles.range} />
          </div>
          {financed && (
            <>
              <div className={styles.field}>
                <div className={styles.sliderHead}>
                  <label htmlFor={rateId} className={styles.fieldLabel}>Annual loan rate</label>
                  <span className={styles.sliderValue}>{inputs.apr.toFixed(1)}%</span>
                </div>
                <input id={rateId} type="range" min={0} max={15} step={0.1}
                  value={inputs.apr} aria-valuetext={inputs.apr.toFixed(1) + "%"}
                  onChange={(event) => update("apr", event.currentTarget.valueAsNumber)} className={styles.range} />
              </div>
              <MoneyInput label="Down payment" value={inputs.downPayment} max={1_000_000} step={100}
                onChange={(value) => update("downPayment", value)} />
            </>
          )}
          <MoneyInput label="Extra cost of waiting" value={waitingCost} max={1_000_000} step={100}
            onChange={setWaitingCost} />
        </div>

        <div className={styles.results}>
          <table className={styles.comparison}>
            <caption>Offer costs in USD, rounded to the nearest dollar</caption>
            <thead>
              <tr><th scope="col">Cost</th><th scope="col">Reference</th><th scope="col">Editable offer</th></tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Financing terms</th>
                <td>{financingTerms(reference)}</td>
                <td>{financingTerms(inputs)}</td>
              </tr>
              {rows.map(([label, base, value]) => (
                <tr key={label}><th scope="row">{label}</th><td>{formatMoney(base)}</td><td>{formatMoney(value)}</td></tr>
              ))}
            </tbody>
          </table>
          <p role="status" className={styles.outcome}>
            {difference === 0 ? "The offers have the same total at this precision."
              : `The editable offer costs ${formatMoney(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than the reference.`}
          </p>
          <button type="button" data-model-action={inputs !== reference || waitingCost !== 0 ? "" : undefined}
            onClick={saveReference} className={styles.preset}>
            Save editable terms as reference
          </button>
        </div>
      </div>
      <p className={styles.foot}>
        Payments use a fixed annual loan rate, equal monthly installments and full repayment over the term.
        Totals exclude taxes, fees, running costs, resale value and the time value of money. Enter extra waiting
        costs only when the editable offer represents a later purchase.
      </p>
    </section>
  );
}

function financingTerms(offer: Inputs): string {
  return offer.termMonths > 0 ? `${offer.apr.toFixed(1)}% for ${offer.termMonths} mo` : "Cash";
}

function MoneyInput({ label, value, max, step, onChange }: {
  label: string;
  value: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.fieldLabel}>{label}</label>
      <div className={styles.fieldRow}>
        <input id={id} type="number" inputMode="decimal" min={0} max={max} step={step}
          value={value}
          onChange={(event) => onChange(Math.min(max, Math.max(0, event.currentTarget.valueAsNumber || 0)))}
          className={styles.input} />
        <span className={styles.unit}>USD</span>
      </div>
    </div>
  );
}
