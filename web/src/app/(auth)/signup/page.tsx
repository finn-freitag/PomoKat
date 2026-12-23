import Link from 'next/link';
import { redirect } from 'next/navigation';

import { ActionForm, SubmitButton } from '@/components/forms';
import { PASSWORD_MIN } from '@/lib/auth/password';
import { getUser } from '@/lib/auth/current';
import { env } from '@/lib/env';
import { t } from '@/lib/i18n';
import { signupAction } from '../actions';

export const metadata = { title: 'Registrieren' };

export default async function SignupPage() {
  if (await getUser()) redirect('/app');
  if (!env.allowSignup) {
    return (
      <div className="narrow page stack">
        <h1>Registrierung geschlossen</h1>
        <p>Auf dieser PomoKat-Instanz können derzeit keine neuen Konten angelegt werden.</p>
        <Link href="/login">Zur Anmeldung</Link>
      </div>
    );
  }
  return (
    <div className="narrow page stack-lg">
      <div>
        <h1>Konto erstellen</h1>
        <p className="muted">Mit einem Konto synchronisierst du die App, arbeitest im Web und teilst Flächen mit anderen. Kostenlos und ohne Werbung.</p>
      </div>
      <div className="card">
        <ActionForm action={signupAction}>
          <div className="field">
            <label htmlFor="email">{t('auth.email')}</label>
            <input className="input" id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="field">
            <label htmlFor="username">{t('auth.username')}</label>
            <input className="input" id="username" name="username" autoComplete="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_\-]{3,30}" />
            <span className="hint">
              3–30 Zeichen: a–z, 0–9, - und _. Profil-Adresse (standardmäßig privat): {env.baseUrl.replace(/^https?:\/\//, '')}/<b>username</b>
            </span>
          </div>
          <div className="field">
            <label htmlFor="displayName">{t('auth.displayName')}</label>
            <input className="input" id="displayName" name="displayName" autoComplete="name" required minLength={2} maxLength={80} />
            <span className="hint">z. B. dein Name oder der deines Vereins – erscheint bei Einträgen und Freigaben.</span>
          </div>
          <div className="field">
            <label htmlFor="password">{t('auth.password')}</label>
            <input className="input" id="password" name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} />
            <span className="hint">Mindestens {PASSWORD_MIN} Zeichen.</span>
          </div>
          <div className="field">
            <label htmlFor="password2">Passwort wiederholen</label>
            <input className="input" id="password2" name="password2" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} />
          </div>
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="website">Website</label>
            <input id="website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <label className="check">
            <input type="checkbox" name="accept" required />
            <span>
              {env.terms.trim() ? (
                <>
                  Ich akzeptiere die <Link href="/nutzungsbedingungen">Nutzungsbedingungen</Link> und habe die <Link href="/datenschutz">Datenschutzerklärung</Link> zur Kenntnis genommen.
                </>
              ) : (
                <>
                  Ich habe die <Link href="/datenschutz">Datenschutzerklärung</Link> zur Kenntnis genommen.
                </>
              )}
            </span>
          </label>
          <SubmitButton big icon="account-outline">
            Konto erstellen
          </SubmitButton>
        </ActionForm>
      </div>
      <p className="small">
        Schon ein Konto? <Link href="/login">Anmelden</Link>
      </p>
    </div>
  );
}
