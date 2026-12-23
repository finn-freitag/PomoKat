'use server';

import { sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';

import { isUuid } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { db } from '@/lib/db';
import { MAX_EMAIL_TEMPLATE_LEN, normalizeEmailTemplatePart, type EmailTemplateSettings } from '@/lib/email/defaults';
import { adminEmail, verifyEmail } from '@/lib/email/messages';
import { saveEmailTemplateSettings } from '@/lib/email/settings';
import { env } from '@/lib/env';
import { getMailCtx, mailCtx, mailEnabled, renderMailPreview, sendMail } from '@/lib/mail';

type Msg = { subject: string; body: string };
type Recipient = { id: string; email: string; display_name: string; username: string };

async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== 'admin') throw new Error('Keine Berechtigung');
  return u;
}

function check(m: Msg): string | null {
  if (!m.subject.trim()) return 'Bitte einen Betreff eingeben.';
  if (m.subject.length > 200) return 'Der Betreff ist zu lang (max. 200 Zeichen).';
  if (!m.body.trim()) return 'Bitte eine Nachricht eingeben.';
  if (m.body.length > 20000) return 'Die Nachricht ist zu lang.';
  return null;
}

const clean = (m: Msg): Msg => ({ subject: String(m.subject ?? '').trim(), body: String(m.body ?? '').trim() });

export type TemplateSaveResult = { ok: true; settings: EmailTemplateSettings } | { ok: false; error: string };
export type TemplatePreviewResult = { ok: true; html: string; subject: string } | { ok: false; error: string };

/** Speichert Anrede und Grußformel für alle automatischen und manuellen E-Mails. */
export async function saveEmailTemplate(input: EmailTemplateSettings): Promise<TemplateSaveResult> {
  await requireAdmin();
  try {
    const settings = await saveEmailTemplateSettings(input);
    revalidatePath('/admin');
    return { ok: true, settings };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'E-Mail-Vorlage konnte nicht gespeichert werden.' };
  }
}

/** Vorschau eines Entwurfs für Anrede und Grußformel anhand einer Beispiel-Willkommensmail. */
export async function previewEmailTemplate(input: EmailTemplateSettings): Promise<TemplatePreviewResult> {
  const me = await requireAdmin();
  const greeting = normalizeEmailTemplatePart(input.greeting);
  const closing = normalizeEmailTemplatePart(input.closing);
  if (greeting.length > MAX_EMAIL_TEMPLATE_LEN) {
    return { ok: false, error: `Die Anrede ist zu lang (max. ${MAX_EMAIL_TEMPLATE_LEN} Zeichen).` };
  }
  if (closing.length > MAX_EMAIL_TEMPLATE_LEN) {
    return { ok: false, error: `Die Grußformel ist zu lang (max. ${MAX_EMAIL_TEMPLATE_LEN} Zeichen).` };
  }
  const r = renderMailPreview(
    verifyEmail(me, `${env.baseUrl}/verify/beispiel`, {
      ...mailCtx(),
      greetingTemplate: greeting,
      closingTemplate: closing,
    }),
  );
  return { ok: true, html: r.html, subject: r.subject };
}

/** Vorschau der Nachricht, wie sie bei der angemeldeten Person ankäme. */
export async function previewAdminMail(m: Msg): Promise<{ html: string; subject: string }> {
  const me = await requireAdmin();
  const msg = clean(m);
  const ctx = await getMailCtx();
  const r = renderMailPreview(adminEmail(me, { subject: msg.subject || '(ohne Betreff)', body: msg.body || '_Noch kein Text._' }, ctx));
  return { html: r.html, subject: r.subject };
}

export type SendResult = { ok: boolean; sent: number; failed: string[]; error?: string };

/**
 * Nachricht an alle aktiven Konten, an ausgewählte Konten oder als Test an sich selbst.
 * Gesperrte Konten erhalten keine Mails. Jede Person bekommt eine eigene Mail
 * (keine sichtbaren Empfängerlisten), Platzhalter werden pro Person ersetzt.
 */
export async function sendAdminMail(m: Msg, target: 'all' | 'selected' | 'me', ids: string[] = [], verifiedOnly = false): Promise<SendResult> {
  const me = await requireAdmin();
  if (!mailEnabled()) return { ok: false, sent: 0, failed: [], error: 'Der E-Mail-Versand ist nicht eingerichtet (SMTP_HOST).' };
  const msg = clean(m);
  const err = check(msg);
  if (err) return { ok: false, sent: 0, failed: [], error: err };
  const verifiedSql = verifiedOnly ? sql`AND email_verified_at IS NOT NULL` : sql``;
  let recipients: Recipient[];
  if (target === 'me') {
    recipients = await db.execute<Recipient>(sql`SELECT id, email, display_name, username FROM users WHERE id = ${me.id}`);
  } else if (target === 'all') {
    recipients = await db.execute<Recipient>(sql`SELECT id, email, display_name, username FROM users WHERE disabled_at IS NULL ${verifiedSql} ORDER BY created_at`);
  } else {
    const valid = ids.filter(isUuid).slice(0, 5000);
    if (!valid.length) return { ok: false, sent: 0, failed: [], error: 'Bitte mindestens ein Konto auswählen.' };
    recipients = await db.execute<Recipient>(
      sql`SELECT id, email, display_name, username FROM users WHERE disabled_at IS NULL ${verifiedSql} AND id IN (${sql.join(valid.map((i) => sql`${i}`), sql`, `)}) ORDER BY created_at`,
    );
  }
  if (!recipients.length) return { ok: false, sent: 0, failed: [], error: 'Keine passenden Empfänger gefunden.' };
  const ctx = await getMailCtx();
  let sent = 0;
  const failed: string[] = [];
  for (const r of recipients) {
    try {
      await sendMail(r.email, adminEmail(r, msg, ctx));
      sent++;
    } catch (e) {
      console.warn('[PomoKat] Admin-Mail fehlgeschlagen an', r.username, (e as Error).message);
      failed.push(r.username);
    }
  }
  console.log(`[PomoKat] Admin-Mail „${msg.subject}“ von @${me.username}: ${sent} versendet, ${failed.length} fehlgeschlagen.`);
  return { ok: failed.length === 0, sent, failed };
}
