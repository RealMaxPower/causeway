export const SCENARIOS = [
  {
    name: "People between jobs",
    evidence: "Vacancies and hiring are steady. Recent job leavers are interviewing and employers take time to fill openings.",
    interpretation: "This points to frictional unemployment. Matches can take time even when suitable jobs are available.",
  },
  {
    name: "Jobs and skills mismatch",
    evidence: "Employers are hiring, but most openings require a certification the job seekers do not have.",
    interpretation: "This points to structural unemployment. A paid training route or access to different employers could help workers qualify for available jobs.",
  },
  {
    name: "Orders and hiring fall",
    evidence: "Orders fall across several industries. Firms cancel vacancies and lay off workers who could do the same jobs when sales recover.",
    interpretation: "This points to cyclical unemployment. A recovery in spending could make it profitable to hire again.",
  },
] as const;

export const OUTCOMES = {
  baseline: "Starting counts",
  hired: "Five find jobs",
  exit: "Five stop searching",
};

export type Outcome = keyof typeof OUTCOMES;

export function compute(outcome: Outcome) {
  const hired = outcome === "hired" ? 5 : 0;
  const exit = outcome === "exit" ? 5 : 0;
  const employed = 90 + hired;
  const unemployed = 10 - hired - exit;
  const outside = 20 + exit;
  const laborForce = employed + unemployed;
  const population = laborForce + outside;

  return {
    employed, unemployed, outside, laborForce, population,
    unemploymentRate: 100 * unemployed / laborForce,
    participationRate: 100 * laborForce / population,
  };
}
