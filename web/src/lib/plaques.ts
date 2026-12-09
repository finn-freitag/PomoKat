import 'server-only';

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';

/**
 * Druckfertige QR-Baumplaketten (z. B. für witterungsbeständige Alu-Schilder).
 * Das Schild enthält nur die dauerhafte Kurz-URL und die Baum-ID im Klartext –
 * Sorte usw. stehen auf der Infoseite und aktualisieren sich ohne neues Schild.
 */

export type Plaque = { shortId: string; label: string | null; meadow: string | null };
export type PlaqueOptions = { baseUrl: string; title: string; layout: 'single' | 'sheet'; showLabel: boolean };

const MM = 72 / 25.4;
export const PLAQUE_W = 85; // mm (Scheckkarten-ähnlich, gängiges Schildformat)
export const PLAQUE_H = 55;

function qrMatrix(text: string) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const data = qr.modules.data;
  return { size, dark: (x: number, y: number) => !!data[y * size + x] };
}

export const plaqueUrl = (baseUrl: string, shortId: string) => `${baseUrl}/b/${shortId}`;

/** Nur Zeichen, die die PDF-Standardschrift darstellen kann (WinAnsi). */
function winAnsi(s: string) {
  return s.replace(/[^\x20-\x7E -ÿ€]/g, '?');
}

function fit(font: PDFFont, text: string, size: number, maxW: number) {
  let s = size;
  while (s > 6 && font.widthOfTextAtSize(text, s) > maxW) s -= 0.5;
  return s;
}

function drawPlaque(page: PDFPage, x: number, y: number, p: Plaque, o: PlaqueOptions, bold: PDFFont, regular: PDFFont) {
  const w = PLAQUE_W * MM;
  const h = PLAQUE_H * MM;
  // Rahmen (Schnittlinie)
  page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
  const pad = 4 * MM;
  const qrSize = h - 2 * pad;
  const m = qrMatrix(plaqueUrl(o.baseUrl, p.shortId));
  const quiet = 2;
  const cell = qrSize / (m.size + quiet * 2);
  for (let yy = 0; yy < m.size; yy++) {
    for (let xx = 0; xx < m.size; xx++) {
      if (!m.dark(xx, yy)) continue;
      page.drawRectangle({ x: x + pad + (xx + quiet) * cell, y: y + h - pad - (yy + quiet + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: rgb(0, 0, 0) });
    }
  }
  const tx = x + pad + qrSize + 2 * MM;
  const tw = w - (tx - x) - pad;
  const title = winAnsi(o.title);
  page.drawText(title, { x: tx, y: y + h - pad - 9, size: fit(bold, title, 10, tw), font: bold, color: rgb(0.18, 0.36, 0.12) });
  page.drawText('Infos zum Baum:', { x: tx, y: y + h - pad - 22, size: 7.5, font: regular });
  page.drawText('QR-Code scannen', { x: tx, y: y + h - pad - 31, size: 7.5, font: regular });
  const idSize = fit(bold, p.shortId, 26, tw);
  page.drawText(p.shortId, { x: tx, y: y + h / 2 - idSize / 2 - 2, size: idSize, font: bold });
  if (o.showLabel && (p.label || p.meadow)) {
    const l = winAnsi([p.label ? `Baum ${p.label}` : null, p.meadow].filter(Boolean).join(' · '));
    page.drawText(l, { x: tx, y: y + pad + 12, size: fit(regular, l, 7.5, tw), font: regular });
  }
  const url = winAnsi(plaqueUrl(o.baseUrl, p.shortId).replace(/^https?:\/\//, ''));
  page.drawText(url, { x: tx, y: y + pad + 2, size: fit(regular, url, 7, tw), font: regular });
}

export async function plaquesPdf(items: Plaque[], o: PlaqueOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${o.title} – Baumplaketten`);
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

/** Text, der (geschätzt) breiter als der Platz ist, wird gestaucht. */
function fitAttr(text: string, size: number, maxW: number) {
  return text.length * size * 0.56 > maxW ? ` textLength="${maxW.toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : '';
}

function plaqueSvg(p: Plaque, o: PlaqueOptions, ox: number, oy: number): string {
  const pad = 4;
  const qrSize = PLAQUE_H - 2 * pad;
  const m = qrMatrix(plaqueUrl(o.baseUrl, p.shortId));
  const quiet = 2;
  const cell = qrSize / (m.size + quiet * 2);
  let path = '';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.dark(x, y)) path += `M${(ox + pad + (x + quiet) * cell).toFixed(3)} ${(oy + pad + (y + quiet) * cell).toFixed(3)}h${cell.toFixed(3)}v${cell.toFixed(3)}h-${cell.toFixed(3)}z`;
  const tx = ox + pad + qrSize + 2;
  const tw = PLAQUE_W - (tx - ox) - pad;
  const label = o.showLabel ? [p.label ? `Baum ${p.label}` : null, p.meadow].filter(Boolean).join(' · ') : '';
  return `<g>
  <rect x="${ox}" y="${oy}" width="${PLAQUE_W}" height="${PLAQUE_H}" fill="#fff" stroke="#999" stroke-width="0.2"/>
  <path d="${path}" fill="#000"/>
  <text x="${tx}" y="${oy + pad + 3.5}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="3.6" fill="#2F5D1E"${fitAttr(o.title, 3.6, tw)}>${xml(o.title)}</text>
  <text x="${tx}" y="${oy + pad + 8}" font-family="Helvetica, Arial, sans-serif" font-size="2.6">Infos zum Baum:</text>
  <text x="${tx}" y="${oy + pad + 11.2}" font-family="Helvetica, Arial, sans-serif" font-size="2.6">QR-Code scannen</text>
  <text x="${tx}" y="${oy + PLAQUE_H / 2 + 4}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="9" textLength="${PLAQUE_W - (tx - ox) - pad}" lengthAdjust="spacingAndGlyphs">${xml(p.shortId)}</text>
  ${label ? `<text x="${tx}" y="${oy + PLAQUE_H - pad - 4.5}" font-family="Helvetica, Arial, sans-serif" font-size="2.6"${fitAttr(label, 2.6, tw)}>${xml(label)}</text>` : ''}
  <text x="${tx}" y="${oy + PLAQUE_H - pad}" font-family="Helvetica, Arial, sans-serif" font-size="2.3"${fitAttr(plaqueUrl(o.baseUrl, p.shortId).replace(/^https?:\/\//, ''), 2.3, tw)}>${xml(plaqueUrl(o.baseUrl, p.shortId).replace(/^https?:\/\//, ''))}</text>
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
