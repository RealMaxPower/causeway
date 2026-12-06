import type { PlaybookAxis, PlaybookState } from "./playbook";
import { describeStress } from "./playbook-scenario";
import { observedInput } from "./regime-context";
import type { RegimeInputs } from "./regime-store";

const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });

function level(s: PlaybookState, field: keyof RegimeInputs, label: string): string {
  if (!s.scenario) return label;
  const value = percent.format(s.scenario.inputs[field]);
  return `${label} (${value}% ${observedInput(s.scenario, field) ? "in the snapshot" : "assumed"})`;
}

export function explainDecision(axis: PlaybookAxis, s: PlaybookState): string {
  const rate = level(s, "fedFunds", "the federal funds rate");
  const inflation = level(s, "inflation", "inflation");
  const labor = level(s, "unemployment", "unemployment");
  const credit = level(s, "sloos", "net bank tightening");
  const stress = s.scenario?.stress;
  switch (axis) {
    case "regime": {
      const change = s.regime === "easing" ? "falls" : s.regime === "tightening" ? "rises" : "holds steady";
      return `Test what changes if ${rate} ${change} while ${inflation} persists. A single level gives a starting point. Revisit the direction when a policy decision or another reading changes the case.`;
    }
    case "saving": {
      const exposure = s.saving === "extending-duration" ? "Longer bonds can lose market value if yields rise before you need the money."
        : s.saving === "aggressive-cash" ? "Short holdings can reset to lower yields when they mature."
          : "A mix splits the exposure between reinvestment and changes in bond prices.";
      return `If ${inflation} persists, compare purchasing power using the after-tax yield you can get. ${exposure}`;
    }
    case "housing": {
      const housingStress = stress?.kind === "primary-home" || stress?.kind === "rental-property" ? ` ${describeStress(stress)}` : "";
      if (s.housing === "owner-locked") return `If you keep the existing fixed-rate loan, a move in ${rate} affects the terms of a new loan. Test how a change in income or home value affects the decision to stay.${housingStress}`;
      const decision = s.housing === "renting-watching" ? "compare a renewed lease with the full cost of buying"
        : s.housing === "owner-trading-up" ? "compare replacement financing with the loan you would give up"
          : "compare quoted payments, closing fees, and reserves under the terms you can qualify for";
      return `If ${rate} rises, ${decision}. Stress an income decline alongside the financing change.${housingStress}`;
    }
    case "career": {
      const exposure = s.career === "early" ? "how quickly hiring or hours change"
        : s.career === "mid" ? "whether vacancies and bargaining power hold up"
          : s.career === "late" ? "whether variable pay or retention changes before headcount"
            : "whether the sector’s demand and funding hold up";
      return `If ${labor} rises, compare ${exposure} in your sector. Sector hiring and household income matter for the decision even when the national rate barely moves.`;
    }
    case "purchases": {
      const test = s.purchases === "no-window" ? "compare financing terms for the purchase you need"
        : s.purchases === "buy-now" ? "compare the current offer with the cost of deferring"
          : "compare the cost of waiting with the cash you can keep available";
      return `If ${inflation} continues and ${rate} changes, ${test}. Check which matters more for this purchase, the price or the borrowing cost.`;
    }
    case "currency": {
      if (s.currency === "domestic-only") return `If ${inflation} persists, check exposure through import prices even when bills are denominated at home. Revisit if income or obligations move into a foreign currency.`;
      const exposure = s.currency === "active-hedger" ? "compare the hedge cost and the remaining currency mismatch" : "compare the date and currency of the payment with the funds set aside";
      return `If ${rate} moves relative to foreign rates, ${exposure}. Test an exchange-rate move in either direction.`;
    }
    case "debt": {
      const exposure = s.debt === "leveraged" ? "check whether income, collateral, or margin can absorb the shock"
        : s.debt === "moderate" ? "check the next rate reset or refinancing date and the cash left after payments"
          : "check how long you could cover essential expenses without new borrowing";
      const debtStress = stress ? ` ${describeStress(stress)}` : "";
      return `If ${rate} rises with ${credit} also increasing, ${exposure}. A fixed rate holds through the fixed period, while a floating rate can reprice sooner.${debtStress}`;
    }
    case "portfolio": {
      const exposure = s.portfolio === "long" ? "long bonds have more price sensitivity to a given yield move"
        : s.portfolio === "short" ? "shorter holdings reprice less and need to be reinvested sooner"
          : "stocks and bonds can both lose value in an inflation shock";
      return `If ${inflation} leads to higher longer-term yields, ${exposure}. Compare a rate shock with the time horizon for the money.`;
    }
  }
}
