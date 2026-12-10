import 'server-only';

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';

import { MONTHS } from '@pomokat/shared';

/**
 * Druckfertige QR-Plaketten (z. B. für witterungsbeständige Alu-Schilder).
 *
 * Aufbau: links der QR-Code (abschaltbar), rechts ein Textblock mit den
 * ausgewählten Angaben untereinander. Ohne QR-Code nimmt der Textblock die
 * ganze Plakette ein. Die Hauptzeile (Sorte bzw. Name der Fläche) wird so groß
 * wie möglich gesetzt; je mehr Angaben, desto kleiner wird alles.
 */

export type Plaque = {
  kind: 'tree' | 'meadow';
  shortId: string;
  /** Große Zeile: Sorte(n) bzw. Name der Wiese; null = Baum ohne bestimmte Sorte */
  headline: string | null;
  label: string | null;
  meadow: string | null;
  /** Obstart als Anzeigename (z. B. „Apfel“) */
  species?: string | null;
  plantingYear?: number | null;
  plantingEstimated?: boolean;
  sponsor?: string | null;
  /** Reifemonat der Hauptsorte (1–12) */
  ripeningMonth?: number | null;
  treeCount?: number | null;
  varietyCount?: number | null;
};

export const PLAQUE_FIELDS = ['qr', 'title', 'hint', 'species', 'headline', 'label', 'meadow', 'ripening', 'planted', 'sponsor', 'stats', 'note', 'shortId', 'url'] as const;
export type PlaqueField = (typeof PLAQUE_FIELDS)[number];
export const DEFAULT_PLAQUE_FIELDS: PlaqueField[] = ['qr', 'title', 'hint', 'species', 'headline', 'label', 'meadow', 'stats', 'url'];

export type PlaqueOptions = {
  baseUrl: string;
  title: string;
  layout: 'single' | 'sheet';
  /** Was auf der Plakette erscheint (Standard: DEFAULT_PLAQUE_FIELDS) */
  fields?: readonly PlaqueField[];
  /** Eigener Text (Feld „note“), gilt für alle Plaketten */
  note?: string | null;
};

/** Liest die Feldauswahl aus einem Query-Parameter (`show=qr,headline,…`). */
export function parsePlaqueFields(show: string | null, legacyLabel?: string | null): PlaqueField[] {
  if (show == null) return DEFAULT_PLAQUE_FIELDS.filter((f) => legacyLabel !== '0' || (f !== 'label' && f !== 'meadow'));
  const set = new Set(show.split(','));
  return PLAQUE_FIELDS.filter((f) => set.has(f));
}

const MM = 72 / 25.4;
const PT = 25.4 / 72; // 1 pt in mm
export const PLAQUE_W = 85; // mm (Scheckkarten-ähnlich, gängiges Schildformat)
export const PLAQUE_H = 55;
const PAD = 4; // mm
const QR = 41; // mm – gut scanbar
const GAP = 3; // mm zwischen QR-Code und Text

function qrMatrix(text: string) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const data = qr.modules.data;
  return { size, dark: (x: number, y: number) => !!data[y * size + x] };
}

export const plaqueUrl = (baseUrl: string, p: Pick<Plaque, 'kind' | 'shortId'>) => `${baseUrl}/${p.kind === 'meadow' ? 'w' : 'b'}/${p.shortId}`;

// ---------------------------------------------------------------------------
// Inhalt
// ---------------------------------------------------------------------------

type FontKey = 'bold' | 'regular' | 'italic' | 'mono';
type Role = 'title' | 'hint' | 'overline' | 'headline' | 'detail' | 'note' | 'id' | 'url';
export type PlaqueLine = { field: PlaqueField; role: Role; text: string };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Inhalt einer Plakette unabhängig vom Ausgabeformat (Reihenfolge = Reihenfolge auf der Plakette). */
export function plaqueLines(p: Plaque, o: PlaqueOptions): { qr: boolean; lines: PlaqueLine[] } {
  const f = new Set(o.fields ?? DEFAULT_PLAQUE_FIELDS);
  const qr = f.has('qr');
  const lines: PlaqueLine[] = [];
  const add = (field: PlaqueField, role: Role, text: string | null | undefined) => {
    const t = text?.replace(/\s+/g, ' ').trim();
    if (f.has(field) && t) lines.push({ field, role, text: t });
  };
  const tree = p.kind === 'tree';
  // Baum ohne Sorte: „Baum <Nummer>“ wird zur großen Zeile (und nicht noch einmal klein wiederholt)
  const headline = p.headline?.trim() || (tree ? (p.label ? `Baum ${p.label}` : 'Streuobstbaum') : 'Streuobstwiese');
  const labelInHeadline = tree && !p.headline?.trim() && !!p.label && f.has('headline');

  add('title', 'title', o.title);
  if (qr) {
    add('hint', 'hint', tree ? 'Mehr zum Baum:' : 'Bäume, Sorten, Reifezeiten:');
    add('hint', 'hint', 'QR-Code scannen');
  }
  add('species', 'overline', tree ? p.species : 'Streuobstwiese');
  add('headline', 'headline', headline);
  if (tree) {
    if (!labelInHeadline) add('label', 'detail', p.label ? `Baum ${p.label}` : null);
    add('meadow', 'detail', p.meadow);
    add('ripening', 'detail', p.ripeningMonth ? `Reife: ${MONTHS[p.ripeningMonth - 1]}` : null);
    add('planted', 'detail', p.plantingYear ? `Gepflanzt ${p.plantingEstimated ? 'ca. ' : ''}${p.plantingYear}` : null);
    add('sponsor', 'detail', p.sponsor ? `Pate: ${p.sponsor}` : null);
  } else {
    const stats = [p.treeCount ? plural(p.treeCount, 'Baum', 'Bäume') : null, p.varietyCount ? plural(p.varietyCount, 'Sorte', 'Sorten') : null].filter(Boolean).join(' · ');
    add('stats', 'detail', stats);
  }
  add('note', 'note', o.note);
  add('shortId', 'id', `ID ${p.shortId}`);
  add('url', 'url', plaqueUrl(o.baseUrl, p).replace(/^https?:\/\//, ''));
  return { qr, lines };
}

// ---------------------------------------------------------------------------
// Layout (in mm, y von oben) – gemeinsam für PDF und SVG
// ---------------------------------------------------------------------------

type Measure = (text: string, size: number, font: FontKey) => number;
type Style = { pt: number; font: FontKey; color: string; maxLines: number; lh: number; section: 'top' | 'middle' | 'bottom'; gap: number };

const GREEN = '#2F5D1E';
const STYLES: Record<Role, Style> = {
  title: { pt: 10, font: 'bold', color: GREEN, maxLines: 1, lh: 1.2, section: 'top', gap: 0 },
  hint: { pt: 7, font: 'regular', color: '#000000', maxLines: 1, lh: 1.25, section: 'top', gap: 1.2 },
  overline: { pt: 8, font: 'bold', color: GREEN, maxLines: 1, lh: 1.2, section: 'middle', gap: 0 },
  headline: { pt: 22, font: 'bold', color: '#000000', maxLines: 3, lh: 1.1, section: 'middle', gap: 0.6 },
  detail: { pt: 8, font: 'regular', color: '#000000', maxLines: 2, lh: 1.22, section: 'middle', gap: 0.5 },
  note: { pt: 7.5, font: 'italic', color: '#333333', maxLines: 3, lh: 1.22, section: 'middle', gap: 1.2 },
  id: { pt: 7, font: 'mono', color: '#4d4d4d', maxLines: 1, lh: 1.25, section: 'bottom', gap: 0 },
  url: { pt: 7, font: 'regular', color: '#4d4d4d', maxLines: 1, lh: 1.25, section: 'bottom', gap: 0.2 },
};
const ASC = 0.8; // Grundlinie unter Oberkante, Anteil der Schriftgröße
const DESC = 0.22;

export type TextOp = { text: string; x: number; y: number; size: number; font: FontKey; color: string; maxW: number; align: 'left' | 'center' };
export type PlaqueLayout = { qr: { x: number; y: number; size: number } | null; texts: TextOp[] };

/**
 * Greedy-Umbruch auf `maxLines` Zeilen. Was nicht passt, landet in der letzten
 * Zeile (wird beim Zeichnen gestaucht).
 */
function wrap(text: string, maxW: number, size: number, font: FontKey, measure: Measure, maxLines: number) {
  const lines: string[] = [];
  for (const w of text.split(' ')) {
    const cur = lines[lines.length - 1];
    if (cur != null && measure(`${cur} ${w}`, size, font) <= maxW) lines[lines.length - 1] = `${cur} ${w}`;
    else lines.push(w);
  }
  if (lines.length > maxLines) lines.splice(maxLines - 1, lines.length, lines.slice(maxLines - 1).join(' '));
  return lines;
}

/**
 * Umbruch und Schriftgröße für die große Zeile: größtmögliche Schrift, bei der
 * der Text in höchstens `maxLines` Zeilen passt. Zu lange Einzelwörter werden
 * später gestaucht.
 */
export function wrapFit(text: string, maxW: number, maxH: number, maxSize: number, minSize: number, measure: (s: string, size: number) => number, maxLines = 3) {
  const m: Measure = (s, size) => measure(s, size);
  for (let size = maxSize; size >= minSize; size -= maxSize / 40) {
    const lines = wrap(text, maxW, size, 'bold', m, Infinity);
    if (lines.length <= maxLines && lines.length * size * 1.12 <= maxH && lines.every((l) => measure(l, size) <= maxW)) return { size, lines };
  }
  return { size: minSize, lines: wrap(text, maxW, minSize, 'bold', m, maxLines) };
}

export function layoutPlaque(p: Plaque, o: PlaqueOptions, measure: Measure): PlaqueLayout {
  const { qr, lines } = plaqueLines(p, o);
  const withQr = qr && lines.length > 0;
  const qrBox = qr ? { x: withQr ? PAD : (PLAQUE_W - QR) / 2, y: (PLAQUE_H - QR) / 2, size: QR } : null;
  const bx = withQr ? PAD + QR + GAP : PAD + 1;
  const bw = withQr ? PLAQUE_W - bx - PAD : PLAQUE_W - 2 * (PAD + 1);
  const by = PAD;
  const bh = PLAQUE_H - 2 * PAD;
  const align = withQr ? 'left' : 'center';
  // Ohne QR-Code ist Platz für eine deutlich größere Hauptzeile
  const headMax = (withQr ? 22 : 32) * PT;
  const SECTION_GAP = 2.2; // mm zwischen Kopf, Mitte und Fuß

  type Placed = { line: PlaqueLine; st: Style; size: number; rows: string[] };
  const blockH = (b: Placed) => b.size * ASC + (b.rows.length - 1) * b.size * b.st.lh + b.size * DESC;
  const sections = (placed: Placed[]) => (['top', 'middle', 'bottom'] as const).map((s) => placed.filter((b) => b.st.section === s));
  const sectionH = (bs: Placed[], k: number) => bs.reduce((h, b, i) => h + blockH(b) + (i ? b.st.gap * k : 0), 0);
  const totalH = (placed: Placed[], k: number) => {
    const ss = sections(placed).filter((s) => s.length);
    return ss.reduce((h, s) => h + sectionH(s, k), 0) + (ss.length - 1) * SECTION_GAP * k;
  };

  // Alles außer der Hauptzeile mit Faktor k verkleinern, bis die Hauptzeile
  // in einer ordentlichen Größe Platz hat.
  // Ohne QR-Code dürfen die kleinen Angaben bei wenig Text auch größer werden.
  let best: { placed: Placed[]; k: number } | null = null;
  for (let k = withQr ? 1 : 1.35; k >= 0.6 - 1e-9 && !best; k -= 0.05) {
    const placed: Placed[] = lines.map((line) => {
      const st = STYLES[line.role];
      const size = st.pt * PT * k;
      return { line, st, size, rows: wrap(line.text, bw, size, st.font, measure, st.maxLines) };
    });
    const head = placed.find((b) => b.line.role === 'headline');
    if (!head) {
      if (totalH(placed, k) <= bh) best = { placed, k };
      continue;
    }
    const minHead = Math.max(8 * PT, 13 * PT * k);
    for (let size = headMax; size >= minHead - 1e-9; size -= 0.25 * PT) {
      const rows = wrap(head.line.text, bw, size, 'bold', measure, Infinity);
      if (rows.length > head.st.maxLines || rows.some((r) => measure(r, size, 'bold') > bw)) continue;
      head.size = size;
      head.rows = rows;
      if (totalH(placed, k) <= bh) {
        best = { placed, k };
        break;
      }
    }
  }
  if (!best) {
    // Notfall: kleinste Stufe, Hauptzeile in Mindestgröße (zu breite Zeilen werden gestaucht)
    const k = 0.6;
    const placed: Placed[] = lines.map((line) => {
      const st = STYLES[line.role];
      const size = line.role === 'headline' ? 8 * PT : st.pt * PT * k;
      return { line, st, size, rows: wrap(line.text, bw, size, st.font, measure, st.maxLines) };
    });
    best = { placed, k };
  }

  const { placed, k } = best;
  const [top, middle, bottom] = sections(placed);
  const texts: TextOp[] = [];
  const x = bx;
  const emit = (bs: Placed[], y0: number) => {
    let y = y0;
    bs.forEach((b, i) => {
      if (i) y += b.st.gap * k;
      b.rows.forEach((r, j) => texts.push({ text: r, x, y: y + b.size * ASC + j * b.size * b.st.lh, size: b.size, font: b.st.font, color: b.st.color, maxW: bw, align }));
      y += blockH(b);
    });
  };
  const topH = top.length ? sectionH(top, k) : 0;
  const bottomH = bottom.length ? sectionH(bottom, k) : 0;
  emit(top, by);
  emit(bottom, by + bh - bottomH);
  // Mitte im freien Bereich zwischen Kopf und Fuß zentrieren
  const areaTop = by + (top.length ? topH + SECTION_GAP * k : 0);
  const areaBottom = by + bh - (bottom.length ? bottomH + SECTION_GAP * k : 0);
  const midH = sectionH(middle, k);
  emit(middle, Math.max(areaTop, (areaTop + areaBottom) / 2 - midH / 2));
  return { qr: qrBox, texts };
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

/** Nur Zeichen, die die PDF-Standardschrift darstellen kann (WinAnsi). */
function winAnsi(s: string) {
  return s.replace(/[^\x20-\x7E\xA0-\xFF€]/g, '?');
}

type Fonts = Record<FontKey, PDFFont>;

function hex(c: string) {
  const n = parseInt(c.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function drawPlaque(page: PDFPage, x: number, y: number, p: Plaque, o: PlaqueOptions, fonts: Fonts) {
  const w = PLAQUE_W * MM;
  const h = PLAQUE_H * MM;
  const L = layoutPlaque(p, o, (s, size, f) => fonts[f].widthOfTextAtSize(winAnsi(s), size));
  page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
  if (L.qr) {
    const qrSize = L.qr.size * MM;
    const qx = x + L.qr.x * MM;
    const qy = y + h - L.qr.y * MM - qrSize;
    const m = qrMatrix(plaqueUrl(o.baseUrl, p));
    const quiet = 1;
    const cell = qrSize / (m.size + quiet * 2);
    for (let yy = 0; yy < m.size; yy++) {
      for (let xx = 0; xx < m.size; xx++) {
        if (!m.dark(xx, yy)) continue;
        page.drawRectangle({ x: qx + (xx + quiet) * cell, y: qy + qrSize - (yy + quiet + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: rgb(0, 0, 0) });
      }
    }
  }
  for (const t of L.texts) {
    const font = fonts[t.font];
    const text = winAnsi(t.text);
    const maxW = t.maxW * MM;
    let size = t.size * MM;
    while (size > 4 && font.widthOfTextAtSize(text, size) > maxW) size -= 0.25;
    const tw = font.widthOfTextAtSize(text, size);
    const tx = x + t.x * MM + (t.align === 'center' ? (maxW - tw) / 2 : 0);
    page.drawText(text, { x: tx, y: y + h - t.y * MM, size, font, color: hex(t.color) });
  }
}

export async function plaquesPdf(items: Plaque[], o: PlaqueOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${o.title} – QR-Plaketten`);
  doc.setCreator('PomoKat');
  const fonts: Fonts = {
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    regular: await doc.embedFont(StandardFonts.Helvetica),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  if (o.layout === 'single') {
    for (const p of items) {
      const page = doc.addPage([PLAQUE_W * MM, PLAQUE_H * MM]);
      drawPlaque(page, 0, 0, p, o, fonts);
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
        drawPlaque(page, ox + c * (PLAQUE_W * MM + gap), A4[1] - oy - (r + 1) * PLAQUE_H * MM - r * gap, p, o, fonts);
      });
    }
  }
  if (!items.length) doc.addPage();
  return doc.save();
}

// ---------------------------------------------------------------------------
// SVG
// ---------------------------------------------------------------------------

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Geschätzte Textbreite in Helvetica/Courier (mm bei Schriftgröße in mm). */
const estW: Measure = (text, size, font) => text.length * size * (font === 'bold' ? 0.6 : font === 'mono' ? 0.6 : 0.54);

const SVG_FONT: Record<FontKey, string> = {
  bold: 'font-family="Helvetica, Arial, sans-serif" font-weight="700"',
  regular: 'font-family="Helvetica, Arial, sans-serif"',
  italic: 'font-family="Helvetica, Arial, sans-serif" font-style="italic"',
  mono: 'font-family="Courier New, Courier, monospace"',
};

function plaqueSvg(p: Plaque, o: PlaqueOptions, ox: number, oy: number): string {
  const L = layoutPlaque(p, o, estW);
  let qr = '';
  if (L.qr) {
    const m = qrMatrix(plaqueUrl(o.baseUrl, p));
    const quiet = 1;
    const cell = L.qr.size / (m.size + quiet * 2);
    const qx = ox + L.qr.x;
    const qy = oy + L.qr.y;
    let path = '';
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.dark(x, y)) path += `M${(qx + (x + quiet) * cell).toFixed(3)} ${(qy + (y + quiet) * cell).toFixed(3)}h${cell.toFixed(3)}v${cell.toFixed(3)}h-${cell.toFixed(3)}z`;
    qr = `<path d="${path}" fill="#000"/>`;
  }
  const texts = L.texts
    .map((t) => {
      const center = t.align === 'center';
      const x = ox + t.x + (center ? t.maxW / 2 : 0);
      const squeeze = estW(t.text, t.size, t.font) > t.maxW ? ` textLength="${t.maxW.toFixed(2)}" lengthAdjust="spacingAndGlyphs"` : '';
      return `<text x="${x.toFixed(2)}" y="${(oy + t.y).toFixed(2)}" ${SVG_FONT[t.font]} font-size="${t.size.toFixed(2)}" fill="${t.color}"${center ? ' text-anchor="middle"' : ''}${squeeze}>${xml(t.text)}</text>`;
    })
    .join('\n  ');
  return `<g>
  <rect x="${ox}" y="${oy}" width="${PLAQUE_W}" height="${PLAQUE_H}" fill="#fff" stroke="#999" stroke-width="0.2"/>
  ${qr}
  ${texts}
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
