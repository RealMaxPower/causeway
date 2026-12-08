"use client";

import dynamic from "next/dynamic";

// MDX renders these client boundaries. Keep SSR enabled so a direct visit
// to the working model includes its controls and stable layout.
export const AiWork = dynamic(() =>
  import("./ai-work").then((module) => module.AiWork),
);
export const BankSandbox = dynamic(() =>
  import("./bank-sandbox").then((module) => module.BankSandbox),
);
export const BubbleMeter = dynamic(() =>
  import("./bubble-meter").then((module) => module.BubbleMeter),
);
export const CareerOptions = dynamic(() =>
  import("./career-scorer").then((module) => module.CareerOptions),
);
export const CBLedger = dynamic(() =>
  import("./cb-ledger").then((module) => module.CBLedger),
);
export const ComparativeAdvantage = dynamic(() =>
  import("./comparative-advantage").then((module) => module.ComparativeAdvantage),
);
export const Counterfactual2008 = dynamic(() =>
  import("./counterfactual-2008").then((module) => module.Counterfactual2008),
);
export const CrisisFunding = dynamic(() =>
  import("./crisis-funding").then((module) => module.CrisisFunding),
);
export const CrisisScrubber = dynamic(() =>
  import("./crisis-scrubber").then((module) => module.CrisisScrubber),
);
export const CryptoSizer = dynamic(() =>
  import("./crypto-sizer").then((module) => module.CryptoSizer),
);
export const CurrencyPlanner = dynamic(() =>
  import("./currency-planner").then((module) => module.CurrencyPlanner),
);
export const DebtDynamics = dynamic(() =>
  import("./debt-dynamics").then((module) => module.DebtDynamics),
);
export const Deleveraging = dynamic(() =>
  import("./deleveraging").then((module) => module.Deleveraging),
);
export const Demographics = dynamic(() =>
  import("./demographics").then((module) => module.Demographics),
);
export const DigitalPayments = dynamic(() =>
  import("./digital-payments").then((module) => module.DigitalPayments),
);
export const DollarSmile = dynamic(() =>
  import("./dollar-smile").then((module) => module.DollarSmile),
);
export const DurationStagger = dynamic(() =>
  import("./duration-stagger").then((module) => module.DurationStagger),
);
export const EnergyTransition = dynamic(() =>
  import("./energy-transition").then((module) => module.EnergyTransition),
);
export const GdpBuilder = dynamic(() =>
  import("./gdp-builder").then((module) => module.GdpBuilder),
);
export const InflationQuadrant = dynamic(() =>
  import("./inflation-quadrant").then((module) => module.InflationQuadrant),
);
export const InflationTracker = dynamic(() =>
  import("./inflation-tracker").then((module) => module.InflationTracker),
);
export const InstitutionCases = dynamic(() =>
  import("./institution-cases").then((module) => module.InstitutionCases),
);
export const LeverageStress = dynamic(() =>
  import("./leverage-stress").then((module) => module.LeverageStress),
);
export const LoanMiniVis = dynamic(() =>
  import("./loan-mini-vis").then((module) => module.LoanMiniVis),
);
export const Lorenz = dynamic(() =>
  import("./lorenz").then((module) => module.Lorenz),
);
export const MarketFailures = dynamic(() =>
  import("./market-failures").then((module) => module.MarketFailures),
);
export const MonetaryMandates = dynamic(() =>
  import("./monetary-mandates").then((module) => module.MonetaryMandates),
);
export const MoneyEvidence = dynamic(() =>
  import("./money-evidence").then((module) => module.MoneyEvidence),
);
export const PhaseClock = dynamic(() =>
  import("./phase-clock").then((module) => module.PhaseClock),
);
export const PriceDiscovery = dynamic(() =>
  import("./price-discovery").then((module) => module.PriceDiscovery),
);
export const PurchaseCalc = dynamic(() =>
  import("./purchase-calc").then((module) => module.PurchaseCalc),
);
export const RateTransmission = dynamic(() =>
  import("./rate-transmission").then((module) => module.RateTransmission),
);
export const RegimeAssets = dynamic(() =>
  import("./regime-assets").then((module) => module.RegimeAssets),
);
export const RegimeComposer = dynamic(() =>
  import("./regime-composer").then((module) => module.RegimeComposer),
);
export const RentVsOwn = dynamic(() =>
  import("./rent-vs-own").then((module) => module.RentVsOwn),
);
export const ReserveCurrencyEvidence = dynamic(() =>
  import("./reserve-currency-evidence").then((module) => module.ReserveCurrencyEvidence),
);
export const SanctionsPayment = dynamic(() =>
  import("./sanctions-payment").then((module) => module.SanctionsPayment),
);
export const ScarceAppointments = dynamic(() =>
  import("./scarce-appointments").then((module) => module.ScarceAppointments),
);
export const SuddenStop = dynamic(() =>
  import("./sudden-stop").then((module) => module.SuddenStop),
);
export const SupplyDemand = dynamic(() =>
  import("./supply-demand").then((module) => module.SupplyDemand),
);
export const TariffIncidence = dynamic(() =>
  import("./tariff-incidence").then((module) => module.TariffIncidence),
);
export const ThreeJobs = dynamic(() =>
  import("./three-jobs").then((module) => module.ThreeJobs),
);
export const TradeBalance = dynamic(() =>
  import("./trade-balance").then((module) => module.TradeBalance),
);
export const TradeComposition = dynamic(() =>
  import("./trade-composition").then((module) => module.TradeComposition),
);
export const TradeFinance = dynamic(() =>
  import("./trade-finance").then((module) => module.TradeFinance),
);
export const UnemploymentRate = dynamic(() =>
  import("./unemployment-rate").then((module) => module.UnemploymentRate),
);
