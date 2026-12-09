'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import type { FormState } from '@/components/forms';
import { CHECK_MAIL_TEXT, loginWithLimits, MAX_IDENTIFIER, resetPasswordWithToken, sendResetMail, signup } from '@/lib/accounts';
import { setSessionCookie } from '@/lib/auth/current';
import { LIMITS, rateLimit } from '@/lib/auth/rateLimit';
import { safeNext } from '@/lib/auth/redirect';
import { clientIp } from '@/lib/auth/request';
import { createWebSession } from '@/lib/auth/sessions';
import { env } from '@/lib/env';
import { mailEnabled } from '@/lib/mail';

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '');

async function startSession(userId: string) {
  const h = await headers();
  const { token, expires } = await createWebSession({ userId, userAgent: h.get('user-agent'), ip: clientIp(h) });
  await setSessionCookie(token, expires);
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const h = await headers();
  const r = await loginWithLimits(s(fd, 'identifier'), s(fd, 'password'), clientIp(h));
  if (!r.ok) return { error: r.error };
  await startSession(r.value.id);
  redirect(safeNext(s(fd, 'next')));
}

export async function signupAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!env.allowSignup) return { error: 'Die Registrierung ist auf dieser Instanz geschlossen.' };
  const h = await headers();
  const rl = rateLimit(`signup:${clientIp(h)}`, LIMITS.signupPerIp.limit, LIMITS.signupPerIp.windowMs);
  if (!rl.ok) return { error: 'Zu viele Registrierungen von dieser Adresse. Bitte später erneut versuchen.' };
  if (s(fd, 'website')) return { error: 'Ungültige Anfrage.' }; // Honeypot gegen Bots
  if (s(fd, 'password') !== s(fd, 'password2')) return { error: 'Die Passwörter stimmen nicht überein.', field: 'password2' };
  if (!fd.get('accept')) return { error: 'Bitte stimme der Datenschutzerklärung zu.', field: 'accept' };
  const r = await signup({ email: s(fd, 'email'), username: s(fd, 'username'), displayName: s(fd, 'displayName'), password: s(fd, 'password') });
  if (!r.ok) return r.code === 'check_mail' ? { ok: r.error } : { error: r.error, field: r.field };
  if (env.requireEmailVerification && mailEnabled()) return { ok: CHECK_MAIL_TEXT };
  await startSession(r.value.id);
  redirect('/app?welcome=1');
}

export async function forgotAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!mailEnabled()) return { error: 'Auf dieser Instanz ist kein E-Mail-Versand eingerichtet. Bitte wende dich an die Betreiber.' };
  const h = await headers();
  const rl = rateLimit(`mail:${clientIp(h)}`, LIMITS.mailPerIp.limit, LIMITS.mailPerIp.windowMs);
  if (!rl.ok) return { error: 'Zu viele Anfragen. Bitte später erneut versuchen.' };
  const identifier = s(fd, 'identifier');
  if (identifier.length > MAX_IDENTIFIER) return { ok: 'Falls ein Konto existiert, haben wir dir eine E-Mail mit einem Link geschickt.' };
  await sendResetMail(identifier).catch((e) => console.warn('[PomoKat] Reset-Mail fehlgeschlagen', e));
  return { ok: 'Falls ein Konto existiert, haben wir dir eine E-Mail mit einem Link geschickt.' };
}

export async function resetAction(_: FormState, fd: FormData): Promise<FormState> {
  if (s(fd, 'password') !== s(fd, 'password2')) return { error: 'Die Passwörter stimmen nicht überein.' };
  const r = await resetPasswordWithToken(s(fd, 'token'), s(fd, 'password'));
  if (!r.ok) return { error: r.error };
  return { ok: 'Dein Passwort wurde geändert. Du kannst dich jetzt anmelden.' };
}
