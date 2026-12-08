"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useRef, useState } from "react";
import { useRegime } from "@/components/providers/RegimeProvider";
import { buildShareUrl } from "@/lib/regime-scenarios";
import { track } from "@/lib/analytics";
import { CopyUrlFallback } from "./CopyUrlFallback";
import { ScenariosDrawer } from "./ScenariosDrawer";
import styles from "./scenarios-trigger.module.css";

/**
 * Header controls for the /lab page: a "Pin scenarios" button that opens the
 * scenarios drawer, plus a "Share current" button that copies a self-contained
 * /lab#regime=… URL of the current regime to the clipboard.
 */
export function ScenariosTrigger() {
  const regime = useRegime();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const shareRef = useRef<HTMLButtonElement>(null);

  if (!regime) return null;

  async function shareCurrent() {
    if (!regime) return;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const url = buildShareUrl(regime.inputs, undefined, origin, regime.evidence);
    try {
      await navigator.clipboard.writeText(url);
      track("scenario_shared");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFallbackUrl(url);
    }
  }

  return (
    <div className={styles.row}>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className={styles.btn} disabled={!regime.ready}>
          Pin scenarios ({regime.scenarios.length})
        </Dialog.Trigger>
        <ScenariosDrawer open={open} />
      </Dialog.Root>
      <button ref={shareRef} type="button" onClick={shareCurrent} className={styles.btn} disabled={!regime.ready}>
        {copied ? "Copied!" : "Share current"}
      </button>
      {fallbackUrl && (
        <CopyUrlFallback
          url={fallbackUrl}
          onClose={() => setFallbackUrl(null)}
          returnFocus={shareRef}
        />
      )}
    </div>
  );
}
