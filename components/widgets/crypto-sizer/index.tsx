"use client";

import { useId, useMemo, useState } from "react";
import { TutorWidgetQuestion } from "@/components/tutor/TutorWidgetQuestion";
import { useRegime } from "@/components/providers/RegimeProvider";
import styles from "./crypto-sizer.module.css";
import {
  DEFAULT_INPUTS,
  clampPortfolio,
  compute,
  formatMoney,
  PORTFOLIO_LIMIT,
  REST_RETURN_PCT,
  RISK_SHARE_LIMIT_PCT,
  verdictTone,
  type Inputs,
} from "./model";

/** The Lab uses 2% as its illustrative inflation reference. */
const INFLATION_TARGET = 2.0;
/** Illustrative federal funds rate reference used in the Lab. */
const NEUTRAL_FED_FUNDS = 3.5;
/** Reserve-asset return boost per 1pp inflation above target (debasement-hedge thesis). */
const RESERVE_BOOST_PER_PP = 2;
/** Tail-risk return drag per 1pp fed-funds above neutral (cost-of-capital). */
const TAIL_DRAG_PER_PP = 3;

export function CryptoSizer() {
  const regime = useRegime();
  const reserveBoost = regime
    ? Math.round((regime.inputs.inflation - INFLATION_TARGET) * RESERVE_BOOST_PER_PP)
    : 0;
  const tailDrag = regime
    ? Math.round((regime.inputs.fedFunds - NEUTRAL_FED_FUNDS) * -TAIL_DRAG_PER_PP)
    : 0;

  const [inputs, setInputs] = useState<Inputs>(DEFAULT_INPUTS);
  const [followRegime, setFollowRegime] = useState(false);

  const titleId = useId();
  const portfolioId = useId();
  const allocId = useId();
  const tailReturnId = useId();
  const tailVolId = useId();
  const reserveReturnId = useId();
  const reserveVolId = useId();
  const drawdownId = useId();
  const otherLossId = useId();
  const followId = useId();

  // When "follow" is on, the two return sliders lock to the regime-implied
  // baseline (DEFAULT_INPUTS + adjustment), with no user contribution.
  const isFollowing = regime !== null && followRegime;
  const tailSliderValue = isFollowing
    ? DEFAULT_INPUTS.tailReturnPct
    : inputs.tailReturnPct;
  const reserveSliderValue = isFollowing
    ? DEFAULT_INPUTS.reserveReturnPct
    : inputs.reserveReturnPct;

  const effectiveInputs = useMemo<Inputs>(() => {
    if (!regime) return inputs;
    return {
      ...inputs,
      tailReturnPct: tailSliderValue + tailDrag,
      reserveReturnPct: reserveSliderValue + reserveBoost,
    };
  }, [inputs, regime, tailDrag, reserveBoost, tailSliderValue, reserveSliderValue]);
  const result = useMemo(() => compute(effectiveInputs), [effectiveInputs]);

  function update<K extends keyof Inputs>(key: K, value: Inputs[K]) {
    setInputs((p) => ({ ...p, [key]: value }));
  }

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
        <h3 id={titleId} className={styles.headTitle}>Test bitcoin exposure in a portfolio</h3>
        <TutorWidgetQuestion context={{
          kind: "crypto", inputs: {
            allocationPct: effectiveInputs.allocationPct,
            tailReturnPct: effectiveInputs.tailReturnPct,
            tailVolPct: effectiveInputs.tailVolPct,
            reserveReturnPct: effectiveInputs.reserveReturnPct,
            reserveVolPct: effectiveInputs.reserveVolPct,
            drawdownPct: effectiveInputs.drawdownPct,
            restDrawdownPct: effectiveInputs.restDrawdownPct,
            restVolPct: effectiveInputs.restVolPct,
          },
        }} />
      </div>

      {regime && (
        <div className={styles.regimeBanner}>
          <span className={styles.regimeBannerLabel}>Illustrative regime adjustment</span>
          <span>
            Inflation {regime.inputs.inflation.toFixed(1)}% vs target {INFLATION_TARGET}% →
            reserve return {fmtDelta(reserveBoost)} ·
            Fed funds {regime.inputs.fedFunds.toFixed(1)}% vs neutral {NEUTRAL_FED_FUNDS}% →
            tail return {fmtDelta(tailDrag)}
          </span>
          <label htmlFor={followId} className={styles.regimeBannerToggle}>
            <input
              id={followId}
              type="checkbox"
              checked={followRegime}
              onChange={(e) => setFollowRegime(e.target.checked)}
            />
            <span>Follow regime (lock return sliders)</span>
          </label>
        </div>
      )}

      <div className={styles.body}>
        <div className={styles.inputs}>
          <div className={styles.sectionLabel}>Position</div>

          <div className={styles.field}>
            <label htmlFor={portfolioId} className={styles.fieldLabel}>
              Total portfolio
            </label>
            <div className={styles.fieldRow}>
              <input
                id={portfolioId}
                type="number"
                min={0}
                max={PORTFOLIO_LIMIT}
                step={5000}
                value={inputs.portfolio}
                onChange={(e) =>
                  update(
                    "portfolio",
                    clampPortfolio(e.target.valueAsNumber),
                  )
                }
                className={styles.input}
              />
              <span className={styles.unit}>USD</span>
            </div>
          </div>

          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={allocId} className={styles.fieldLabel}>
                Bitcoin allocation
              </label>
              <span className={styles.sliderValue}>
                {inputs.allocationPct.toFixed(1)}%
              </span>
            </div>
            <input
              id={allocId}
              type="range"
              min={0}
              max={25}
              step={0.5}
              value={inputs.allocationPct}
              onChange={(e) =>
                update("allocationPct", parseFloat(e.target.value))
              }
              className={styles.range}
            />
          </div>

          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={drawdownId} className={styles.fieldLabel}>
                Bitcoin loss in the stress scenario
              </label>
              <span className={styles.sliderValue}>
                {inputs.drawdownPct}%
              </span>
            </div>
            <input
              id={drawdownId}
              type="range"
              min={0}
              max={100}
              step={5}
              value={inputs.drawdownPct}
              onChange={(e) =>
                update("drawdownPct", parseInt(e.target.value))
              }
              className={styles.range}
            />
          </div>

          <div className={styles.field}>
            <div className={styles.sliderHead}>
              <label htmlFor={otherLossId} className={styles.fieldLabel}>Other holdings loss in the stress scenario</label>
              <span className={styles.sliderValue}>{inputs.restDrawdownPct}%</span>
            </div>
            <input id={otherLossId} type="range" min={0} max={100} step={5}
              value={inputs.restDrawdownPct} aria-valuetext={inputs.restDrawdownPct + "%"}
              onChange={(event) => update("restDrawdownPct", event.currentTarget.valueAsNumber)} className={styles.range} />
          </div>

          <div className={styles.readingPair}>
            <div className={styles.readingBlock}>
              <div
                className={`${styles.sectionLabel} ${styles.sectionLabelTail}`}
              >
                Tail-risk reading
              </div>

              <div className={styles.field}>
                <div className={styles.sliderHead}>
                  <label htmlFor={tailReturnId} className={styles.fieldLabel}>
                    {isFollowing
                      ? `Assumed return · regime ${fmtDelta(tailDrag)} (locked)`
                      : tailDrag !== 0
                        ? `Assumed return · slider + regime ${fmtDelta(tailDrag)}`
                        : "Assumed return"}
                  </label>
                  <span className={styles.sliderValue}>
                    {effectiveInputs.tailReturnPct > 0 ? "+" : ""}
                    {effectiveInputs.tailReturnPct}%
                  </span>
                </div>
                <input
                  id={tailReturnId}
                  type="range"
                  min={-50}
                  max={20}
                  step={1}
                  value={tailSliderValue}
                  onChange={(e) =>
                    update("tailReturnPct", parseInt(e.target.value))
                  }
                  disabled={isFollowing}
                  className={styles.range}
                />
              </div>

              <div className={styles.field}>
                <div className={styles.sliderHead}>
                  <label htmlFor={tailVolId} className={styles.fieldLabel}>
                    Annualised vol
                  </label>
                  <span className={styles.sliderValue}>
                    {inputs.tailVolPct}%
                  </span>
                </div>
                <input
                  id={tailVolId}
                  type="range"
                  min={20}
                  max={150}
                  step={5}
                  value={inputs.tailVolPct}
                  onChange={(e) =>
                    update("tailVolPct", parseInt(e.target.value))
                  }
                  className={styles.range}
                />
              </div>
            </div>

            <div className={styles.readingBlock}>
              <div
                className={`${styles.sectionLabel} ${styles.sectionLabelReserve}`}
              >
                Reserve-asset reading
              </div>

              <div className={styles.field}>
                <div className={styles.sliderHead}>
                  <label
                    htmlFor={reserveReturnId}
                    className={styles.fieldLabel}
                  >
                    {isFollowing
                      ? `Assumed return · regime ${fmtDelta(reserveBoost)} (locked)`
                      : reserveBoost !== 0
                        ? `Assumed return · slider + regime ${fmtDelta(reserveBoost)}`
                        : "Assumed return"}
                  </label>
                  <span className={styles.sliderValue}>
                    {effectiveInputs.reserveReturnPct > 0 ? "+" : ""}
                    {effectiveInputs.reserveReturnPct}%
                  </span>
                </div>
                <input
                  id={reserveReturnId}
                  type="range"
                  min={0}
                  max={60}
                  step={1}
                  value={reserveSliderValue}
                  onChange={(e) =>
                    update("reserveReturnPct", parseInt(e.target.value))
                  }
                  disabled={isFollowing}
                  className={styles.range}
                />
              </div>

              <div className={styles.field}>
                <div className={styles.sliderHead}>
                  <label htmlFor={reserveVolId} className={styles.fieldLabel}>
                    Annualised vol
                  </label>
                  <span className={styles.sliderValue}>
                    {inputs.reserveVolPct}%
                  </span>
                </div>
                <input
                  id={reserveVolId}
                  type="range"
                  min={20}
                  max={120}
                  step={5}
                  value={inputs.reserveVolPct}
                  onChange={(e) =>
                    update("reserveVolPct", parseInt(e.target.value))
                  }
                  className={styles.range}
                />
              </div>
            </div>
          </div>
        </div>

        <div className={styles.results}>
          <div role="status" aria-label="Portfolio stress result">
            <div className={verdictClass}>
              {result.verdict === "no-portfolio" ? "Zero portfolio value"
                : result.verdict === "large-stress-loss" ? "Stress loss above example threshold"
                : result.verdict === "risk-concentrated" ? "Variance above example threshold"
                : "Within example thresholds"}
            </div>
            <p className={styles.explanation}>{result.explanation}</p>
            <dl className={styles.stress}>
              <div><dt>Loss from bitcoin</dt><dd>{formatMoney(result.stress.cryptoLoss)}</dd></div>
              <div><dt>Loss from other holdings</dt><dd>{formatMoney(result.stress.otherLoss)}</dd></div>
              <div><dt>Total portfolio loss</dt><dd>
                {formatMoney(result.stress.portfolioLoss)} ({result.stress.portfolioLossPct.toFixed(1)}%)
              </dd></div>
            </dl>
          </div>

          <table className={styles.compareTable}>
            <caption>One-year return and volatility assumptions</caption>
            <thead><tr>
              <th scope="col" className={styles.compareHead}>Metric</th>
              <th scope="col" className={`${styles.compareHead} ${styles.compareHeadTail}`}>Tail-risk</th>
              <th scope="col" className={`${styles.compareHead} ${styles.compareHeadReserve}`}>Reserve</th>
            </tr></thead>
            <tbody>
              <tr>
                <th scope="row" className={`${styles.compareCell} ${styles.compareCellLabel}`}>Bitcoin contribution</th>
                {[result.tail, result.reserve].map((reading, index) => (
                  <td key={index} className={styles.compareCell}>{formatMoney(reading.expectedDollar)}</td>
                ))}
              </tr>
              <tr>
                <th scope="row" className={`${styles.compareCell} ${styles.compareCellLabel}`}>Portfolio return</th>
                <td className={styles.compareCell}>{result.tail.portfolioReturnPct.toFixed(1)}%</td>
                <td className={styles.compareCell}>{result.reserve.portfolioReturnPct.toFixed(1)}%</td>
              </tr>
              <tr>
                <th scope="row" className={`${styles.compareCell} ${styles.compareCellLabel}`}>Crypto share of variance</th>
                {[result.tail, result.reserve].map((reading, index) => (
                  <td key={index} className={`${styles.compareCell} ${reading.riskSharePct > RISK_SHARE_LIMIT_PCT ? styles.compareCellRed : ""}`}>
                    {reading.portfolioVolPct > 0 ? reading.riskSharePct.toFixed(1) + "%" : "—"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className={styles.foot}>
        <span className={styles.footLabel}>Assumptions ▸</span>
        <span>
          The variance comparison assumes zero correlation with other holdings.
          A share of variance measures contribution to volatility under that assumption.
          Other holdings assume {REST_RETURN_PCT}% annual return and {inputs.restVolPct}% volatility.
          The separate stress applies both specified losses at once to their starting weights,
          with no trading or fees. Returns and Lab adjustments are hypothetical inputs.
        </span>
      </div>
    </section>
  );
}

function fmtDelta(n: number): string {
  if (n > 0) return `+${n}pp`;
  if (n < 0) return `${n}pp`;
  return "0pp";
}
