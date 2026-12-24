import { distance, type LatLng } from './geo';

export type TreeSortMode = 'meadow' | 'nearby' | 'number' | 'lastCut' | 'variety' | 'recent';

export const TREE_SORT_OPTIONS: { value: TreeSortMode; label: string; icon: string }[] = [
  { value: 'nearby', label: 'In meiner Nähe', icon: 'crosshairs-gps' },
  { value: 'meadow', label: 'Fläche & Nr.', icon: 'vector-polygon' },
  { value: 'number', label: 'Nummer', icon: 'numeric' },
  { value: 'lastCut', label: 'Letzter Schnitt', icon: 'content-cut' },
  { value: 'variety', label: 'Sorte A–Z', icon: 'food-apple-outline' },
  { value: 'recent', label: 'Zuletzt geändert', icon: 'clock-outline' },
];

export type SortableTree = {
  id: string;
  label?: string | null;
  meadow_name?: string | null;
  varieties?: string | null;
  last_cut?: string | null;
  lat?: number | null;
  lng?: number | null;
  updated_at?: string | null;
  created_at?: string | null;
};

/** Natürlicher Nummernvergleich („2“ vor „10“, leere Werte ans Ende). */
export function compareTreeLabels(a: string | null | undefined, b: string | null | undefined): number {
  const la = a?.trim() || '';
  const lb = b?.trim() || '';
  if (!la && !lb) return 0;
  if (!la) return 1;
  if (!lb) return -1;
  return la.localeCompare(lb, 'de', { numeric: true, sensitivity: 'base' });
}

function compareMeadowAndLabel(a: SortableTree, b: SortableTree): number {
  const ma = a.meadow_name?.trim() || '';
  const mb = b.meadow_name?.trim() || '';
  if (ma !== mb) {
    if (!ma) return 1;
    if (!mb) return -1;
    const cmp = ma.localeCompare(mb, 'de', { numeric: true, sensitivity: 'base' });
    if (cmp !== 0) return cmp;
  }
  return compareTreeLabels(a.label, b.label) || (a.created_at ?? '').localeCompare(b.created_at ?? '');
}

/**
 * Sortiert Bäume nach dem gewählten Modus und berechnet gleichzeitig die
 * aktuelle GPS-Entfernung in Metern (falls `userPos` bekannt ist).
 */
export function sortTrees<T extends SortableTree>(
  trees: readonly T[],
  mode: TreeSortMode,
  userPos?: LatLng | null,
): { tree: T; distanceM: number | null }[] {
  const decorated = trees.map((tree) => ({
    tree,
    distanceM:
      userPos && tree.lat != null && tree.lng != null && Number.isFinite(tree.lat) && Number.isFinite(tree.lng)
        ? distance(userPos, { lat: tree.lat, lng: tree.lng })
        : null,
  }));

  decorated.sort((a, b) => {
    switch (mode) {
      case 'nearby': {
        if (a.distanceM == null && b.distanceM == null) return compareMeadowAndLabel(a.tree, b.tree);
        if (a.distanceM == null) return 1;
        if (b.distanceM == null) return -1;
        return a.distanceM - b.distanceM || compareTreeLabels(a.tree.label, b.tree.label);
      }
      case 'number':
        return compareTreeLabels(a.tree.label, b.tree.label) || compareMeadowAndLabel(a.tree, b.tree);
      case 'lastCut': {
        const ca = a.tree.last_cut || '';
        const cb = b.tree.last_cut || '';
        // Nie geschnittene Bäume zuerst, danach ältester Schnitt zuerst
        if (!ca && !cb) return compareMeadowAndLabel(a.tree, b.tree);
        if (!ca) return -1;
        if (!cb) return 1;
        return ca.localeCompare(cb) || compareMeadowAndLabel(a.tree, b.tree);
      }
      case 'variety': {
        const va = a.tree.varieties?.trim() || '';
        const vb = b.tree.varieties?.trim() || '';
        if (!va && !vb) return compareMeadowAndLabel(a.tree, b.tree);
        if (!va) return 1;
        if (!vb) return -1;
        return va.localeCompare(vb, 'de', { sensitivity: 'base' }) || compareTreeLabels(a.tree.label, b.tree.label);
      }
      case 'recent': {
        const ua = a.tree.updated_at || a.tree.created_at || '';
        const ub = b.tree.updated_at || b.tree.created_at || '';
        return ub.localeCompare(ua) || compareMeadowAndLabel(a.tree, b.tree);
      }
      case 'meadow':
      default:
        return compareMeadowAndLabel(a.tree, b.tree);
    }
  });

  return decorated;
}
