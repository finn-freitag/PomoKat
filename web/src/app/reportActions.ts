'use server';

import { headers } from 'next/headers';

import type { FormState } from '@/components/forms';
import { getUser } from '@/lib/auth/current';
import { clientIp } from '@/lib/auth/request';
import { blockUser, countSharesTo } from '@/lib/data/blocks';
import { db } from '@/lib/db';
import { submitReport } from '@/lib/reports';

export type ReportFormInput = { type: string; id: string; reason: string; description: string; contact: string; website: string };

/** Melden über die Website – angemeldet oder als Gast mit E-Mail-Adresse auf öffentlichen Seiten. */
export async function reportAction(input: ReportFormInput): Promise<NonNullable<FormState>> {
  if (!input || typeof input !== 'object') return { error: 'Ungültige Meldung.' };
  if (input.website) return { error: 'Ungültige Anfrage.' }; // Honeypot gegen Bots
  const { type, id, reason, description, contact } = input;
  const user = await getUser();
  const r = await submitReport({ type, id, reason, description }, user ? { user } : { ip: clientIp(await headers()), contact });
  return r.ok ? { ok: 'Danke! Deine Meldung wurde an die Betreiber verschickt.' } : { error: r.error };
}

/** Für die Rückfrage vor dem Blockieren: Wie viele eigene Freigaben an die Person gibt es? */
export async function ownSharesToAction(userId: string): Promise<number> {
  const user = await getUser();
  return user ? countSharesTo(db, user.id, userId) : 0;
}

/**
 * Person blockieren. Lädt die Seite bewusst nicht neu: Sie kann danach unsichtbar sein
 * (Freigabe entfernt), das Weiterleiten übernimmt der Dialog nach der Bestätigung.
 */
export async function blockAction(userId: string): Promise<NonNullable<FormState>> {
  const user = await getUser();
  if (!user) return { error: 'Bitte melde dich zuerst an.' };
  const r = await blockUser(user.id, userId);
  if (!r.ok) return { error: r.error };
  const n = r.removed_shares;
  return { ok: n ? `Blockiert. ${n === 1 ? 'Eine Freigabe' : `${n} Freigaben`} an dich ${n === 1 ? 'wurde' : 'wurden'} entfernt.` : 'Blockiert.' };
}
