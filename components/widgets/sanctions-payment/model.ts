export const PAYMENT_CASES = [
  {
    id: "settle",
    label: "No applicable prohibition",
    review: "The correspondent finds no applicable restriction. Assume the sending bank has sufficient funds.",
    title: "Payment settles",
    outcome: "The correspondent debits the sending bank’s balance and credits the receiving bank’s balance. The receiving bank credits the supplier.",
  },
  {
    id: "block",
    label: "Blocking required",
    review: "A blocked party has a property interest in the funds. The applicable rule requires blocking and no authorization applies.",
    title: "Funds are frozen",
    outcome: "The correspondent holds the funds in a blocked account. The receiving bank does not receive the payment. Ownership does not transfer to the bank or government.",
  },
  {
    id: "reject",
    label: "Prohibited, no blocking required",
    review: "The rule prohibits the payment, and no party has a property interest that the bank is required to block. No authorization applies.",
    title: "Payment is rejected",
    outcome: "The correspondent returns the funds to the sender. The receiving bank does not receive the payment, and the correspondent does not freeze the funds.",
  },
] as const;
