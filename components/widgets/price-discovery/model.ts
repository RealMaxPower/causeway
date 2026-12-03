/**
 * Price as information (B2).
 *
 * Match single-unit bids and offers at a common price. A fixed random seed
 * lets the learner compare the same simulated orders with and without noise.
 */

const BASE_PRICE = 50;
const HALF_SPREAD = 22; // gives the demand/supply schedules a real slope
const SEED = 0x9e3779b1;

export interface Inputs {
  /** Demand shock: shifts buyer valuations ($). */
  demandShift: number;
  /** Maximum dollar deviation from each unperturbed order. */
  infoNoise: number;
  /** Number of buyers = number of sellers (market depth). */
  traders: number;
}

export const DEFAULT_INPUTS: Inputs = { demandShift: 0, infoNoise: 3, traders: 28 };

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  inputs: Inputs;
}

export const PRESETS: Preset[] = [
  {
    id: "deep",
    name: "Baseline",
    blurb: "Buyers submit bids and sellers submit asking prices. Compare the resulting price with the same orders before the noise was added.",
    inputs: { demandShift: 0, infoNoise: 3, traders: 28 },
  },
  {
    id: "surge",
    name: "Higher bids",
    blurb: "Every buyer bids $18 more than in the baseline. The same sellers now receive a higher clearing price.",
    inputs: { demandShift: 18, infoNoise: 3, traders: 28 },
  },
  {
    id: "thin",
    name: "Fewer traders",
    blurb: "Five buyers and five sellers produce larger steps in the chart. A single order can matter more when there are few other orders to fill.",
    inputs: { demandShift: 0, infoNoise: 3, traders: 5 },
  },
  {
    id: "noisy",
    name: "Noisier orders",
    blurb: "Add more noise to the baseline orders. The clearing price can still end up close to the benchmark, and the mix of trades can change.",
    inputs: { demandShift: 0, infoNoise: 26, traders: 28 },
  },
];

/* -------------------------- Order book -------------------------- */

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface OrderBook {
  /** Bids, sorted high → low. */
  demand: number[];
  /** Asks, sorted low → high. */
  supply: number[];
  clearingPrice: number | null;
  /** Units that actually trade. */
  quantity: number;
}

export function matchOrders(bids: readonly number[], asks: readonly number[]): OrderBook {
  const demand = [...bids].sort((a, b) => b - a);
  const supply = [...asks].sort((a, b) => a - b);
  const pairs = Math.min(demand.length, supply.length);
  let quantity = 0;
  while (quantity < pairs && demand[quantity] >= supply[quantity]) quantity++;

  if (quantity === 0) return { demand, supply, clearingPrice: null, quantity };

  // Both the last matched orders and the first unmatched orders bound the
  // common price. Ties at the boundary can be filled up to the matched count.
  const low = Math.max(supply[quantity - 1], demand[quantity] ?? -Infinity);
  const high = Math.min(demand[quantity - 1], supply[quantity] ?? Infinity);
  return { demand, supply, clearingPrice: (low + high) / 2, quantity };
}

function buildBook(inputs: Inputs, noiseScale: number): OrderBook {
  const n = Math.max(2, Math.round(inputs.traders));
  const rng = mulberry32(SEED);
  const buyerMean = BASE_PRICE + inputs.demandShift;
  const sellerMean = BASE_PRICE;

  const demand: number[] = [];
  const supply: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = 1 - (2 * i) / (n - 1); // +1 … −1
    const bidNoise = (rng() * 2 - 1) * noiseScale;
    const askNoise = (rng() * 2 - 1) * noiseScale;
    demand.push(Math.max(0, buyerMean + HALF_SPREAD * t + bidNoise));
    supply.push(Math.max(0, sellerMean - HALF_SPREAD * t + askNoise));
  }
  return matchOrders(demand, supply);
}

export interface Discovery {
  book: OrderBook;
  /** Clearing price for the same inputs at zero noise. */
  cleanPrice: number | null;
}

export function discover(inputs: Inputs): Discovery {
  const book = buildBook(inputs, inputs.infoNoise);
  const cleanPrice = buildBook(inputs, 0).clearingPrice;
  return { book, cleanPrice };
}

export function formatPrice(n: number): string {
  return `$${n.toFixed(n % 1 === 0 ? 0 : 2)}`;
}
