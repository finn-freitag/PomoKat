import 'server-only';

import nodemailer from 'nodemailer';

import { env } from './env';

/** E-Mail-Versand – nur aktiv, wenn SMTP konfiguriert ist. */
export const mailEnabled = () => !!env.smtp;

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;

export async function sendMail(to: string, subject: string, text: string) {
  if (!env.smtp) throw new Error('SMTP ist nicht konfiguriert.');
  transport ??= nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
  await transport.sendMail({ from: env.smtp.from, to, subject, text });
}
