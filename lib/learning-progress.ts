import { assessmentId, type ModelSurface } from "./learning";
import { findNode } from "./tracks";

const PREFIX = "causeway.learning.v1:";
const CHANGE_EVENT = "causeway:learning-progress";
const session = new Map<string, string>();

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(PREFIX + key) ?? session.get(key) ?? null;
  } catch {
    return session.get(key) ?? null;
  }
}

/** One key per milestone avoids losing unrelated progress when tabs write concurrently. */
function record(key: string, value = "1"): boolean {
  if (typeof window === "undefined" || read(key) !== null) return false;
  try {
    window.localStorage.setItem(PREFIX + key, value);
  } catch {
    session.set(key, value);
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return true;
}

export function subscribeToLearningProgress(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function recordModelOpen(node: string, surface: ModelSurface): boolean {
  return Boolean(findNode(node) && record(`open:${surface}:${node}`));
}

export function recordModelInteraction(node: string, surface: ModelSurface): boolean {
  return Boolean(findNode(node) && record(`interact:${surface}:${node}`));
}

export function firstAttempt(id: string | null): boolean | null {
  const stored = id ? read(`check:${id}`) : null;
  return stored === "correct" ? true : stored === "review" ? false : null;
}

export function recordFirstAttempt(node: string, key: string, correct: boolean): boolean {
  const id = assessmentId(node, key);
  return Boolean(id && findNode(node) && record(`check:${id}`, correct ? "correct" : "review"));
}

export function recordPlaybookMilestone(milestone: "started" | "completed"): boolean {
  return record(`playbook:${milestone}`);
}
