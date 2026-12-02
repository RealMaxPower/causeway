/** Shared layer-state helpers usable from server or client components. */

export type LayerNumber = 1 | 2 | 3;
export type LayerSeconds = Readonly<Record<LayerNumber, number>>;

export function totalLayerSeconds(seconds: LayerSeconds): number {
  return seconds[1] + seconds[2] + seconds[3];
}

export function totalStudySeconds(nodes: readonly { layerSeconds: LayerSeconds }[]): number {
  return nodes.reduce((total, node) => total + totalLayerSeconds(node.layerSeconds), 0);
}

export function formatStudyTime(seconds: number, compact = false): string {
  if (seconds < 60) return compact ? `${seconds}s` : `${seconds} sec`;
  const minutes = Math.round(seconds / 60);
  return compact ? `${minutes}m` : `${minutes} min`;
}

/** Parse the `?l=N` search-param value into a valid layer number; defaults to 1. */
export function parseLayer(value: string | string[] | undefined): LayerNumber {
  const v = Array.isArray(value) ? value[0] : value;
  const n = parseInt(v ?? "1", 10);
  return n === 2 || n === 3 ? n : 1;
}
