import 'server-only';

import nodemailer from 'nodemailer';

import { LOGO_CID, LOGO_PNG_BASE64 } from './email/logo';
import { renderEmail, type EmailContent, type RenderedEmail } from './email/template';
import { env } from './env';

/** E-Mail-Versand – nur aktiv, wenn SMTP konfiguriert ist. */
export const mailEnabled = () => !!env.smtp;

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;

const brand = (logoSrc: string) => ({ instanceName: env.instanceName, baseUrl: env.baseUrl, logoSrc });
export const mailCtx = () => ({ instanceName: env.instanceName, baseUrl: env.baseUrl });

/** HTML und Text einer Mail; das Logo als eingebettetes Bild (cid:). */
export function renderMail(c: EmailContent): RenderedEmail {
  return renderEmail(c, brand(`cid:${LOGO_CID}`));
}

/** Für die Vorschau im Browser: Logo direkt als data:-URL. */
export function renderMailPreview(c: EmailContent): RenderedEmail {
  return renderEmail(c, brand(`data:image/png;base64,${LOGO_PNG_BASE64}`));
}

/**
 * Versendet eine Mail als multipart/alternative (HTML + Text). Das Logo hängt
 * Base64-kodiert als Inline-Anhang an – es wird nichts aus dem Netz nachgeladen.
 */
export async function sendMail(to: string, content: EmailContent) {
  if (!env.smtp) throw new Error('SMTP ist nicht konfiguriert.');
  transport ??= nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
  const m = renderMail(content);
  await transport.sendMail({
    from: env.smtp.from,
    to,
    subject: m.subject,
    text: m.text,
    html: m.html,
    attachments: [{ filename: 'pomokat.png', content: LOGO_PNG_BASE64, encoding: 'base64', contentType: 'image/png', cid: LOGO_CID, contentDisposition: 'inline' }],
  });
}
