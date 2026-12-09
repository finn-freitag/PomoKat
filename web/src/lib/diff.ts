/**
 * Nur geänderte Felder eines Formulars ermitteln: Web-Formulare senden lediglich
 * die Differenz zum Ausgangsstand, damit zwischenzeitliche Änderungen anderer
 * Geräte an anderen Feldern nicht mit veralteten Werten überschrieben werden
 * (Last-Write-Wins pro Feld). Gilt für Client und Server.
 */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

export function sameFieldValue(a: unknown, b: unknown): boolean {
  return stable(a) === stable(b);
}

/** Felder aus `next`, deren Wert sich gegenüber `initial` geändert hat. */
export function changedFields(initial: Record<string, unknown>, next: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) if (!sameFieldValue(initial[k], v)) out[k] = v;
  return out;
}
