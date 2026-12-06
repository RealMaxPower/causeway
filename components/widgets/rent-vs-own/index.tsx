"use client";

import { useId, useMemo, useState } from "react";
import { ChartData } from "@/components/widgets/chart-data";
import styles from "./rent-vs-own.module.css";
import { PRESETS, formatMoney, simulateH3, type ScenarioInputs, type YearPoint } from "./model";

interface Field {
  key: keyof ScenarioInputs;
  label: string;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
}

const CORE_FIELDS: readonly Field[] = [
  { key: "price", label: "Purchase price", min: 150, max: 1500, step: 25, format: (v) => formatMoney(v * 1000) },
  { key: "dp", label: "Down payment", min: 0, max: 50, step: 5 },
  { key: "mortRate", label: "Fixed rate at purchase", min: 0, max: 10, step: 0.25 },
  { key: "rent", label: "Monthly rent for a comparable home", min: 1000, max: 6000, step: 100, format: (v) => "$" + v },
  { key: "years", label: "Years held", min: 1, max: 30, step: 1, format: (v) => v + (v === 1 ? " year" : " years") },
];

const ASSUMPTION_FIELDS: readonly Field[] = [
  { key: "buyCostPct", label: "Buyer closing costs (% of purchase price)", min: 0, max: 10, step: 0.5 },
  { key: "carryCostPct", label: "Annual owner costs (% of purchase price)", min: 0, max: 8, step: 0.1 },
  { key: "saleCostPct", label: "Selling costs (% of sale price)", min: 0, max: 12, step: 0.5 },
  { key: "hpiGrow", label: "Annual home price growth", min: -5, max: 8, step: 0.25 },
  { key: "rentGrow", label: "Annual rent growth", min: -2, max: 8, step: 0.25 },
  { key: "mktRet", label: "Annual investment return", min: -5, max: 12, step: 0.25 },
];

const RATE_FIELD: Field = { key: "mktRate", label: "Comparison rate at the selected year", min: 0, max: 10, step: 0.25 };
const percent = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%";

function Slider({ field, value, onChange }: { field: Field; value: number; onChange: (v: number) => void }) {
  const id = useId();
  const formatted = (field.format ?? percent)(value);

  return (
    <div className={styles.field}>
      <div className={styles.fieldLabel}>
        <label htmlFor={id}>{field.label}</label>
        <span>{formatted}</span>
      </div>
      <input id={id} type="range" min={field.min} max={field.max} step={field.step}
        value={value} aria-valuetext={formatted} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

function WealthChart({ path }: { path: YearPoint[] }) {
  const width = 520;
  const height = 235;
  const pad = 46;
  const years = path.length;
  const values = path.flatMap((point) => [point.ownNet, point.rentNet]);
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const x = (year: number) => pad + (year - 1) / Math.max(1, years - 1) * (width - 2 * pad);
  const y = (wealth: number) => height - pad - (wealth - min) / (max - min) * (height - 2 * pad);
  const line = (key: "ownNet" | "rentNet") => path.map((point) => x(point.y) + "," + y(point[key])).join(" ");
  const final = path[years - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Ending wealth by year in dollars">
      {[min, (min + max) / 2, max].map((value) => (
        <g key={value}>
          <line x1={pad} x2={width - pad} y1={y(value)} y2={y(value)} stroke="var(--rule-strong)" />
          <text x={pad - 5} y={y(value) + 4} textAnchor="end" fill="var(--ink-2)" fontSize="12">{formatMoney(value)}</text>
        </g>
      ))}
      {[...new Set([1, Math.ceil(years / 2), years])].map((year) => (
        <text key={year} x={x(year)} y={height - pad + 17} textAnchor="middle" fill="var(--ink-2)" fontSize="12">
          {year}
        </text>
      ))}
      <text x={width / 2} y={height - 5} textAnchor="middle" fill="var(--ink-2)" fontSize="12">Years held</text>
      <polyline points={line("ownNet")} stroke="var(--cw-green)" strokeWidth="2.5" fill="none" />
      <polyline points={line("rentNet")} stroke="var(--cw-blue)" strokeWidth="2.5" strokeDasharray="5 3" fill="none" />
      <circle cx={x(final.y)} cy={y(final.ownNet)} r="3" fill="var(--cw-green)" />
      <circle cx={x(final.y)} cy={y(final.rentNet)} r="3" fill="var(--cw-blue)" />
    </svg>
  );
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function RentVsOwn() {
  const titleId = useId();
  const [preset, setPreset] = useState<string>(PRESETS[0].name);
  const [inputs, setInputs] = useState<ScenarioInputs>(PRESETS[0]);
  const sim = useMemo(() => simulateH3(inputs), [inputs]);
  const final = sim.path[sim.path.length - 1];

  function update(key: keyof ScenarioInputs, value: number) {
    setInputs((prev) => ({ ...prev, [key]: value }));
    setPreset("");
  }

  const field = (item: Field) => (
    <Slider key={item.key} field={item} value={inputs[item.key]} onChange={(value) => update(item.key, value)} />
  );
  const difference = Math.round(final.ownNet - final.rentNet);
  const comparison = difference === 0
    ? "Both paths end with the same modeled wealth to the nearest dollar."
    : (difference > 0 ? "Owning" : "Renting") + " ends with " + dollars.format(Math.abs(difference)) + " more in this scenario.";
  const advantage = sim.mortgagePaymentAdvantage;

  return (
    <section className={styles.widget} aria-labelledby={titleId}>
      <div className={styles.head}>
        <h3 id={titleId}>Compare renting and owning over the same period</h3>
        <div className={styles.presets}>
          {PRESETS.map((item) => (
            <button key={item.name} type="button" aria-pressed={preset === item.name}
              onClick={() => { setPreset(item.name); setInputs(item); }}>
              {item.name}
            </button>
          ))}
        </div>
        {preset && <p>{PRESETS.find((item) => item.name === preset)?.note}</p>}
      </div>

      <div className={styles.body}>
        <div className={styles.controls}>
          {CORE_FIELDS.map(field)}
          <details className={styles.assumptions}>
            <summary>Change costs and growth assumptions</summary>
            <p>Annual owner costs cover expenses such as property tax, maintenance, and insurance. The model holds those costs fixed in dollars and compounds rent, home value, and investments annually.</p>
            {ASSUMPTION_FIELDS.map(field)}
          </details>
        </div>

        <div className={styles.results}>
          <div role="status" aria-label="Modeled wealth">
            <h4>Ending wealth after {inputs.years} {inputs.years === 1 ? "year" : "years"}</h4>
            <dl className={styles.balances}>
              <div><dt className={styles.owner}>Own and sell</dt><dd>{dollars.format(final.ownNet)}</dd></div>
              <div><dt className={styles.renter}>Rent and invest</dt><dd>{dollars.format(final.rentNet)}</dd></div>
            </dl>
            <p>{comparison}</p>
          </div>
          <WealthChart path={sim.path} />
          <div className={styles.legend}><span className={styles.owner}>Solid · own and sell</span><span className={styles.renter}>Dashed · rent and invest</span></div>
          <ChartData caption="Ending wealth by year" columns={["Year", "Own and sell", "Rent and invest"]}
            rows={sim.path.map((point) => [point.y, dollars.format(point.ownNet), dollars.format(point.rentNet)])} />
          <p>
            Buyer pays {dollars.format(sim.dpK + sim.buyCost)} up front, including {dollars.format(sim.buyCost)} in closing costs.
            Annual owner costs are {dollars.format(sim.annualCarryCost)} before the mortgage.
            Selling costs at the selected year are {dollars.format(final.saleCost)}.
          </p>
          <p>
            The renter invests the same starting cash. Each year the household with lower housing costs invests the difference.
          </p>
        </div>
      </div>

      <div className={styles.loan}>
        <h4>Value of the remaining fixed payments</h4>
        {field(RATE_FIELD)}
        <div role="status" aria-label="Remaining mortgage comparison">
          {sim.remainingMonths === 0 ? (
            <p>The fixed mortgage is paid off. Payment advantage is {dollars.format(0)}.</p>
          ) : (
            <p>
              {dollars.format(final.loanBal)} balance · {sim.remainingMonths / 12} years remaining ·{" "}
              {dollars.format(sim.monthlyPmt)} per month in principal and interest.
              Discounting those payments at {percent(inputs.mktRate)} gives a payment advantage of{" "}
              <strong>{dollars.format(advantage)}</strong>.
            </p>
          )}
        </div>
        <p>The comparison rate applies only to the remaining payments. The model pays off the balance at sale and keeps the payment advantage outside sale proceeds.</p>
      </div>

      <p className={styles.foot}>
        This scenario assumes a 30-year fixed loan and comparable housing. It leaves out mortgage insurance, taxes on gains and investment returns, and refinancing.
      </p>
    </section>
  );
}
