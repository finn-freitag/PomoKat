import { DEFAULT_SPECIES, isGoneStatus, SPECIES } from './constants';
import type { Species } from './types';

/**
 * Gemeinsame Listenfilter für App und Web: Obstart und abgegangene Bäume.
 * Abgegangene Bäume (abgestorben/gefällt) sind standardmäßig ausgeblendet.
 */

/** Gewählte Obstart oder 'all' (alle Arten). */
export type SpeciesFilter = Species | 'all';

export type TreeFilter = { species?: SpeciesFilter | null; showGone?: boolean };

/** Obstart einer Zeile (fehlend = Apfel, Altbestand). */
export const speciesOf = (row: { species?: string | null }) => row.species || DEFAULT_SPECIES;

export function matchesSpecies(row: { species?: string | null }, f: SpeciesFilter | null | undefined): boolean {
  return !f || f === 'all' || speciesOf(row) === f;
}

export function matchesTreeFilter(t: { species?: string | null; tree_status?: string | null }, f: TreeFilter): boolean {
  if (!f.showGone && isGoneStatus(t.tree_status)) return false;
  return matchesSpecies(t, f.species);
}

export function filterTrees<T extends { species?: string | null; tree_status?: string | null }>(trees: readonly T[], f: TreeFilter): T[] {
  return trees.filter((t) => matchesTreeFilter(t, f));
}

/** Anzahl je Obstart (nur Arten, die vorkommen, in SPECIES-Reihenfolge). */
export function speciesCounts(rows: readonly { species?: string | null }[]): { species: Species; count: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(speciesOf(r), (map.get(speciesOf(r)) ?? 0) + 1);
  return SPECIES.filter((s) => map.has(s.value)).map((s) => ({ species: s.value, count: map.get(s.value)! }));
}

/** Obstarten, die in den Zeilen vorkommen (für Filter-Chips; leer, wenn nur eine Art vorkommt). */
export function speciesFilterOptions(rows: readonly { species?: string | null }[]): Species[] {
  const present = speciesCounts(rows).map((c) => c.species);
  return present.length > 1 ? present : [];
}

/** Wert aus einer URL bzw. Auswahl lesen (unbekannt = alle). */
export function parseSpeciesFilter(v: unknown): SpeciesFilter {
  return typeof v === 'string' && SPECIES.some((s) => s.value === v) ? (v as Species) : 'all';
}
