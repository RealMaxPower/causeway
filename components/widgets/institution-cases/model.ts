export const INSTITUTIONS = [
  { id: "imf", name: "IMF", role: "The IMF provides financing to member countries facing external payment needs." },
  { id: "world-bank", name: "World Bank", role: "The World Bank finances development and supports the design of projects." },
  { id: "bis", name: "BIS", role: "The BIS supports cooperation among central banks and hosts committees such as the Basel Committee." },
  { id: "wto", name: "WTO", role: "The WTO administers trade agreements and provides a process for disputes among members." },
] as const;

export type Institution = (typeof INSTITUTIONS)[number];

interface Case {
  id: string;
  label: string;
  request: string;
  answer: Institution["id"];
  explanation: string;
  hint: string;
}

export const CASES: Case[] = [
  {
    id: "payments",
    label: "Foreign payments",
    request: "A member country is running short of foreign currency and seeks financing to help meet payments abroad while it adjusts its policies.",
    answer: "imf",
    explanation: "The IMF can help cover a country’s external financing gap. Any arrangement depends on its financing needs, policies, and applicable lending terms.",
    hint: "Look for financing to address a country-wide shortage of foreign currency.",
  },
  {
    id: "water",
    label: "Water infrastructure",
    request: "A government wants financing and technical help for a multi-year program to extend clean water and sanitation to underserved towns.",
    answer: "world-bank",
    explanation: "The World Bank can finance long-term development and provide advice on project design. The country’s circumstances affect which financing is available.",
    hint: "Look for long-term development finance and help designing the project.",
  },
  {
    id: "supervision",
    label: "Bank supervision",
    request: "Central banks and bank supervisors want a forum to agree on common minimum standards for the loss-absorbing funds banks should hold.",
    answer: "bis",
    explanation: "The Basel Committee, hosted by the BIS, develops common standards. Authorities implement them through laws or regulations in their own jurisdictions.",
    hint: "Look for a forum for central banks and bank supervisors to coordinate.",
  },
  {
    id: "dispute",
    label: "Trade dispute",
    request: "One government says a trading partner charges its shipments a higher tariff than it charges comparable goods from other members. It wants a ruling under the multilateral trade rules.",
    answer: "wto",
    explanation: "Members can seek consultations and request a WTO panel under its dispute rules. The path after a ruling depends on the case and any appeal arrangements.",
    hint: "Look for a member-to-member process governed by trade agreements.",
  },
];

export function evaluate(scenario: Case, selection: Institution) {
  const correct = selection.id === scenario.answer;
  return {
    correct,
    explanation: correct ? scenario.explanation : selection.role + " " + scenario.hint,
  };
}
