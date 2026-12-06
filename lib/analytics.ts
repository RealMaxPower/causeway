/**
 * Vercel Analytics — typed helper.
 *
 * <Analytics /> in app/layout.tsx records page views automatically.
 * This helper fires custom events ("tutor_ask", "search_open", etc.)
 * Safe to call from anywhere — no-op on the server.
 *
 * On Vercel Hobby, custom events count against the 2.5k events/mo cap.
 * On Pro they're billed per event. Keep event names stable; props
 * should be low-cardinality.
 */

import { track as vercelTrack } from "@vercel/analytics";
import { learningPayload, type LearningEvent } from "@/lib/learning";
import { analyticsPath, beforeSendAnalytics } from "@/lib/analytics-url";
import { findNode } from "@/lib/tracks";

type SimpleEvent = "search_open" | "playbook_started" | "playbook_completed" | "playbook_shared" |
  "playbook_printed" | "playbook_emailed" | "playbook_csv" | "scenario_shared";

type AppEvent = [event: SimpleEvent]
  | [event: "tutor_open" | "tutor_ask", props: { node: string }]
  | [event: "search_navigate", props: { href: string }];

function send(event: AppEvent[0] | LearningEvent["name"], properties?: Parameters<typeof vercelTrack>[1]) {
  if (!window.va) {
    // A model can hydrate before the analytics component. Register the filter before queued events.
    window.va = (...entry) => { (window.vaq ??= []).push(entry); };
    window.va("beforeSend", beforeSendAnalytics);
  }
  vercelTrack(event, properties);
}

/** Event properties are built from the authored catalogue. */
export function track(...[event, props]: AppEvent): void {
  if (typeof window === "undefined") return;
  if (event === "search_navigate") {
    const url = new URL(props.href, window.location.origin);
    const path = analyticsPath(url.pathname);
    if (url.origin === window.location.origin && path) send(event, { href: path });
  } else if (event === "tutor_open" || event === "tutor_ask") {
    if (findNode(props.node)) send(event, { node: props.node });
  } else {
    send(event);
  }
}

export function trackLearning(event: LearningEvent): void {
  if (typeof window === "undefined" || !findNode(event.node)) return;
  const payload = learningPayload(event);
  if (payload) send(event.name, payload);
}
