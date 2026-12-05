"use client";

import { useId, useState } from "react";
import { STAGE_NAMES } from "../crisis-scrubber/data";
import { calculateRenewal, STAGES } from "./model";
import styles from "./crisis-funding.module.css";

export function CrisisFunding() {
  const id = useId();
  const [stage, setStage] = useState(1);
  const [sharedCollateral, setSharedCollateral] = useState(true);
  const renewal = calculateRenewal(sharedCollateral);

  return (
    <section className={styles.widget} aria-labelledby={id + "-heading"}>
      <h3 id={id + "-heading"}>Follow a funding shock between two dealers</h3>
      <fieldset className={styles.controls}>
        <legend>What does the second dealer pledge?</legend>
        <div className={styles.choices}>
          <label>
            <input type="radio" name={id + "-collateral"} checked={sharedCollateral} onChange={() => setSharedCollateral(true)} />
            The same kind of bond
          </label>
          <label>
            <input type="radio" name={id + "-collateral"} checked={!sharedCollateral} onChange={() => setSharedCollateral(false)} />
            A different bond
          </label>
        </div>
      </fieldset>
      <div className={styles.stageField}>
        <label htmlFor={id + "-stage"}>Crisis stage</label>
        <input id={id + "-stage"} type="range" min={1} max={STAGE_NAMES.length} step={1}
          aria-valuetext={`Stage ${stage} of ${STAGE_NAMES.length} · ${STAGE_NAMES[stage - 1]}`}
          value={stage} onChange={(event) => setStage(Number(event.target.value))} />
      </div>
      <div className={styles.result} role="status">
        <h4>{STAGE_NAMES[stage - 1]}</h4>
        <p>{STAGES[stage - 1]}</p>
        {stage === 5 && (
          <>
            <p>{sharedCollateral
              ? "The sale lowers the value of the second dealer's collateral too. The loss of funding has spread."
              : "The second dealer's collateral keeps its value in this example. Its loan renews in full."}</p>
            <dl className={styles.readout}>
              <div><dt>Collateral value</dt><dd>{renewal.collateral} units</dd></div>
              <div><dt>New loan limit</dt><dd>{renewal.renewed} units</dd></div>
              <div><dt>Cash needed to repay the rest</dt><dd>{renewal.shortfall} units</dd></div>
            </dl>
          </>
        )}
      </div>
    </section>
  );
}
