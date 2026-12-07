"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Dialog } from "@base-ui/react/dialog";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./tutor.module.css";
import { findNode } from "@/lib/tracks";
import type { LayerNumber } from "@/lib/layer";
import { track } from "@/lib/analytics";
import {
  MAX_TUTOR_HISTORY_TEXT,
  MAX_TUTOR_HISTORY_TURNS,
  MAX_TUTOR_QUESTION,
  TUTOR_H9_STRESS_SOURCE,
  TUTOR_SIMULATOR_SOURCE_ID,
  TUTOR_WIDGETS,
  type TutorReply,
  type TutorSource,
  type TutorStatus,
  type TutorTurn,
  type TutorWidgetContext,
} from "@/lib/tutor/contract";
import { TutorWidgetScope } from "./TutorWidgetQuestion";

function BotMarkdown({ text, nodeId, sources = [] }: { text: string; nodeId: string; sources?: TutorSource[] }) {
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
  status?: TutorStatus;
  sources?: TutorSource[];
  src?: string;
}

interface TutorProps {
  /** Node id like "A3" the tutor is scoped to. */
  nodeId: string;
  layer: LayerNumber;
  children: ReactNode;
}

/**
 * Tutor FAB + panel. Scoped to a single node; the API route builds the
 * system prompt server-side so we don't ship pocket text to the client
 * twice. Errors fall back to a static offline message rather than throwing.
 */
export function Tutor({ nodeId, layer, children }: TutorProps) {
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
  const [widget, setWidget] = useState<TutorWidgetContext>();
  const [busy, setBusy] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreTriggerRef = useRef(true);
  const widgetTriggerRef = useRef<HTMLButtonElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const historyRef = useRef<TutorTurn[]>([]);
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

  useEffect(() => () => requestRef.current?.abort(), []);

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
    if (!q || requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setInput("");
    setWidget(undefined);
    setBusy(true);
    track("tutor_ask", { node: nodeId });

    let answer: Message = { role: "bot", text: UNAVAILABLE };
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId, layer, question: q, history: historyRef.current, widget }),
        signal: controller.signal,
      });
      const data: (Partial<TutorReply> & { error?: unknown; scope?: unknown }) | null = await res.json().catch(() => null);
      if (!res.ok) {
        answer.text = failureMessage(res.status, data);
      } else if (typeof data?.text === "string" && data.text.trim()) {
        answer = { role: "bot", text: data.text, status: data.status, sources: data.sources };
        historyRef.current = [...historyRef.current, {
          question: q.slice(0, MAX_TUTOR_HISTORY_TEXT),
          answer: data.text.slice(0, MAX_TUTOR_HISTORY_TEXT),
        }].slice(-MAX_TUTOR_HISTORY_TURNS);
      }
    } catch {
      // Keep the availability message for network or response failures.
    } finally {
      requestRef.current = null;
      if (!controller.signal.aborted) {
        setMsgs((m) => [...m, answer]);
        setBusy(false);
      }
    }
  }

  function attach(context: TutorWidgetContext, trigger: HTMLButtonElement) {
    if (requestRef.current) return;
    widgetTriggerRef.current = trigger;
    restoreTriggerRef.current = true;
    setWidget(context);
    if (!input.trim()) setInput(TUTOR_WIDGETS[context.kind].question);
    if (!open) track("tutor_open", { node: nodeId });
    setOpen(true);
    inputRef.current?.focus();
  }

  const dialog = (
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
        if (nextOpen) {
          restoreTriggerRef.current = true;
          widgetTriggerRef.current = null;
        }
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
          finalFocus={() => restoreTriggerRef.current ? widgetTriggerRef.current ?? true : false}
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
            Scope · {scopeLabel} · Layer {layer}
          </Dialog.Description>
          <div className={styles.msgs} ref={scrollRef} role="log" aria-label="Tutor conversation" aria-live="polite" aria-relevant="additions text" aria-busy={busy}>
            {msgs.map((m, i) => (
              <div
                key={i}
                className={m.role === "user" ? styles.msgUser : styles.msgBot}
              >
                {m.status === "uncertain" && <span className={styles.replyStatus}>Uncertain</span>}
                {m.status === "unsupported" && <span className={styles.replyStatus}>Outside the lesson evidence</span>}
                {m.role === "user" ? m.text : <BotMarkdown text={m.text} nodeId={nodeId} sources={m.sources} />}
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
          {widget && (
            <div className={styles.attachment}>
              <span>Attached: {TUTOR_WIDGETS[widget.kind].label}</span>
              <button type="button" onClick={() => { setWidget(undefined); inputRef.current?.focus(); }}>Remove</button>
            </div>
          )}
          <p className={styles.privacy}>For answers that use Anthropic, questions, up to two prior answers and their questions, and attached settings go to Anthropic. Leave out personal information.</p>
          <div className={styles.input}>
            <input
              ref={inputRef}
              type="text"
              aria-label="Question for the tutor"
              maxLength={MAX_TUTOR_QUESTION}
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

  return (
    <TutorWidgetScope.Provider value={layer === 2 ? { nodeId, attach, busy } : null}>
      {children}
      {dialog}
    </TutorWidgetScope.Provider>
  );
}
