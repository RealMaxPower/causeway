"use client";

import type { SearchResult } from "@/lib/search";
import { TRACKS, TRACK_ORDER, TOTAL_NODES, type TrackLetter } from "@/lib/tracks";
import styles from "./SearchPalette.module.css";

export { searchNodes } from "@/lib/search";

interface SearchContentProps {
  query: string;
  selected: number;
  trackFilter: TrackLetter | null;
  recents: string[];
  results: SearchResult[];
  listboxId: string;
  onQueryChange: (query: string) => void;
  onTrackFilterChange: (track: TrackLetter | null) => void;
  onSelect: (index: number) => void;
  onNavigate: (href: string) => void;
}

export function SearchContent({
  query,
  selected,
  trackFilter,
  recents,
  results,
  listboxId,
  onQueryChange,
  onTrackFilterChange,
  onSelect,
  onNavigate,
}: SearchContentProps) {
  return (
    <>
      <div className={styles.filterRow}>
        <button
          type="button"
          className={`${styles.filterChip} ${trackFilter === null ? styles.filterChipActive : ""}`}
          onClick={() => onTrackFilterChange(null)}
          aria-pressed={trackFilter === null}
        >
          All
        </button>
        {TRACK_ORDER.map((l) => (
          <button
            key={l}
            type="button"
            className={`${styles.filterChip} ${trackFilter === l ? styles.filterChipActive : ""}`}
            onClick={() => onTrackFilterChange(trackFilter === l ? null : l)}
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
                    onClick={() => onQueryChange(q)}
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
                    if (event.movementX || event.movementY) onSelect(i);
                  }}
                  onClick={() => onNavigate(hit.href)}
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
    </>
  );
}
