export const MECHANISMS = {
  spillover: "Externality",
  shared: "Public good",
  information: "Asymmetric information",
  power: "Market power",
};

export type Mechanism = keyof typeof MECHANISMS;

interface Case {
  id: string;
  title: string;
  prompt: string;
  mechanism: Mechanism;
  hint: string;
  explanation: string;
}

export const CASES: readonly Case[] = [
  {
    id: "runoff",
    title: "Factory runoff",
    prompt: "A factory can save money by discharging waste into a river. Downstream households pay to clean the water. The waste disposal price leaves out that cleanup cost.",
    mechanism: "spillover",
    hint: "Who pays for the damage, and were they part of the disposal deal?",
    explanation: "The cost spills onto households outside the deal. A charge tied to measured harm could make the factory account for more of the cost. The charge depends on how well harm can be measured.",
  },
  {
    id: "siren",
    title: "Flood siren",
    prompt: "Everyone in the siren's range can hear an alert without reducing anyone else's ability to hear it. A voluntary fund for the siren falls short when households count on others to pay.",
    mechanism: "shared",
    hint: "Can the operator restrict the same alert to paying households? Does one household hearing it use it up?",
    explanation: "People who do not pay can still benefit, and one listener leaves the alert available to others. Funding the siren collectively could address the shortfall. Its usefulness still depends on coverage and upkeep.",
  },
  {
    id: "laptop",
    title: "Used laptop",
    prompt: "Sellers know their laptops' battery life. Buyers cannot verify it before paying, so they offer a price based on average condition. Owners of long-lasting laptops turn it down.",
    mechanism: "information",
    hint: "What can the seller check that a buyer cannot check before leaving an offer?",
    explanation: "Buyers discount offers when they cannot judge quality, which can drive better products out. A reliable battery test could help separate them. The test must predict the problem buyers care about.",
  },
  {
    id: "broadband",
    title: "Local broadband",
    prompt: "The only broadband provider in an area raises its fee. Most subscribers stay because switching would mean losing broadband, and it is expensive for a rival to build a network.",
    mechanism: "power",
    hint: "What prevents customers from responding to the higher fee by taking their business elsewhere?",
    explanation: "Few substitutes let the seller keep customers despite a price increase. Lowering barriers for rivals could help if a second provider can enter at a workable cost.",
  },
];
