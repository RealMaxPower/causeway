"use client";

import { useId, useState } from "react";
import { POSTED_PRICE, REQUESTS, RULES, SLOT_COUNT, allocate, type Rule } from "./model";
import styles from "./scarce-appointments.module.css";

export function ScarceAppointments() {
  const id = useId();
  const [rule, setRule] = useState<Rule>("price");
  const { served, price } = allocate(rule);

  return (
    <section className={styles.widget} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Allocate two repair appointments</h3>
      <p className={styles.setup}>
        Each buyer wants one appointment. The bids reflect willingness and ability
        to pay. Everyone will pay the ${POSTED_PRICE} posted price when it applies.
        The earlier arrival wins any tie, and appointments cannot be resold.
      </p>

      <fieldset className={styles.controls}>
        <legend>Choose an allocation rule</legend>
        <div className={styles.options}>
          {(Object.keys(RULES) as Rule[]).map((option) => (
            <label className={styles.option} key={option}>
              <input
                type="radio"
                name={`${id}-rule`}
                checked={rule === option}
                onChange={() => setRule(option)}
              />
              {RULES[option].label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className={styles.result} role="status">
        <p><strong>{served.map((buyer) => buyer.label).join(" and ")} get the appointments.</strong></p>
        <p>{SLOT_COUNT} appointments filled at ${price.toFixed(2)} each. {RULES[rule].explanation}</p>
      </div>

      <ul className={styles.requests} aria-label="Buyer requests and outcomes">
        {REQUESTS.map((buyer) => (
          <li className={styles.request} key={buyer.label}>
            <div className={styles.requestHeader}>
              <strong>{buyer.label}</strong>
              <span>{served.includes(buyer) ? "Appointment" : "Waiting"}</span>
            </div>
            <dl>
              <div><dt>Bid</dt><dd>${buyer.bid}</dd></div>
              <div><dt>Arrival order</dt><dd>{buyer.arrival}</dd></div>
              <div><dt>Time until deadline</dt><dd>{buyer.deadlineHours} hrs</dd></div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
