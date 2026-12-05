export const START_DEBT = 150;
export const START_INCOME = 100;

export const FIELDS = [
  { key: "repayment", label: "Principal repaid", min: 0, max: 40, unit: "units" },
  { key: "writeDown", label: "Principal written down", min: 0, max: 30, unit: "units" },
  { key: "incomeChange", label: "Nominal income change", min: -30, max: 30, unit: "%" },
  { key: "inflation", label: "Price change", min: -5, max: 15, unit: "%" },
] as const;

type InputKey = (typeof FIELDS)[number]["key"];
export type Inputs = Record<InputKey, number>;

export const DEFAULT_INPUTS: Inputs = { repayment: 10, writeDown: 0, incomeChange: 0, inflation: 0 };

export const PRESETS = [
  { id: "repay", name: "Higher repayment", inputs: { ...DEFAULT_INPUTS, repayment: 25 } },
  { id: "income", name: "Income falls", inputs: { ...DEFAULT_INPUTS, repayment: 20, incomeChange: -20 } },
  { id: "write-down", name: "Principal relief", inputs: { ...DEFAULT_INPUTS, writeDown: 25 } },
  { id: "prices", name: "Prices rise", inputs: { ...DEFAULT_INPUTS, inflation: 10 } },
];

export function compute({ repayment, writeDown, incomeChange, inflation }: Inputs) {
  const debt = START_DEBT - repayment - writeDown;
  const income = START_INCOME * (1 + incomeChange / 100);
  const availableCash = income - repayment;

  return {
    debt,
    income,
    availableCash,
    debtToIncome: (debt / income) * 100,
    realSpendingRoom: availableCash / (1 + inflation / 100),
  };
}
