export const DUTY = 20;
export const INITIAL_EXPORTER_PRICE = 100;
export const INITIAL_BUYER_PRICE = 130;

export const SCENARIOS = [
  { id: "buyer", label: "Buyer price rises", buyerIncrease: DUTY, sellerDiscount: 0 },
  { id: "importer", label: "Importer absorbs it", buyerIncrease: 0, sellerDiscount: 0 },
  { id: "shared", label: "All three share it", buyerIncrease: 10, sellerDiscount: 5 },
] as const;

type Scenario = (typeof SCENARIOS)[number];

export function compute(scenario: Scenario) {
  const buyerPrice = INITIAL_BUYER_PRICE + scenario.buyerIncrease;
  const exporterReceipt = INITIAL_EXPORTER_PRICE - scenario.sellerDiscount;
  const importerMargin = buyerPrice - exporterReceipt - DUTY;

  return {
    buyerPrice,
    exporterReceipt,
    importerMargin,
    buyerBurden: scenario.buyerIncrease,
    exporterBurden: scenario.sellerDiscount,
    importerBurden: INITIAL_BUYER_PRICE - INITIAL_EXPORTER_PRICE - importerMargin,
  };
}
