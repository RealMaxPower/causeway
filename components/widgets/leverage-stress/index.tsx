"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRegime } from "@/components/providers/RegimeProvider";
import { TutorWidgetQuestion } from "@/components/tutor/TutorWidgetQuestion";
import { playbookScenarioHref } from "@/lib/playbook-scenario";
import styles from "./leverage-stress.module.css";
import {
  ASSET_TEMPLATES,
  DEFAULT_INPUTS,
  INCOME_LIMIT,
  POSITION_LIMIT,
  clampMoney,
  compute,
  inputsForAsset,
  findAssetTemplate,
  formatMoney,
  verdictTone,
  type AssetKind,
  type Inputs,
} from "./model";

/** Neutral fed-funds reference for deriving a regime-implied rate stress (bp). */
const NEUTRAL_FED_FUNDS = 3.5;

/**
 * Leverage stress-tester (H7 hero).
 *
 * Pick an asset class (primary home, rental, margin loan, consumer debt),
 * size the loan, then dial up a stress scenario. The verdict tells you
 * whether the structure survives — green (well-structured), gold (tight),
 * red (broken). Operationalises H7's two-condition test.
 *
 * Lab-mode reader: when wrapped in a RegimeProvider (e.g. on `/lab`), the
 * regime's fed-funds delta vs neutral becomes the baseline rate stress; the
 * slider then adds to that baseline. Outside the provider, behaviour is
 * unchanged.
 */
export function LeverageStress() {
  const regime = useRegime();
  const regimeStressBp = regime
    ? Math.max(0, Math.round((regime.inputs.fedFunds - NEUTRAL_FED_FUNDS) * 100))
    : null;

  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [followRegime, setFollowRegime] = useState(false);

  const assetId = useId();
  const titleId = useId();
  const loanId = useId();
  const aprId = useId();
  const termId = useId();
  const incomeId = useId();
  const essentialsId = useId();
  const rateStressId = useId();
  const assetStressId = useId();
  const incomeStressId = useId();
  const followId = useId();
  const rateTypeId = useId();
  const maintenanceId = useId();

  // When a regime is present, fold the regime-implied stress into the
  // baseline so compute() sees the total. When "follow" is on, the slider is
  // disabled and the regime baseline becomes the only rate stress. When off
  // (default), the slider adds an additional stress on top of the regime
  // baseline.
  const isFollowing = regimeStressBp !== null && followRegime;
  const effectiveInputs = useMemo<Inputs>(() => {
    if (regimeStressBp === null) return inputs;
    const sliderContribution = isFollowing ? 0 : inputs.rateStressBp;
    return { ...inputs, rateStressBp: regimeStressBp + sliderContribution };
  }, [inputs, regimeStressBp, isFollowing]);
  const result = useMemo(() => compute(effectiveInputs), [effectiveInputs]);
  const template = findAssetTemplate(inputs.kind);

  function update<K extends keyof Inputs>(key: K, value: Inputs[K]) {
    setInputs((p) => ({ ...p, [key]: value }));
  }

  function setKind(kind: AssetKind) {
    setInputs((p) => ({
      ...inputsForAsset(kind),
      rateStressBp: p.rateStressBp,
      assetStressPct: p.assetStressPct,
      incomeStressPct: p.incomeStressPct,
    }));
  }

  const margin = inputs.kind === "margin-loan";
  const rental = inputs.kind === "rental-property";
  const household = !margin && !rental;
  const percent = (value: number) => Number.isFinite(value) ? `${value.toFixed(1)}%` : "—";
  const rows: [string, string, string, boolean?][] = [
    [margin ? "Monthly interest" : "Monthly principal and interest", formatMoney(result.basePayment), formatMoney(result.stressedPayment)],
    ["Loan / asset value", percent(result.ltv), percent(result.stressedLtv), result.stressedLtv > 100],
    rental
      ? ["Rental income / payment", coverage(result.baseDscr), coverage(result.stressedDscr), result.stressedDscr < 1]
      : [margin ? "Interest / take-home pay" : "Payment / take-home pay",
        percent(result.basePaymentToIncome), percent(result.stressedPaymentToIncome), result.stressedPaymentToIncome > 40],
  ];
  if (household) rows.push(["Cash after bills and payment", budgetMoney.format(result.baseCashAfterBills),
    budgetMoney.format(result.stressedCashAfterBills), result.stressedCashAfterBills < 0]);
  if (margin) rows.push([`Equity / assets (minimum ${inputs.maintenanceMarginPct}%)`,
    percent(result.baseEquityPct), percent(result.stressedEquityPct), result.marginCall]);
  rows.push(["Equity", formatMoney(inputs.assetValue - inputs.loanAmount),
    formatMoney(result.stressedEquity), result.stressedUnderwater]);

  const tone = verdictTone(result.verdict);
  const verdictClass =
    tone === "green"
      ? `${styles.verdict} ${styles.verdictGreen}`
      : tone === "gold"
        ? `${styles.verdict} ${styles.verdictGold}`
        : `${styles.verdict} ${styles.verdictRed}`;

  return (
    <section className={styles.widget} aria-labelledby={titleId}>
      <div className={styles.head}>
        <h3 id={titleId} className={styles.headTitle}>Stress-test a loan</h3>
        <TutorWidgetQuestion context={{
          kind: "leverage", inputs: {
            kind: effectiveInputs.kind,
            rateType: effectiveInputs.rateType,
            rateStressBp: effectiveInputs.rateStressBp,
            assetStressPct: effectiveInputs.assetStressPct,
            incomeStressPct: effectiveInputs.incomeStressPct,
          },
        }} />
      </div>

      <div className={styles.assetPicker}>
        {ASSET_TEMPLATES.map((t) => (
          <button
            key={t.kind}
            type="button"
            onClick={() => setKind(t.kind)}
            className={`${styles.assetCell} ${
              inputs.kind === t.kind ? styles.assetCellActive : ""
            }`}
            aria-pressed={inputs.kind === t.kind}
          >
            <span className={styles.assetLabel}>{t.label}</span>
          </button>
        ))}
      </div>

      {template && <div className={styles.blurb}>{template.blurb}</div>}

      <div className={styles.body}>
        <div className={styles.inputs}>
          <div className={styles.sectionLabel}>Position</div>

          <div className={styles.field}>
            <label htmlFor={assetId} className={styles.fieldLabel}>
              Asset value
            </label>
            <div className={styles.fieldRow}>
              <input
                id={assetId}
                type="number"
                min={0}
                max={POSITION_LIMIT}
                step={5000}
                value={inputs.assetValue}
                onChange={(e) =>
                  update("assetValue", clampMoney(e.target.valueAsNumber, POSITION_LIMIT))
                }
                className={styles.input}
              />
              <span className={styles.unit}>USD</span>
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor={loanId} className={styles.fieldLabel}>
              Loan balance
            </label>
            <div className={styles.fieldRow}>
              <input
                id={loanId}
                type="number"
                min={0}
                max={POSITION_LIMIT}
                step={5000}
                value={inputs.loanAmount}
                onChange={(e) =>
                  update("loanAmount", clampMoney(e.target.valueAsNumber, POSITION_LIMIT))
                }
                className={styles.input}
              />
              <span className={styles.unit}>USD</span>
            </div>
          </div>

          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={aprId} className={styles.fieldLabel}>
                Annual interest rate
              </label>
              <span className={styles.sliderValue}>
                {inputs.apr.toFixed(1)}%
              </span>
            </div>
            <input
              id={aprId}
              type="range"
              min={0}
              max={20}
              step={0.1}
              value={inputs.apr}
              onChange={(e) => update("apr", parseFloat(e.target.value))}
              className={styles.range}
            />
          </div>

          {!margin && <div className={styles.field}>
            <label htmlFor={rateTypeId} className={styles.fieldLabel}>Rate terms</label>
            <select id={rateTypeId} className={styles.input} value={inputs.rateType}
              onChange={(e) => update("rateType", e.target.value === "fixed" ? "fixed" : "floating")}>
              <option value="fixed">Fixed rate</option>
              <option value="floating">Floating · immediate reset</option>
            </select>
          </div>}

          {!margin && <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={termId} className={styles.fieldLabel}>
                Remaining term
              </label>
              <span className={styles.sliderValue}>
                {inputs.termMonths} mo
              </span>
            </div>
            <input
              id={termId}
              type="range"
              min={12}
              max={480}
              step={12}
              value={inputs.termMonths}
              onChange={(e) => update("termMonths", parseInt(e.target.value))}
              className={styles.range}
            />
          </div>}

          {margin && <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={maintenanceId} className={styles.fieldLabel}>Maintenance · equity / assets</label>
              <span className={styles.sliderValue}>{inputs.maintenanceMarginPct}%</span>
            </div>
            <input id={maintenanceId} type="range" min={25} max={50} step={1}
              value={inputs.maintenanceMarginPct} className={styles.range}
              onChange={(e) => update("maintenanceMarginPct", Number(e.target.value))} />
          </div>}

          <div className={styles.field}>
            <label htmlFor={incomeId} className={styles.fieldLabel}>
              {rental ? "Monthly rental NOI · after operating costs, before debt" : "Monthly take-home income"}
            </label>
            <div className={styles.fieldRow}>
              <input
                id={incomeId}
                type="number"
                min={0}
                max={INCOME_LIMIT}
                step={500}
                value={inputs.monthlyIncome}
                onChange={(e) =>
                  update("monthlyIncome", clampMoney(e.target.valueAsNumber, INCOME_LIMIT))
                }
                className={styles.input}
              />
              <span className={styles.unit}>USD</span>
            </div>
          </div>

          {household && <div className={styles.field}>
            <label htmlFor={essentialsId} className={styles.fieldLabel}>Other essential monthly bills</label>
            <div className={styles.fieldRow}>
              <input id={essentialsId} type="number" inputMode="decimal" min={0} max={INCOME_LIMIT} step={1}
                value={inputs.monthlyEssentials} className={styles.input}
                onChange={(event) => update("monthlyEssentials", clampMoney(event.currentTarget.valueAsNumber, INCOME_LIMIT))} />
              <span className={styles.unit}>USD</span>
            </div>
          </div>}

          <div className={styles.sectionLabel}>Stress scenario</div>

          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={rateStressId} className={styles.fieldLabel}>
                {isFollowing
                  ? `Rate stress · regime +${regimeStressBp}bp (locked)`
                  : regimeStressBp !== null
                    ? `Rate stress · regime +${regimeStressBp}bp + slider`
                    : "Rate stress"}
              </label>
              <span className={styles.sliderValue}>
                +{effectiveInputs.rateStressBp} bp
              </span>
            </div>
            <input
              id={rateStressId}
              type="range"
              min={0}
              max={500}
              step={25}
              value={inputs.rateStressBp}
              onChange={(e) => update("rateStressBp", parseInt(e.target.value))}
              disabled={isFollowing}
              className={styles.range}
            />
            {regimeStressBp !== null && (
              <label
                htmlFor={followId}
                className={styles.followToggle}
              >
                <input
                  id={followId}
                  type="checkbox"
                  checked={followRegime}
                  onChange={(e) => setFollowRegime(e.target.checked)}
                />
                <span>Follow regime (lock slider)</span>
              </label>
            )}
          </div>

          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={assetStressId} className={styles.fieldLabel}>
                Asset-value decline
              </label>
              <span className={styles.sliderValue}>
                −{inputs.assetStressPct}%
              </span>
            </div>
            <input
              id={assetStressId}
              type="range"
              min={0}
              max={50}
              step={1}
              value={inputs.assetStressPct}
              onChange={(e) =>
                update("assetStressPct", parseInt(e.target.value))
              }
              className={styles.range}
            />
          </div>

          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={incomeStressId} className={styles.fieldLabel}>
                Income decline
              </label>
              <span className={styles.sliderValue}>
                −{inputs.incomeStressPct}%
              </span>
            </div>
            <input
              id={incomeStressId}
              type="range"
              min={0}
              max={60}
              step={5}
              value={inputs.incomeStressPct}
              onChange={(e) =>
                update("incomeStressPct", parseInt(e.target.value))
              }
              className={styles.range}
            />
          </div>
        </div>

        <div className={styles.results}>
          <div role="status" aria-label="Stress test result">
            <div className={verdictClass}>
              {result.verdict === "broken" ? "Stress threshold crossed"
                : result.verdict === "tight" ? "Limited cushion" : "Within example thresholds"}
            </div>
            <p className={styles.explanation}>{result.explanation}</p>
          </div>
          <table className={styles.compareTable} aria-label="Loan stress comparison">
            <thead><tr>
              <th scope="col" className={styles.compareHead}>Metric</th>
              <th scope="col" className={styles.compareHead}>Base</th>
              <th scope="col" className={styles.compareHead}>Under stress</th>
            </tr></thead>
            <tbody>{rows.map(([label, base, stress, warning]) => (
              <tr key={label}>
                <th scope="row" className={`${styles.compareCell} ${styles.compareCellLabel}`}>{label}</th>
                <td className={styles.compareCell}>{base}</td>
                <td className={`${styles.compareCell} ${warning ? styles.compareCellRed : ""}`}>{stress}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>

      <div className={styles.foot}>
        <span className={styles.footLabel}>Model assumptions ▸</span>
        <span>{result.assumptions}</span>
      </div>
      {regime?.ready && (
        <div className={styles.foot}>
          <Link href={playbookScenarioHref(regime, {
            kind: inputs.kind, rateType: inputs.rateType, rateBp: effectiveInputs.rateStressBp,
            assetPct: inputs.assetStressPct, incomePct: inputs.incomeStressPct, verdict: result.verdict,
          })}>Review this stress case in your Playbook →</Link>
        </div>
      )}
    </section>
  );
}

const budgetMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function coverage(dscr: number): string {
  return dscr === Infinity ? "No payment" : `${dscr.toFixed(2)}×`;
}
