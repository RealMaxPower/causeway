import type { BeforeSendEvent } from "@vercel/analytics/next";
import { findNode, TRACK_ORDER } from "./tracks";

const STATIC_PATHS = new Set(["/", "/about", "/about/usage", "/compare", "/lab", "/license", "/playbook", "/regime"]);

export function analyticsPath(pathname: string): string | null {
  const path = pathname.replace(/\/$/, "") || "/";
  if (STATIC_PATHS.has(path)) return path;
  const node = path.match(/^\/nodes\/([a-h][1-9]\d*)$/i)?.[1]?.toUpperCase();
  if (node && findNode(node)) return `/nodes/${node}`;
  const track = TRACK_ORDER.find((letter) => path === `/tracks/${letter}` || path === `/tracks/${letter.toLowerCase()}`);
  return track ? `/tracks/${track}` : null;
}

/** Vercel controls the referrer field, so skip events whose referrer carries a path or parameters. */
export function sanitiseAnalyticsEvent(event: BeforeSendEvent, origin: string, referrer: string): BeforeSendEvent | null {
  try {
    if (referrer) {
      const ref = new URL(referrer);
      if (ref.pathname !== "/" || ref.search || ref.hash) return null;
    }
    const url = new URL(event.url, origin);
    const path = analyticsPath(url.pathname);
    return url.origin === origin && path ? { ...event, url: `${origin}${path}` } : null;
  } catch {
    return null;
  }
}

export function beforeSendAnalytics(event: BeforeSendEvent): BeforeSendEvent | null {
  return sanitiseAnalyticsEvent(event, window.location.origin, document.referrer);
}
