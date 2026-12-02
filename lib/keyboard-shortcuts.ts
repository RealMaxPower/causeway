"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "causeway.single-key-shortcuts.v1";
const CHANGE_EVENT = "causeway:single-key-shortcuts";
let sessionPreference: boolean | null = null;

export function singleKeyShortcutsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  if (sessionPreference !== null) return sessionPreference;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

function setEnabled(enabled: boolean) {
  sessionPreference = enabled;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
    sessionPreference = null;
  } catch {
    // The control still works for this page when persistent storage is unavailable.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      sessionPreference = null;
      notify();
    }
  };
  window.addEventListener(CHANGE_EVENT, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSingleKeyShortcuts() {
  const enabled = useSyncExternalStore(subscribe, singleKeyShortcutsEnabled, () => true);
  return [enabled, setEnabled] as const;
}
