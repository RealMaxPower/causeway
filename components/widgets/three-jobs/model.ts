/**
 * Three jobs of money (A2).
 *
 * Explore how assumed acceptance, inflation, and volatility affect the
 * payment, pricing, and saving bands. The scoring rules are illustrative.
 *
 * Pure compute. No DOM, no I/O.
 */

export type JobKey = "moe" | "uoa" | "sov";
export type Band = "strong" | "workable" | "strained" | "broken";

export interface Inputs {
  /** Annual inflation (%). Deflation is negative. */
  inflation: number;
  /** Assumed short-run volatility of purchasing power (%). */
  volatility: number;
  /** How widely accepted & convenient for everyday payment (0–100). */
  acceptance: number;
}

export const DEFAULT_INPUTS: Inputs = {
  inflation: 2.5,
  volatility: 2,
  acceptance: 95,
};

export interface JobRead {
  key: JobKey;
  label: string;
  /** What this job most wants from money. */
  prefers: string;
  /** 0–100. */
  score: number;
  band: Band;
  verdict: string;
}

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  inputs: Inputs;
}

/**
 * Five illustrative profiles. Their input values are scenario assumptions.
 */
export const PRESETS: Preset[] = [
  {
    id: "fiat",
    name: "Modern fiat",
    blurb: "A widely accepted currency with modest inflation. Try reducing acceptance while keeping the price assumptions fixed.",
    inputs: { inflation: 2.5, volatility: 2, acceptance: 95 },
  },
  {
    id: "gold",
    name: "Physical gold",
    blurb: "This profile assumes low acceptance at checkout and changes in what gold can buy.",
    inputs: { inflation: 0, volatility: 15, acceptance: 25 },
  },
  {
    id: "bitcoin",
    name: "Bitcoin",
    blurb: "This profile pairs limited acceptance with large swings in purchasing power. Supply rules leave those risks open.",
    inputs: { inflation: 0, volatility: 70, acceptance: 20 },
  },
  {
    id: "stablecoin",
    name: "USD stablecoin",
    blurb: "This profile assumes the token holds its dollar peg. Fees, redemption limits, and issuer risk sit outside the scores.",
    inputs: { inflation: 2.5, volatility: 1, acceptance: 62 },
  },
  {
    id: "hyperinflation",
    name: "Rapid inflation",
    blurb: "This profile combines fast price increases and low acceptance. Try changing just one of those assumptions.",
    inputs: { inflation: 25, volatility: 70, acceptance: 30 },
  },
];

/* -------------------------- Scoring -------------------------- */

const clamp = (n: number) => Math.max(0, Math.min(100, n));

function band(score: number): Band {
  if (score >= 85) return "strong";
  if (score >= 60) return "workable";
  if (score >= 35) return "strained";
  return "broken";
}

/** Medium of exchange: mostly acceptance, wrecked by currency flight (very high inflation) and dampened by volatility. */
function readMoe(i: Inputs): JobRead {
  const flight = i.inflation > 20 ? (i.inflation - 20) * 2.5 : 0;
  const score = clamp(i.acceptance - flight - i.volatility * 0.25);
  const b = band(score);
  const verdict =
    b === "strong" ? "Spends anywhere, no friction."
    : b === "workable" ? "Usable, but not universally accepted."
    : b === "strained" ? "Accepted in pockets; awkward for daily payment."
    : "Rejected or impractical as everyday money.";
  return { key: "moe", label: "Medium of exchange", prefers: "acceptance", score, band: b, verdict };
}

/** Unit of account: a stable measuring stick. Best near ~2% inflation; punished by deviation and volatility. */
function readUoa(i: Inputs): JobRead {
  const score = clamp(100 - Math.abs(i.inflation - 2) * 3 - i.volatility * 0.7);
  const b = band(score);
  const verdict =
    b === "strong" ? "Prices and contracts stay legible over time."
    : b === "workable" ? "Mostly stable; long contracts need indexing."
    : b === "strained" ? "Repricing is constant; menus and contracts lag."
    : "Prices are meaningless — the measuring stick won't hold still.";
  return { key: "uoa", label: "Unit of account", prefers: "stability", score, band: b, verdict };
}

/** Store of value: holds purchasing power. Eroded directly by inflation, discounted by volatility. */
function readSov(i: Inputs): JobRead {
  const score = clamp(100 - Math.max(0, i.inflation) * 6 - i.volatility * 0.8);
  const b = band(score);
  const verdict =
    b === "strong" ? "Holds purchasing power across years."
    : b === "workable" ? "Erodes slowly; fine for a few years, not a lifetime."
    : b === "strained" ? "Loses real value fast, or swings too much to trust."
    : "Savings evaporate — useless for storing wealth.";
  return { key: "sov", label: "Store of value", prefers: "purchasing power", score, band: b, verdict };
}

export interface Scorecard {
  jobs: JobRead[];
  /** "Strong store of value · broken medium of exchange" style summary. */
  headline: string;
  /** One-line interpretation of the trade-off on display. */
  read: string;
}

export function score(inputs: Inputs): Scorecard {
  const jobs = [readMoe(inputs), readUoa(inputs), readSov(inputs)];

  const strong = jobs.filter((j) => j.band === "strong");
  const broken = jobs.filter((j) => j.band === "broken");
  const best = [...jobs].sort((a, b) => b.score - a.score)[0];
  const worst = [...jobs].sort((a, b) => a.score - b.score)[0];

  const headline =
    strong.length === 3
      ? "All three jobs work well"
      : broken.length === 3
        ? "All three jobs broken"
        : `${cap(best.band)} ${best.label.toLowerCase()} · ${worst.band} ${worst.label.toLowerCase()}`;

  const read =
    strong.length === 3
      ? "Every job is strong at once — a corner almost nothing reaches and never for long."
      : broken.length === 3
        ? "When money fails, it fails at every job together; people switch to whatever still works."
        : `This money is best at being a ${best.label.toLowerCase()} and worst at being a ${worst.label.toLowerCase()}. That's the trilemma: improving one property tends to cost you another.`;

  return { jobs, headline, read };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function bandTone(b: Band): "green" | "gold" | "red" {
  switch (b) {
    case "strong": return "green";
    case "workable": return "green";
    case "strained": return "gold";
    case "broken": return "red";
  }
}
