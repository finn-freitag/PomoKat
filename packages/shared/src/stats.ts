import { CUT_TYPES } from './constants';

export type YieldYear = { year: number; bonitur: number | null; kg: number | null };

/** Ertrag je Jahr: höchste Bonitur (Behang) und Summe kg – macht Alternanz sichtbar. */
export function yieldByYear(logs: { type: string; date: string; bonitur: number | null; kg: number | null }[]): YieldYear[] {
  const map = new Map<number, YieldYear>();
  for (const l of logs) {
    if (l.type !== 'ertrag') continue;
    const year = Number(l.date.slice(0, 4));
    if (!year) continue;
    const y = map.get(year) ?? { year, bonitur: null, kg: null };
    if (l.bonitur != null) y.bonitur = Math.max(y.bonitur ?? 0, l.bonitur);
    if (l.kg != null) y.kg = (y.kg ?? 0) + l.kg;
    map.set(year, y);
  }
  return [...map.values()].sort((a, b) => a.year - b.year);
}

/** „Mehr als n Jahre ohne Schnitt“ (nie geschnitten zählt auch). */
export function notCutSince(lastCut: string | null, years: number, now = Date.now()): boolean {
  return !lastCut || now - new Date(lastCut).getTime() > years * 365.25 * 86400000;
}

export const isCutType = (t: string) => (CUT_TYPES as string[]).includes(t);

/**
 * Arbeitsstunden: Beteiligte eines Eintrags sind der angemeldete Nutzer
 * (user_name) und die Freitext-Namen im Feld „author“ (kommagetrennt).
 * Die Dauer eines Eintrags wird gleichmäßig auf die Beteiligten verteilt.
 * Namen werden ohne Rücksicht auf Groß-/Kleinschreibung zusammengefasst;
 * angezeigt wird die erste Schreibweise.
 */
export function participantsOf(log: { author: string | null; user_name?: string | null }): string[] {
  const names = new Map<string, string>();
  const add = (n: string) => {
    const t = n.trim().replace(/\s+/g, ' ');
    if (!t) return;
    const key = t.toLocaleLowerCase('de');
    if (!names.has(key)) names.set(key, t);
  };
  if (log.user_name) add(log.user_name);
  for (const n of (log.author ?? '').split(/[,;]| und /)) add(n);
  return [...names.values()];
}

/**
 * Verteilt eine Gesamtdauer (Minuten, ganzzahlig) auf n Einträge, ohne dass
 * Minuten verloren gehen oder hinzukommen: Jeder erhält floor(total/n), die
 * ersten (total mod n) Einträge je eine Minute mehr.
 */
export function splitMinutes(total: number, n: number): number[] {
  if (n <= 0) return [];
  const t = Math.max(0, Math.round(total));
  const base = Math.floor(t / n);
  const rest = t - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

export type WorkRow = { person: string; meadow: string; minutes: number; trees: number; entries: number };

/**
 * Arbeitszeit je Person und Fläche. `minutes` ist bewusst ungerundet (Anteile
 * können Bruchteile sein) – gerundet wird erst in der Anzeige, damit Summen
 * über Zeilen stimmen.
 */
export function aggregateWork(
  logs: { tree_id: string; meadow_name: string | null; duration_min: number | null; author: string | null; user_name?: string | null }[],
): WorkRow[] {
  const map = new Map<string, { person: string; meadow: string; minutes: number; trees: Set<string>; entries: number }>();
  for (const l of logs) {
    const people = participantsOf(l);
    if (!people.length) people.push('Unbekannt');
    const share = (l.duration_min ?? 0) / people.length;
    for (const p of people) {
      const meadow = l.meadow_name ?? 'ohne Fläche';
      const key = `${p.toLocaleLowerCase('de')}\u0000${meadow}`;
      const r = map.get(key) ?? { person: p, meadow, minutes: 0, trees: new Set<string>(), entries: 0 };
      r.minutes += share;
      r.trees.add(l.tree_id);
      r.entries++;
      map.set(key, r);
    }
  }
  return [...map.values()]
    .map((r) => ({ person: r.person, meadow: r.meadow, minutes: r.minutes, trees: r.trees.size, entries: r.entries }))
    .sort((a, b) => a.person.localeCompare(b.person, 'de') || a.meadow.localeCompare(b.meadow, 'de'));
}

/** Gesamtminuten einer Liste von Einträgen (Rohsumme, wie die API sie liefert). */
export function totalWorkMinutes(logs: { duration_min: number | null }[]): number {
  return logs.reduce((s, l) => s + (l.duration_min ?? 0), 0);
}

/** Datum für einen nachgetragenen Ertrag eines Vorjahres (App und Web einheitlich). */
export function backdatedYieldDate(year: number): string {
  return `${year}-10-01`;
}
