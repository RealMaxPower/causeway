export interface Stage {
  window: string;
  visible: string;
  underneath: string;
  evidence: string;
}

export interface Episode {
  name: string;
  blurb: string;
  stages: Stage[];
}

export const STAGE_NAMES = [
  "Build-up",
  "Complacency",
  "Trigger",
  "Panic",
  "Contagion",
  "Intervention",
] as const;

export const EPISODES: Episode[] = [
  {
    name: "2008 · Global Financial Crisis",
    blurb: "Mortgage losses reached bank funding, money funds, and dollar borrowers abroad. Responses overlapped the spread.",
    stages: [
      {
        window: "2003–2006",
        visible: "House prices rose and mortgage lending expanded.",
        underneath: "Lenders packaged mortgages into securities, and some firms bought long-lived assets with borrowing they had to renew frequently.",
        evidence: "The Financial Crisis Inquiry Commission documented a rise in riskier mortgage lending and securitization before the downturn.",
      },
      {
        window: "Early 2007",
        visible: "Some subprime lenders reported losses and failed.",
        underneath: "Investors and lenders had to reassess how falling house prices and missed payments could affect mortgage bonds.",
        evidence: "New Century, a major subprime originator, filed for bankruptcy in April 2007. The inquiry report follows its funding difficulties.",
      },
      {
        window: "August 2007",
        visible: "BNP Paribas suspended withdrawals from three investment funds on August 9.",
        underneath: "Mortgage-related holdings were hard to value and sell. The uncertainty reached short-term financing backed by those assets.",
        evidence: "The inquiry report records the fund suspensions and the subsequent pressure on asset-backed commercial paper.",
      },
      {
        window: "September–October 2008",
        visible: "Lehman filed for bankruptcy on September 15. A day later, the Reserve Primary Fund reported a value below one dollar per share.",
        underneath: "Money fund investors sought cash and some wholesale lenders pulled back. Short-term funding became harder to obtain.",
        evidence: "The Fed's bank balance-sheet review puts the three-month LIBOR–OIS spread near 360 basis points in mid-October.",
      },
      {
        window: "Autumn 2008",
        visible: "Central banks expanded agreements for providing U.S. dollars abroad.",
        underneath: "Foreign banks with dollar assets could struggle to renew their dollar funding. Local central banks used swap lines to lend dollars in their own markets.",
        evidence: "The New York Fed reports more than $580 billion in outstanding swaps by December 10, 2008.",
      },
      {
        window: "2007–2009",
        visible: "The Fed expanded lending programs, lowered its interest-rate target, and announced large-scale asset purchases.",
        underneath: "Short-rate cuts, temporary funding, and purchases of longer-term assets addressed different constraints.",
        evidence: "The December 16, 2008 FOMC statement set a target range of 0–0.25%. Its March 18, 2009 statement expanded an existing purchase program.",
      },
    ],
  },
  {
    name: "1997 · Asian Crisis",
    blurb: "Exchange-rate pressure and difficulties renewing foreign-currency debt reinforced one another in several economies.",
    stages: [
      {
        window: "Mid-1990s",
        visible: "Several economies grew rapidly with large capital inflows and rising property investment.",
        underneath: "Some firms and banks relied on foreign-currency borrowing, including short-term debt. Domestic income often came in local currency.",
        evidence: "The IMF's 1999 assessment describes large inflows and financial-sector vulnerabilities in Thailand, Indonesia, and Korea.",
      },
      {
        window: "Early 1997",
        visible: "Thai finance companies came under pressure while authorities defended the baht's exchange-rate arrangement.",
        underneath: "Support for the exchange rate consumed foreign-currency resources. Short-term external debts still had to be renewed.",
        evidence: "The IMF documents pressure on Thailand's reserves and intervention before the July float.",
      },
      {
        window: "July 2, 1997",
        visible: "Thailand let the baht float.",
        underneath: "A weaker baht made dollar repayments more expensive in local currency for borrowers without matching dollar income or protection.",
        evidence: "The IMF dates the float to July 2, following speculative pressure and concern over reserves.",
      },
      {
        window: "Second half of 1997",
        visible: "Currency and financial pressures increased in the region.",
        underneath: "Fewer foreign lenders renewed short-term claims. A weak local currency and a shortage of dollars could make paying creditors difficult at the same time.",
        evidence: "The IMF assessment records a decline in refinancing of short-term external debt as the crisis spread.",
      },
      {
        window: "Late 1997",
        visible: "Indonesia and Korea also sought financing from the IMF.",
        underneath: "Lenders reassessed more than one country's ability to repay. Similar funding structures made different borrowers vulnerable to a common withdrawal of credit.",
        evidence: "The IMF reviews Indonesia's and Korea's programs separately, including their different banking and external financing problems.",
      },
      {
        window: "1997–1998",
        visible: "Governments and the IMF agreed on financing and stabilization programs.",
        underneath: "Official financing could ease a shortage of foreign currency. Bank restructuring and policy decisions addressed longer-term problems.",
        evidence: "The IMF approved Thailand's standby arrangement on August 20, 1997. The response began before all of the regional pressures had played out.",
      },
    ],
  },
  {
    name: "1929 · Great Depression",
    blurb: "The stock crash, banking panics, and spread through the gold-standard system unfolded over several years.",
    stages: [
      {
        window: "Late 1920s",
        visible: "Stock prices had risen through much of the decade.",
        underneath: "Some buyers financed stock purchases with loans secured by the shares. A sharp drop could make lenders demand more collateral.",
        evidence: "Federal Reserve History describes purchases on margin in its account of the crash.",
      },
      {
        window: "Summer 1929",
        visible: "Stocks continued to rise for part of the summer while the U.S. expansion was ending.",
        underneath: "Household and firm activity could deteriorate while stock prices still reflected optimistic expectations.",
        evidence: "The economic contraction is dated to August 1929, before the October crash.",
      },
      {
        window: "October 1929",
        visible: "Stock prices fell sharply during the October crash.",
        underneath: "Price losses and margin calls increased pressure on borrowers who had used loans to buy shares.",
        evidence: "The October stock crash preceded the fall 1930 banking panics in the Federal Reserve's chronology.",
      },
      {
        window: "1930–1931",
        visible: "Depositors rushed to withdraw funds from banks in several regions.",
        underneath: "Banks needing cash pulled back from lending or sold assets. Bank suspensions could disrupt payments and credit for businesses and households.",
        evidence: "Federal Reserve History traces the failure of a banking network in late 1930 and the run on related banks.",
      },
      {
        window: "1931–1933",
        visible: "The crisis became national and international. Britain left gold in 1931.",
        underneath: "A commitment to exchange currency for gold constrained some central banks as depositors and investors sought cash.",
        evidence: "Federal Reserve History distinguishes the international crises in 1931–1933 from the earlier U.S. stock crash.",
      },
      {
        window: "March 1933",
        visible: "The new administration declared a national bank holiday.",
        underneath: "The authorities reviewed banks before allowing them to reopen. Later reforms included federal deposit insurance.",
        evidence: "The holiday came after years of financial distress. The historical record includes earlier responses and renewed contraction in 1937.",
      },
    ],
  },
  {
    name: "2022 · U.K. gilt stress",
    blurb: "A rise in government bond yields exposed a funding problem at leveraged pension investment funds.",
    stages: [
      {
        window: "Before September 2022",
        visible: "Pension schemes used investment funds designed to match the interest-rate sensitivity of their long-term promises.",
        underneath: "Some of these funds used derivatives or borrowed against government bonds, known as gilts. Positions could require extra cash when yields rose.",
        evidence: "The Bank of England's case study describes leveraged liability-driven investment strategies and their collateral needs.",
      },
      {
        window: "Through September 22, 2022",
        visible: "Long-term gilt yields had already risen.",
        underneath: "A fund could still hedge its long-term obligations while facing short-term demands for collateral.",
        evidence: "The Bank's case study separates a pension scheme's long-term position from the liquidity of the fund holding the hedge.",
      },
      {
        window: "September 23, 2022",
        visible: "The government announced its fiscal plan and gilt yields rose sharply.",
        underneath: "Higher yields reduced bond prices and made some positions require more collateral.",
        evidence: "The Bank of England identifies a sharp rise in long-dated yields following the fiscal announcement.",
      },
      {
        window: "Late September 2022",
        visible: "Sales of long-dated gilts accelerated.",
        underneath: "Funds sold bonds to meet requests for cash and to reduce leverage. Market liquidity deteriorated.",
        evidence: "The Bank's transaction evidence shows sales by funds holding leveraged gilt or derivative positions.",
      },
      {
        window: "Late September 2022",
        visible: "The long-dated government bond market became difficult to trade.",
        underneath: "Heavy selling pushed bond prices down further, increasing cash demands at other funds with similar positions.",
        evidence: "The Bank assessed a threat that the feedback loop could spread to borrowing conditions for households and businesses.",
      },
      {
        window: "September 28–October 14, 2022",
        visible: "The Bank of England purchased selected gilts temporarily to support market functioning.",
        underneath: "The purchases provided time for funds to raise cash and reduce leverage.",
        evidence: "The Bank reports buying £19.3 billion of gilts before closing the purchase window.",
      },
    ],
  },
];
