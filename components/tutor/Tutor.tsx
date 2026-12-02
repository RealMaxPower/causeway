"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { Dialog } from "@base-ui/react/dialog";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./tutor.module.css";
import { findNode } from "@/lib/tracks";
import { track } from "@/lib/analytics";

/** Replace inline citation tags emitted by the system-prompted tutor with
    React elements: [H3] → in-app link, [Source: who year] → footnote-style
    bracket badge. Preserves surrounding markdown for the rest of the parse. */
function annotate(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = /\[(H[1-8]|Source:\s+[^\]]+)\]/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tag = m[1];
    if (/^H[1-8]$/i.test(tag)) {
      const id = tag.toUpperCase();
      parts.push(
        <Link key={`${id}-${i++}`} href={`/nodes/${id}`} className={styles.citeLink}>
          {id}
        </Link>,
      );
    } else {
      parts.push(
        <span key={`src-${i++}`} className={styles.citeBadge} title="Source citation">
          {m[0]}
        </span>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** Render the bot's message body. User text passes through plain so a typed
    asterisk/underscore never gets re-interpreted as formatting; bot text is
    parsed as GFM markdown. Citation tags are rewritten to in-app links and
    source badges. Raw HTML in the model's output is ignored by react-markdown's
    default (skipHtml) policy, so this is XSS-safe. */
function BotMarkdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        ),
        p: ({ children }) => {
          const arr = Array.isArray(children) ? children : [children];
          const rendered = arr.flatMap((c, i) =>
            typeof c === "string"
              ? annotate(c).map((part, j) => (
                  <span key={`${i}-${j}`}>{part}</span>
                ))
              : [<span key={i}>{c as React.ReactNode}</span>],
          );
          return <p>{rendered}</p>;
        },
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

const SUGGESTIONS = [
  "What's the simplest version of this?",
  "Where do honest people disagree?",
  "What's the most common misconception?",
  "How does this affect me?",
] as const;

const COMPACT_QUERY = "(max-width: 540px)";
const isCompact = () => window.matchMedia(COMPACT_QUERY).matches;
const serverCompact = () => false;
const UNAVAILABLE = "The tutor is temporarily unavailable. Please try again later.";

function failureMessage(status: number, data: { error?: unknown; scope?: unknown } | null) {
  if (status !== 429) return UNAVAILABLE;
  if (data?.error === "daily_budget_exceeded") {
    return "The tutor has reached its shared daily budget. Please try again after midnight UTC.";
  }
  if (data?.error === "rate_limited" && data.scope === "day") {
    return "You’ve reached your daily tutor request limit. Please try again later.";
  }
  if (data?.error === "rate_limited" && data.scope === "minute") {
    return "You’re asking questions too quickly. Please wait a minute and try again.";
  }
  return UNAVAILABLE;
}

interface Message {
  role: "user" | "bot";
  text: string;
  /** Optional source-citation suffix, rendered separately. */
  src?: string;
}

interface TutorProps {
  /** Node id like "A3" the tutor is scoped to. */
  nodeId: string;
}

/**
 * Tutor FAB + panel. Scoped to a single node; the API route builds the
 * system prompt server-side so we don't ship pocket text to the client
 * twice. Errors fall back to a static offline message rather than throwing.
 */
export function Tutor({ nodeId }: TutorProps) {
  const found = findNode(nodeId);
  const scopeLabel = found ? `${found.node.id} · ${found.node.title}` : nodeId;

  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Message[]>(() => [
    {
      role: "bot",
      text: `Hi — I'm Causeway's tutor. I can answer questions about ${
        found ? found.node.title : "this concept node"
      }. Try a suggested question below, or type your own.`,
      src: `scoped to ${nodeId}`,
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreTriggerRef = useRef(true);
  const subscribeCompact = useCallback((notify: () => void) => {
    const query = window.matchMedia(COMPACT_QUERY);
    const onResize = () => {
      // Search may already own focus above the desktop reading companion.
      // Resolve this before notifying the layout subscriber: otherwise the
      // newly modal tutor can take focus before we inspect the active overlay.
      const otherModal = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]'))
        .some((element) => element !== panelRef.current && element.getClientRects().length > 0);
      if (query.matches && panelRef.current && otherModal) {
        restoreTriggerRef.current = false;
        // This native media-query callback must commit the close before the
        // external-store notification can render a second modal.
        flushSync(() => setOpen(false));
      }
      notify();
    };
    query.addEventListener("change", onResize);
    return () => query.removeEventListener("change", onResize);
  }, []);
  const compact = useSyncExternalStore(subscribeCompact, isCompact, serverCompact);

  useEffect(() => {
    // A resize can make an already-open reading companion modal while focus
    // is still in the lesson. Move it into the now-exclusive panel.
    if (open && compact && !panelRef.current?.contains(document.activeElement)) {
      closeRef.current?.focus();
    }
  }, [compact, open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [msgs, busy]);

  // Lift / hide the FAB when the page footer scrolls into view so it
  // never covers the footer links. The panel (open=true) is full-height
  // and isn't affected.
  useEffect(() => {
    const footer = document.getElementById("page-footer");
    if (!footer || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => setFooterVisible(entry.isIntersecting),
      { rootMargin: "0px 0px -8px 0px" },
    );
    obs.observe(footer);
    return () => obs.disconnect();
  }, []);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setInput("");
    setBusy(true);
    track("tutor_ask", { node: nodeId });

    let answer = UNAVAILABLE;
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId, question: q }),
      });
      const data: { text?: unknown; error?: unknown; scope?: unknown } | null = await res.json().catch(() => null);
      if (!res.ok) {
        answer = failureMessage(res.status, data);
      } else if (typeof data?.text === "string" && data.text.trim()) {
        answer = data.text;
      }
    } catch {
      // Keep the availability message for network or response failures.
    } finally {
      setMsgs((m) => [...m, { role: "bot", text: answer }]);
      setBusy(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      modal={compact}
      disablePointerDismissal
      onOpenChange={(nextOpen, details) => {
        // A desktop tutor stays available while the learner reads the page.
        // Escape in another panel belongs to that panel, not this one.
        if (details.reason === "escape-key" && !panelRef.current?.contains(document.activeElement)) {
          details.cancel();
          return;
        }
        if (nextOpen) restoreTriggerRef.current = true;
        setOpen(nextOpen);
        if (nextOpen) track("tutor_open", { node: nodeId });
      }}
    >
      <Dialog.Trigger
        type="button"
        className={`${styles.fab} ${footerVisible ? styles.fabMini : ""}`}
        hidden={open}
        aria-label="Open tutor"
        title={footerVisible ? "Ask the tutor" : undefined}
      >
        <span className={styles.glyph}>?</span>
        <span className={styles.fabLabel}>Ask the tutor</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        {compact && <Dialog.Backdrop className={styles.backdrop} />}
        <Dialog.Popup
          ref={panelRef}
          className={styles.panel}
          aria-modal={compact || undefined}
          initialFocus={compact ? closeRef : inputRef}
          finalFocus={() => restoreTriggerRef.current}
        >
          <div className={styles.head}>
            <Dialog.Title className={styles.headTitle}>
              Causeway <em>tutor</em>
            </Dialog.Title>
            <Dialog.Close
              type="button"
              ref={closeRef}
              className={styles.close}
              aria-label="Close tutor"
            >
              ×
            </Dialog.Close>
          </div>
          <Dialog.Description render={<div />} className={styles.context}>
            <span className={styles.contextPip} aria-hidden />
            Scope · {scopeLabel}
          </Dialog.Description>
          <div className={styles.msgs} ref={scrollRef} role="log" aria-label="Tutor conversation" aria-live="polite" aria-relevant="additions text" aria-busy={busy}>
            {msgs.map((m, i) => (
              <div
                key={i}
                className={m.role === "user" ? styles.msgUser : styles.msgBot}
              >
                {m.role === "user" ? m.text : <BotMarkdown text={m.text} />}
                {m.src && <span className={styles.src}>{m.src}</span>}
              </div>
            ))}
          </div>
          <div role="status" className={styles.status}>
            {busy && (
              <>
                <span className="sr-only">Tutor is responding.</span>
                <span className={styles.typing} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </>
            )}
          </div>
          <div className={styles.suggest}>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => ask(s)}
                disabled={busy}
              >
                {s}
              </button>
            ))}
          </div>
          <p className={styles.privacy}>Questions go to Anthropic. Leave out personal information.</p>
          <div className={styles.input}>
            <input
              ref={inputRef}
              type="text"
              aria-label="Question for the tutor"
              maxLength={2_000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) ask(input);
              }}
              placeholder="Ask anything about this node…"
              readOnly={busy}
            />
            <button
              type="button"
              onClick={() => ask(input)}
              disabled={busy || !input.trim()}
            >
              Ask
            </button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
