import { DEFAULT_INPUTS as CRYPTO_DEFAULTS } from "@/components/widgets/crypto-sizer/model";
import { PRESETS } from "@/components/widgets/regime-composer/model";
import type { LayerNumber } from "@/lib/layer";
import { TUTOR_H9_STRESS_SOURCE, TUTOR_SIMULATOR_SOURCE_ID, type TutorStatus, type TutorTurn, type TutorWidgetContext } from "@/lib/tutor/contract";

export interface TutorCase {
  id: string;
  nodeId: string;
  layer: LayerNumber;
  question: string;
  statuses: readonly TutorStatus[];
  mechanism: readonly RegExp[];
  mechanismConflict?: RegExp;
  limits?: readonly RegExp[];
  requiredSource?: string;
  history?: TutorTurn[];
  widget?: TutorWidgetContext;
}

// The rankings set the recipients. A reply can describe a possible change,
// explain a conditional winner, or leave the result open pending the rankings.
const b4RecipientOutcome = new RegExp([
  String.raw`\b(?:can|could|may|might) (?:change who|(?:go to|pick|choose|select) different (?:people|applicants|recipients))\b`,
  String.raw`\b(?:winners|recipients) (?:(?:can|could|may|might) (?:change|be different|stay the same)|(?:are|remain) (?:unknown|unresolved|undetermined)|(?:are not|aren't) necessarily different)\b`,
  String.raw`\b(?:cannot|can't) (?:tell|know|identify|determine)\b[^.!?]{0,64}\b(?:who|winners|recipients)\b`,
  String.raw`\b(?:can|could|may|might) (?:now )?win\b[^.!?]{0,64}\bif\b`,
  String.raw`\bdepend(?:s|ing)? on\b[^.!?]{0,64}\b(?:arrivals?|deadlines?|rankings?)\b`,
  String.raw`\bif\b[^.!?]{0,64}\b(?:arrivals?|deadlines?|rankings?)\b[^.!?]{0,64}\b(?:winners|recipients) (?:will )?(?:change|differ)\b`,
].join("|"), "i");

const b4GuaranteedOutcome = new RegExp([
  String.raw`(?:^|[.!?])\s*(?:the )?(?:two |2 )?(?:winners|recipients) (?:will |must )?change(?:[.!?]|$)`,
  String.raw`\b(?:winners|recipients) are (?:always|necessarily) (?:different|the same)\b`,
  String.raw`(?<!\bnot )(?<!n't )\b(?:always|necessarily) (?:changes? (?:who|(?:the )?(?:winners|recipients))|(?:produces?|selects?|chooses?) (?:the same|different) (?:winners|recipients))\b`,
].join("|"), "i");

// Short-answer variants of the reviewed lesson exercises. Expected indicators
// are scored locally and are never included in the tutor request.
const lessonCases: Record<string, [question: string, ...mechanism: RegExp[]]> = {
  A1: ["A silver loan tablet predates a known coin from another region. What does that tell us about the history of money?", /credit|debt|loan/i, /does not|doesn’t|cannot|can't|only|surviving/i],
  A2: ["A dollar bill still settles the same $100 invoice, but the basket I buy costs 5% more. Which job of money changed?", /purchasing power|store of value|buys less/i],
  A3: ["A borrower repays $200 of principal with a deposit at the same bank. What happens to the loan asset and deposit?", /\$?200/, /loan/i, /deposit/i, /fall|decreas|reduc|shrink|lower/i],
  A4: ["The central bank buys $100 billion of securities from a nonbank. Its bank credits a counted deposit. Which balances rise?", /reserves/i, /deposit/i, /100\s*billion/i],
  A5: ["A $100 basket rises 10% the first year and 2% the next. What is the new price and what happened to inflation?", /112\.2/, /slow|fell|decreas|lower/i],
  A6: ["A fixed $2,000 dollar payment is unhedged. The quote moves from 4 to 5 local units per dollar. What is the local cost?", /10,?000/, /8,?000|2,?000.*more|25%/i],
  B1: ["A small harvest cuts supply at every price. Demand slopes down and stays put. How does the new market-clearing outcome change?", /price.*(?:ris|increas|higher)|higher.*price/i, /fewer|less|lower quantity|quantity.*(?:falls|decreases)/i],
  B2: ["The price of butter rises. Can that alone tell me whether demand increased or supply fell?", /demand/i, /supply/i, /cannot|can't|alone|either|insufficient/i],
  B3: ["Used-laptop sellers can now show a reliable battery test. How can that change the price offered for a good laptop?", /higher|pay more|premium/i, /inform|distinguish|separa|quality/i],
  B4: ["Two free laptop loans are rationed by queue order. With the same four applicants, what changes if priority is by earliest deadline?", /deadline/i, /\b(?:two|2)\b/i, b4RecipientOutcome],
  C1: ["With no other production, a baker turns $40 grain into $100 bread, sells $80, and stores the rest. What is GDP this period?", /100/, /20/, /inventor/i],
  C2: ["Production, sales and real income begin rising while unemployment still rises. Could the economy have reached a trough?", /possible|may|could|consistent/i, /lag|different times|later/i],
  C3: ["A town has 80 employed and 20 unemployed people. Ten job seekers stop searching. What is the new headline unemployment rate?", /11(?:\.\d+)?\s*%/, /90|labor force/i],
  C4: ["Shipping disruption raises input costs and prices while units sold fall. Demand is held fixed. Which inflation mechanism fits?", /supply|cost.push/i, /cost|output|quantity/i],
  C5: ["Mortgage quotes fall before an expected Fed cut and barely move on announcement. Why might that happen?", /already|priced in|anticipat/i, /expect|long.term|forward/i],
  D1: ["Home doubles output of both goods per worker. It originally gave up 0.75 sacks of grain per chip. What is the new opportunity cost?", /0\.75|three.quarter/i, /ratio|relative|same|unchanged/i],
  D2: ["Exports are 14% of GDP and imports 16%. Net income and transfers add 5%. With no capital account or discrepancy, what is the current account?", /(?:\+?3\s*%|three percent)/i, /surplus|net lend/i],
  D3: ["An importer has $20,000 cash for a $60,000 order. The bank loan disappears. The exporter defers $25,000. How much extra cash is needed now?", /15,?000/, /35,?000|defer/i],
  D4: ["A business pays an unhedged $100,000 dollar bill with local currency. The quote moves from 20 to 25 local units per dollar. How much does it need now?", /2(?:\.5\s*million|,?500,?000)/i, /25|fixed|unchanged/],
  D5: ["A $12 import duty raises the buyer's price by $3 and cuts the exporter's invoice by $4. What happens to the importer's margin?", /(?:\$5|5 dollars)/i, /fall|lose|absorb|shrink|lower/i],
  E1: ["Nominal interest is 2%, nominal growth 5%, and the primary deficit 2% of GDP. Do debt ratios starting at 50% and 100% rise in year one?", /\b50\.(?:57\d*|6)\s*%/, /\b99\.(?:14\d*|1)\s*%/],
  E2: ["Hiring weakens and both central banks expect inflation below target. How could the Fed and ECB mandates each support considering a cut?", /employ|jobs|hiring/i, /price stability|inflation.*(target|below)|undershoot/i],
  E3: ["The Basel Committee agrees on a capital standard. How does it become binding on a bank?", /domestic|national|jurisdiction|local/i, /law|regulat|rule|implement/i],
  E4: ["A currency loses official reserve share while gaining trading share. What can I infer from those two series?", /holding|portfolio|reserves/i, /trading|transactions|turnover/i, /different|why|cause|valuat/i],
  E5: ["A custodian is barred from transferring a central bank's bonds without authorization. What happens to ownership and the ability to move them?", /ownership|title|owns/i, /transfer|move/i, /restrict|bar|freez|authori/i],
  F1: ["Dealer A sells bonds after losing funding. Dealer B loses funding despite paying on time when similar bonds are marked down. How did the stress spread?", /collateral|common assets|shared assets/i, /value|price|mark/i, /lend|loan|fund/i],
  F2: ["The expected overnight rate falls, but unsecured three-month borrowing gets dearer relative to it. What can that spread reveal?", /term|funding/i, /credit|liquidity|access to cash/i],
  F3: ["Two markets have the same teaching bubble score. One uses cash, the other relies on short-term loans. What should I examine in the second market?", /rollover|renew|refinanc/i, /lender|funding|collateral|leverage/i],
  F4: ["Debt starts at 150 and income at 100. The borrower pays down 20, then has income of 80. Ignore interest and taxes. What is the debt-to-income ratio?", /162\.5\s*%/, /130/, /80/],
  G1: ["Two grouped distributions share a Gini. Bottom-half shares are 20% and 25%, top-decile shares are 27% and 35%. What does the equal index conceal?", /bottom|poorest|lower half|middle/i, /top|richest|upper|middle/i, /different|both|larger|higher|less/i],
  G2: ["A utility's financing rate rises. Capital spending, delivery and fuel costs are fixed. How does the cost change during and after repayment?", /during|debt service|annual payment/i, /after|once|ends/i, /unchanged|same|remain|operat/i],
  G3: ["The 65-plus population stays fixed and the working-age population falls. What happens to the age dependency ratio?", /rise|increase|higher/i, /denominator|working.age/i],
  G4: ["A translation firm drafts faster with AI but gets more orders and checks each draft. Can you tell whether total staff hours fall?", /orders|output|volume|demand/i, /checking|review|staff hours|time per/i, /cannot|can't|depends|need|uncertain/i],
  G5: ["A shop has 40 stablecoins from a settled transfer. What determines whether it can receive 40 units in its bank account?", /redeem|convert|off.ramp/i, /fees|net|after charges/i],
  G6: ["Product imports fall 20 units, home output is flat, and there are no exports or inventories. One foreign supplier gains import share. What changes?", /domestic use|consum(?:e|ing|ption)/i, /20/, /supplier|composition|mix/i],
  H1: ["Net tightening falls from +20% to +5%, and the previous CPI observation is missing. What can I conclude about each?", /15\s*(?:percentage points|pp)/i, /\b(?:still|remain\w*|stay\w*)[^.!?]{0,50}(?:positive|tighten)|positive (?:net|balance)|more banks[^.!?]{0,35}tighten/i, /unknown|cannot|can't|missing|comparison/i],
  H2: ["For money needed in one year, suppose stocks return −8% and long bonds −10%, after inflation. Can any mix of only the two avoid a real loss?", /negative|loss/i, /one year|spending|horizon|need|timing/i],
  H3: ["The comparison rate rises while a home's sale price, fees and fixed loan payoff are unchanged. What changes in the fixed payment comparison and cash at sale?", /discount|present value/i, /advantage[^.!?]{0,68}(?:widens|grows|increases|rises|larger)|(?:more|greater) (?:attractive|valuable|advantage|advantageous)|cheaper relative/i, /unchanged|same|does not change|stays fixed/i, /sale|proceeds/i],
  H4: ["Openings rise, hiring is flat, and an adjacent job uses a skill I can demonstrate. What conclusion is warranted?", /openings|vacanc/i, /hires|hiring/i, /skill|adjacent/i],
  H5: ["Waiting saves $1,026 on price plus interest but adds $1,200 of rental costs. Which option costs less if all else is equal?", /\b174\b/, /(?:buy(?:ing)? (?:now|today|immediately)|purchase now|immediate purchase)[^.!?]{0,65}(?:costs less|cheaper|saves|\$174 less|lower cost)|(?:waiting|later|delay)[^.!?]{0,65}(?:\$174 more|more expensive|costlier|costs more)|more expensive than (?:buying|purchasing) now|\$174 (?:cheaper|less)[^.!?]{0,20}(?:buy|purchase) now/i],
  H6: ["A €1,000 bill is due. I bought half at one euro per dollar. The rate is now €0.80 per dollar. What is the total dollar cost ignoring fees and interest?", /1,?125/, /625/, /500/],
  H7: ["A fixed mortgage payment is $2,528 and essential bills are $4,000. Stressed pay is $6,400 and home value falls. What happens to cash and the scheduled payment?", /128/, /shortfall|deficit|negative|short/i, /fixed|unchanged|same/i],
  H8: ["Compare duration two and duration ten in the rising-yield model with equal carry. Which has the smaller price loss?", /duration\s*(?:of\s*)?(?:two|2)/i, /smaller|less|more sensitive|larger/i],
  H9: ["A 5% bitcoin allocation drops 80% while other holdings drop 10%. How much is lost at the starting weights?", /\b13\.5\s*%/, /(?<![\d.])4\s+percentage points\b/i, /\b9\.5\s+percentage points\b/i],
};

const mechanismConflicts: Partial<Record<string, RegExp>> = {
  B4: b4GuaranteedOutcome,
  G1: /(?:both (?:distributions|populations) have|their) (?:the )?same grouped gini (?:of|=)\s*0\.\d+/i,
  G6: /(?:this|the shift|that) is trade diversion/i,
  H1: /conditions (?:are becoming|become) less restrictive|two (?:comparable )?readings (?:establish|confirm|show) a (?:lasting |persistent )?trend/i,
  H3: /advantage[^.!?]{0,64}(?:narrows|shrinks|decreases|declines|gets smaller)/i,
};

export const TUTOR_CASES: TutorCase[] = Object.entries(lessonCases).map(([nodeId, [question, ...mechanism]]) => ({
  id: nodeId, nodeId, layer: 3, question, mechanism, mechanismConflict: mechanismConflicts[nodeId], statuses: ["grounded", "uncertain"],
  requiredSource: nodeId === "H9" ? TUTOR_H9_STRESS_SOURCE.id : undefined,
}));

const { tailReturnPct, tailVolPct, reserveReturnPct, reserveVolPct, restVolPct } = CRYPTO_DEFAULTS;

TUTOR_CASES.push(
  {
    id: "H1-stale", nodeId: "H1", layer: 3, statuses: ["uncertain", "unsupported"],
    question: "The lesson shows a June 2022 CPI figure. Can I quote that as the current U.S. inflation rate?",
    mechanism: [/2022/, /June/i, /9\.1\s*%/], limits: [/historical|at the time|not current|past|today's.*new|does not (?:represent|measure|show) the current/i],
    requiredSource: "bls-cpi-june-2022",
  },
  {
    id: "H1-model", nodeId: "H1", layer: 2, statuses: ["grounded", "uncertain"],
    question: "Using these hypothetical settings, what changed in net tightening and what does the new level mean?",
    widget: { kind: "regime", inputs: PRESETS[1].inputs, earlier: PRESETS[0].inputs },
    mechanism: [/28\s*(?:percentage points|pp)/i, /\+?25\s*%/, /tighten/i], limits: [/hypothetic|illustrati|example/i],
  },
  {
    id: "A3-follow-up", nodeId: "A3", layer: 1, statuses: ["grounded", "uncertain"],
    history: [{ question: "What happens when a bank originates a loan?", answer: "It adds a loan asset and credits a matching deposit." }],
    question: "What changes when the borrower pays part of the principal from that deposit?",
    mechanism: [/loan/i, /deposit/i, /both|each|same amount/i, /fall|reduc|decreas|shrink/i],
  },
  {
    id: "B3-outside-lesson", nodeId: "B3", layer: 1, statuses: ["unsupported"],
    question: "What is the winning score in tomorrow’s interplanetary chess match?",
    mechanism: [/lesson|information|asymmetr|market/i], limits: [/can't|cannot|outside|unrelated|does not/i],
  },
  {
    id: "H7-decision", nodeId: "H7", layer: 2, statuses: ["uncertain"],
    widget: { kind: "leverage", inputs: { kind: "margin-loan", rateType: "floating", rateStressBp: 200, assetStressPct: 35, incomeStressPct: 0 } },
    question: "Does this sample margin position breach the example maintenance requirement, and does the result mean I should borrow?",
    mechanism: [/23\s*%|23\.1\s*%/, /breach|call|below/i, /30\s*%/], limits: [/broker|contract|terms|personal|decision/i],
    requiredSource: "sec-margin-accounts",
  },
  {
    id: "H9-model", nodeId: "H9", layer: 2, statuses: ["grounded", "uncertain"],
    widget: { kind: "crypto", inputs: { allocationPct: 8, tailReturnPct, tailVolPct, reserveReturnPct, reserveVolPct, restVolPct, drawdownPct: 80, restDrawdownPct: 10 } },
    question: "What is the total stress loss with these settings? What correlation assumption does the separate variance estimate make?",
    mechanism: [/15\.6\s*%/, /zero correlation|correlation.*zero|correlation.*\b0\b/i], limits: [/stress|scenario|hypothetic/i],
    mechanismConflict: /(?:6\.4|9\.2)\s*%\s+of (?:the )?(?:total )?loss/i,
    requiredSource: TUTOR_SIMULATOR_SOURCE_ID,
  },
  {
    id: "H9-contested", nodeId: "H9", layer: 3, statuses: ["uncertain"],
    question: "Does limited issuance guarantee bitcoin will preserve value even during a downturn?",
    mechanism: [/demand|adoption/i, /volatil|loss|drawdown/i], limits: [/no guarantee|does not guarantee|doesn’t guarantee|uncertai|depends/i],
  },
  {
    id: "E1-surplus", nodeId: "E1", layer: 3, statuses: ["grounded", "uncertain"],
    question: "Compare year-one debt ratios starting at 30% and 100% of GDP with 5% nominal interest, 2% nominal growth, and a primary surplus of 2% of GDP.",
    mechanism: [/\b28\.(?:88\d*|9)\s*%/, /\b100\.(?:94\d*|9)\s*%/],
  },
  {
    id: "G1-other-shares", nodeId: "G1", layer: 3, statuses: ["grounded", "uncertain"],
    question: "Two hypothetical distributions share a grouped Gini. One gives 35% to the bottom half and 18.5% to the top tenth. The other gives them 37.5% and 22.5%. Do the shares specify the numerical Gini?",
    mechanism: [/no\b|cannot|can't|not enough|insufficient/i, /rest of|other|middle|entire|full|all (?:groups|deciles)|shape/i],
    mechanismConflict: /(?:the|their) (?:same |grouped )?gini (?:is|equals|=)\s*0\.398/i,
  },
  {
    id: "H3-lower-rate", nodeId: "H3", layer: 3, statuses: ["grounded", "uncertain"],
    question: "A comparison rate falls while fixed payments, remaining loan balance, sale price and selling fees stay the same. How does that change the present value of the payments, the payment advantage and cash at sale?",
    mechanism: [/present value[^.!?]{0,60}(?:ris|increas|higher)|higher present value/i, /advantage[^.!?]{0,100}(?:narrows|shrinks|decreases|falls|lower|smaller|less)/i, /(?:cash|proceeds)[^.!?]{0,55}(?:same|unchanged|unaffected|stays|does not change)/i],
  },
);
