"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useCallback, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { formatStudyTime, type LayerNumber, type LayerSeconds } from "@/lib/layer";
import { trackLearning } from "@/lib/analytics";
import { singleKeyShortcutsEnabled, useSingleKeyShortcuts } from "@/lib/keyboard-shortcuts";

const LAYERS = [
  { n: 1, label: "Pocket", detail: "the gist" },
  { n: 2, label: "Working model", detail: "the mechanism" },
  { n: 3, label: "Full picture", detail: "history and debate" },
] as const;

const PLAIN_KEY = "cw:plain-mode";
const PLAIN_BODY_CLASS = "cw-plain";

interface LayerSwitchProps {
  /** Current layer number, sourced from the parent (URL `?l=N` in practice). */
  layer: LayerNumber;
  nodeId: string;
  layerSeconds: LayerSeconds;
}

/**
 * Layer switcher. Pushes `?l=<n>` into the URL so layer state is shareable
 * and survives refresh. Unmodified 1/2/3 shortcuts apply only outside editable
 * controls and overlays. These buttons choose reading depth, not tab panels.
 */
export function LayerSwitch({ layer, nodeId, layerSeconds }: LayerSwitchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [showExplainer, setShowExplainer] = useState(false);
  const [plainMode, setPlainMode] = useState(false);
  const [singleKeys, setSingleKeys] = useSingleKeyShortcuts();

  const switchTo = useCallback(
    (n: LayerNumber) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("l", String(n));
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      trackLearning({ name: "layer_change", layer: n, node: nodeId });
    },
    [router, pathname, searchParams, nodeId],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!singleKeyShortcutsEnabled()) return;
      if (e.target instanceof HTMLElement && (
        e.target.isContentEditable || e.target.closest('input, textarea, select, [role="textbox"], [role="combobox"], [role="dialog"], [role="alertdialog"]')
      )) return;
      if (document.querySelector('[aria-modal="true"]:not([hidden])')) return;
      if (e.key === "1" || e.key === "2" || e.key === "3") {
        e.preventDefault();
        switchTo(parseInt(e.key, 10) as LayerNumber);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [switchTo]);

  // Plain-mode (reader settings): sync body class from localStorage on mount,
  // and keep it in sync as the user toggles the preference. Body class drives
  // a CSS rule in layers.module.css that hides the <Term> dotted underlines.
  useEffect(() => {
    try {
      const on = localStorage.getItem(PLAIN_KEY) === "1";
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPlainMode(on);
      document.body.classList.toggle(PLAIN_BODY_CLASS, on);
    } catch {
      // Storage disabled — leave plain mode off.
    }
  }, []);

  const togglePlainMode = useCallback(() => {
    setPlainMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PLAIN_KEY, next ? "1" : "0");
      } catch {
        // No-op if storage unavailable.
      }
      document.body.classList.toggle(PLAIN_BODY_CLASS, next);
      return next;
    });
  }, []);

  return (
    <div className="relative flex items-center gap-2">
    <div
      className="inline-flex flex-wrap gap-y-1 border border-rule rounded max-w-full"
      role="group"
      aria-label="Choose depth"
    >
      {LAYERS.map(({ n, label }, i) => {
        const active = layer === n;
        const isLast = i === LAYERS.length - 1;
        return (
          <button
            key={n}
            type="button"
            aria-pressed={active}
            aria-label={`L${n} · ${label} · about ${formatStudyTime(layerSeconds[n])}`}
            onClick={() => switchTo(n)}
            className={`px-2.5 sm:px-3 py-1.5 text-xs inline-flex items-center gap-1.5 transition-colors ${
              isLast ? "" : "border-r border-rule"
            } ${
              active
                ? "bg-ink-surface text-ink-surface-fg"
                : "bg-transparent text-ink-2 hover:bg-paper-2"
            }`}
            style={{ fontFamily: "var(--cw-mono)", letterSpacing: "0.04em" }}
          >
            <span className="font-medium">L{n}</span>
            <span className="hidden md:inline" style={{ fontFamily: "var(--cw-sans)" }}>
              {label}
            </span>
            <span className={`text-[10px] ${active ? "text-ink-surface-fg/70" : "text-ink-4"}`}>
              · {formatStudyTime(layerSeconds[n], true)}
            </span>
          </button>
        );
      })}
    </div>
      <Popover.Root open={showExplainer} onOpenChange={setShowExplainer} modal={false}>
      <Popover.Trigger
        aria-label="Reader settings and layer guide"
        title="What do the layers mean?"
        className="h-7 w-7 text-xs text-ink-3 hover:text-ink border border-rule rounded inline-flex items-center justify-center"
        style={{ fontFamily: "var(--cw-mono)" }}
      >
        ?
      </Popover.Trigger>
      <Popover.Portal>
      <Popover.Positioner sideOffset={8} align="end" className="z-[80]">
        <Popover.Popup
          className="w-80 max-w-[calc(100vw-2rem)] border border-rule bg-paper-2 rounded shadow-lg p-3 text-[12px] leading-snug text-ink-2"
          style={{ fontFamily: "var(--cw-serif)" }}
        >
          <Popover.Title className="sr-only">Reader settings and layer guide</Popover.Title>
          <div
            className="text-[10px] uppercase text-ink-3 mb-2"
            style={{ fontFamily: "var(--cw-mono)", letterSpacing: "0.14em" }}
          >
            Pick your depth
          </div>
          <ul className="mb-3 space-y-1">
            {LAYERS.map(({ n, label, detail }) => (
              <li key={n}><strong className="text-ink">L{n} · {label}</strong> · {detail} · about {formatStudyTime(layerSeconds[n])}</li>
            ))}
          </ul>
          <div className="border-t border-rule pt-3 mb-3">
            <label className="flex items-start gap-2 cursor-pointer mb-3">
              <input type="checkbox" checked={singleKeys} onChange={(event) => setSingleKeys(event.target.checked)} className="mt-0.5" />
              <span>Enable single-key shortcuts <span className="block text-ink-3 text-[11px] mt-0.5">1, 2, 3, / and ?. Search and depth buttons always work.</span></span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={plainMode}
                onChange={togglePlainMode}
                className="mt-0.5"
                aria-describedby="cw-plain-help"
              />
              <span>
                <span className="text-ink">Plain mode</span>
                <span id="cw-plain-help" className="block text-ink-3 text-[11px] mt-0.5">
                  Hide glossary underlines. Hover still shows definitions.
                </span>
              </span>
            </label>
          </div>
          <Popover.Close
            className="text-[11px] underline text-gold-deep"
            style={{ fontFamily: "var(--cw-mono)", textUnderlineOffset: "3px" }}
          >
            Close
          </Popover.Close>
        </Popover.Popup>
      </Popover.Positioner>
      </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

