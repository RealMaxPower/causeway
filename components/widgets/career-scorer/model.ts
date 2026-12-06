/** Compare hypothetical hiring evidence with the routes a worker can pursue. */
export const SECTORS = [
  { id: "tech", name: "Technology and software", indicator: "Compare hiring for the specific role across employers. Software vendors and companies with internal software teams may hire at different rates." },
  { id: "finance", name: "Finance and banking", indicator: "Separate hiring tied to lending, deal volume, and compliance. The teams can face different workloads at the same bank." },
  { id: "marketing", name: "Advertising and marketing", indicator: "Check whether employers still fund the campaigns or accounts that support the role." },
  { id: "manufacturing", name: "Manufacturing", indicator: "Compare orders, scheduled shifts, and hiring at plants making similar products." },
  { id: "construction", name: "Construction and real estate", indicator: "Check project starts and funded work in the relevant trade. Residential, public, and commercial projects can move differently." },
  { id: "autos", name: "Autos", indicator: "Compare production schedules and hiring across manufacturers, parts suppliers, and dealers." },
  { id: "retail", name: "Retail and hospitality", indicator: "Compare hiring for the same season, location, and kind of employer. Seasonal postings can move even when underlying demand is stable." },
  { id: "professional", name: "Professional services", indicator: "Ask whether hiring depends on signed client work, expected contracts, or replacing departing staff." },
  { id: "energy", name: "Energy", indicator: "Check whether an employer is adding funded projects or responding temporarily to commodity prices." },
  { id: "healthcare", name: "Healthcare", indicator: "Check staffing and vacancies in the relevant specialty and care setting. Clinics and hospitals can face different conditions." },
  { id: "public", name: "Public sector and education", indicator: "Look for approved staffing budgets and authorization to fill vacancies. A posted position can depend on funding approval." },
  { id: "utilities", name: "Utilities", indicator: "Compare maintenance and investment plans with hiring for the role. A stable customer base can coexist with changes in staffing." },
] as const;

export const SIGNALS = [
  { id: "unclear", label: "Evidence is missing" },
  { id: "mixed", label: "Openings rise, hires stay flat" },
  { id: "rising", label: "Both rise" },
  { id: "falling", label: "Both fall" },
] as const;

export interface Inputs {
  sectorId: string;
  signal: (typeof SIGNALS)[number]["id"];
  adjacentRoles: boolean;
  widerArea: boolean;
}

export const DEFAULT_INPUTS: Inputs = {
  sectorId: "tech",
  signal: "unclear",
  adjacentRoles: false,
  widerArea: false,
};

const INTERPRETATION: Record<Inputs["signal"], string> = {
  unclear: "The comparison needs openings and hires for the same sector, area, and periods. Look for current evidence before inferring a hiring change.",
  mixed: "More positions were open at the end of the period. Employers completed the same number of hires during it. Check whether the target employers are filling roles like yours.",
  rising: "Openings and completed hires both increased in this example. Verify the role’s hiring budget, timing, and requirements with the employer.",
  falling: "Openings and completed hires both decreased in this example. Check how broadly the decline applies and whether replacement hiring continues for the role.",
};

export function compareCareerOptions(inputs: Inputs) {
  const sector = SECTORS.find((item) => item.id === inputs.sectorId) ?? SECTORS[0];
  const routes = ["Roles in your sector and current search area"];
  if (inputs.adjacentRoles) routes.push("Adjacent roles that use a skill you have verified");
  if (inputs.widerArea) routes.push("Same-sector roles available remotely or in another feasible area");
  return { sector, interpretation: INTERPRETATION[inputs.signal], routes };
}
