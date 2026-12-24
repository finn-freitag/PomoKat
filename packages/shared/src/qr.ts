import { isUuid, isValidShortId } from './ids';

export type ParsedQrCode =
  | { kind: 'tree_short_id'; shortId: string; url?: string }
  | { kind: 'tree_uuid'; id: string; url?: string }
  | { kind: 'meadow_short_id'; shortId: string; url?: string };

/**
 * Erkennt PomoKat-QR-Codes und manuell eingegebene Kurz-IDs (komplett offline):
 * - Öffentliche Plaketten-URLs: `https://…/b/3tgsp`, `example.org/b/3tgsp`, `…/w/3tgsp`
 * - App-/Web-Links: `pomokat://tree/<id>`, `https://…/app/trees/<uuid>`
 * - Direkte Eingabe / Aufdruck: `3tgsp`, `ID 3tgsp`, `<uuid>`
 */
export function parseQrPayload(raw: string): ParsedQrCode | null {
  const s = raw.trim();
  if (!s || s.length > 500) return null;

  const fullUrl = /^https?:\/\//i.test(s) ? s : /^[a-z0-9.-]+\.[a-z]{2,}\/[bw]\//i.test(s) ? `https://${s}` : undefined;

  // 1. Plaketten-Pfad /b/<shortId> (Baum) oder /w/<shortId> (Fläche)
  const plaqueMatch = /(?:^|\/)(b|w)\/([a-z0-9]{4,12})(?:[/?#]|$)/i.exec(s);
  if (plaqueMatch) {
    const type = plaqueMatch[1].toLowerCase();
    const sid = plaqueMatch[2].toLowerCase();
    if (isValidShortId(sid)) {
      return type === 'b'
        ? { kind: 'tree_short_id', shortId: sid, url: fullUrl }
        : { kind: 'meadow_short_id', shortId: sid, url: fullUrl };
    }
  }

  // 2. App-Deep-Link oder Web-Baum-URL (/tree/<id>, /trees/<id>)
  const treePath = /(?:^|\/)trees?\/([a-z0-9-]{4,36})(?:[/?#]|$)/i.exec(s);
  if (treePath) {
    const token = treePath[1].toLowerCase();
    if (isUuid(token)) return { kind: 'tree_uuid', id: token, url: fullUrl };
    if (isValidShortId(token)) return { kind: 'tree_short_id', shortId: token, url: fullUrl };
  }

  // 3. Rohe UUID
  if (isUuid(s as unknown)) {
    return { kind: 'tree_uuid', id: s.toLowerCase() };
  }

  // 4. „ID 3tgsp“ / „Baum-ID: 3tgsp“ oder reine Kurz-ID
  const idPrefix = /^(?:baum[-\s]*)?id[:\s]+([a-z0-9]{4,8})$/i.exec(s);
  if (idPrefix && isValidShortId(idPrefix[1].toLowerCase())) {
    return { kind: 'tree_short_id', shortId: idPrefix[1].toLowerCase() };
  }

  const lower = s.toLowerCase();
  if (isValidShortId(lower)) {
    return { kind: 'tree_short_id', shortId: lower };
  }

  return null;
}
