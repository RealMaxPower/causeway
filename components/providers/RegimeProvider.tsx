"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { RegimeEvidence, RegimeSnapshot } from "@/lib/regime-context";
import {
  DEFAULT_REGIME, PRESETS, loadRegimeState, normaliseRegime, saveRegime,
  type RegimeInputs, type StorageStatus,
} from "@/lib/regime-store";
import {
  generateId, loadScenariosState, MAX_SCENARIOS, MAX_SCENARIO_NAME_LENGTH, normaliseScenarios, saveScenarios,
  type RegimeScenario, type SharedRegime,
} from "@/lib/regime-scenarios";

export interface RegimeContextValue extends RegimeSnapshot {
  ready: boolean;
  setInputs: (next: RegimeInputs) => void;
  patch: (delta: Partial<RegimeInputs>) => void;
  applyPreset: (presetId: string) => void;
  reset: () => void;
  presetId: string;
  shared: SharedRegime | null;
  previewShared: (next: SharedRegime | null) => void;
  adoptShared: () => boolean;
  storageStatus: StorageStatus;
  scenarios: RegimeScenario[];
  pinCurrent: (name: string) => RegimeScenario;
  applyScenario: (id: string) => void;
  deleteScenario: (id: string) => void;
  renameScenario: (id: string, name: string) => void;
  reorderScenarios: (orderedIds: string[]) => void;
  replaceScenarios: (next: RegimeScenario[]) => void;
}

interface LabState extends RegimeSnapshot {
  shared: SharedRegime | null;
  scenarios: RegimeScenario[];
  inputsStorage: StorageStatus;
  scenariosStorage: StorageStatus;
  ready: boolean;
}

const RegimeContext = createContext<RegimeContextValue | null>(null);
const INITIAL_STATE: LabState = {
  inputs: DEFAULT_REGIME, shared: null, scenarios: [],
  inputsStorage: "available", scenariosStorage: "available", ready: false,
};

export function RegimeProvider({ children }: { children: ReactNode }) {
  // Deterministic SSR; refs make multiple event updates use the latest state.
  // Persistence runs only in explicit actions, never inside a React state updater.
  const [state, setState] = useState<LabState>(INITIAL_STATE);
  const current = useRef(state);
  const update = useCallback((delta: Partial<LabState>) => {
    current.current = { ...current.current, ...delta };
    setState(current.current);
  }, []);

  useEffect(() => {
    const stored = loadRegimeState();
    const pinned = loadScenariosState();
    update({ inputs: stored.inputs, evidence: stored.evidence, scenarios: pinned.scenarios,
      inputsStorage: stored.status, scenariosStorage: pinned.status, ready: true });
  }, [update]);

  const setSnapshot = useCallback((inputs: RegimeInputs, evidence?: RegimeEvidence) => {
    const state = current.current;
    if (state.shared) {
      update({ shared: { ...state.shared, inputs, evidence } });
    } else {
      update({ inputs, evidence, inputsStorage: saveRegime(inputs, evidence) ? "available" : "unavailable" });
    }
  }, [update]);

  const setInputs = useCallback((next: RegimeInputs) => {
    const state = current.current;
    setSnapshot(normaliseRegime(next), (state.shared ?? state).evidence);
  }, [setSnapshot]);

  const patch = useCallback((delta: Partial<RegimeInputs>) => {
    const state = current.current;
    setInputs({ ...(state.shared?.inputs ?? state.inputs), ...delta });
  }, [setInputs]);

  const applyPreset = useCallback((id: string) => {
    const preset = PRESETS.find((item) => item.id === id);
    if (preset) setSnapshot(preset.inputs);
  }, [setSnapshot]);

  const reset = useCallback(() => setSnapshot(DEFAULT_REGIME), [setSnapshot]);
  const previewShared = useCallback((shared: SharedRegime | null) => update({ shared }), [update]);
  const adoptShared = useCallback(() => {
    const shared = current.current.shared;
    if (!shared) return false;
    if (!saveRegime(shared.inputs, shared.evidence)) {
      update({ inputsStorage: "unavailable" });
      return false;
    }
    update({ inputs: shared.inputs, evidence: shared.evidence, shared: null, inputsStorage: "available" });
    return true;
  }, [update]);

  const persistScenarios = useCallback((scenarios: RegimeScenario[]) => {
    update({ scenarios, scenariosStorage: saveScenarios(scenarios) ? "available" : "unavailable" });
  }, [update]);

  const pinCurrent = useCallback((name: string): RegimeScenario => {
    const state = current.current;
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Scenario name cannot be empty.");
    if (trimmed.length > MAX_SCENARIO_NAME_LENGTH) throw new Error(`Use at most ${MAX_SCENARIO_NAME_LENGTH} characters for a scenario name.`);
    if (!state.ready) throw new Error("Saved scenarios are still loading.");
    if (state.scenarios.length >= MAX_SCENARIOS) throw new Error(`At most ${MAX_SCENARIOS} pinned scenarios.`);
    const now = new Date().toISOString();
    const snapshot = state.shared ?? state;
    const scenario = { id: generateId(), name: trimmed,
      inputs: snapshot.inputs, ...(snapshot.evidence ? { evidence: snapshot.evidence } : {}),
      createdAt: now, lastUsedAt: now };
    persistScenarios([scenario, ...state.scenarios]);
    return scenario;
  }, [persistScenarios]);

  const applyScenario = useCallback((id: string) => {
    const scenarios = current.current.scenarios;
    const scenario = scenarios.find((item) => item.id === id);
    if (!scenario) return;
    setSnapshot(scenario.inputs, scenario.evidence);
    const now = new Date().toISOString();
    persistScenarios(scenarios.map((item) => item.id === id ? { ...item, lastUsedAt: now } : item));
  }, [persistScenarios, setSnapshot]);

  const deleteScenario = useCallback((id: string) => {
    persistScenarios(current.current.scenarios.filter((item) => item.id !== id));
  }, [persistScenarios]);

  const renameScenario = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (trimmed && trimmed.length <= MAX_SCENARIO_NAME_LENGTH) persistScenarios(current.current.scenarios.map((item) =>
      item.id === id ? { ...item, name: trimmed } : item));
  }, [persistScenarios]);

  const reorderScenarios = useCallback((ids: string[]) => {
    const byId = new Map(current.current.scenarios.map((item) => [item.id, item]));
    const ordered: RegimeScenario[] = [];
    for (const id of ids) {
      const scenario = byId.get(id);
      if (scenario) { ordered.push(scenario); byId.delete(id); }
    }
    persistScenarios([...ordered, ...byId.values()]);
  }, [persistScenarios]);

  const replaceScenarios = useCallback((next: RegimeScenario[]) => {
    const parsed = normaliseScenarios(next);
    if (parsed.length !== next.length) throw new Error("Invalid scenarios cannot replace saved work.");
    if (!saveScenarios(parsed)) {
      update({ scenariosStorage: "unavailable" });
      throw new Error("Couldn't save the imported scenarios. Your existing pins were kept. Try again when browser storage is available.");
    }
    update({ scenarios: parsed, scenariosStorage: "available" });
  }, [update]);

  const { inputs, evidence } = state.shared ?? state;
  const storageStatus = [state.inputsStorage, state.scenariosStorage].includes("unavailable")
    ? "unavailable" : [state.inputsStorage, state.scenariosStorage].includes("invalid") ? "invalid" : "available";
  return <RegimeContext.Provider value={{ inputs, evidence, ready: state.ready, presetId: matchPreset(inputs),
    shared: state.shared, previewShared, adoptShared, storageStatus, scenarios: state.scenarios,
    setInputs, patch, applyPreset, reset, pinCurrent, applyScenario, deleteScenario,
    renameScenario, reorderScenarios, replaceScenarios }}>{children}</RegimeContext.Provider>;
}

export function useRegime(): RegimeContextValue | null {
  return useContext(RegimeContext);
}

function matchPreset(inputs: RegimeInputs): string {
  return PRESETS.find((preset) => (Object.keys(inputs) as (keyof RegimeInputs)[])
    .every((key) => Math.abs(preset.inputs[key] - inputs[key]) < 0.05))?.id ?? "";
}
