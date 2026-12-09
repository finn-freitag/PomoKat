/**
 * Suche tolerant gegenüber Groß-/Kleinschreibung, Akzenten und Umlaut-Schreibweisen:
 * „Goldparmäne“, „Goldparmaene“ und „goldparmane“ ergeben denselben Suchschlüssel.
 */
export function normalizeSearch(s: string | null | undefined): string {
  return (s ?? '')
    .toLocaleLowerCase('de')
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u');
}

/** Enthält einer der Texte den Suchbegriff (normalisiert)? Leerer Begriff passt immer. */
export function matchesSearch(query: string, ...texts: (string | null | undefined)[]): boolean {
  const q = normalizeSearch(query.trim());
  if (!q) return true;
  return texts.some((t) => normalizeSearch(t).includes(q));
}
