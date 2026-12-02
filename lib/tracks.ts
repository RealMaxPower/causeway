/**
 * Causeway · canonical track + node data.
 *
 * Ported from the v0 prototype's tracks-data.jsx (which mutated window.TRACKS).
 * Single source of truth for the sidenav, track map, and any non-MDX
 * surface that needs the catalogue.
 *
 * Each concept node has a matching MDX file at content/nodes/<id>.mdx.
 * Bespoke-widget mapping lives inside the MDX (via direct imports),
 * not here, so this module stays content-pure.
 */

import type { LayerSeconds } from "./layer";

export type NodeStatus = "ready" | "drafted";
export type TrackLetter = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";

export interface ConceptNode {
  id: string;
  title: string;
  pocket: string;
  layerSeconds: LayerSeconds;
  learningObjective: string;
  interactionObjective: string;
  /** Port state: is the MDX/component shipped (ready) or still pocket-only (drafted)? */
  status: NodeStatus;
  /**
   * Topic state, orthogonal to port state. Set on nodes whose underlying
   * economics is genuinely contested in the literature — the page is shipped
   * but the question isn't settled (e.g. G4 AI/automation, G5 CBDCs).
   */
  topicContested?: boolean;
  /** Marked as a recommended starting point within the track. */
  star?: boolean;
}

export interface Track {
  letter: TrackLetter;
  name: string;
  /** Short label used in the sidenav. */
  short: string;
  title: string;
  scope: string;
  why: string;
  nodes: ConceptNode[];
}

export const TRACK_ORDER: TrackLetter[] = ["A", "B", "C", "D", "E", "F", "G", "H"];

export const TRACKS: Record<TrackLetter, Track> = {
  A: {
    letter: "A",
    name: "Foundations",
    short: "Money",
    title: "Money: what it actually is",
    scope:
      "Six nodes building the floor: what money is, who issues it, what gives it value, and why dollars are not just one currency among many.",
    why: "Most macro arguments fail because the participants are using the same words for different things. Track A fixes the vocabulary so every later argument has a chance.",
    nodes: [
      {
        id: "A1",
        title: "Why money exists",
        pocket:
          "Barter is a myth — there's no archaeological record of a society that ran on it. Debt and credit came first. Money emerged later as a unit for measuring obligations to the temple, the king, and each other. Knowing this changes how you read every monetary debate.",
        layerSeconds: { 1: 30, 2: 120, 3: 120 },
        learningObjective: "Distinguish early credit records from the barter origin story.",
        interactionObjective: "Compare what the historical examples support about the origins of money.",
        status: "ready",
      },
      {
        id: "A2",
        title: "Three jobs of money",
        pocket:
          "Money is three jobs in one object: medium of exchange, unit of account, store of value. The same dollar bill is doing all three; most monetary debates are really debates about which job the system should optimise for.",
        layerSeconds: { 1: 45, 2: 180, 3: 120 },
        learningObjective: "Distinguish the three jobs money performs.",
        interactionObjective: "Compare how the same instrument can perform one job well and another poorly.",
        status: "ready",
      },
      {
        id: "A3",
        title: "How banks create money",
        pocket:
          "When a bank issues a loan, it doesn't lend out a saver's deposit — it writes a new deposit into your account. Money is created by the act of lending and destroyed by the act of repayment.",
        layerSeconds: { 1: 30, 2: 360, 3: 300 },
        learningObjective: "Explain how a loan creates a deposit on a bank balance sheet.",
        interactionObjective: "Issue and repay a loan in the sandbox and compare both sides of the ledger.",
        status: "ready",
        star: true,
      },
      {
        id: "A4",
        title: "Central banks & the base",
        pocket:
          "Two issuers exist in modern economies: the central bank (currency + bank reserves — the 'monetary base') and commercial banks (deposits, the money you actually spend). Most money is the second kind. This is the single most surprising fact in monetary economics for non-specialists.",
        layerSeconds: { 1: 45, 2: 300, 3: 180 },
        learningObjective: "Distinguish bank deposits from currency and reserves.",
        interactionObjective: "Compare how a loan, a cash withdrawal, and asset purchases affect the two ledgers.",
        status: "ready",
        star: true,
      },
      {
        id: "A5",
        title: "Inflation & deflation",
        pocket:
          "Inflation isn't 'prices going up' — it's the unit of account losing purchasing power across a basket. Deflation is the same arrow reversed, and is more dangerous than inflation because debt burdens grow against falling nominal income. Two honest economists can disagree about whether either is happening because they're disagreeing about the basket.",
        layerSeconds: { 1: 30, 2: 240, 3: 180 },
        learningObjective: "Distinguish a relative price change from a rise in the general price level.",
        interactionObjective: "Compare what the basket measures, then try a different inflation path.",
        status: "ready",
      },
      {
        id: "A6",
        title: "Currency & the dollar",
        pocket:
          "The dollar smiles: it rallies when the US does exceptionally well AND when the world does exceptionally badly, only weakening in the boring middle. Every EM crisis since the 1980s is also a strong-dollar event. Knowing which side of the smile you're on predicts most global stress.",
        layerSeconds: { 1: 45, 2: 300, 3: 240 },
        learningObjective: "Explain why the dollar can strengthen in very different environments.",
        interactionObjective: "Compare historical presets and identify which forces support the dollar in each case.",
        status: "ready",
        star: true,
      },
    ],
  },

  B: {
    letter: "B",
    name: "Markets",
    short: "Markets & prices",
    title: "Markets & prices",
    scope:
      "Four nodes on prices as a coordination mechanism — and the cases where they get it wrong.",
    why: "Markets are the most studied human institution. Track B is the minimum viable model — enough to think about whether a given market is doing its job.",
    nodes: [
      {
        id: "B1",
        title: "Supply and demand, properly",
        pocket:
          "Not 'two crossing lines.' Supply and demand are two distributions of willingness — to sell, to buy — meeting at a price that clears the most desperate of each. Re-derive it once and you'll never read a price the same way.",
        layerSeconds: { 1: 45, 2: 180, 3: 120 },
        learningObjective: "Explain how buyer and seller constraints shape the trades that occur.",
        interactionObjective: "Shift supply or demand and observe how the price and traded quantity respond.",
        status: "ready",
        star: true,
      },
      {
        id: "B2",
        title: "Price as information",
        pocket:
          "A price compresses millions of distributed decisions into one number. That's its magic. It is also why prices fail when distributed decisions are bad — bubbles, panics, and externalities.",
        layerSeconds: { 1: 45, 2: 180, 3: 120 },
        learningObjective: "Explain what prices reveal and which information they can miss.",
        interactionObjective: "Vary the quality of information and compare the resulting prices.",
        status: "ready",
        star: true,
      },
      {
        id: "B3",
        title: "When markets fail",
        pocket:
          "Externalities, public goods, asymmetric information, market power. The four canonical failure modes. Real-world failures are usually combinations of all four.",
        layerSeconds: { 1: 30, 2: 120, 3: 120 },
        learningObjective: "Recognize the mechanism behind common market failures.",
        interactionObjective: "Classify examples by whether costs, information, or market power distort the outcome.",
        status: "ready",
      },
      {
        id: "B4",
        title: "What clears markets when prices can't",
        pocket:
          "Queues, rationing, relationships, status, regulation. Every economy has some markets and some non-market clearing. Knowing which is which prevents a lot of bad arguments.",
        layerSeconds: { 1: 30, 2: 120, 3: 120 },
        learningObjective: "Explain why institutions allocate some goods through rules.",
        interactionObjective: "Compare price clearing with rationing and queues in the lesson examples.",
        status: "ready",
      },
    ],
  },

  C: {
    letter: "C",
    name: "Macro",
    short: "The macroeconomy",
    title: "The macroeconomy",
    scope:
      "Five nodes on the aggregate: the cycle, employment, inflation, and the rate-setting machinery.",
    why: "The macroeconomy is what you experience as 'the economy.' Track C lets you read it instead of having opinions about it.",
    nodes: [
      {
        id: "C1",
        title: "GDP, properly",
        pocket:
          "GDP measures market activity, sliced three ways — production, expenditure, income — that have to come out equal. It is the agreed-upon scoreboard, not a measure of welfare. Once you see the lenses, every macro debate becomes legible.",
        layerSeconds: { 1: 30, 2: 180, 3: 120 },
        learningObjective: "Distinguish measured output from welfare and unpaid activity.",
        interactionObjective: "Compare how different activities change the GDP calculation.",
        status: "ready",
        star: true,
      },
      {
        id: "C2",
        title: "The business cycle",
        pocket:
          "Booms end because they exhaust their own preconditions — too much credit, too tight a labor market, too elevated asset prices. The recession that follows is the system reverting to a sustainable state, painfully.",
        layerSeconds: { 1: 60, 2: 360, 3: 300 },
        learningObjective: "Interpret leading, coincident, and lagging evidence about a cycle.",
        interactionObjective: "Move through the cycle and compare how different indicator groups lead or lag.",
        status: "ready",
        star: true,
      },
      {
        id: "C3",
        title: "Unemployment, three ways",
        pocket:
          "Frictional, structural, cyclical. Only the third one responds to demand stimulus. Mistaking one for another is how policy makes recessions worse.",
        layerSeconds: { 1: 30, 2: 150, 3: 150 },
        learningObjective: "Distinguish frictional, structural, and cyclical unemployment.",
        interactionObjective: "Compare the three mechanisms and identify which one responds to weaker demand.",
        status: "ready",
      },
      {
        id: "C4",
        title: "Inflation regimes",
        pocket:
          "Demand-pull, cost-push, expectations-driven, fiscal-dominant. Same headline number, four different causes, four different cures. Knowing which one you're in is the whole game.",
        layerSeconds: { 1: 30, 2: 240, 3: 150 },
        learningObjective: "Distinguish demand-driven inflation from a supply disruption.",
        interactionObjective: "Test the presets and compare what happens to output and prices.",
        status: "ready",
      },
      {
        id: "C5",
        title: "Rates as the price of time",
        pocket:
          "A central bank changes one number — the policy rate. Treasuries, mortgages, credit, equities, the dollar, jobs, prices all respond — but at different speeds. The 'long and variable lags' are the whole story.",
        layerSeconds: { 1: 45, 2: 240, 3: 120 },
        learningObjective: "Explain why a policy-rate change reaches markets and households at different speeds.",
        interactionObjective: "Compare how the transmission channels respond to the same rate change.",
        status: "ready",
      },
    ],
  },

  D: {
    letter: "D",
    name: "Trade",
    short: "Trade & capital",
    title: "Trade & capital",
    scope:
      "Five nodes on the cross-border economy — goods, money, technology, and the political fight over all three.",
    why: "Most arguments about trade are emotional because the gains are diffuse and the losses are concentrated. Track D makes the trade-offs concrete.",
    nodes: [
      {
        id: "D1",
        title: "Comparative advantage — and the modern critiques",
        pocket:
          "Ricardo's argument is correct under tight assumptions that real economies often violate. The textbook version is right; the policy debates are about whether the assumptions hold.",
        layerSeconds: { 1: 30, 2: 180, 3: 120 },
        learningObjective: "Explain comparative advantage with opportunity cost.",
        interactionObjective: "Compare specialization outcomes as relative production costs change.",
        status: "ready",
      },
      {
        id: "D2",
        title: "Balance of payments without tears",
        pocket:
          "Every country's external accounts must balance to zero, by accounting identity. Trade deficits are matched by capital surpluses. 'We are running a trade deficit' and 'we are receiving foreign investment' are the same sentence.",
        layerSeconds: { 1: 45, 2: 240, 3: 150 },
        learningObjective: "Relate a current-account balance to saving and investment.",
        interactionObjective: "Change saving or investment and observe how the identity adjusts.",
        status: "ready",
        star: true,
      },
      {
        id: "D3",
        title: "Supply chains as financial structures",
        pocket:
          "A modern supply chain isn't just goods moving — it's working capital, trade credit, and inventory finance. Disruptions are usually credit events that look like physical events.",
        layerSeconds: { 1: 45, 2: 120, 3: 120 },
        learningObjective: "Explain how financing can interrupt trade independently of transport.",
        interactionObjective: "Trace how a bank withdrawing trade credit affects the importer and exporter.",
        status: "ready",
      },
      {
        id: "D4",
        title: "Capital flows & sudden stops",
        pocket:
          "Foreign money rushes in for years, then flips. The reversal — the 'sudden stop' — is the canonical script of emerging-market crises since 1994. Recognising the diagnostics (CA deficit, short-term FX debt, reserve cover) is the entire alarm system.",
        layerSeconds: { 1: 45, 2: 240, 3: 150 },
        learningObjective: "Explain why a reversal of capital inflows strains a balance sheet.",
        interactionObjective: "Compare the response to a sudden stop across different policy settings.",
        status: "ready",
        star: true,
      },
      {
        id: "D5",
        title: "Tariffs and industrial policy",
        pocket:
          "A tariff is a tax on your own consumers paid to defend your own producers. Whether that's smart depends entirely on which producers and over what time horizon — i.e. it is a political choice, not an economic one.",
        layerSeconds: { 1: 45, 2: 150, 3: 120 },
        learningObjective: "Distinguish who pays a tariff at the border from who bears its economic cost.",
        interactionObjective: "Trace a tariff through importers, sellers, and customers in the examples.",
        status: "ready",
      },
    ],
  },

  E: {
    letter: "E",
    name: "Institutions",
    short: "Fiscal & institutions",
    title: "Fiscal & institutions",
    scope:
      "Five nodes on government finance and the supra-national plumbing — the debt-sustainability math, central banks compared, Bretton Woods, reserve currencies, sanctions.",
    why: "Fiscal arithmetic and institutional power are the two halves of how states act on the economy. Track E covers both.",
    nodes: [
      {
        id: "E1",
        title: "Fiscal basics",
        pocket:
          "Debt/GDP follows one equation: it grows by r − g, plus the primary deficit. When growth beats interest, debt erodes; when interest beats growth, debt compounds. Three knobs, thirty years, the whole drama of public finance.",
        layerSeconds: { 1: 45, 2: 240, 3: 180 },
        learningObjective: "Explain how growth, interest costs, and fiscal balances affect public debt.",
        interactionObjective: "Change the assumptions and compare the debt paths.",
        status: "ready",
        star: true,
      },
      {
        id: "E2",
        title: "Central banks compared",
        pocket:
          "The Fed, ECB, BoE, BoJ, PBoC have very different mandates, governance, tools, and audiences. Treating them as equivalent is the most common error in commentary.",
        layerSeconds: { 1: 45, 2: 180, 3: 180 },
        learningObjective: "Explain how mandates shape monetary policy and how market rates reach mortgage offers.",
        interactionObjective: "Compare the Fed and ECB when inflation and employment send conflicting signals.",
        status: "ready",
      },
      {
        id: "E3",
        title: "The Bretton Woods siblings",
        pocket:
          "IMF (lender of last resort), World Bank (development finance), BIS (central bankers' central bank), WTO (rules). Built in 1944 for a world that no longer exists; still running it anyway.",
        layerSeconds: { 1: 45, 2: 150, 3: 120 },
        learningObjective: "Distinguish the roles of international economic institutions.",
        interactionObjective: "Match cases of crisis lending, development finance, and trade disputes to the relevant institution.",
        status: "ready",
      },
      {
        id: "E4",
        title: "Reserve currencies — what makes one",
        pocket:
          "Liquidity, rule of law, deep capital markets, and the willingness of the issuer to run external deficits. Few currencies meet all four. The dollar is the only one that meets all four overwhelmingly.",
        layerSeconds: { 1: 45, 2: 150, 3: 120 },
        learningObjective: "Explain why depth, liquidity, and trust matter to reserve-currency users.",
        interactionObjective: "Compare which conditions support widespread use of a currency.",
        status: "ready",
      },
      {
        id: "E5",
        title: "Sanctions architecture",
        pocket:
          "Modern sanctions are a feature of dollar-clearing infrastructure. Every cross-border dollar transaction touches a US bank, which makes US sanctions globally enforceable in a way no other country's are.",
        layerSeconds: { 1: 45, 2: 150, 3: 150 },
        learningObjective: "Explain how sanctions travel through correspondent banks and financial claims.",
        interactionObjective: "Follow a payment through the institutions that can block it.",
        status: "ready",
      },
    ],
  },

  F: {
    letter: "F",
    name: "Crises",
    short: "Cycles & crises",
    title: "Cycles & crises",
    scope:
      "Four nodes on what breaks. One general anatomy, and three replayable case studies. Plus 1929, 1970s, 1997, 2020, 2022 as deep-dive expansions.",
    why: "Crises feel obvious in retrospect and incomprehensible in the moment. Track F builds the muscle to see them while they're happening.",
    nodes: [
      {
        id: "F1",
        title: "Anatomy of a crisis",
        pocket:
          "Use six stages to trace how fragility builds, a funding run spreads, and authorities respond. The stages can overlap in a real crisis.",
        layerSeconds: { 1: 45, 2: 180, 3: 150 },
        learningObjective: "Distinguish a crisis trigger, panic, contagion, and response.",
        interactionObjective: "Trace a local funding loss through the six stages and locate evidence of contagion.",
        status: "ready",
        star: true,
      },
      {
        id: "F2",
        title: "Replay 2008",
        pocket:
          "Aug 2007 → Mar 2009, month by month. Compare what was visible to a normal observer to what was happening underneath that almost nobody could see.",
        layerSeconds: { 1: 45, 2: 360, 3: 180 },
        learningObjective: "Explain how fragile funding spread losses during the financial crisis.",
        interactionObjective: "Scrub through crisis stages and compare policy responses in the counterfactual.",
        status: "ready",
        star: true,
      },
      {
        id: "F3",
        title: "Bubble detection",
        pocket:
          "You can't reliably call the top, but you can size leverage, valuation, and credit growth. Bubbles are visible as risk; the timing is the part that's unknowable.",
        layerSeconds: { 1: 45, 2: 180, 3: 120 },
        learningObjective: "Recognize signs of a bubble and explain the limits of timing them.",
        interactionObjective: "Change the signals and compare their effect on the diagnostic.",
        status: "ready",
      },
      {
        id: "F4",
        title: "Debt cycles, long and short",
        pocket:
          "Short cycles run on credit (5–8y); long cycles run on debt levels (50–75y). The first is what monetary policy responds to. The second is what restructures or inflates eventually, regardless of policy.",
        layerSeconds: { 1: 45, 2: 180, 3: 150 },
        learningObjective: "Distinguish short credit cycles from longer debt adjustment.",
        interactionObjective: "Compare how leverage and repayment pressures change the path of spending.",
        status: "ready",
      },
    ],
  },

  G: {
    letter: "G",
    name: "Frontier",
    short: "Modern frontier",
    title: "The modern frontier",
    scope:
      "Five nodes on the live arguments — what's contested right now and likely to matter for the next decade.",
    why: "Every track ends in a place where reasonable people disagree. Track G is where Causeway is honest about what's not settled.",
    nodes: [
      {
        id: "G1",
        title: "Inequality, properly",
        pocket:
          "Inequality is a shape, not a number. The Lorenz curve sketches the shape — how much of the income the bottom 50% earn, the top 10%, the top 1%. The Gini compresses it into one digit and hides which slice is doing the inequality. Two countries can share a Gini and need opposite policies.",
        layerSeconds: { 1: 45, 2: 240, 3: 150 },
        learningObjective: "Read the distribution of incomes behind a summary inequality measure.",
        interactionObjective: "Compare two Lorenz curves with similar summary values and different shapes.",
        status: "ready",
        star: true,
      },
      {
        id: "G6",
        title: "Trade policy as a macro variable",
        pocket:
          "Tariffs aren't a step change, they're a band. A 10% MFN is rounding; a 60% MFN is a different regime. Read with reshoring capex and the bipartisan continuity of the toolkit (Section 301, IRA, CHIPS, export controls), trade policy is a durable macro variable — not an episode.",
        layerSeconds: { 1: 60, 2: 210, 3: 180 },
        learningObjective: "Distinguish growth in total trade from changes in its composition.",
        interactionObjective: "Compare trade levels and composition before interpreting reshoring.",
        status: "ready",
      },
      {
        id: "G2",
        title: "Energy transition as macro shock",
        pocket:
          "A cleaner energy system is also a more capital-intensive one — front-loaded investment, back-loaded payoff. That's an inflation profile, not a deflation profile, regardless of which side you're rooting for.",
        layerSeconds: { 1: 45, 2: 120, 3: 120 },
        learningObjective: "Distinguish short-run investment costs from long-run operating costs.",
        interactionObjective: "Compare the channels affecting prices at different points in an energy transition.",
        status: "ready",
      },
      {
        id: "G3",
        title: "Demographics is destiny (slowly)",
        pocket:
          "Aging is the slowest-moving variable in macro and the most predictable. It pushes labor up, savings up, real rates down, fiscal stress up. The whole world is getting older; the rates are different.",
        layerSeconds: { 1: 45, 2: 180, 3: 120 },
        learningObjective: "Explain how age structure changes labor supply and fiscal pressures.",
        interactionObjective: "Compare populations at different ages and identify which pressures shift.",
        status: "ready",
      },
      {
        id: "G4",
        title: "AI and labor",
        pocket:
          "The honest answer: nobody knows. The dishonest answers come from anyone with a confident number. Track G holds the disagreement up to the light instead of resolving it.",
        layerSeconds: { 1: 45, 2: 120, 3: 150 },
        learningObjective: "Distinguish the effects of task substitution and productivity growth.",
        interactionObjective: "Compare what different assumptions imply for jobs and wages.",
        status: "ready",
        topicContested: true,
      },
      {
        id: "G5",
        title: "Digital money: CBDCs, stablecoins, the rest",
        pocket:
          "The technical debate is small. The political debate — who can program your money, who can see your transactions, who can confiscate them — is enormous and largely under-discussed.",
        layerSeconds: { 1: 45, 2: 120, 3: 150 },
        learningObjective: "Distinguish payment design choices from decisions about privacy and control.",
        interactionObjective: "Compare the governance trade-offs across the designs described.",
        status: "ready",
        topicContested: true,
      },
    ],
  },

  H: {
    letter: "H",
    name: "Leverage",
    short: "Leverage in your life",
    title: "Leverage in your life",
    scope:
      "Eight nodes — the point of the rest. Read the regime; decide on housing, savings, career, big purchases, currency, debt, portfolio.",
    why: "Tracks A–G are scaffolding. Track H is the building. Every node here is a real decision macro can either help or hurt — never settle.",
    nodes: [
      {
        id: "H1",
        title: "Reading the regime",
        pocket:
          "Read inflation, interest rates, labor, and credit separately: each level, its dated change, and the source's freshness. Evidence coverage describes available observations, not confidence or a turning point.",
        layerSeconds: { 1: 60, 2: 240, 3: 240 },
        learningObjective: "Separate a macro indicator’s level from its recent movement.",
        interactionObjective: "Change the reference assumptions and test whether the regime reading holds.",
        status: "ready",
        star: true,
      },
      {
        id: "H2",
        title: "Saving in this regime",
        pocket:
          "There is no asset that always wins. Stocks dominate in disinflationary booms; long bonds in disinflationary downturns; gold and commodities in stagflation. Cash never dominates; it survives. The 2022 lesson: 60/40 fails when both halves are wrong for the regime at once.",
        layerSeconds: { 1: 60, 2: 300, 3: 180 },
        learningObjective: "Explain how growth and inflation combine into different regimes.",
        interactionObjective: "Compare the same asset across the four regimes and examine its exposure.",
        status: "ready",
        star: true,
      },
      {
        id: "H3",
        title: "Housing as a financial decision",
        pocket:
          "Your fixed-rate mortgage is itself an asset. Selling to chase a lower rate elsewhere usually destroys more value than it creates. Refinance windows reopen on a 3–5y cadence.",
        layerSeconds: { 1: 60, 2: 390, 3: 210 },
        learningObjective: "Compare renting and owning on the same financial assumptions.",
        interactionObjective: "Vary the holding period and financing costs to see when the comparison changes.",
        status: "ready",
        star: true,
      },
      {
        id: "H4",
        title: "Career, by sector cyclicality",
        pocket:
          "Knowledge work, finance, autos, construction, healthcare, public sector — each runs on its own clock. Negotiating leverage is highest just before your sector's hiring cycle turns.",
        layerSeconds: { 1: 45, 2: 180, 3: 150 },
        learningObjective: "Explain why hiring leverage can vary by sector and point in the cycle.",
        interactionObjective: "Compare the sector signals and identify the assumptions driving the score.",
        status: "ready",
      },
      {
        id: "H5",
        title: "Big-ticket purchases & their financing",
        pocket:
          "List price moves slowly; dealer incentives and financing rates move fast. Watch the second pair, not the first.",
        layerSeconds: { 1: 45, 2: 180, 3: 150 },
        learningObjective: "Distinguish sticker price from incentives and financing costs.",
        interactionObjective: "Compare purchase timing under different rebates and loan terms.",
        status: "ready",
      },
      {
        id: "H6",
        title: "Currency exposure you didn't know you had",
        pocket:
          "Foreign trips, foreign assets, foreign-denominated income. Hedging is cheap when the dollar is strong; expensive when it's weak. Most people do it backwards.",
        layerSeconds: { 1: 45, 2: 180, 3: 150 },
        learningObjective: "Identify currency exposure from a known future expense.",
        interactionObjective: "Compare leaving an expense exposed with buying the currency gradually.",
        status: "ready",
      },
      {
        id: "H7",
        title: "Debt, used well",
        pocket:
          "Borrowing against an appreciating asset at a fixed real rate is one of the most powerful tools available to a normal household — and the most overused, on the wrong assets.",
        layerSeconds: { 1: 45, 2: 240, 3: 150 },
        learningObjective: "Explain why the asset, payment schedule, and refinancing terms matter to leverage.",
        interactionObjective: "Stress-test borrowing assumptions and compare how the debt burden changes.",
        status: "ready",
      },
      {
        id: "H8",
        title: "Portfolio under regime change",
        pocket:
          "Duration is your single biggest portfolio dial. Extending duration into a cuts cycle is the canonical late-cycle move; doing it too early is the canonical mistake. Stagger.",
        layerSeconds: { 1: 45, 2: 240, 3: 180 },
        learningObjective: "Explain how duration changes exposure to interest-rate movements.",
        interactionObjective: "Compare extending duration immediately with staggering the change.",
        status: "ready",
      },
      {
        id: "H9",
        title: "Crypto in a real portfolio",
        pocket:
          "Two honest readings of bitcoin coexist: a tail-risk asset (no cashflow, regulation-killable, 80%-drawdown-prone) and a reserve-asset candidate (fixed supply, network effects, dollar-debasement hedge). Sizing differs by an order of magnitude. The right allocation depends on which reading you believe — and what happens to the portfolio if you're wrong.",
        layerSeconds: { 1: 60, 2: 330, 3: 240 },
        learningObjective: "Compare competing interpretations of bitcoin and their downside assumptions.",
        interactionObjective: "Vary a hypothetical position and compare how a large drawdown affects the portfolio.",
        status: "ready",
        topicContested: true,
      },
    ],
  },
};

/** Look up a node by id across all tracks. Returns null if not found. */
export function findNode(
  id: string,
): { node: ConceptNode; track: Track } | null {
  for (const letter of TRACK_ORDER) {
    const track = TRACKS[letter];
    const node = track.nodes.find((n) => n.id === id);
    if (node) return { node, track };
  }
  return null;
}

/** All node ids in track-major order — useful for static params and prev/next. */
export function allNodeIds(): string[] {
  return TRACK_ORDER.flatMap((l) => TRACKS[l].nodes.map((n) => n.id));
}

/** Total count of concept nodes across all tracks. */
export const TOTAL_NODES = allNodeIds().length;
