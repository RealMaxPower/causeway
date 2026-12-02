import { getSource } from "@/lib/sources";
import { formatEvidenceDate, isEvidenceDate } from "@/lib/learning";
import styles from "./layers.module.css";

interface CiteProps {
  /** Source id from `lib/sources.ts`. */
  id: string;
  /** Short display label. Defaults to the source's author and year. */
  label?: string;
  /** Date of the claim's evidence in YYYY-MM-DD form. */
  asOf?: string;
}

/**
 * Inline citation. Looks up the source by id and renders it as a small
 * superscript link. If the id is unknown, renders a visible warning span
 * so missing citations are caught during review rather than going silent.
 */
export function Cite({ id, label, asOf }: CiteProps) {
  const src = getSource(id);
  if (!src) {
    return (
      <span
        title={`Unknown source: ${id}`}
        style={{ color: "var(--cw-red)", fontFamily: "var(--cw-mono)", fontSize: "0.85em" }}
      >
        [?{id}]
      </span>
    );
  }
  const display = label ?? `${src.who} (${src.year})`;
  return (
    <span className={styles.cite}>
      <a
        href={src.url}
        target="_blank"
        rel="noopener noreferrer"
        title={`${src.who} — ${src.title} (${src.year})`}
      >
        [{display}]
      </a>
      {isEvidenceDate(asOf) && <> as of <time dateTime={asOf}>{formatEvidenceDate(asOf)}</time></>}
    </span>
  );
}
