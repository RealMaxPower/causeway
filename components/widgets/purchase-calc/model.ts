/**
 * Big-purchase calculator (H5).
 *
 * Compare purchase price and loan costs under hypothetical terms.
 */

export interface Inputs {
  /** Sticker / MSRP, in dollars. */
  listPrice: number;
  /** Discount off list, % (0-30). */
  discountPct: number;
  /** Manufacturer / dealer cash incentive, $. */
  incentive: number;
  /** Annual loan rate, percent. Fees are excluded. */
  apr: number;
  /** Loan term in months. Zero means pay the full price at purchase. */
  termMonths: number;
  /** Down payment, $. */
  downPayment: number;
}

export const DEFAULT_INPUTS: Inputs = {
  listPrice: 40_000,
  discountPct: 3,
  incentive: 1_500,
  apr: 6.9,
  termMonths: 60,
  downPayment: 5_000,
};

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  inputs: Inputs;
}

export const PRESETS: Preset[] = [
  {
    id: "tight",
    name: "Longer loan",
    blurb: "A small discount and a 72-month loan. Compare the payment with the total interest over the term.",
    inputs: { listPrice: 40_000, discountPct: 1, incentive: 0, apr: 7.5, termMonths: 72, downPayment: 5_000 },
  },
  {
    id: "balanced",
    name: "Rebate offer",
    blurb: "The starting quote includes a $1,500 rebate and five years of financing at 6.9%.",
    inputs: { listPrice: 40_000, discountPct: 3, incentive: 1_500, apr: 6.9, termMonths: 60, downPayment: 5_000 },
  },
  {
    id: "soft",
    name: "Lower rate without rebate",
    blurb: "Same list price, discount, down payment and term. This quote trades the rebate for a 3.9% loan.",
    inputs: { ...DEFAULT_INPUTS, incentive: 0, apr: 3.9 },
  },
  {
    id: "cash",
    name: "Pay cash",
    blurb: "The negotiated price is paid in full at purchase. There is no monthly payment or interest.",
    inputs: { listPrice: 40_000, discountPct: 4, incentive: 2_000, apr: 0, termMonths: 0, downPayment: 0 },
  },
];

export interface Result {
  /** Negotiated price after discount + incentive, $. */
  negotiatedPrice: number;
  /** Total discount applied, $. */
  totalDiscount: number;
  /** Amount financed, zero when paying cash. */
  amountFinanced: number;
  /** Cash due at purchase, before loan payments. */
  cashDue: number;
  /** Monthly payment, $. */
  monthlyPayment: number;
  /** Total interest paid over the loan term, $. */
  totalInterest: number;
  /** All-in cost (negotiated + interest), $. */
  allInCost: number;
}

export function compute(inputs: Inputs): Result {
  const discountAbs = inputs.listPrice * (inputs.discountPct / 100);
  const negotiatedPrice = Math.max(0, inputs.listPrice - discountAbs - inputs.incentive);
  const totalDiscount = inputs.listPrice - negotiatedPrice;
  const cashDue = inputs.termMonths <= 0 ? negotiatedPrice : Math.min(inputs.downPayment, negotiatedPrice);
  const amountFinanced = negotiatedPrice - cashDue;
  const monthlyRate = inputs.apr / 1200;
  let monthlyPayment = 0;
  let totalInterest = 0;
  if (amountFinanced > 0) {
    monthlyPayment = monthlyRate === 0
      ? amountFinanced / inputs.termMonths
      : amountFinanced * monthlyRate / -Math.expm1(-inputs.termMonths * Math.log1p(monthlyRate));
    if (monthlyRate > 0) totalInterest = monthlyPayment * inputs.termMonths - amountFinanced;
  }
  return { negotiatedPrice, totalDiscount, cashDue, amountFinanced, monthlyPayment, totalInterest,
    allInCost: negotiatedPrice + totalInterest };
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
});

export function formatMoney(n: number): string {
  return usd.format(n);
}
