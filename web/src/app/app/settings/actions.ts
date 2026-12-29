'use server';

import { sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { sanitizeVisibility, type VisibilityOverride } from '@pomokat/shared';
import type { FormState } from '@/components/forms';
import { changeEmail, changePassword, changeUsername, deleteAccount, resendVerificationMail } from '@/lib/accounts';
import { clearSessionCookie, requireAuth } from '@/lib/auth/current';
import { revokeAllSessions, revokeSession } from '@/lib/auth/sessions';
import { unblockUser } from '@/lib/data/blocks';
import { db } from '@/lib/db';
import { deletePhotoFile } from '@/lib/storage';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '');

export async function saveNameAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await requireAuth();
  const name = s(fd, 'displayName').trim();
  if (name.length < 2 || name.length > 80) return { error: 'Bitte 2–80 Zeichen.' };
  await db.execute(sql`UPDATE users SET display_name = ${name}, updated_at = now() WHERE id = ${a.user.id}`);
  revalidatePath('/', 'layout');
  return { ok: 'Anzeigename gespeichert.' };
}

export async function saveUsernameAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await requireAuth();
  const r = await changeUsername(a.user.id, s(fd, 'username'));
  if (!r.ok) return { error: r.error };
  revalidatePath('/', 'layout');
  return { ok: 'Benutzername geändert. Der alte Name bleibt reserviert und leitet auf dein Profil weiter.' };
}

export async function unblockAction(userId: string) {
  const a = await requireAuth();
  await unblockUser(a.user.id, userId);
  revalidatePath('/app/settings');
}

export async function resendVerifyAction(): Promise<FormState> {
  const a = await requireAuth();
  if (a.user.email_verified_at) return { ok: 'Deine E-Mail-Adresse ist bereits bestätigt.' };
  await resendVerificationMail(a.user.email).catch((e) => console.warn('[PomoKat] Bestätigungsmail fehlgeschlagen:', (e as Error).message));
  return { ok: `Wir haben einen neuen Bestätigungslink an ${a.user.email} geschickt (höchstens 5 pro Stunde). Schau bitte auch im Spam-Ordner nach.` };
}

export async function saveEmailAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await requireAuth();
  const r = await changeEmail(a.user.id, s(fd, 'password'), s(fd, 'email'));
  if (!r.ok) return { error: r.error };
  if (r.value.pending) {
    revalidatePath('/app/settings');
    return { ok: 'Fast geschafft: Wir haben einen Bestätigungslink an die neue Adresse geschickt. Die Änderung wird wirksam, sobald du ihn öffnest.' };
  }
  return { ok: 'E-Mail-Adresse geändert.' };
}

export async function savePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await requireAuth();
  if (s(fd, 'password') !== s(fd, 'password2')) return { error: 'Die neuen Passwörter stimmen nicht überein.' };
  const r = await changePassword(a.user.id, s(fd, 'current'), s(fd, 'password'), a.sessionId);
  if (!r.ok) return { error: r.error };
  return { ok: 'Passwort geändert. Alle anderen Sitzungen und Geräte wurden abgemeldet.' };
}

export async function saveAccountVisibility(v: VisibilityOverride): Promise<{ ok: boolean }> {
  const a = await requireAuth();
  await db.execute(sql`UPDATE users SET default_visibility = ${JSON.stringify(sanitizeVisibility(v) ?? {})}::jsonb, updated_at = now() WHERE id = ${a.user.id}`);
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function revokeSessionAction(id: string) {
  const a = await requireAuth();
  await revokeSession(a.user.id, id);
  revalidatePath('/app/settings');
}

export async function revokeOthersAction() {
  const a = await requireAuth();
  await revokeAllSessions(a.user.id, a.sessionId);
  revalidatePath('/app/settings');
}

export async function deleteAccountAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await requireAuth();
  if (s(fd, 'confirm') !== a.user.username) return { error: 'Bitte zur Bestätigung deinen Benutzernamen eingeben.' };
  const r = await deleteAccount(a.user.id, s(fd, 'password'));
  if (!r.ok) return { error: r.error };
  for (const k of r.value.photoKeys) {
    await deletePhotoFile(k).catch((e) => console.warn('[PomoKat] Datei bei Kontolöschung nicht entfernbar:', k, (e as Error).message));
  }
  await clearSessionCookie();
  redirect('/?deleted=1');
}
