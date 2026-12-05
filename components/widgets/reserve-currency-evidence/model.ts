export const MEASURES = [
  {
    id: "reserves",
    label: "Reserve holdings",
    source: "IMF COFER · 2026 Q2",
    reading: "Share of the value of official foreign-currency reserves at the end of the quarter. Changes can reflect prices and exchange rates as well as buying and selling.",
    precision: 2,
  },
  {
    id: "turnover",
    label: "FX trading",
    source: "BIS Triennial Survey · April 2025",
    reading: "Share of daily foreign-exchange turnover involving each currency. Every trade has two currencies, so shares across all currencies add up to 200%.",
    precision: 1,
  },
] as const;

// IMF September 2026 data brief and BIS final June 2026 release, Table 1.
// Turnover shares use the currency total divided by total turnover, rounded to one decimal.
export const CURRENCIES = [
  { name: "U.S. dollar", reserves: 56.70, turnover: 89.1 },
  { name: "Euro", reserves: 20.60, turnover: 28.5 },
  { name: "Japanese yen", reserves: 4.96, turnover: 16.9 },
  { name: "Chinese renminbi", reserves: 2.11, turnover: 8.6 },
] as const;
