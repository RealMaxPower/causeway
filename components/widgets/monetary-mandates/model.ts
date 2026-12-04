export const SCENARIOS = [
  {
    id: "conflicting",
    label: "High inflation, weaker jobs",
    inflation: "Above target",
    employment: "Hiring slows and unemployment rises",
    fed: "Weigh persistent inflation against the risk of further job losses. How far each goal is from being met, and how long that gap could last, matters.",
    ecb: "Start with the outlook for getting inflation back to target. A weaker labor market can reduce demand and change that outlook.",
    evidence: "What is keeping inflation above target, and how long might it last?",
  },
  {
    id: "cooling",
    label: "Inflation near target, weaker jobs",
    inflation: "Near target",
    employment: "Hiring slows and unemployment rises",
    fed: "Give more weight to employment if the inflation outlook stays near target. Check whether weaker hiring signals a wider slowdown.",
    ecb: "Check whether weaker demand could push inflation below target. Consider how choices compatible with price stability support broader economic goals.",
    evidence: "Does the inflation forecast hold near target or slip below it?",
  },
  {
    id: "persistent",
    label: "High inflation, steady jobs",
    inflation: "Above target",
    employment: "Hiring and unemployment stay steady",
    fed: "With less immediate pressure from employment, focus on why inflation is above target and how current rates are affecting demand.",
    ecb: "Assess whether current policy is on course to return inflation to target over the medium term.",
    evidence: "Do wages and prices point to persistent inflation?",
  },
] as const;
