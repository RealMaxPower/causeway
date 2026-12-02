"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useRef, type RefObject } from "react";
import styles from "./copy-url-fallback.module.css";

interface CopyUrlFallbackProps {
  url: string;
  onClose: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
}

/**
 * Modal shown when navigator.clipboard.writeText fails (older browsers,
 * insecure contexts, permission denial). The URL is rendered into an
 * auto-focused + auto-selected textarea so the user can press Ctrl/Cmd+C
 * and paste anywhere. Replaces the older window.prompt() fallback, which
 * was an OS-native dialog and broke the visual rhythm of the lab page.
 */
export function CopyUrlFallback({ url, onClose, returnFocus }: CopyUrlFallbackProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.overlay} forceRender />
        <Dialog.Viewport className={styles.viewport}>
          <Dialog.Popup className={styles.card} aria-modal="true" initialFocus={textareaRef} finalFocus={returnFocus}>
            <Dialog.Title className={styles.title}>
              Copy share URL
            </Dialog.Title>
            <Dialog.Description className={styles.body}>
              Your browser blocked automatic clipboard write. Select the URL
              below and press <kbd className={styles.kbd}>⌘</kbd>/
              <kbd className={styles.kbd}>Ctrl</kbd>+<kbd className={styles.kbd}>C</kbd>.
            </Dialog.Description>
            <textarea
              ref={textareaRef}
              className={styles.input}
              value={url}
              readOnly
              rows={3}
              aria-label="Share URL"
              onFocus={(e) => e.currentTarget.select()}
            />
            <div className={styles.actions}>
              <Dialog.Close className={styles.closeBtn}>
                Close
              </Dialog.Close>
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
