import 'server-only';

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';

/**
 * Druckfertige QR-Plaketten (z. B. für witterungsbeständige Alu-Schilder).
 * Baum-Plaketten zeigen groß die Sorte, Wiesen-Plaketten den Namen der Wiese.
 * Alles Weitere steht auf der Infoseite hinter dem QR-Code und aktualisiert
 * sich ohne neues Schild.
 */

export type Plaque = {
  kind: 'tree' | 'meadow';
  shortId: string;
  /** Große Zeile: Sorte(n) bzw. Name der Wiese; null = Baum ohne bestimmte Sorte */
  headline: string | null;
  label: string | null;
  meadow: string | null;
};
export type PlaqueOptions = { baseUrl: string; title: string; layout: 'single' | 'sheet'; showLabel: boolean };

const MM = 72 / 25.4;
export const PLAQUE_W = 85; // mm (Scheckkarten-ähnlich, gängiges Schildformat)
export const PLAQUE_H = 55;
const PAD = 4; // mm
const QR = 41; // mm – gut scanbar, lässt Platz für eine große Sortenzeile
const GAP = 3; // mm zwischen QR-Code und Text
const TEXT_W = PLAQUE_W - PAD - QR - GAP - PAD; // mm

function qrMatrix(text: string) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const data = qr.modules.data;
  return { size, dark: (x: number, y: number) => !!data[y * size + x] };
}

export const plaqueUrl = (baseUrl: string, p: Pick<Plaque, 'kind' | 'shortId'>) => `${baseUrl}/${p.kind === 'meadow' ? 'w' : 'b'}/${p.shortId}`;

/** Inhalt einer Plakette unabhängig vom Ausgabeformat. */
export function plaqueText(p: Plaque, o: PlaqueOptions) {
  const headline = p.headline?.trim() || (p.kind === 'tree' ? (p.label ? `Baum ${p.label}` : 'Streuobstbaum') : 'Streuobstwiese');
  let small: string | null = null;
  if (p.kind === 'tree' && o.showLabel) {
    small = [p.headline && p.label ? `Baum ${p.label}` : null, p.meadow].filter(Boolean).join(' · ') || null;
  } else if (p.kind === 'meadow') small = 'Streuobstwiese';
  return {
    title: o.title,
    hint: p.kind === 'meadow' ? 'Bäume, Sorten, Reifezeiten:' : 'Mehr zum Baum:',
    hint2: 'QR-Code scannen',
    headline,
    small,
    url: plaqueUrl(o.baseUrl, p).replace(/^https?:\/\//, ''),
  };
}

/**
 * Umbruch und Schriftgröße für die große Zeile: größtmögliche Schrift, bei der
 * der Text in höchstens `maxLines` Zeilen passt. Zu lange Einzelwörter werden
 * später gestaucht.
 */
export function wrapFit(text: string, maxW: number, maxH: number, maxSize: number, minSize: number, measure: (s: string, size: number) => number, maxLines = 3) {
  const words = text.split(/\s+/).filter(Boolean);
  const wrap = (size: number) => {
    const lines: string[] = [];
    for (const w of words) {
      const cur = lines[lines.length - 1];
      if (cur != null && measure(`${cur} ${w}`, size) <= maxW) lines[lines.length - 1] = `${cur} ${w}`;
      else lines.push(w);
    }
    return lines;
  };
  for (let size = maxSize; size >= minSize; size -= maxSize / 40) {
    const lines = wrap(size);
    if (lines.length <= maxLines && lines.length * size * 1.12 <= maxH && lines.every((l) => measure(l, size) <= maxW)) return { size, lines };
  }
  const lines = wrap(minSize);
  // Notfalls: auf maxLines Zeilen zusammenfassen (wird beim Zeichnen gestaucht)
  if (lines.length > maxLines) lines.splice(maxLines - 1, lines.length, lines.slice(maxLines - 1).join(' '));
  return { size: minSize, lines };
}

/** Nur Zeichen, die die PDF-Standardschrift darstellen kann (WinAnsi). */
function winAnsi(s: string) {
  return s.replace(/[^\x20-\x7E\xA0-\xFF€]/g, '?');
}

function fit(font: PDFFont, text: string, size: number, maxW: number) {
  let s = size;
  while (s > 5 && font.widthOfTextAtSize(text, s) > maxW) s -= 0.25;
  return s;
}

function drawPlaque(page: PDFPage, x: number, y: number, p: Plaque, o: PlaqueOptions, bold: PDFFont, regular: PDFFont) {
  const w = PLAQUE_W * MM;
  const h = PLAQUE_H * MM;
  const t = plaqueText(p, o);
  page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
  const qrSize = QR * MM;
  const qx = x + PAD * MM;
  const qy = y + (h - qrSize) / 2;
  const m = qrMatrix(plaqueUrl(o.baseUrl, p));
  const quiet = 1;
  const cell = qrSize / (m.size + quiet * 2);
  for (let yy = 0; yy < m.size; yy++) {
    for (let xx = 0; xx < m.size; xx++) {
      if (!m.dark(xx, yy)) continue;
      page.drawRectangle({ x: qx + (xx + quiet) * cell, y: qy + qrSize - (yy + quiet + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: rgb(0, 0, 0) });
    }
  }
  const tx = qx + qrSize + GAP * MM;
  const tw = TEXT_W * MM;
  const top = y + h - PAD * MM;
  const title = winAnsi(t.title);
  page.drawText(title, { x: tx, y: top - 9, size: fit(bold, title, 10, tw), font: bold, color: rgb(0.18, 0.36, 0.12) });
  page.drawText(winAnsi(t.hint), { x: tx, y: top - 20, size: fit(regular, winAnsi(t.hint), 7, tw), font: regular });
  page.drawText(t.hint2, { x: tx, y: top - 28.5, size: 7, font: regular });

  // Große Zeile mittig im freien Bereich
  const bottom = y + PAD * MM + (t.small ? 20 : 11);
  const areaTop = top - 34;
  const headline = winAnsi(t.headline);
  const { size, lines } = wrapFit(headline, tw, areaTop - bottom, 22, 8, (s, sz) => bold.widthOfTextAtSize(s, sz));
  const lh = size * 1.12;
  let ly = (areaTop + bottom) / 2 + (lines.length * lh) / 2 - size * 0.82;
  for (const l of lines) {
    page.drawText(l, { x: tx, y: ly, size: fit(bold, l, size, tw), font: bold });
    ly -= lh;
  }

  if (t.small) {
    const s = winAnsi(t.small);
    page.drawText(s, { x: tx, y: y + PAD * MM + 11, size: fit(regular, s, 7.5, tw), font: regular });
  }
  const url = winAnsi(t.url);
  page.drawText(url, { x: tx, y: y + PAD * MM + 1, size: fit(regular, url, 7, tw), font: regular, color: rgb(0.3, 0.3, 0.3) });
}

export async function plaquesPdf(items: Plaque[], o: PlaqueOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${o.title} – QR-Plaketten`);
  doc.setCreator('PomoKat');
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  if (o.layout === 'single') {
    for (const p of items) {
      const page = doc.addPage([PLAQUE_W * MM, PLAQUE_H * MM]);
      drawPlaque(page, 0, 0, p, o, bold, regular);
    }
  } else {
    // A4 hoch, 2 × 5 Plaketten, mittig
    const A4 = [210 * MM, 297 * MM] as const;
    const cols = 2;
    const rows = 5;
    const gap = 4 * MM;
    const gw = cols * PLAQUE_W * MM + (cols - 1) * gap;
    const gh = rows * PLAQUE_H * MM + (rows - 1) * gap;
    const ox = (A4[0] - gw) / 2;
    const oy = (A4[1] - gh) / 2;
    for (let i = 0; i < items.length; i += cols * rows) {
      const page = doc.addPage([A4[0], A4[1]]);
      items.slice(i, i + cols * rows).forEach((p, j) => {
        const c = j % cols;
        const r = Math.floor(j / cols);
        drawPlaque(page, ox + c * (PLAQUE_W * MM + gap), A4[1] - oy - (r + 1) * PLAQUE_H * MM - r * gap, p, o, bold, regular);
      });
    }
  }
  if (!items.length) doc.addPage();
  return doc.save();
}

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Geschätzte Textbreite in Helvetica (mm bei Schriftgröße in mm). */
const estW = (text: string, size: number, boldFont = false) => text.length * size * (boldFont ? 0.6 : 0.54);

/** Text, der (geschätzt) breiter als der Platz ist, wird gestaucht. */
function fitAttr(text: string, size: number, maxW: number, boldFont = false) {
  return estW(text, size, boldFont) > maxW ? ` textLength="${maxW.toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : '';
}

const PT = 25.4 / 72; // 1 pt in mm

function plaqueSvg(p: Plaque, o: PlaqueOptions, ox: number, oy: number): string {
  const t = plaqueText(p, o);
  const qy = oy + (PLAQUE_H - QR) / 2;
  const qx = ox + PAD;
  const m = qrMatrix(plaqueUrl(o.baseUrl, p));
  const quiet = 1;
  const cell = QR / (m.size + quiet * 2);
  let path = '';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.dark(x, y)) path += `M${(qx + (x + quiet) * cell).toFixed(3)} ${(qy + (y + quiet) * cell).toFixed(3)}h${cell.toFixed(3)}v${cell.toFixed(3)}h-${cell.toFixed(3)}z`;
  const tx = qx + QR + GAP;
  const tw = TEXT_W;
  const top = oy + PAD;
  const font = 'font-family="Helvetica, Arial, sans-serif"';
  const bottom = oy + PLAQUE_H - PAD - (t.small ? 20 : 11) * PT;
  const areaTop = top + 34 * PT;
  const { size, lines } = wrapFit(t.headline, tw, bottom - areaTop, 22 * PT, 8 * PT, (s, sz) => estW(s, sz, true));
  const lh = size * 1.12;
  const firstBaseline = (areaTop + bottom) / 2 - (lines.length * lh) / 2 + size * 0.82;
  const headline = lines
    .map((l, i) => `<text x="${tx}" y="${(firstBaseline + i * lh).toFixed(2)}" ${font} font-weight="700" font-size="${size.toFixed(2)}"${fitAttr(l, size, tw, true)}>${xml(l)}</text>`)
    .join('\n  ');
  return `<g>
  <rect x="${ox}" y="${oy}" width="${PLAQUE_W}" height="${PLAQUE_H}" fill="#fff" stroke="#999" stroke-width="0.2"/>
  <path d="${path}" fill="#000"/>
  <text x="${tx}" y="${top + 9 * PT}" ${font} font-weight="700" font-size="${(10 * PT).toFixed(2)}" fill="#2F5D1E"${fitAttr(t.title, 10 * PT, tw, true)}>${xml(t.title)}</text>
  <text x="${tx}" y="${top + 20 * PT}" ${font} font-size="${(7 * PT).toFixed(2)}"${fitAttr(t.hint, 7 * PT, tw)}>${xml(t.hint)}</text>
  <text x="${tx}" y="${top + 28.5 * PT}" ${font} font-size="${(7 * PT).toFixed(2)}">${xml(t.hint2)}</text>
  ${headline}
  ${t.small ? `<text x="${tx}" y="${(oy + PLAQUE_H - PAD - 11 * PT).toFixed(2)}" ${font} font-size="${(7.5 * PT).toFixed(2)}"${fitAttr(t.small, 7.5 * PT, tw)}>${xml(t.small)}</text>` : ''}
  <text x="${tx}" y="${(oy + PLAQUE_H - PAD - 1 * PT).toFixed(2)}" ${font} font-size="${(7 * PT).toFixed(2)}" fill="#4d4d4d"${fitAttr(t.url, 7 * PT, tw)}>${xml(t.url)}</text>
</g>`;
}

/** SVG in Millimetern: eine Plakette oder ein Bogen mit allen Plaketten (2 Spalten). */
export function plaquesSvg(items: Plaque[], o: PlaqueOptions): string {
  const cols = items.length === 1 ? 1 : 2;
  const gap = 4;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const W = cols * PLAQUE_W + (cols - 1) * gap;
  const H = rows * PLAQUE_H + (rows - 1) * gap;
  const body = items.map((p, i) => plaqueSvg(p, o, (i % cols) * (PLAQUE_W + gap), Math.floor(i / cols) * (PLAQUE_H + gap))).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">
${body}
</svg>`;
}
