import 'server-only';

import nodemailer from 'nodemailer';

import { LOGO_CID, LOGO_PNG_BASE64 } from './email/logo';
import type { EmailCtx } from './email/messages';
import { getEmailTemplateSettings } from './email/settings';
import { renderEmail, type EmailContent, type RenderedEmail } from './email/template';
import { env } from './env';

/** E-Mail-Versand – nur aktiv, wenn SMTP konfiguriert ist. */
export const mailEnabled = () => !!env.smtp;

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;

const brand = (logoSrc: string) => ({ instanceName: env.instanceName, baseUrl: env.baseUrl, logoSrc });
export const mailCtx = (): EmailCtx => ({ instanceName: env.instanceName, baseUrl: env.baseUrl });

/** E-Mail-Kontext inkl. gespeicherter Anrede und Grußformel aus den Instanzeinstellungen. */
export async function getMailCtx(): Promise<EmailCtx> {
  const { greeting, closing } = await getEmailTemplateSettings();
  return {
    instanceName: env.instanceName,
    baseUrl: env.baseUrl,
    greetingTemplate: greeting,
    closingTemplate: closing,
  };
}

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
function getTransport() {
  if (!env.smtp) throw new Error('SMTP ist nicht konfiguriert.');
  transport ??= nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    // Ein nicht erreichbarer Mailserver soll zügig als Fehler zurückkommen (Standard: 2 bzw. 10 Minuten)
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 60_000,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
  return transport;
}

/** Beim Start: SMTP-Verbindung und Anmeldung prüfen und das Ergebnis ins Log schreiben. */
export async function checkMailTransport() {
  if (!env.smtp) {
    console.log('[PomoKat] Kein SMTP konfiguriert: keine E-Mail-Bestätigung und kein Passwort-Reset per Mail.');
    return;
  }
  try {
    await getTransport().verify();
    console.log(`[PomoKat] SMTP-Verbindung zu ${env.smtp.host}:${env.smtp.port} funktioniert.`);
  } catch (e) {
    console.error(`[PomoKat] SMTP-Verbindung zu ${env.smtp.host}:${env.smtp.port} fehlgeschlagen: ${(e as Error).message}`);
  }
}

/** `replyTo` nur mit einer geprüften Adresse aufrufen (als Objekt übergeben, damit nodemailer sie nicht als Liste liest). */
export async function sendMail(to: string, content: EmailContent, opts: { replyTo?: string } = {}) {
  const t = getTransport();
  const m = renderMail(content);
  const info = await t.sendMail({
    from: env.smtp!.from,
    to,
    ...(opts.replyTo ? { replyTo: { name: '', address: opts.replyTo } } : {}),
    subject: m.subject,
    text: m.text,
    html: m.html,
    attachments: [{ filename: 'pomokat.png', content: LOGO_PNG_BASE64, encoding: 'base64', contentType: 'image/png', cid: LOGO_CID, contentDisposition: 'inline' }],
  });
  // Ohne Empfängeradresse protokollieren: Betreff und Antwort des Mailservers
  if (info.rejected.length) console.warn(`[PomoKat] Mail „${m.subject}“ vom Mailserver abgelehnt: ${info.response}`);
  else console.log(`[PomoKat] Mail „${m.subject}“ übergeben: ${info.response}`);
}
