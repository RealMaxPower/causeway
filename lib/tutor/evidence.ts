import "server-only";
import type { LayerNumber } from "@/lib/layer";
import { SEARCH_CORPUS } from "@/lib/search-corpus.generated";
import { getSource, type Source } from "@/lib/sources";
import type { TutorSource } from "./contract";
import { TUTOR_EVIDENCE } from "./evidence.generated";

type InlineReference = readonly [offset: number, id: string, asOf?: string];
type AuthoredLayer = readonly [length: number, references: readonly InlineReference[]];

export interface AuthoredTutorEvidence {
  reviewedOn: string | null;
  layers: readonly [AuthoredLayer, AuthoredLayer, AuthoredLayer];
  sourceIds: readonly string[];
}

const LAYERS = [1, 2, 3] as const;
export const MAX_EVIDENCE_BYTES = 8_000;

export interface LessonEvidence {
  reviewedOn: string | null;
  excerpts: ReadonlyArray<{ layer: LayerNumber; text: string }>;
  sources: ReadonlyMap<string, Source>;
  simulator?: { source: TutorSource; result: string };
}

function withInlineReferences(text: string, references: readonly InlineReference[]): string {
  let offset = 0;
  let result = "";
  for (const [end, id, asOf] of references) {
    result += `${text.slice(offset, end)} [Source: ${id}]${asOf ? ` (observation as of ${asOf})` : ""}`;
    offset = end;
  }
  return result + text.slice(offset);
}

export function lessonEvidence(nodeId: string, selected: LayerNumber): LessonEvidence | null {
  const authored = Object.hasOwn(TUTOR_EVIDENCE, nodeId) ? TUTOR_EVIDENCE[nodeId] : undefined;
  if (!authored) return null;
  const text = SEARCH_CORPUS[nodeId];
  const sources = new Map<string, Source>();
  for (const id of authored.sourceIds) {
    const source = getSource(id);
    if (source) sources.set(id, source);
  }
  let offset = 0;
  const layers = authored.layers.map(([length, references]) => {
    const prose = text.slice(offset, offset + length);
    if (length) offset += length + 1;
    return withInlineReferences(prose, references);
  });

  // Prioritize whole layer excerpts so their citation context stays intact.
  let remaining = MAX_EVIDENCE_BYTES;
  const order = [selected, ...LAYERS.filter((layer) => layer !== selected)];
  const excerpts = order.map((layer) => {
    const text = layers[layer - 1];
    const bytes = Buffer.byteLength(text);
    if (bytes > remaining) return { layer, text: "" };
    remaining -= bytes;
    return { layer, text };
  });
  return { reviewedOn: authored.reviewedOn, excerpts, sources };
}
