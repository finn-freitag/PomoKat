import { Marked } from 'marked';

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
  /** Bereits gerendertes, vertrauenswürdiges HTML (z. B. aus Markdown) mit Textfassung */
  | { type: 'html'; html: string; text: string };

export type EmailContent = {
  subject: string;
  /** Vorschauzeile, die viele Postfächer neben dem Betreff zeigen */
  preheader: string;
  heading: string;
  greeting?: string;
  blocks: EmailBlock[];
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
    case 'button':
      return `${b.label}:\n${b.url}`;
    case 'html':
      return b.text;
  }
}

export function renderEmail(c: EmailContent, brand: EmailBrand): RenderedEmail {
  const name = escapeHtml(brand.instanceName);
  const site = host(brand.baseUrl);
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
      ${c.greeting ? `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${C.text};">${escapeHtml(c.greeting)}</p>` : ''}
      ${c.blocks.map(blockHtml).join('\n      ')}
      <p style="margin:24px 0 0;font-size:16px;line-height:1.6;color:${C.text};">Viele Grüße<br>${name}</p>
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
    ...(c.greeting ? [c.greeting, ''] : []),
    ...c.blocks.flatMap((b) => [blockText(b), '']),
    'Viele Grüße',
    brand.instanceName,
    '',
    '--',
    c.reason,
    site,
  ].join('\n');

  return { subject: c.subject, html, text };
}

// ───────────────────────── Markdown für Admin-Nachrichten ─────────────────────────

/** Markdown → E-Mail-HTML mit Inline-Styles. Rohes HTML im Text wird nicht übernommen. */
const md = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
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

/** Platzhalter in Admin-Nachrichten: {name} = Anzeigename, {username} = Username. */
export function fillPlaceholders(s: string, u: { display_name: string; username: string }) {
  return s.replace(/\{name\}/g, u.display_name).replace(/\{username\}/g, u.username);
}
