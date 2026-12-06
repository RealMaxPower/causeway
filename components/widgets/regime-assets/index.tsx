"use client";

import { useId, useState } from "react";
import { useRegime } from "@/components/providers/RegimeProvider";
import styles from "./regime-assets.module.css";
import {
  ASSETS,
  INFLATION_THRESHOLD,
  REGIMES,
  UNEMPLOYMENT_THRESHOLD,
  portfolioReturn,
  regimeFromLevels,
  type Regime,
  type RegimeKey,
} from "./model";

const signed = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, signDisplay: "exceptZero" });

export function RegimeAssets() {
  const lab = useRegime();
  const [localKey, setLocalKey] = useState<RegimeKey>("disinflationary-boom");
  const [followRegime, setFollowRegime] = useState(false);
  const [stockShare, setStockShare] = useState(60);
  const titleId = useId();
  const followId = useId();
  const shareId = useId();

  const regimeKey = lab ? regimeFromLevels(lab.inputs) : localKey;
  const regime = REGIMES.find((item) => item.key === regimeKey);
  const isFollowing = Boolean(lab && followRegime);
  const returnPct = portfolioReturn(regimeKey, stockShare);
  if (!regime) return null;

  function pickRegime(next: Regime) {
    if (isFollowing) return;
    if (lab) lab.patch(next.labInputs);
    else setLocalKey(next.key);
  }

  return (
    <section className={styles.widget} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.head}>Compare stock and bond returns under four assumptions</h3>
      <div className={styles.regimePicker}>
        {REGIMES.map((item) => (
          <button key={item.key} type="button" onClick={() => pickRegime(item)}
            className={styles.regimeCell}
            aria-pressed={item.key === regimeKey} disabled={isFollowing && item.key !== regimeKey}>
            {item.label}
          </button>
        ))}
      </div>

      {lab && (
        <div className={styles.regimeBanner}>
          <span>
            Lab uses higher inflation at {INFLATION_THRESHOLD}% or above and higher unemployment at{" "}
            {UNEMPLOYMENT_THRESHOLD}% or above. Your levels are {lab.inputs.inflation}% and {lab.inputs.unemployment}%.
          </span>
          <label htmlFor={followId} className={styles.regimeBannerToggle}>
            <input id={followId} type="checkbox" checked={followRegime}
              onChange={(event) => setFollowRegime(event.target.checked)} />
            Follow Lab levels (lock scenario picker)
          </label>
        </div>
      )}

      <div className={styles.blurb}>{regime.blurb}</div>

      <dl className={styles.assetList} aria-label="Assumed real returns over one year">
        {ASSETS.map((asset) => {
          const value = asset.returns[regimeKey];
          const barClass = value < 0 ? styles.barFillRed : styles.barFillGreen;
          const valueClass = value < 0 ? styles.returnValueRed : styles.returnValueGreen;

          return (
            <div key={asset.label} className={styles.assetRow}>
              <dt className={styles.assetLabel}>{asset.label}</dt>
              <dd className={`${styles.returnValue} ${valueClass}`}>
                <div className={styles.barWrap} aria-hidden="true">
                  <div className={styles.barCenter} />
                  <div className={barClass} style={{ width: `${Math.abs(value) / 15 * 50}%` }} />
                </div>
                <span>{signed.format(value)}%</span>
              </dd>
            </div>
          );
        })}
      </dl>

      <div className={styles.mix}>
        <label htmlFor={shareId}>Stock share of the mix</label>
        <input id={shareId} type="range" min={0} max={100} step={5} value={stockShare}
          aria-valuetext={stockShare + "% stocks, " + (100 - stockShare) + "% long Treasury bonds"}
          onChange={(event) => setStockShare(Number(event.target.value))} />
        <p role="status">
          <strong>{signed.format(returnPct)}% real return</strong> with {stockShare}% stocks and{" "}
          {100 - stockShare}% long Treasury bonds.
        </p>
      </div>

      <p className={styles.foot}>
        The numbers are fictional one-year total returns after inflation. The mix uses starting weights and excludes fees and taxes.
      </p>
    </section>
  );
}
