import { Marked, type Token, type Tokens } from 'marked';

/**
 * HTML-E-Mail-Vorlage der PomoKat-Cloud (reine Funktionen, ohne Versand).
 *
 * Aufbau mit Tabellen und Inline-Styles, damit die Mail in Gmail, Outlook,
 * Apple Mail und Webmailern gleich aussieht. Farben wie die Website: warmer
 * Hintergrund, Blattgrün, Apfelrot. Zu jeder Mail entsteht eine gleichwertige
 * Textfassung (multipart/alternative).
 */

export type EmailBlock =
  | { type: 'p'; text: string }
  | { type: 'button'; label: string; url: string }
  | { type: 'list'; items: string[] }
  | { type: 'note'; text: string }
  /** Fremder Text (z. B. aus einer Meldung): Zeilenumbrüche bleiben, jede Zeile ist als Zitat erkennbar */
  | { type: 'quote'; text: string }
  /** Bereits gerendertes, vertrauenswürdiges HTML (z. B. aus Markdown) mit Textfassung */
  | { type: 'html'; html: string; text: string };

export type EmailContent = {
  subject: string;
  /** Vorschauzeile, die viele Postfächer neben dem Betreff zeigen */
  preheader: string;
  heading: string;
  /** Anrede (Markdown, Platzhalter bereits ersetzt). Leer/Whitespace → Abschnitt entfällt. */
  greeting?: string;
  blocks: EmailBlock[];
  /** Grußformel (Markdown, Platzhalter bereits ersetzt). `undefined` → Standard, leer/Whitespace → entfällt. */
  closing?: string;
  /** Fußzeile: warum die Person diese Mail bekommt */
  reason: string;
};

export type EmailBrand = { instanceName: string; baseUrl: string; logoSrc: string };

export type RenderedEmail = { subject: string; html: string; text: string };

const C = {
  bg: '#f4f1ea',
  card: '#ffffff',
  border: '#e2dccf',
  text: '#16130f',
  muted: '#4f483d',
  primary: '#2f5d1e',
  primaryDark: '#1f3f13',
  soft: '#ddebcf',
  accent: '#b3261e',
};
const FONT = "-apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

function blockHtml(b: EmailBlock): string {
  switch (b.type) {
    case 'p':
      return `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.text};">${escapeHtml(b.text)}</p>`;
    case 'list':
      return `<ul style="margin:0 0 16px;padding-left:22px;font-size:16px;line-height:1.6;color:${C.text};">${b.items.map((i) => `<li style="margin:0 0 6px;">${escapeHtml(i)}</li>`).join('')}</ul>`;
    case 'note':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;"><tr><td style="background:${C.bg};border-left:4px solid ${C.primary};border-radius:6px;padding:12px 16px;font-size:14px;line-height:1.55;color:${C.muted};">${escapeHtml(b.text)}</td></tr></table>`;
    case 'quote':
      return `<blockquote style="margin:0 0 16px;padding:10px 16px;border-left:4px solid ${C.border};background:${C.bg};font-size:16px;line-height:1.6;color:${C.text};word-break:break-word;">${escapeHtml(b.text).replace(/\n/g, '<br>')}</blockquote>`;
    case 'button': {
      const url = escapeHtml(b.url);
      // „Bulletproof“-Button: funktioniert auch in Outlook ohne CSS-Unterstützung
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 12px;"><tr><td align="center" bgcolor="${C.primary}" style="border-radius:10px;">
<a href="${url}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:17px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;border:2px solid ${C.primaryDark};">${escapeHtml(b.label)}</a>
</td></tr></table>
<p style="margin:0 0 20px;font-size:13px;line-height:1.5;color:${C.muted};">Falls der Button nicht funktioniert, diesen Link in den Browser kopieren:<br><a href="${url}" style="color:${C.primary};word-break:break-all;">${url}</a></p>`;
    }
    case 'html':
      return b.html;
  }
}

function blockText(b: EmailBlock): string {
  switch (b.type) {
    case 'p':
      return b.text;
    case 'list':
      return b.items.map((i) => `  • ${i}`).join('\n');
    case 'note':
      return `Hinweis: ${b.text}`;
    case 'quote':
      return b.text
        .split('\n')
        .map((l) => (l ? `> ${l}` : '>'))
        .join('\n');
    case 'button':
      return `${b.label}:\n${b.url}`;
    case 'html':
      return b.text;
  }
}

/** Entfernt den unteren Abstand des letzten Block-Elements, damit Container den Abstand sauber steuern. */
function trimLastBlockMargin(html: string): string {
  const s = html.trim();
  const closeMatch = s.match(/<\/(p|h1|h2|h3|ul|ol|blockquote|table)>$/);
  if (!closeMatch) return s;
  const tag = closeMatch[1];
  const re = new RegExp(`<(\\/?)${tag}(?=[\\s>])`, 'g');
  let depth = 0;
  let start = -1;
  const matches = [...s.matchAll(re)];
  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i];
    if (m[1] === '/') depth++;
    else {
      depth--;
      if (depth === 0) {
        start = m.index!;
        break;
      }
    }
  }
  if (start === -1) return s;
  const endTag = s.indexOf('>', start);
  if (endTag === -1) return s;
  const openTag = s.slice(start, endTag + 1).replace(/margin:(\d+(?:px)?)\s+0\s+\d+(?:px)?;/, (_, top: string) => `margin:${top} 0 0;`);
  return s.slice(0, start) + openTag + s.slice(endTag + 1);
}

export function renderEmail(c: EmailContent, brand: EmailBrand): RenderedEmail {
  const name = escapeHtml(brand.instanceName);
  const site = host(brand.baseUrl);
  const greetingSrc = c.greeting?.trim() ?? '';
  const greetingHtml = greetingSrc
    ? `<div style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.text};">${trimLastBlockMargin(markdownToEmailHtml(greetingSrc))}</div>`
    : '';
  const greetingText = greetingSrc ? markdownToPlainText(greetingSrc) : '';

  const closingSrc = (c.closing === undefined ? `Viele Grüße\n${brand.instanceName}` : c.closing).trim();
  const closingHtml = closingSrc
    ? `<div style="margin:24px 0 0;font-size:16px;line-height:1.6;color:${C.text};">${trimLastBlockMargin(markdownToEmailHtml(closingSrc))}</div>`
    : '';
  const closingText = closingSrc ? markdownToPlainText(closingSrc) : '';

  const html = `<!DOCTYPE html>
<html lang="de" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(c.subject)}</title>
<style>
  @media (max-width: 620px) { .pk-card { padding: 24px 20px !important; } .pk-outer { padding: 12px 8px !important; } }
  a { color: ${C.primary}; }
</style>
</head>
<body style="margin:0;padding:0;background:${C.bg};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${C.bg};">${escapeHtml(c.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};">
<tr><td align="center" class="pk-outer" style="padding:32px 16px;font-family:${FONT};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
    <tr><td style="padding:0 4px 16px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="padding-right:12px;"><a href="${escapeHtml(brand.baseUrl)}" target="_blank"><img src="${escapeHtml(brand.logoSrc)}" width="48" height="48" alt="" style="display:block;border:0;border-radius:12px;"></a></td>
        <td style="font-family:${FONT};font-size:22px;font-weight:800;color:${C.text};">${name}</td>
      </tr></table>
    </td></tr>
    <tr><td class="pk-card" style="background:${C.card};border:1px solid ${C.border};border-top:5px solid ${C.primary};border-radius:16px;padding:32px 36px;font-family:${FONT};">
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:800;color:${C.text};">${escapeHtml(c.heading)}</h1>
      ${greetingHtml}
      ${c.blocks.map(blockHtml).join('\n      ')}
      ${closingHtml}
    </td></tr>
    <tr><td style="padding:20px 8px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.muted};text-align:center;">
      ${escapeHtml(c.reason)}<br>
      <a href="${escapeHtml(brand.baseUrl)}" style="color:${C.muted};">${escapeHtml(site)}</a> · Streuobstwiesen dokumentieren mit PomoKat
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    c.heading,
    '='.repeat(Math.min(60, c.heading.length)),
    '',
    ...(greetingText ? [greetingText, ''] : []),
    ...c.blocks.flatMap((b) => [blockText(b), '']),
    ...(closingText ? [closingText, ''] : []),
    '--',
    c.reason,
    site,
  ].join('\n');

  return { subject: c.subject, html, text };
}

// ───────────────────────── Markdown & Platzhalter ─────────────────────────

const SAFE_LINK_RE = /^(https?:|mailto:)/i;

/** Markdown → E-Mail-HTML mit Inline-Styles. Rohes HTML und unsichere Link-Schemata werden nicht übernommen. */
const md = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    link({ href, title, tokens }) {
      const label = this.parser.parseInline(tokens);
      if (!href || !SAFE_LINK_RE.test(href.trim())) return label;
      const t = title ? ` title="${escapeHtml(title)}"` : '';
      return `<a href="${escapeHtml(href.trim())}"${t}>${label}</a>`;
    },
  },
});

const STYLE: Record<string, string> = {
  p: `margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.text};`,
  h1: `margin:24px 0 12px;font-size:21px;line-height:1.3;font-weight:800;color:${C.text};`,
  h2: `margin:24px 0 12px;font-size:19px;line-height:1.3;font-weight:800;color:${C.text};`,
  h3: `margin:20px 0 10px;font-size:17px;line-height:1.3;font-weight:700;color:${C.text};`,
  ul: `margin:0 0 16px;padding-left:22px;font-size:16px;line-height:1.6;color:${C.text};`,
  ol: `margin:0 0 16px;padding-left:22px;font-size:16px;line-height:1.6;color:${C.text};`,
  li: 'margin:0 0 6px;',
  blockquote: `margin:0 0 16px;padding:10px 16px;border-left:4px solid ${C.primary};background:${C.bg};color:${C.muted};`,
  a: `color:${C.primary};font-weight:600;`,
  code: `font-family:Menlo,Consolas,monospace;background:${C.bg};padding:1px 5px;border-radius:4px;font-size:14px;`,
  hr: `border:0;border-top:1px solid ${C.border};margin:24px 0;`,
  table: 'border-collapse:collapse;margin:0 0 16px;',
  th: `border:1px solid ${C.border};padding:6px 10px;background:${C.bg};text-align:left;`,
  td: `border:1px solid ${C.border};padding:6px 10px;`,
};

export function markdownToEmailHtml(src: string): string {
  const html = md.parse(src, { async: false }) as string;
  return html.replace(/<(p|h1|h2|h3|ul|ol|li|blockquote|a|code|hr|table|th|td)(\s[^>]*)?>/g, (_m, tag: string, attrs = '') => `<${tag} style="${STYLE[tag]}"${attrs}>`);
}

function renderPlainInline(tokens: Token[]): string {
  let out = '';
  for (const t of tokens) {
    switch (t.type) {
      case 'strong':
      case 'em':
      case 'del':
        out += renderPlainInline(t.tokens ?? []);
        break;
      case 'codespan':
      case 'escape':
      case 'html':
        out += t.text;
        break;
      case 'br':
        out += '\n';
        break;
      case 'link': {
        const label = t.tokens ? renderPlainInline(t.tokens) : t.text;
        const href = t.href?.trim() ?? '';
        out += href && label !== href && SAFE_LINK_RE.test(href) ? `${label} (${href})` : label;
        break;
      }
      case 'image':
        out += t.text || t.title || '';
        break;
      case 'text':
        out += 'tokens' in t && t.tokens ? renderPlainInline(t.tokens) : t.text;
        break;
      default:
        out += 'raw' in t && typeof t.raw === 'string' ? t.raw : '';
        break;
    }
  }
  return out;
}

function renderPlainBlocks(tokens: Token[]): string {
  const parts: string[] = [];
  for (const t of tokens) {
    switch (t.type) {
      case 'space':
        break;
      case 'paragraph':
      case 'heading':
        parts.push(renderPlainInline(t.tokens ?? []));
        break;
      case 'blockquote':
        parts.push(
          renderPlainBlocks(t.tokens ?? [])
            .split('\n')
            .map((l) => (l ? `> ${l}` : '>'))
            .join('\n'),
        );
        break;
      case 'list': {
        const list = t as Tokens.List;
        parts.push(
          list.items
            .map((item: Tokens.ListItem, idx: number) => {
              const bullet = list.ordered ? `${(typeof list.start === 'number' ? list.start : 1) + idx}. ` : '  • ';
              return `${bullet}${renderPlainBlocks(item.tokens ?? [])}`;
            })
            .join('\n'),
        );
        break;
      }
      case 'code':
        parts.push(t.text);
        break;
      case 'hr':
        parts.push('---');
        break;
      case 'table': {
        const tbl = t as Tokens.Table;
        const head = tbl.header.map((c: Tokens.TableCell) => renderPlainInline(c.tokens ?? [])).join(' | ');
        const rows = tbl.rows.map((r: Tokens.TableCell[]) => r.map((c: Tokens.TableCell) => renderPlainInline(c.tokens ?? [])).join(' | '));
        parts.push([head, ...rows].join('\n'));
        break;
      }
      case 'html':
        parts.push(t.text.trim());
        break;
      case 'text':
        parts.push('tokens' in t && t.tokens ? renderPlainInline(t.tokens) : t.text);
        break;
      default:
        if ('raw' in t && typeof t.raw === 'string' && t.raw.trim()) parts.push(t.raw.trim());
        break;
    }
  }
  return parts.filter(Boolean).join('\n\n');
}

/** Markdown → saubere Textfassung für multipart/alternative (ohne HTML-Markup). */
export function markdownToPlainText(src: string): string {
  return renderPlainBlocks(md.lexer(src)).trim();
}

/** Platzhalter in E-Mail-Texten und Vorlagen: {name} = Anzeigename, {username} = Benutzername, {instance} = Instanzname. */
export function fillPlaceholders(s: string, u: { display_name: string; username: string }, extra?: { instanceName?: string }): string {
  return s.replace(/\{(name|username|instance)\}/g, (match, key: string) => {
    if (key === 'name') return u.display_name;
    if (key === 'username') return u.username;
    if (key === 'instance' && extra?.instanceName !== undefined) return extra.instanceName;
    return match;
  });
}
