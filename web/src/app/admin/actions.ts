'use server';

import { sql } from 'drizzle-orm';

import { isUuid } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { db } from '@/lib/db';
import { adminEmail } from '@/lib/email/messages';
import { mailCtx, mailEnabled, renderMailPreview, sendMail } from '@/lib/mail';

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

/** Vorschau der Nachricht, wie sie bei der angemeldeten Person ankäme. */
export async function previewAdminMail(m: Msg): Promise<{ html: string; subject: string }> {
  const me = await requireAdmin();
  const msg = clean(m);
  const r = renderMailPreview(adminEmail(me, { subject: msg.subject || '(ohne Betreff)', body: msg.body || '_Noch kein Text._' }, mailCtx()));
  return { html: r.html, subject: r.subject };
}

export type SendResult = { ok: boolean; sent: number; failed: string[]; error?: string };

/**
 * Nachricht an alle aktiven Konten, an ausgewählte Konten oder als Test an sich selbst.
 * Gesperrte Konten erhalten keine Mails. Jede Person bekommt eine eigene Mail
 * (keine sichtbaren Empfängerlisten), Platzhalter werden pro Person ersetzt.
 */
export async function sendAdminMail(m: Msg, target: 'all' | 'selected' | 'me', ids: string[] = []): Promise<SendResult> {
  const me = await requireAdmin();
  if (!mailEnabled()) return { ok: false, sent: 0, failed: [], error: 'Der E-Mail-Versand ist nicht eingerichtet (SMTP_HOST).' };
  const msg = clean(m);
  const err = check(msg);
  if (err) return { ok: false, sent: 0, failed: [], error: err };
  let recipients: Recipient[];
  if (target === 'me') {
    recipients = await db.execute<Recipient>(sql`SELECT id, email, display_name, username FROM users WHERE id = ${me.id}`);
  } else if (target === 'all') {
    recipients = await db.execute<Recipient>(sql`SELECT id, email, display_name, username FROM users WHERE disabled_at IS NULL ORDER BY created_at`);
  } else {
    const valid = ids.filter(isUuid).slice(0, 5000);
    if (!valid.length) return { ok: false, sent: 0, failed: [], error: 'Bitte mindestens ein Konto auswählen.' };
    recipients = await db.execute<Recipient>(
      sql`SELECT id, email, display_name, username FROM users WHERE disabled_at IS NULL AND id IN (${sql.join(valid.map((i) => sql`${i}`), sql`, `)}) ORDER BY created_at`,
    );
  }
  let sent = 0;
  const failed: string[] = [];
  for (const r of recipients) {
    try {
      await sendMail(r.email, adminEmail(r, msg, mailCtx()));
      sent++;
    } catch (e) {
      console.warn('[PomoKat] Admin-Mail fehlgeschlagen an', r.username, e);
      failed.push(r.username);
    }
  }
  console.log(`[PomoKat] Admin-Mail „${msg.subject}“ von @${me.username}: ${sent} versendet, ${failed.length} fehlgeschlagen.`);
  return { ok: failed.length === 0, sent, failed };
}
