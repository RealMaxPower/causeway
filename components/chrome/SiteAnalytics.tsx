"use client";

import { Analytics } from "@vercel/analytics/next";
import { beforeSendAnalytics } from "@/lib/analytics-url";

export function SiteAnalytics() {
  return <Analytics beforeSend={beforeSendAnalytics} />;
}
