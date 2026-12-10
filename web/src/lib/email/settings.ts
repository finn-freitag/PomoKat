import 'server-only';

import { inArray } from 'drizzle-orm';

import { db } from '@/lib/db';
import { instanceSettings } from '@/lib/db/schema';
import {
  DEFAULT_EMAIL_CLOSING,
  DEFAULT_EMAIL_GREETING,
  MAX_EMAIL_TEMPLATE_LEN,
  normalizeEmailTemplatePart,
  type EmailTemplateSettings,
} from './defaults';

export { DEFAULT_EMAIL_CLOSING, DEFAULT_EMAIL_GREETING, MAX_EMAIL_TEMPLATE_LEN, normalizeEmailTemplatePart, type EmailTemplateSettings };

const KEY_GREETING = 'email_greeting';
const KEY_CLOSING = 'email_closing';

/**
 * Lädt die instanzweite Anrede und Grußformel aus `instance_settings`.
 * Fehlt ein Eintrag, greift der Standard; ein leer gespeicherter String (`''`)
 * bleibt leer, damit der jeweilige Abschnitt bewusst weggelassen werden kann.
 */
export async function getEmailTemplateSettings(): Promise<EmailTemplateSettings> {
  const rows = await db
    .select({ key: instanceSettings.key, value: instanceSettings.value })
    .from(instanceSettings)
    .where(inArray(instanceSettings.key, [KEY_GREETING, KEY_CLOSING]));
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    greeting: map.has(KEY_GREETING) ? map.get(KEY_GREETING)! : DEFAULT_EMAIL_GREETING,
    closing: map.has(KEY_CLOSING) ? map.get(KEY_CLOSING)! : DEFAULT_EMAIL_CLOSING,
  };
}

/** Speichert Anrede und Grußformel in `instance_settings` (gilt für manuelle und automatische Mails). */
export async function saveEmailTemplateSettings(input: EmailTemplateSettings): Promise<EmailTemplateSettings> {
  const greeting = normalizeEmailTemplatePart(input.greeting);
  const closing = normalizeEmailTemplatePart(input.closing);
  if (greeting.length > MAX_EMAIL_TEMPLATE_LEN) {
    throw new Error(`Die Anrede ist zu lang (max. ${MAX_EMAIL_TEMPLATE_LEN} Zeichen).`);
  }
  if (closing.length > MAX_EMAIL_TEMPLATE_LEN) {
    throw new Error(`Die Grußformel ist zu lang (max. ${MAX_EMAIL_TEMPLATE_LEN} Zeichen).`);
  }
  const now = new Date();
  await db.transaction(async (tx) => {
    for (const [key, value] of [
      [KEY_GREETING, greeting],
      [KEY_CLOSING, closing],
    ] as const) {
      await tx
        .insert(instanceSettings)
        .values({ key, value, updated_at: now })
        .onConflictDoUpdate({
          target: instanceSettings.key,
          set: { value, updated_at: now },
        });
    }
  });
  return { greeting, closing };
}
