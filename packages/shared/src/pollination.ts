import { BLOOM_TIMES, isGoneStatus } from './constants';
import { distance } from './geo';

/**
 * Einfacher Befruchter-Hinweis: Eine triploide Sorte liefert keinen
 * brauchbaren Pollen und braucht diploide Befruchter mit ähnlicher Blütezeit
 * in der Nähe (Bienenflug; Faustregel ≤ 100 m). Gewarnt wird nur, wenn im
 * Umkreis kein möglicher Befruchter steht. Als möglicher Befruchter zählt jede
 * lebende Sorte derselben Obstart, die nicht triploid ist und deren Blütezeit
 * höchstens eine Stufe abweicht – unbekannte Blütezeit oder Ploidie zählt im
 * Zweifel als passend (keine Fehlalarme bei lückenhaften Daten).
 */

export const POLLINATOR_RADIUS_M = 100;

export type PollinationVariety = { name: string; ploidy: number | null; bloom: string | null };

export type PollinationTree = {
  id: string;
  label?: string | null;
  lat: number | null;
  lng: number | null;
  species: string | null;
  tree_status?: string | null;
  varieties: PollinationVariety[];
};

export type PollinationWarning = {
  tree_id: string;
  /** triploide Sorten am Baum ohne passenden Befruchter */
  varieties: string[];
};

const bloomRank = (b: string | null) => BLOOM_TIMES.find((x) => x.value === b)?.rank ?? null;

/** Ähnliche Blütezeit (≤ 1 Stufe Abstand; unbekannt = passend). */
export function similarBloom(a: string | null, b: string | null): boolean {
  const ra = bloomRank(a), rb = bloomRank(b);
  if (ra == null || rb == null) return true;
  return Math.abs(ra - rb) <= 1;
}

const canPollinate = (v: PollinationVariety, target: PollinationVariety) => v.ploidy !== 3 && similarBloom(v.bloom, target.bloom);

/**
 * Warnungen für alle Bäume einer Liste (z. B. alle sichtbaren Bäume): je Baum
 * die triploiden Sorten, für die im Umkreis `radius` (inkl. weiterer Sorten am
 * selben Baum) kein möglicher Befruchter steht. Bäume ohne Position werden
 * übersprungen; abgegangene Bäume sind weder Ziel noch Befruchter.
 */
export function pollinationWarnings(trees: readonly PollinationTree[], radius = POLLINATOR_RADIUS_M): PollinationWarning[] {
  const alive = trees.filter((t) => !isGoneStatus(t.tree_status) && t.lat != null && t.lng != null);
  const out: PollinationWarning[] = [];
  for (const t of alive) {
    const triploids = t.varieties.filter((v) => v.ploidy === 3);
    if (!triploids.length) continue;
    const near = alive.filter((o) => o.id === t.id || (o.species === t.species && distance({ lat: t.lat!, lng: t.lng! }, { lat: o.lat!, lng: o.lng! }) <= radius));
    const missing = triploids.filter((tv) => !near.some((o) => o.varieties.some((v) => canPollinate(v, tv))));
    if (missing.length) out.push({ tree_id: t.id, varieties: missing.map((v) => v.name) });
  }
  return out;
}

/** Hinweistext für einen Baum mit Warnung. */
export function pollinationHint(w: PollinationWarning, radius = POLLINATOR_RADIUS_M): string {
  const names = w.varieties.join(', ');
  return `${names} ist triploid und taugt nicht als Befruchter. Im Umkreis von ${radius} m steht keine diploide Sorte ähnlicher Blütezeit – für guten Fruchtansatz einen Befruchter nachpflanzen oder aufveredeln.`;
}
