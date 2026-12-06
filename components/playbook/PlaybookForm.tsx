"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Dialog } from "@base-ui/react/dialog";
import {
  MAX_REASONING_LENGTH,
  PLAYBOOK_AXES,
  PLAYBOOK_AXIS_KEYS,
  REASONING_FIELDS,
  REASONING_KEYS,
  buildCsv,
  buildMailto,
  decodeShareable,
  emptyState,
  encodeShareable,
  isCompletePlaybook,
  isReasoned,
  loadSavedState,
  saveState,
  withoutWriting,
  type PlaybookAxis,
  type PlaybookState,
  type ReasoningField,
} from "@/lib/playbook";
import { explainDecision } from "@/lib/playbook-guidance";
import { decodePlaybookScenario, describeStress, type PlaybookScenario } from "@/lib/playbook-scenario";
import { buildShareUrl } from "@/lib/regime-scenarios";
import { ScenarioEvidence } from "@/components/lab/ScenarioEvidence";
import { track } from "@/lib/analytics";
import { recordPlaybookMilestone } from "@/lib/learning-progress";
import { PlaybookSummary } from "./PlaybookSummary";
import styles from "./playbook.module.css";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

const readHash = () => window.location.hash;
const serverHash = () => null;

function clearSharedUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("state");
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (fragment.has("state") || fragment.has("scenario")) {
    fragment.delete("state");
    fragment.delete("scenario");
    url.hash = fragment.toString();
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  // replaceState updates Next's query hooks, but does not emit hashchange.
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

const UNSAVED_MESSAGE = "Changes are only available in this tab because browser storage is unavailable or full. Save a share link or download your playbook before leaving.";

export function PlaybookForm() {
  const searchParams = useSearchParams();
  const hash = useSyncExternalStore<string | null>(subscribeToHash, readHash, serverHash);
  const fragment = new URLSearchParams((hash ?? "").slice(1));
  const sharedValues = [...searchParams.getAll("state"), ...fragment.getAll("state")];
  const scenarioValues = fragment.getAll("scenario");
  const preview = sharedValues.length === 1 && !scenarioValues.length ? decodeShareable(sharedValues[0]) : null;
  const incomingScenario = scenarioValues.length === 1 && !sharedValues.length ? decodePlaybookScenario(scenarioValues[0]) : null;
  const invalidShare = sharedValues.length > 0 && !preview;
  const invalidScenario = scenarioValues.length > 0 && !incomingScenario && !invalidShare;
  const [ownedState, setOwnedState] = useState<PlaybookState>(emptyState());
  const state = preview ?? ownedState;
  const [hydrated, setHydrated] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [includeWriting, setIncludeWriting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reading never writes: a shared preview and corrupt storage must leave
  // existing saved bytes untouched until the user edits or imports.
  useEffect(() => {
    const saved = loadSavedState();
    /* eslint-disable react-hooks/set-state-in-effect */
    setOwnedState(saved.state);
    setStorageWarning(saved.status === "unavailable" ? UNSAVED_MESSAGE :
      saved.status === "invalid" ? "Your saved playbook could not be read. It has not been changed. Editing or importing a playbook will replace the unreadable data." : null);
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  function update<K extends keyof PlaybookState>(
    key: K,
    value: PlaybookState[K],
  ) {
    if (preview) return;
    const next = { ...ownedState, [key]: value, lastEditedAt: new Date().toISOString() };
    const saved = saveState(next);
    setOwnedState(next);
    setStorageWarning(saved ? null : UNSAVED_MESSAGE);
    setShareUrl(null);
    if (invalidShare || invalidScenario) clearSharedUrl();
    if (saved && (Object.hasOwn(PLAYBOOK_AXES, key) || key === "reasoning")) {
      if (recordPlaybookMilestone("started")) track("playbook_started");
      if (isCompletePlaybook(next) && !isCompletePlaybook(ownedState) && recordPlaybookMilestone("completed")) {
        track("playbook_completed");
      }
    }
  }

  const shareState = includeWriting ? state : withoutWriting(state);

  function buildPlaybookLink() {
    try {
      return `${window.location.origin}/playbook#state=${encodeShareable(shareState)}`;
    } catch {
      showToast("This playbook is too long for a share link. Download a CSV to keep a full copy.");
      return null;
    }
  }

  async function handleShare() {
    const url = buildPlaybookLink();
    if (!url) return;
    setShareUrl(url);
    try {
      await navigator.clipboard.writeText(url);
      showToast("Share link copied to clipboard.");
      track("playbook_shared");
    } catch {
      showToast("Automatic copying is unavailable. Select and copy the share URL below.");
    }
  }

  function adoptScenario() {
    if (!incomingScenario) return;
    const next = { ...ownedState, scenario: incomingScenario, lastEditedAt: new Date().toISOString() };
    if (!saveState(next)) {
      setStorageWarning("The scenario could not be saved. Keep this link and try again when browser storage is available.");
      return;
    }
    setOwnedState(next);
    setStorageWarning(null);
    setShareUrl(null);
    clearSharedUrl();
    showToast("Scenario saved to your Playbook.");
  }

  function importPreview() {
    if (!preview) return;
    if (!saveState(preview)) {
      setStorageWarning("The shared playbook could not be saved. Your existing saved playbook has not been replaced. Keep this link and try again when browser storage is available.");
      return;
    }
    setOwnedState(preview);
    setStorageWarning(null);
    setShareUrl(null);
    clearSharedUrl();
    showToast("Shared playbook imported. Your edits will now save in this browser.");
  }

  function keepOwnedPlaybook() {
    setShareUrl(null);
    clearSharedUrl();
  }

  function handlePrint() {
    track("playbook_printed");
    window.print();
  }

  function handleEmail() {
    const url = buildPlaybookLink();
    if (url) {
      track("playbook_emailed");
      window.location.href = buildMailto(shareState, url);
    }
  }

  function handleCsv() {
    track("playbook_csv");
    const csv = buildCsv(state);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "causeway-playbook.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Playbook downloaded as CSV.");
  }

  function confirmReset() {
    setResetOpen(false);
    const next = emptyState();
    setOwnedState(next);
    setShareUrl(null);
    const saved = saveState(next);
    setStorageWarning(saved ? null : "Reset only applies in this tab because browser storage is unavailable or full. Previously saved answers may return after reload.");
    clearSharedUrl();
    showToast(saved ? "Playbook cleared." : "Playbook cleared in this tab only.");
  }

  if (!hydrated || hash === null) {
    return (
      <div className={styles.skeleton}>Loading your playbook…</div>
    );
  }

  return (
    <Dialog.Root open={resetOpen} onOpenChange={setResetOpen} disablePointerDismissal>
      {preview && (
        <section className={styles.notice} aria-labelledby="shared-playbook-title">
          <h2 id="shared-playbook-title">Shared playbook preview</h2>
          <p>Your saved playbook is unchanged. Importing this copy replaces your saved answers and notes. Import it to make edits, or return to your own playbook.</p>
          <div className={styles.actions}>
            <button type="button" className={`${styles.action} ${styles.actionPrimary}`} onClick={importPreview}>Import shared playbook</button>
            <button type="button" className={styles.action} onClick={keepOwnedPlaybook}>Keep my playbook</button>
          </div>
        </section>
      )}
      {invalidShare && (
        <div className={styles.notice} role="alert">
          <p>This shared playbook could not be read. Your saved playbook is unchanged.</p>
          <button type="button" className={styles.action} onClick={keepOwnedPlaybook}>Dismiss shared link</button>
        </div>
      )}
      {invalidScenario && (
        <div className={styles.notice} role="alert">
          <p>This scenario link could not be read. Your saved playbook is unchanged.</p>
          <button type="button" className={styles.action} onClick={keepOwnedPlaybook}>Dismiss scenario link</button>
        </div>
      )}
      {incomingScenario && (
        <section className={styles.notice} aria-labelledby="incoming-scenario-title">
          <h2 id="incoming-scenario-title">Lab scenario preview</h2>
          <ScenarioContext scenario={incomingScenario} />
          <p>Saving the scenario updates the context for your decisions and keeps your answers and writing.</p>
          <div className={styles.actions}>
            <button type="button" className={`${styles.action} ${styles.actionPrimary}`} onClick={adoptScenario}>Use scenario in Playbook</button>
            <button type="button" className={styles.action} onClick={keepOwnedPlaybook}>Keep my current scenario</button>
          </div>
        </section>
      )}
      {storageWarning && <p className={styles.notice} role="alert">{storageWarning}</p>}
      <div className={styles.actions}>
        <button type="button" className={`${styles.action} ${styles.actionPrimary}`} onClick={handlePrint}>
          Print playbook
        </button>
        <button type="button" className={styles.action} onClick={handleShare}>
          Share link
        </button>
        <button type="button" className={styles.action} onClick={handleEmail}>
          Email to self
        </button>
        <button type="button" className={styles.action} onClick={handleCsv}>
          Download CSV
        </button>
        <Dialog.Trigger className={styles.action} disabled={!!preview}>
          Reset
        </Dialog.Trigger>
        <Link href="/tracks/H" className={styles.action}>
          Re-read Track H →
        </Link>
      </div>
      <div className={styles.sharingNote}>
        <label>
          <input type="checkbox" checked={includeWriting} onChange={(event) => {
            setIncludeWriting(event.target.checked);
            setShareUrl(null);
          }} />{" "}
          Include my reasoning and notes in share links and email
        </label>
        <p>Share links contain your choices and scenario. Anyone with a link can read what it includes.</p>
      </div>
      {toast && <div className={styles.toast} role="status">{toast}</div>}
      {shareUrl && (
        <div className={styles.notice}>
          <label htmlFor="playbook-share-url">Share URL</label>
          <input id="playbook-share-url" className={styles.shareUrl} value={shareUrl} readOnly onFocus={(event) => event.currentTarget.select()} onClick={(event) => event.currentTarget.select()} />
        </div>
      )}

      <section className={styles.scenarioContext} aria-labelledby="current-scenario-title">
        <h2 id="current-scenario-title">Decision scenario</h2>
        {state.scenario ? (
          <>
            <ScenarioContext scenario={state.scenario} />
            <div className={styles.actions}>
              <Link className={styles.action} href={buildShareUrl(state.scenario.inputs, "Playbook scenario", "", state.scenario.evidence)}>Open scenario in Lab →</Link>
              {!preview && <button type="button" className={styles.action} onClick={() => update("scenario", undefined)}>Clear scenario</button>}
            </div>
          </>
        ) : <p>Use a <Link href="/lab">Lab scenario</Link> to bring its inputs into your decisions.</p>}
      </section>

      <form onSubmit={(event) => event.preventDefault()}>
        <fieldset className={styles.form} disabled={!!preview} aria-label="Playbook answers">
          {PLAYBOOK_AXIS_KEYS.map((axis) => (
            <AxisBlock key={axis} axis={axis} state={state} onChoice={update} onReasoning={(key, value) =>
              update("reasoning", { ...state.reasoning, [axis]: { ...state.reasoning?.[axis], [key]: value } })
            } />
          ))}
          <NotesBlock value={state.notes} onChange={(v) => update("notes", v)} />
        </fieldset>
      </form>

      <PlaybookSummary state={state} />

      <ConfirmDialog
        title="Clear all answers?"
        body="Your eight axes and notes will be reset. This also clears the reasoning and saved scenario from this browser."
        confirmLabel="Clear playbook"
        onConfirm={confirmReset}
      />
    </Dialog.Root>
  );
}

function ScenarioContext({ scenario }: { scenario: PlaybookScenario }) {
  return <>
    <ScenarioEvidence snapshot={scenario} expanded />
    {scenario.stress && <p className={styles.stressCase}>{describeStress(scenario.stress)}</p>}
  </>;
}

interface ConfirmDialogProps {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog.Portal>
      <Dialog.Backdrop className={styles.dialogOverlay} />
      <Dialog.Viewport className={styles.dialogViewport}>
        <Dialog.Popup className={styles.dialogCard} aria-modal="true" initialFocus={cancelRef}>
          <Dialog.Title className={styles.dialogTitle}>
            {title}
          </Dialog.Title>
          <Dialog.Description className={styles.dialogBody}>
            {body}
          </Dialog.Description>
          <div className={styles.dialogActions}>
            <Dialog.Close
              ref={cancelRef}
              className={styles.action}
            >
              Cancel
            </Dialog.Close>
            <button
              type="button"
              className={`${styles.action} ${styles.actionPrimary}`}
              onClick={onConfirm}
            >
              {confirmLabel}
            </button>
          </div>
        </Dialog.Popup>
      </Dialog.Viewport>
    </Dialog.Portal>
  );
}

interface AxisBlockProps {
  axis: PlaybookAxis;
  state: PlaybookState;
  onChoice: <K extends PlaybookAxis>(axis: K, value: PlaybookState[K]) => void;
  onReasoning: (key: ReasoningField, value: string) => void;
}

const REASONING_PROMPTS: Record<ReasoningField, string> = {
  exposure: "What would be affected?",
  assumptions: "What would have to hold?",
  consequences: "What do you expect to happen?",
  stress: "What adverse change did you test?",
  rationale: "Why choose this option?",
  revisit: "What change would bring you back to this decision?",
};

function AxisBlock({ axis, state, onChoice, onReasoning }: AxisBlockProps) {
  const groupName = useId();
  const legendId = useId();
  const { title, node, lesson, options } = PLAYBOOK_AXES[axis];
  const value = state[axis];
  const reasoning = state.reasoning?.[axis];
  const answered = value !== null;
  const cls = `${styles.axis} ${answered ? styles.axisAnswered : ""}`;

  return (
    <fieldset className={cls} aria-labelledby={legendId}>
      <div className={styles.axisHead}>
        <legend id={legendId} className={styles.axisTitle}>
          {title}
        </legend>
        <div className={styles.axisNodeRef}>
          <Link href={`/nodes/${node}`}>{node} · {lesson} →</Link>
        </div>
      </div>
      <div className={styles.options}>
        {options.map((opt) => {
          const isSel = value === opt.value;
          return (
            <label
              key={opt.value}
              className={`${styles.option} ${isSel ? styles.optionSelected : ""}`}
            >
              <input
                type="radio"
                name={groupName}
                value={opt.value}
                checked={isSel}
                onChange={() => onChoice(axis, opt.value)}
              />
              <span className={styles.optionLabel}>{opt.label}</span>
            </label>
          );
        })}
      </div>
      {answered && (
        <details className={styles.reasoning}>
          <summary>{isReasoned(reasoning) ? "Review your reasoning" : "Add your reasoning"}</summary>
          <p>{explainDecision(axis, state)}</p>
          <div className={styles.reasoningFields}>
            {REASONING_KEYS.map((key) => (
              <label key={key}>
                {REASONING_FIELDS[key]}
                <textarea className={styles.notesField} value={reasoning?.[key] ?? ""} rows={2}
                  placeholder={REASONING_PROMPTS[key]} maxLength={MAX_REASONING_LENGTH}
                  onChange={(event) => onReasoning(key, event.target.value)} />
              </label>
            ))}
          </div>
        </details>
      )}
    </fieldset>
  );
}

interface NotesBlockProps {
  value: string;
  onChange: (v: string) => void;
}

function NotesBlock({ value, onChange }: NotesBlockProps) {
  const id = useId();
  return (
    <div className={styles.notes}>
      <label htmlFor={id} className={styles.notesLabel}>
        Your notes
      </label>
      <textarea
        id={id}
        className={styles.notesField}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="What you're watching, what would change your mind, what you've already locked in."
      />
    </div>
  );
}
