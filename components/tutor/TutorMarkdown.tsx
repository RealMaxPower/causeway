"use client";

import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { TUTOR_H9_STRESS_SOURCE, TUTOR_SIMULATOR_SOURCE_ID, TUTOR_WIDGETS, type TutorSource } from "@/lib/tutor/contract";
import styles from "./tutor.module.css";

export function TutorMarkdown({ text, nodeId, sources = [] }: { text: string; nodeId: string; sources?: TutorSource[] }) {
  const references = new Map(sources.map((source) => [source.id, source]));
  const permitted = new Set<string>();
  const markdown = text.replace(/\[Source: ([a-z0-9-]+)\]|H?\[(H[1-9])\]/g, (marker, sourceId, lessonId) => {
    if (lessonId) {
      const href = `/nodes/${lessonId}`;
      permitted.add(href);
      return `[${lessonId}](${href})`;
    }
    const source = references.get(sourceId);
    if (!source) return marker;
    const validUrl = source.id === TUTOR_SIMULATOR_SOURCE_ID
      ? source.url === `/nodes/${nodeId}?l=2`
      : source.id === TUTOR_H9_STRESS_SOURCE.id
      ? nodeId === TUTOR_WIDGETS.crypto.nodeId && source.url === TUTOR_H9_STRESS_SOURCE.url
      : /^https?:\/\//.test(source.url);
    if (!validUrl) return marker;
    permitted.add(source.url);
    const label = source.label.replace(/[\\[\]]/g, "\\$&");
    return `[${label}](<${source.url}>)`;
  });
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      skipHtml
      disallowedElements={["img"]}
      urlTransform={(url) => permitted.has(url) ? url : ""}
      components={{
        a: ({ href, children }) => !href ? <>{children}</> : href.startsWith("/nodes/")
          ? <Link href={href} className={styles.citeLink}>{children}</Link>
          : <a href={href} target="_blank" rel="noopener noreferrer" className={styles.citeLink}>{children}</a>,
      }}
    >
      {markdown}
    </ReactMarkdown>
  );
}
