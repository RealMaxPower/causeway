"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { Dialog } from "@base-ui/react/dialog";
import { track } from "@/lib/analytics";
import { searchNodes } from "@/lib/search";
import { singleKeyShortcutsEnabled, useSingleKeyShortcuts } from "@/lib/keyboard-shortcuts";
import { TRACKS, TRACK_ORDER, TOTAL_NODES, type TrackLetter } from "@/lib/tracks";
import styles from "./SearchPalette.module.css";

const RECENTS_KEY = "causeway.search.recents.v1";
const RECENTS_MAX = 5;

function loadRecents(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === "string").slice(0, RECENTS_MAX);
  } catch {
    return [];
  }
}

function pushRecent(query: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const current = loadRecents().filter((q) => q !== query);
    const next = [query, ...current].slice(0, RECENTS_MAX);
    window.sessionStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

/** A modal search palette with an editable combobox and a single active result. */
export function SearchPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [trackFilter, setTrackFilter] = useState<TrackLetter | null>(null);
  const [recents, setRecents] = useState<string[]>([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const results = useMemo(
    () => searchNodes(query, 8, trackFilter ? { track: trackFilter } : {}),
    [query, trackFilter],
  );

  useEffect(() => {
    // Close palette + help modal on route change.
    /* eslint-disable react-hooks/set-state-in-effect */
    setOpen(false);
    setHelpOpen(false);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [pathname]);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) {
      setQuery("");
      setSelected(0);
      setTrackFilter(null);
      setRecents(loadRecents());
      track("search_open");
    }
  }

  function changeQuery(next: string) {
    setQuery(next);
    setSelected(0);
  }

  function changeTrackFilter(next: TrackLetter | null) {
    setTrackFilter(next);
    setSelected(0);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (
        target.isContentEditable || target.closest('input, textarea, select, [role="textbox"], [role="combobox"], [role="dialog"], [role="alertdialog"]')
      )) return;
      if (document.querySelector('[aria-modal="true"]:not([hidden])')) return;
      const commandK = (event.metaKey !== event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "k";
      const plainKey = !event.metaKey && !event.ctrlKey && singleKeyShortcutsEnabled();
      if (commandK || (plainKey && event.key === "/" && !event.shiftKey)) {
        event.preventDefault();
        changeOpen(true);
      } else if (plainKey && event.key === "?") {
        event.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) document.getElementById(`${listboxId}-${selected}`)?.scrollIntoView({ block: "nearest" });
  }, [open, selected, listboxId]);

  function navigateTo(href: string) {
    track("search_navigate", { href });
    if (query.trim()) {
      const next = pushRecent(query.trim());
      setRecents(next);
    }
    setOpen(false);
    router.push(href);
  }

  function onInputKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(s + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = results[selected];
      if (hit) navigateTo(hit.href);
    }
  }

  const hasResults = query.trim() !== "" && results.length > 0;

  return (
    <>
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger
        className={styles.trigger}
        aria-label="Open search"
      >
        <span className={styles.inputIcon} aria-hidden>
          ⌕
        </span>
        <span className={styles.triggerLabel}>Search the brief…</span>
        <span className={styles.triggerKbd}>⌘K</span>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Backdrop className={styles.overlay} />
        <Dialog.Popup className={styles.card} aria-modal="true" initialFocus={inputRef}>
          <Dialog.Title className="sr-only">Search Causeway</Dialog.Title>
            <div className={styles.inputRow}>
              <span className={styles.inputIcon} aria-hidden>
                ⌕
              </span>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => changeQuery(e.target.value)}
                onKeyDown={onInputKey}
                className={styles.input}
                placeholder={
                  trackFilter
                    ? `Search Track ${trackFilter} · ${TRACKS[trackFilter].short}…`
                    : "Search nodes, tracks, pages…"
                }
                role="combobox"
                aria-label="Search nodes, tracks, pages"
                aria-expanded={hasResults}
                aria-controls={hasResults ? listboxId : undefined}
                aria-activedescendant={hasResults ? `${listboxId}-${selected}` : undefined}
                aria-autocomplete="list"
                spellCheck={false}
              />
              <Dialog.Close
                className={styles.closeButton}
                aria-label="Close search"
              >
                <span aria-hidden>esc</span>
                <span aria-hidden className={styles.closeX}>×</span>
              </Dialog.Close>
            </div>

            <div className={styles.filterRow}>
              <button
                type="button"
                className={`${styles.filterChip} ${trackFilter === null ? styles.filterChipActive : ""}`}
                onClick={() => changeTrackFilter(null)}
                aria-pressed={trackFilter === null}
              >
                All
              </button>
              {TRACK_ORDER.map((l) => (
                <button
                  key={l}
                  type="button"
                  className={`${styles.filterChip} ${trackFilter === l ? styles.filterChipActive : ""}`}
                  onClick={() => changeTrackFilter(trackFilter === l ? null : l)}
                  aria-pressed={trackFilter === l}
                  title={TRACKS[l].title}
                >
                  {l}
                </button>
              ))}
            </div>

            <div className={styles.results}>
              {query.trim() === "" ? (
                <>
                  {recents.length > 0 ? (
                    <div className={styles.recents}>
                      <div className={styles.recentsLabel}>Recent</div>
                      {recents.map((q) => (
                        <button
                          key={q}
                          type="button"
                          className={styles.recentChip}
                          onClick={() => changeQuery(q)}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div className={styles.emptyState}>
                    Type to search {TOTAL_NODES} nodes across {TRACK_ORDER.length} tracks. <br />
                    <em>Use the arrow keys to explore results.</em>
                  </div>
                </>
              ) : results.length === 0 ? (
                <div className={styles.emptyState} role="status">
                  No results for <em>{query}</em>
                  {trackFilter ? ` in Track ${trackFilter}` : ""}.<br />
                  Try a different concept name or clear the filter.
                </div>
              ) : (
                <div id={listboxId} role="listbox" aria-label="Search results">
                {results.map((hit, i) => {
                  const isSel = i === selected;
                  return (
                    <button
                      key={`${hit.kind}-${hit.href}`}
                      type="button"
                      role="option"
                      id={`${listboxId}-${i}`}
                      tabIndex={-1}
                      aria-selected={isSel}
                      className={`${styles.resultRow} ${
                        isSel ? styles.resultRowSelected : ""
                      }`}
                      onPointerMove={(event) => {
                        // New rows can appear under a stationary pointer. Only
                        // an actual movement should replace keyboard selection.
                        if (event.movementX || event.movementY) setSelected(i);
                      }}
                      onClick={() => navigateTo(hit.href)}
                    >
                      <div className={styles.resultEyebrow}>{hit.eyebrow}</div>
                      <div className={styles.resultTitle}>{hit.title}</div>
                      <div className={styles.resultPocket}>{hit.pocket}</div>
                    </button>
                  );
                })}
                </div>
              )}
            </div>

            <div className={styles.foot}>
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd> navigate
              </span>
              <span>
                <kbd>↵</kbd> open
              </span>
              <KeyboardHelp trigger={<button type="button" className={styles.helpLink}>Keyboard shortcuts</button>} />
              <span><kbd>esc</kbd> close</span>
            </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
    <KeyboardHelp open={helpOpen} onOpenChange={setHelpOpen} />
    </>
  );
}

function KeyboardHelp({ open, onOpenChange, trigger }: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactElement;
}) {
  const [singleKeys, setSingleKeys] = useSingleKeyShortcuts();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger render={trigger} />}
      <Dialog.Portal>
        <Dialog.Backdrop forceRender className={`${styles.overlay} ${styles.helpOverlay}`} />
        <Dialog.Popup className={styles.helpCard} aria-modal="true">
          <Dialog.Title className={styles.helpTitle}>Keyboard shortcuts</Dialog.Title>
          <dl className={styles.helpList}>
            <dt><kbd>⌘K</kbd> / <kbd>Ctrl+K</kbd></dt>
            <dd>Open search when not editing or using another panel</dd>
            <dt><kbd>/</kbd></dt><dd>Open search when not typing</dd>
            <dt><kbd>↑</kbd> / <kbd>↓</kbd></dt><dd>Move selection in search results</dd>
            <dt><kbd>↵</kbd></dt><dd>Open the selected search result</dd>
            <dt><kbd>1</kbd> / <kbd>2</kbd> / <kbd>3</kbd></dt><dd>Choose reading depth outside controls and panels</dd>
            <dt><kbd>?</kbd></dt><dd>Open this guide outside controls and panels</dd>
            <dt><kbd>esc</kbd></dt><dd>Close the current panel</dd>
          </dl>
          <label className={styles.shortcutSetting}>
            <input type="checkbox" checked={singleKeys} onChange={(event) => setSingleKeys(event.target.checked)} />
            <span>Enable single-key shortcuts <span className={styles.shortcutNote}>(1, 2, 3, / and ?)</span></span>
          </label>
          <Dialog.Close className={styles.helpClose}>Close</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
