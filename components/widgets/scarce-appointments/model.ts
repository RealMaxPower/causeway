export const SLOT_COUNT = 2;
export const POSTED_PRICE = 25;

interface Request {
  label: string;
  bid: number;
  arrival: number;
  deadlineHours: number;
}

export const REQUESTS: readonly Request[] = [
  { label: "Buyer A", bid: 45, arrival: 1, deadlineHours: 48 },
  { label: "Buyer B", bid: 80, arrival: 4, deadlineHours: 72 },
  { label: "Buyer C", bid: 32, arrival: 3, deadlineHours: 12 },
  { label: "Buyer D", bid: 60, arrival: 2, deadlineHours: 24 },
];

export const RULES = {
  price: {
    label: "Price",
    compare: (a: Request, b: Request) => b.bid - a.bid,
    explanation: "The highest bids get the appointments. Both buyers pay the same price, halfway between the lowest winning bid and the highest losing bid.",
  },
  queue: {
    label: "Queue",
    compare: (a: Request, b: Request) => a.arrival - b.arrival,
    explanation: "The first two arrivals get the appointments at the posted price. Being able to arrive early decides who gets served.",
  },
  urgency: {
    label: "Urgency rationing",
    compare: (a: Request, b: Request) => a.deadlineHours - b.deadlineHours,
    explanation: "The earliest verified deadlines get the appointments at the posted price. This gives priority to urgency and requires checking each deadline.",
  },
};

export type Rule = keyof typeof RULES;

export function allocate(rule: Rule) {
  const ranked = [...REQUESTS].sort((a, b) => RULES[rule].compare(a, b) || a.arrival - b.arrival);
  const served = ranked.slice(0, SLOT_COUNT);
  const price = rule === "price"
    ? (ranked[SLOT_COUNT - 1].bid + ranked[SLOT_COUNT].bid) / 2
    : POSTED_PRICE;
  return { served, price };
}
