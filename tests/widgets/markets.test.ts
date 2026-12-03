import { expect, it } from "vitest";
import {
  DEFAULT_INPUTS as supplyDemandDefaults,
  compute,
} from "@/components/widgets/supply-demand/model";
import {
  DEFAULT_INPUTS as discoveryDefaults,
  discover,
  matchOrders,
} from "@/components/widgets/price-discovery/model";
import { allocate } from "@/components/widgets/scarce-appointments/model";

it("higher seller costs raise the clearing price while reducing both sides' surplus", () => {
  const before = compute(supplyDemandDefaults);
  const after = compute({ ...supplyDemandDefaults, supplyShift: 20 });
  expect(before).toMatchObject({ eqP: 60, eqQ: 40, cs: 800, ps: 800 });
  expect(after).toMatchObject({ eqP: 70, eqQ: 30, cs: 450, ps: 450 });
});

it("sets the common price using the first unfilled orders as well as the filled ones", () => {
  const book = matchOrders([60, 80, 65], [62, 36, 43]);
  expect(book.demand).toEqual([80, 65, 60]);
  expect(book.supply).toEqual([36, 43, 62]);
  expect(book.quantity).toBe(2);
  expect(book.clearingPrice).toBe(61);
});

it("distinguishes a zero-price trade from an order book that cannot match", () => {
  expect(matchOrders([3], [5])).toMatchObject({ clearingPrice: null, quantity: 0 });
  expect(matchOrders([0, 0], [0])).toMatchObject({ clearingPrice: 0, quantity: 1 });
});

it("keeps the benchmark fixed when noise changes, and keeps order prices nonnegative", () => {
  const inputs = { ...discoveryDefaults, demandShift: -20, traders: 40 };
  const quiet = discover({ ...inputs, infoNoise: 0 });
  const noisy = discover({ ...inputs, infoNoise: 30 });
  expect(quiet.book.clearingPrice).toBe(40);
  expect(noisy.cleanPrice).toBe(quiet.book.clearingPrice);
  expect(noisy.book.clearingPrice).not.toBe(quiet.book.clearingPrice);
  expect(Math.min(...noisy.book.demand, ...noisy.book.supply)).toBe(0);
});

it("allocates the same two slots by bid, arrival, or deadline and charges the stated price", () => {
  const price = allocate("price");
  const queue = allocate("queue");
  const urgency = allocate("urgency");
  expect(price.served.map((buyer) => buyer.label)).toEqual(["Buyer B", "Buyer D"]);
  expect(queue.served.map((buyer) => buyer.label)).toEqual(["Buyer A", "Buyer D"]);
  expect(urgency.served.map((buyer) => buyer.label)).toEqual(["Buyer C", "Buyer D"]);
  expect([price.price, queue.price, urgency.price]).toEqual([52.5, 25, 25]);
});
