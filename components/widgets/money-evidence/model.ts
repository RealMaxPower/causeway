export const EVIDENCE = [
  {
    id: "silver-loan",
    label: "Silver loan tablet",
    context: "Kanesh, about the twentieth to nineteenth century BCE",
    observation: "A clay tablet records the discharge of a loan measured in silver.",
    supports: "A written record could track what someone owed and when the claim was settled.",
    limits: "The tablet gives us one community’s contract. Everyday payment habits require other evidence.",
  },
  {
    id: "direct-swap",
    label: "Direct swap",
    context: "Hypothetical exchange",
    observation: "A fisher gives a woodworker two fish in exchange for a bundle of firewood.",
    supports: "Two people can exchange goods directly when each wants what the other offers.",
    limits: "A single exchange leaves open how the community settles debts, quotes prices, and usually trades.",
  },
  {
    id: "early-coin",
    label: "Early electrum coins",
    context: "Samos, late seventh century BCE",
    observation: "Two early coins from Lydia with a lion's-paw design were found at a sanctuary on Samos.",
    supports: "These coins reached another place. A recognizable mark could help people identify them.",
    limits: "The finds leave open how the coins reached the sanctuary and which payments they first served.",
  },
] as const;

export type Evidence = (typeof EVIDENCE)[number];
