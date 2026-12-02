"use client";

import { useState, type KeyboardEvent } from "react";
import styles from "./chart-data.module.css";

interface ChartDataProps {
  caption: string;
  columns: readonly string[];
  rows: readonly (readonly (string | number)[])[];
}

function scrollHorizontally(event: KeyboardEvent<HTMLDivElement>) {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const distance = event.key === "ArrowRight" ? 40 : event.key === "ArrowLeft" ? -40 : 0;
  const region = event.currentTarget;
  if (!distance || region.scrollWidth <= region.clientWidth) return;
  // Native scrolling can swallow the first arrow after disclosure focus.
  // Keep modified keys and descendant controls native; avoid animated motion.
  event.preventDefault();
  region.scrollBy({ left: distance, behavior: "instant" });
}

/** A keyboard-readable alternative using the same values as the visual chart. */
export function ChartData({ caption, columns, rows }: ChartDataProps) {
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.details} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Read chart data</summary>
      {open && <div className={styles.scroll} role="region" aria-label={caption} tabIndex={0} onKeyDown={scrollHorizontally}>
        <table className={styles.table}>
          <caption>{caption}</caption>
          <thead>
            <tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]}>
                <th scope="row">{row[0]}</th>
                {row.slice(1).map((value, index) => <td key={columns[index + 1]}>{value}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </details>
  );
}
