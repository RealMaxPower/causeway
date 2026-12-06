"use client";

import { useEffect, useRef, type ReactNode, type SyntheticEvent } from "react";
import { trackLearning } from "@/lib/analytics";
import type { ModelSurface } from "@/lib/learning";
import { recordModelInteraction, recordModelOpen } from "@/lib/learning-progress";

interface ModelActivityProps {
  node: string;
  surface?: ModelSurface;
  children: ReactNode;
}

/** Count purposeful control changes inside models without collecting any control values. */
export function ModelActivity({ node, surface = "lesson", children }: ModelActivityProps) {
  const recorded = useRef<string | null>(null);
  useEffect(() => {
    if (recordModelOpen(node, surface)) trackLearning({ name: "model_opened", node, surface });
  }, [node, surface]);

  function recordInteraction(event: SyntheticEvent) {
    const key = `${surface}:${node}`;
    if (!event.nativeEvent.isTrusted || recorded.current === key) return;
    recorded.current = key;
    if (recordModelInteraction(node, surface)) {
      trackLearning({ name: "model_interaction", node, surface });
    }
  }

  return (
    <div onChange={(event) => {
      const { target } = event;
      if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement &&
          ["radio", "checkbox", "range", "number"].includes(target.type) && !target.validity.badInput)) {
        recordInteraction(event);
      }
    }} onClick={(event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest("button[data-model-action], button[aria-pressed='false']");
      if (button && !button.matches(":disabled, [aria-pressed='true']")) recordInteraction(event);
    }}>
      {children}
    </div>
  );
}
