export const INSTRUMENTS = [
  { id: "deposit", label: "Bank deposit" },
  { id: "cbdc", label: "Retail CBDC" },
  { id: "stablecoin", label: "Reserve-backed stablecoin" },
] as const;

export const STEPS = [
  { id: "pay", label: "Receive payment" },
  { id: "convert", label: "Move to a bank account" },
] as const;

export interface Inputs {
  instrument: (typeof INSTRUMENTS)[number]["id"];
  step: (typeof STEPS)[number]["id"];
}

const PAYMENTS = {
  deposit: {
    issuer: "Commercial bank",
    data: "In this example the bank records the transfer and can link it to both accounts.",
    pay: {
      movement: "Both parties use the same bank. It reduces the buyer’s deposit by 40 and increases the shop’s deposit by 40.",
      condition: "Both accounts must be available for transfers. The shop holds a claim on the bank once credited.",
    },
    convert: {
      movement: "The 40 units already sit in the shop’s bank account.",
      condition: "The shop can use the deposit for bills subject to the bank’s account and payment terms.",
    },
  },
  cbdc: {
    issuer: "Central bank",
    data: "In this design the wallet provider can connect the payment to a customer. The central bank’s system records transaction references without customer names.",
    pay: {
      movement: "The buyer transfers 40 digital units to the shop’s wallet. The shop now holds a claim on the central bank.",
      condition: "The shop accepts this wallet under the assumed design. The wallet provider delivers the service.",
    },
    convert: {
      movement: "This design lets the shop exchange 40 wallet units for a 40-unit bank deposit. The shop now holds a claim on its commercial bank.",
      condition: "Conversion at face value is part of this design and depends on the bank and wallet connection being available.",
    },
  },
  stablecoin: {
    issuer: "Private token issuer",
    data: "The public ledger shows wallet addresses and amounts. A broker can link its own customer’s account to a transaction.",
    pay: {
      movement: "The public ledger records a transfer of 40 tokens to the shop. Each token targets a value of one currency unit.",
      condition: "The issuer holds reserves for redemption. Its terms determine who can redeem tokens with the issuer.",
    },
    convert: {
      movement: "The shop sells its 40 tokens to a broker for a bank deposit. The deposit amount depends on the broker’s quote and fees.",
      condition: "Direct redemption is limited to eligible customers in this example. The shop needs a broker willing to buy the tokens.",
    },
  },
} as const;

export function tracePayment({ instrument, step }: Inputs) {
  const selected = PAYMENTS[instrument];
  return { issuer: selected.issuer, data: selected.data, ...selected[step] };
}
