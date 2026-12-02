"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { SideNavList } from "./SideNavList";
import type { TrackLetter } from "@/lib/tracks";

interface MobileNavProps {
  currentNodeId?: string;
  currentTrackLetter?: TrackLetter;
}

/**
 * Hamburger trigger + off-canvas drawer for the track map. Visible below `lg`;
 * desktop uses the always-visible {@link SideNav} rail instead.
 */
export function MobileNav({ currentNodeId, currentTrackLetter }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Close on route change — handles back/forward as well as the in-drawer onNavigate path.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  // A desktop resize must close the modal, not just hide its trigger with CSS.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        ref={triggerRef}
        aria-label="Open track map"
        className="lg:hidden inline-flex items-center justify-center w-9 h-9 -ml-1 rounded border border-rule text-ink-2 hover:text-ink hover:bg-paper-2 transition-colors"
      >
        <HamburgerIcon />
      </Dialog.Trigger>

      <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-60 bg-ink-surface/40" />
      <Dialog.Popup
        id="mobile-track-map"
        aria-modal="true"
        initialFocus={closeRef}
        finalFocus={() => {
          if (!window.matchMedia("(min-width: 1024px)").matches) return triggerRef.current;
          // Base UI resolves a returned container to its first tabbable child.
          // Focus the landmark itself after the modal's hidden state is removed.
          queueMicrotask(() => document.querySelector<HTMLElement>("main#main")?.focus({ preventScroll: true }));
          return false;
        }}
        className="fixed top-0 bottom-0 left-0 z-70 w-72 max-w-[85vw] h-dvh bg-paper border-r border-rule shadow-xl flex flex-col"
      >
        <div className="flex items-center justify-between px-5 h-14 border-b border-rule shrink-0">
          <Dialog.Title
            className="text-[11px] uppercase text-ink-3"
            style={{ fontFamily: "var(--cw-mono)", letterSpacing: "0.1em" }}
          >
            Track map
          </Dialog.Title>
          <Dialog.Close
            ref={closeRef}
            aria-label="Close track map"
            className="inline-flex items-center justify-center w-9 h-9 -mr-2 text-ink-2 hover:text-ink"
          >
            <CloseIcon />
          </Dialog.Close>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-6">
          <SideNavList
            currentNodeId={currentNodeId}
            currentTrackLetter={currentTrackLetter}
            onNavigate={() => setOpen(false)}
          />
        </div>
      </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function HamburgerIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden
    >
      <line x1="2.5" y1="4.5" x2="13.5" y2="4.5" />
      <line x1="2.5" y1="8" x2="13.5" y2="8" />
      <line x1="2.5" y1="11.5" x2="13.5" y2="11.5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden
    >
      <line x1="3.5" y1="3.5" x2="12.5" y2="12.5" />
      <line x1="12.5" y1="3.5" x2="3.5" y2="12.5" />
    </svg>
  );
}
