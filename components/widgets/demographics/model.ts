/** Stylized age profiles for comparing assumptions without a calendar timeline. */
export interface Inputs {
  tfr: number;
  halfSurvivalAge: number;
  addedAdults: number;
}

export const DEFAULT_INPUTS: Inputs = { tfr: 2.1, halfSurvivalAge: 80, addedAdults: 0 };

export const FIELDS = [
  { key: "tfr", label: "Fertility", unit: "births per woman", min: 1, max: 4, step: 0.1 },
  { key: "halfSurvivalAge", label: "Age at half survival", unit: "years", min: 60, max: 90, step: 1 },
  { key: "addedAdults", label: "Added residents aged 20–45", unit: "per 100 starting residents", min: 0, max: 6, step: 0.5 },
] as const;

const LOWER_FERTILITY = { ...DEFAULT_INPUTS, tfr: 1.3 };

export const PRESETS = [
  { id: "starting", name: "Starting profile", inputs: DEFAULT_INPUTS },
  { id: "aging", name: "Lower fertility", inputs: LOWER_FERTILITY },
  { id: "young", name: "Higher fertility", inputs: { ...DEFAULT_INPUTS, tfr: 4 } },
  { id: "migration", name: "Add working-age adults", inputs: { ...LOWER_FERTILITY, addedAdults: 4 } },
];

const WORKING_AGE = 15;
const OLDER_AGE = 65;
const LAST_AGE = 100;
const FIRST_ADDED_AGE = 20;
const LAST_ADDED_AGE = 45;

const AGE_BANDS = [
  [0, 9],
  [10, WORKING_AGE - 1],
  [WORKING_AGE, 19],
  [20, 29],
  [30, 39],
  [40, 49],
  [50, 59],
  [60, OLDER_AGE - 1],
  [OLDER_AGE, 69],
  [70, 79],
  [80, LAST_AGE],
] as const;

type Group = "young" | "working" | "older";
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function compute({ tfr, halfSurvivalAge, addedAdults }: Inputs) {
  // Approximate the long-run mix of birth cohorts with a 30-year generation.
  const growth = Math.log(tfr / 2.1) / 30;
  const base = Array.from({ length: LAST_AGE + 1 }, (_, age) => {
    const survival = 1 / (1 + Math.exp((age - halfSurvivalAge) / 7));
    return survival * Math.exp(-growth * age);
  });

  const addedPerAge = sum(base) * (addedAdults / 100) / (LAST_ADDED_AGE - FIRST_ADDED_AGE + 1);
  const ages = base.map((count, age) =>
    age >= FIRST_ADDED_AGE && age <= LAST_ADDED_AGE ? count + addedPerAge : count,
  );
  const population = sum(ages);
  const share = (first: number, last: number) => 100 * sum(ages.slice(first, last + 1)) / population;
  const youngShare = share(0, WORKING_AGE - 1);
  const workShare = share(WORKING_AGE, OLDER_AGE - 1);
  const olderShare = share(OLDER_AGE, LAST_AGE);

  const bands = AGE_BANDS.map(([first, last]) => {
    const group: Group = first < WORKING_AGE ? "young" : first < OLDER_AGE ? "working" : "older";
    return { label: last === LAST_AGE ? first + "+" : first + "–" + last, group, share: share(first, last) };
  });

  return {
    bands,
    youngShare,
    workShare,
    olderShare,
    dependencyRatio: 100 * (youngShare + olderShare) / workShare,
    oldAgeDependency: 100 * olderShare / workShare,
    supportRatio: workShare / olderShare,
  };
}
