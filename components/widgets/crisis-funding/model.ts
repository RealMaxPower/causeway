export const STAGES = [
  "Each dealer borrows 90 units overnight against bonds worth 100. The lenders will advance up to 90% of the collateral's market value.",
  "The lenders keep renewing the loans at the same terms. The dealers plan to roll the debt over again tomorrow.",
  "A borrower misses a payment on a separate loan held by the first dealer. Its lender questions the dealer's ability to repay.",
  "The first lender refuses to renew. The dealer sells bonds into a thin market, and the last sale values that collateral at 80 units.",
  "The second lender reviews its own dealer's collateral and decides how much of the loan it will renew.",
  "Emergency lending against eligible collateral can buy time for a borrower that can repay. Losses that leave a borrower insolvent require a different response, such as new capital or restructuring.",
] as const;

export function calculateRenewal(sharedCollateral: boolean) {
  const collateral = sharedCollateral ? 80 : 100;
  const renewed = collateral * 0.9;
  return { collateral, renewed, shortfall: 90 - renewed };
}
