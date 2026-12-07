"use client";

import { createContext, useContext } from "react";
import { TUTOR_WIDGETS, type TutorWidgetContext } from "@/lib/tutor/contract";
import styles from "./tutor.module.css";

export const TutorWidgetScope = createContext<{
  nodeId: string;
  busy: boolean;
  attach: (context: TutorWidgetContext, trigger: HTMLButtonElement) => void;
} | null>(null);

export function TutorWidgetQuestion({ context }: { context: TutorWidgetContext }) {
  const scope = useContext(TutorWidgetScope);
  if (scope?.nodeId !== TUTOR_WIDGETS[context.kind].nodeId) return null;
  return (
    <button
      type="button"
      className={styles.widgetQuestion}
      disabled={scope.busy}
      onClick={(event) => scope.attach(context, event.currentTarget)}
    >
      Ask the tutor about this model
    </button>
  );
}
