"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { useRegime } from "@/components/providers/RegimeProvider";
import { track } from "@/lib/analytics";
import {
  buildShareUrl,
  exportScenariosToJson,
  importScenariosFromJson,
  MAX_SCENARIOS,
  MAX_IMPORT_BYTES,
  MAX_SCENARIO_NAME_LENGTH,
  suggestedExportFilename,
  type RegimeScenario,
} from "@/lib/regime-scenarios";
import { CopyUrlFallback } from "./CopyUrlFallback";
import styles from "./scenarios-drawer.module.css";

/**
 * Side drawer for managing pinned regime scenarios. Pin / rename / reorder /
 * delete / apply / share. Lives only on /lab (wrapped in RegimeProvider);
 * useRegime() returns null outside that route and the drawer renders nothing.
 */
export function ScenariosDrawer({ open }: { open: boolean }) {
  return <Dialog.Portal><ScenariosDrawerContent open={open} /></Dialog.Portal>;
}

function ScenariosDrawerContent({ open }: { open: boolean }) {
  const regime = useRegime();
  const [pinName, setPinName] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(
    null,
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<RegimeScenario[] | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importButtonRef = useRef<HTMLButtonElement>(null);
  const cancelImportRef = useRef<HTMLButtonElement>(null);
  const shareTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreRenameId = useRef<string | null>(null);
  const importRequest = useRef(0);

  // Invalidate late file reads as soon as closing starts, before the portal's
  // exit animation finishes and unmounts this content.
  useEffect(() => () => { importRequest.current += 1; }, [open]);

  const scenarios = useMemo(() => regime?.scenarios ?? [], [regime?.scenarios]);
  const isFull = scenarios.length >= MAX_SCENARIOS;
  const currentMatches = useMemo(() => {
    if (!regime) return null;
    return scenarios.find(
      (s) =>
        approxEq(s.inputs.inflation, regime.inputs.inflation) &&
        approxEq(s.inputs.fedFunds, regime.inputs.fedFunds) &&
        approxEq(s.inputs.unemployment, regime.inputs.unemployment) &&
        approxEq(s.inputs.sloos, regime.inputs.sloos),
    );
  }, [regime, scenarios]);

  if (!regime) return null;

  function submitPin() {
    if (!regime) return;
    setPinError(null);
    try {
      regime.pinCurrent(pinName);
      setPinName("");
    } catch (err) {
      setPinError(err instanceof Error ? err.message : "Could not pin.");
    }
  }

  function startEdit(id: string, current: string) {
    setEditingId(id);
    setEditingValue(current);
  }

  function commitEdit(returnFocus = false) {
    if (!regime || !editingId) return;
    if (editingValue.trim()) regime.renameScenario(editingId, editingValue);
    if (returnFocus) restoreRenameId.current = editingId;
    setEditingId(null);
    setEditingValue("");
  }

  function cancelEdit() {
    restoreRenameId.current = editingId;
    setEditingId(null);
    setEditingValue("");
  }

  function moveUp(idx: number) {
    if (!regime || idx <= 0) return;
    const next = scenarios.map((s) => s.id);
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    regime.reorderScenarios(next);
  }

  function moveDown(idx: number) {
    if (!regime || idx >= scenarios.length - 1) return;
    const next = scenarios.map((s) => s.id);
    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
    regime.reorderScenarios(next);
  }

  function handleDragStart(id: string, e: React.DragEvent<HTMLElement>) {
    setDraggingId(id);
    e.dataTransfer.effectAllowed = "move";
    // Required for Firefox to fire drag events.
    try {
      e.dataTransfer.setData("text/plain", id);
    } catch {
      /* noop */
    }
  }

  function handleDragOver(targetId: string, e: React.DragEvent<HTMLElement>) {
    if (!draggingId || targetId === draggingId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dropTargetId !== targetId) setDropTargetId(targetId);
  }

  function handleDragLeave(targetId: string) {
    if (dropTargetId === targetId) setDropTargetId(null);
  }

  function handleDrop(targetId: string) {
    if (!regime || !draggingId || draggingId === targetId) {
      setDraggingId(null);
      setDropTargetId(null);
      return;
    }
    const ids = scenarios.map((s) => s.id);
    const fromIdx = ids.indexOf(draggingId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggingId(null);
      setDropTargetId(null);
      return;
    }
    ids.splice(fromIdx, 1);
    // Drop above the target if dragging downward, below if dragging upward —
    // matches the most natural pointer expectation.
    const insertAt = fromIdx < toIdx ? toIdx : toIdx;
    ids.splice(insertAt, 0, draggingId);
    regime.reorderScenarios(ids);
    setDraggingId(null);
    setDropTargetId(null);
  }

  function handleDragEnd() {
    setDraggingId(null);
    setDropTargetId(null);
  }

  function handleHandleKey(idx: number, e: React.KeyboardEvent) {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      moveUp(idx);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveDown(idx);
    }
  }

  function exportAll() {
    if (typeof window === "undefined" || scenarios.length === 0) return;
    setImportError(null);
    try {
      const json = exportScenariosToJson(scenarios);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      try {
        a.href = url;
        a.download = suggestedExportFilename();
        document.body.appendChild(a);
        a.click();
      } finally {
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch {
      setImportError("Couldn't export these scenarios. Try shorter names or a smaller collection, then download again.");
    }
  }

  function openImportPicker() {
    setImportError(null);
    setImportPreview(null);
    fileInputRef.current?.click();
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file || !regime) return;
    const request = ++importRequest.current;
    setImportPreview(null);
    setImportError(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setImportError("That file is too large. Import a scenario file smaller than 256 KiB.");
      return;
    }
    try {
      const text = await file.text();
      if (request !== importRequest.current) return;
      const parsed = importScenariosFromJson(text);
      if (!parsed || parsed.length === 0) {
        setImportError("Couldn't read any scenarios from that file.");
        return;
      }
      setImportPreview(parsed);
    } catch {
      if (request === importRequest.current) setImportError("Couldn't read that file.");
    }
  }

  function confirmImport() {
    if (!regime || !importPreview) return;
    try {
      regime.replaceScenarios(importPreview);
      setImportPreview(null);
      setImportError(null);
    } catch {
      setImportError("Couldn't save the imported scenarios. Your existing pins were kept. Try again when browser storage is available.");
    }
  }

  function tryDelete(id: string) {
    if (confirmingDeleteId === id) {
      regime?.deleteScenario(id);
      setConfirmingDeleteId(null);
    } else {
      setConfirmingDeleteId(id);
    }
  }

  async function shareScenario(id: string, trigger: HTMLButtonElement) {
    const s = scenarios.find((x) => x.id === id);
    if (!s) return;
    shareTriggerRef.current = trigger;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const url = buildShareUrl(s.inputs, s.name, origin, s.evidence);
    try {
      await navigator.clipboard.writeText(url);
      track("scenario_shared");
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 2000);
    } catch {
      // Fallback for browsers without the Clipboard API — render a
      // proper in-app modal with the URL pre-selected.
      setFallbackUrl(url);
    }
  }

  return (
    <>
      <Dialog.Backdrop className={styles.overlay} />
      <Dialog.Popup
        className={styles.drawer}
        aria-modal="true"
        initialFocus={closeRef}
      >
        <header className={styles.head}>
          <Dialog.Title className={styles.headTitle}>Pinned scenarios</Dialog.Title>
          <Dialog.Close
            ref={closeRef}
            className={styles.closeBtn}
            aria-label="Close"
          >
            ×
          </Dialog.Close>
        </header>

        <div className={styles.pinRow}>
          <label htmlFor="pin-name" className={styles.pinLabel}>
            Pin current regime as
          </label>
          <div className={styles.pinControls}>
            <input
              id="pin-name"
              type="text"
              maxLength={MAX_SCENARIO_NAME_LENGTH}
              value={pinName}
              onChange={(e) => {
                setPinName(e.target.value);
                if (pinError) setPinError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isPinDisabled()) submitPin();
              }}
              placeholder="e.g. Soft-landing 2026"
              className={styles.pinInput}
              disabled={isFull || !!currentMatches}
            />
            <button
              type="button"
              onClick={submitPin}
              disabled={isPinDisabled()}
              className={styles.pinBtn}
            >
              Pin
            </button>
          </div>
          {currentMatches && (
            <div className={styles.pinNote}>
              Current regime matches{" "}
              <em className={styles.pinNoteEm}>{currentMatches.name}</em>.
            </div>
          )}
          {isFull && (
            <div className={styles.pinError}>
              You&apos;ve reached the {MAX_SCENARIOS}-scenario cap. Delete one
              to add another.
            </div>
          )}
          {pinError && <div className={styles.pinError}>{pinError}</div>}
        </div>

        <div className={styles.list}>
          {scenarios.length === 0 ? (
            <p className={styles.empty}>
              No scenarios yet. Configure the regime, then pin it above.
            </p>
          ) : (
            scenarios.map((s, idx) => {
              const isEditing = editingId === s.id;
              const isConfirming = confirmingDeleteId === s.id;
              const isDragging = draggingId === s.id;
              const isDropTarget = dropTargetId === s.id;
              return (
                <div
                  key={s.id}
                  className={`${styles.row} ${
                    isDragging ? styles.rowDragging : ""
                  } ${isDropTarget ? styles.rowDropTarget : ""}`}
                  onDragOver={(e) => handleDragOver(s.id, e)}
                  onDragLeave={() => handleDragLeave(s.id)}
                  onDrop={() => handleDrop(s.id)}
                >
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => handleDragStart(s.id, e)}
                    onDragEnd={handleDragEnd}
                    onKeyDown={(e) => handleHandleKey(idx, e)}
                    className={styles.dragHandle}
                    aria-label={`Reorder ${s.name} (drag, or use arrow keys)`}
                    title="Drag to reorder · arrow keys also work"
                  >
                    <span aria-hidden>⋮⋮</span>
                  </button>

                  <div className={styles.rowName}>
                    {isEditing ? (
                      <input
                        type="text"
                        maxLength={MAX_SCENARIO_NAME_LENGTH}
                        aria-label={`Rename ${s.name}`}
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitEdit(true);
                          }
                          if (e.key === "Escape") {
                            e.preventDefault();
                            e.stopPropagation();
                            cancelEdit();
                          }
                        }}
                        onBlur={() => commitEdit()}
                        autoFocus
                        className={styles.editInput}
                      />
                    ) : (
                      <button
                        ref={(button) => {
                          if (button && restoreRenameId.current === s.id) {
                            restoreRenameId.current = null;
                            button.focus();
                          }
                        }}
                        type="button"
                        onClick={() => startEdit(s.id, s.name)}
                        className={styles.nameBtn}
                        title="Click to rename"
                      >
                        {s.name}
                      </button>
                    )}
                    <div className={styles.rowMeta}>
                      i {s.inputs.inflation.toFixed(1)}% · f{" "}
                      {s.inputs.fedFunds.toFixed(1)}% · u{" "}
                      {s.inputs.unemployment.toFixed(1)}% · sloos{" "}
                      {s.inputs.sloos.toFixed(0)}
                    </div>
                  </div>

                  <div className={styles.rowActions}>
                    <button
                      type="button"
                      onClick={() => regime.applyScenario(s.id)}
                      className={styles.applyBtn}
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      onClick={(event) => shareScenario(s.id, event.currentTarget)}
                      className={styles.shareBtn}
                      title="Copy share URL"
                    >
                      {copiedId === s.id ? "Copied!" : "Share"}
                    </button>
                    <button
                      type="button"
                      onClick={() => tryDelete(s.id)}
                      onBlur={() => setConfirmingDeleteId(null)}
                      className={`${styles.deleteBtn} ${
                        isConfirming ? styles.deleteBtnConfirming : ""
                      }`}
                      aria-label={`Delete ${s.name}`}
                    >
                      {isConfirming ? "Delete?" : "✕"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <footer className={styles.foot}>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className={styles.fileInputHidden}
            tabIndex={-1}
            aria-hidden
          />
          <button
            type="button"
            onClick={exportAll}
            disabled={scenarios.length === 0}
            className={styles.footBtn}
          >
            Export ({scenarios.length})
          </button>
          <button
            ref={importButtonRef}
            type="button"
            onClick={openImportPicker}
            className={styles.footBtn}
          >
            Import…
          </button>
          {importError && (
            <span className={styles.footError}>{importError}</span>
          )}
        </footer>

        <Dialog.Root open={open && !!importPreview} onOpenChange={(nextOpen) => { if (!nextOpen) setImportPreview(null); }} disablePointerDismissal>
          <Dialog.Portal>
            <Dialog.Backdrop className={styles.confirmOverlay} forceRender />
            <Dialog.Viewport className={styles.confirmViewport}>
              <Dialog.Popup className={styles.confirmCard} aria-modal="true" initialFocus={cancelImportRef} finalFocus={importButtonRef}>
                <Dialog.Title className="sr-only">Confirm scenario import</Dialog.Title>
                <Dialog.Description className={styles.confirmBody}>
                  Import <strong>{importPreview?.length}</strong>{" "}
                  {importPreview?.length === 1 ? "scenario" : "scenarios"}? This
                  will <strong>replace</strong> your current{" "}
                  {scenarios.length} pinned.
                </Dialog.Description>
                <div className={styles.confirmActions}>
                  <Dialog.Close
                    ref={cancelImportRef}
                    className={styles.footBtn}
                  >
                    Cancel
                  </Dialog.Close>
                  <button
                    type="button"
                    onClick={confirmImport}
                    className={`${styles.footBtn} ${styles.confirmPrimary}`}
                  >
                    Replace &amp; import
                  </button>
                </div>
                {importError && <p className={styles.footError} role="alert">{importError}</p>}
              </Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Portal>
        </Dialog.Root>
        {open && fallbackUrl && (
          <CopyUrlFallback
            url={fallbackUrl}
            onClose={() => setFallbackUrl(null)}
            returnFocus={shareTriggerRef}
          />
        )}
      </Dialog.Popup>
    </>
  );

  function isPinDisabled(): boolean {
    return !pinName.trim() || isFull || !!currentMatches;
  }
}

function approxEq(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.05;
}
