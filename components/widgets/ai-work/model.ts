export const WORKFLOWS = [
  { id: "automate", label: "Automate routine requests" },
  { id: "assist", label: "Help agents draft replies" },
] as const;

export const WORKLOADS = [
  { id: "steady", label: "Same number of cases" },
  { id: "growing", label: "More cases" },
] as const;

export interface Inputs {
  workflow: (typeof WORKFLOWS)[number]["id"];
  workload: (typeof WORKLOADS)[number]["id"];
}

const WORK = {
  automate: {
    task: "The tool answers routine requests. People handle exceptions, including complaints about automated replies.",
    steady: "Routine cases take fewer staff hours with the same caseload. Some of the time saved goes to checking errors and handling escalations.",
    growing: "Routine cases take fewer staff hours each, and more customers bring more exceptions. Total staff hours depend on how much the workload grows.",
    measure: "Track how many cases are resolved, how often customers return with the same problem, and how much staff time goes to exceptions.",
  },
  assist: {
    task: "Agents review, edit, and send suggested replies. They still decide how to resolve each case.",
    steady: "Faster drafting can free time for complex cases if the time saved exceeds the time spent checking drafts.",
    growing: "More cases can absorb the time saved from drafting. Staffing depends on incoming demand and the number of cases each agent can resolve well.",
    measure: "Compare resolved cases per paid hour, quality reviews, and paid hours as the number of incoming cases changes.",
  },
} as const;

export function compareWork({ workflow, workload }: Inputs) {
  const result = WORK[workflow];
  return { task: result.task, hours: result[workload], measure: result.measure };
}
