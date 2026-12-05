"use client";

import { useId, useState } from "react";
import styles from "./lorenz.module.css";
import { DISTRIBUTIONS, giniFromDeciles, lorenzPoints } from "./model";
import { ChartData } from "../chart-data";

const SIZE = 320;
const PAD = 40;
const TICKS = [0, 0.25, 0.5, 0.75, 1];
const xFor = (value: number) => PAD + value * (SIZE - 2 * PAD);
const yFor = (value: number) => SIZE - PAD - value * (SIZE - 2 * PAD);
const equalityPath = "M " + xFor(0) + " " + yFor(0) + " L " + xFor(1) + " " + yFor(1);

const samples = DISTRIBUTIONS.map((sample) => {
  const points = lorenzPoints(sample.deciles);
  return {
    ...sample,
    points,
    gini: giniFromDeciles(sample.deciles),
    bottomHalf: points[5].y * 100,
    topTenth: (1 - points[9].y) * 100,
    path: points.map(({ x, y }, index) => (index === 0 ? "M " : "L ") + xFor(x) + " " + yFor(y)).join(" "),
  };
});
const views = [{ id: "both", label: "Show both" }, ...DISTRIBUTIONS] as const;

export function Lorenz() {
  const headingId = useId();
  const [view, setView] = useState<(typeof views)[number]["id"]>("both");
  const visible = view === "both" ? samples : samples.filter((sample) => sample.id === view);
  const selected = views.find((option) => option.id === view)!;

  return (
    <section className={styles.widget} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h3 id={headingId}>Compare income distributions with the same Gini</h3>
        <p>These examples divide a fictional population into ten equally sized groups.</p>
        <div className={styles.views} role="group" aria-label="Choose which curves to show">
          {views.map((option) => (
            <button key={option.id} type="button" aria-pressed={view === option.id} onClick={() => setView(option.id)}>
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.chart}>
          <svg viewBox={"0 0 " + SIZE + " " + SIZE} role="img" aria-label="Lorenz curves for the selected income distributions">
            <line x1={PAD} y1={SIZE - PAD} x2={SIZE - PAD} y2={SIZE - PAD} stroke="var(--ink-2)" />
            <line x1={PAD} y1={SIZE - PAD} x2={PAD} y2={PAD} stroke="var(--ink-2)" />
            {TICKS.map((value) => (
              <g key={value} className={styles.tick}>
                <line x1={xFor(value)} x2={xFor(value)} y1={SIZE - PAD} y2={SIZE - PAD + 4} />
                <text x={xFor(value)} y={SIZE - PAD + 16} textAnchor="middle">{value * 100}%</text>
                <line x1={PAD - 4} x2={PAD} y1={yFor(value)} y2={yFor(value)} />
                <text x={PAD - 7} y={yFor(value) + 3} textAnchor="end">{value * 100}%</text>
              </g>
            ))}
            <path d={equalityPath} className={styles.equality} fill="none" />
            {visible.map((sample) => (
              <path key={sample.id} d={sample.path}
                className={sample.id === "lower-half" ? styles.lowerHalf : styles.topShare}
                strokeWidth="2.5" fill="none" />
            ))}
            <text x={SIZE / 2} y={SIZE - 4} textAnchor="middle" className={styles.axis}>Cumulative share of people</text>
            <text x="14" y={SIZE / 2} textAnchor="middle" className={styles.axis}
              transform={"rotate(-90 14 " + SIZE / 2 + ")"}>Cumulative share of income</text>
          </svg>
          <ul className={styles.legend} aria-label="Curve legend">
            <li><span className={styles.equality} aria-hidden="true" />Equal shares</li>
            {visible.map((sample) => (
              <li key={sample.id}>
                <span className={sample.id === "lower-half" ? styles.lowerHalf : styles.topShare} aria-hidden="true" />
                {sample.label}
              </li>
            ))}
          </ul>
        </div>

        <div className={styles.summary} role="status">
          {visible.map((sample) => (
            <div className={styles.sample} key={sample.id}>
              <h4>{sample.label}</h4>
              <dl>
                <div><dt>Grouped Gini</dt><dd>{sample.gini.toFixed(3)}</dd></div>
                <div><dt>Bottom half share</dt><dd>{sample.bottomHalf.toFixed(0)}%</dd></div>
                <div><dt>Top tenth share</dt><dd>{sample.topTenth.toFixed(0)}%</dd></div>
              </dl>
            </div>
          ))}
          <p>At each point, the curve shows how much cumulative income went to people up to that rank.</p>
        </div>
      </div>

      <ChartData
        caption={"Decile income shares and Lorenz curves · " + selected.label}
        columns={[
          "Decile", "Cumulative population (%)",
          ...visible.flatMap(({ label }) => [label + " · share (%)", label + " · cumulative share (%)"]),
        ]}
        rows={[
          ["Origin", "0", ...visible.flatMap(() => ["—", "0"])],
          ...DISTRIBUTIONS[0].deciles.map((_, index) => [
            "D" + (index + 1),
            String((index + 1) * 10),
            ...visible.flatMap(({ deciles, points }) => [String(deciles[index]), (points[index + 1].y * 100).toFixed(0)]),
          ]),
        ]}
      />
    </section>
  );
}
