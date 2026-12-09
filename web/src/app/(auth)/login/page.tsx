import Link from 'next/link';
import { redirect } from 'next/navigation';

import { ActionForm, SubmitButton } from '@/components/forms';
import { getUser } from '@/lib/auth/current';
import { safeNext } from '@/lib/auth/redirect';
import { env } from '@/lib/env';
import { t } from '@/lib/i18n';
import { mailEnabled } from '@/lib/mail';
import { loginAction } from '../actions';

export const metadata = { title: 'Anmelden' };

export default async function LoginPage(props: PageProps<'/login'>) {
  const sp = await props.searchParams;
  const next = safeNext(typeof sp.next === 'string' ? sp.next : null);
  if (await getUser()) redirect(next);
  return (
    <div className="narrow page stack-lg">
      <h1>Anmelden</h1>
      <div className="card">
        <ActionForm action={loginAction}>
          <input type="hidden" name="next" value={next} />
          <div className="field">
            <label htmlFor="identifier">{t('auth.identifier')}</label>
            <input className="input" id="identifier" name="identifier" autoComplete="username" required autoFocus />
          </div>
          <div className="field">
            <label htmlFor="password">{t('auth.password')}</label>
            <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <SubmitButton big icon="login">
            Anmelden
          </SubmitButton>
        </ActionForm>
      </div>
      <div className="stack small">
        {mailEnabled() ? <Link href="/forgot">Passwort vergessen?</Link> : <span className="muted">Passwort vergessen? Bitte wende dich an die Betreiber dieser Instanz.</span>}
        {mailEnabled() ? <Link href="/verify">Keine Bestätigungsmail bekommen?</Link> : null}
        {env.allowSignup ? (
          <span>
            Noch kein Konto? <Link href="/signup">Jetzt registrieren</Link>
          </span>
        ) : null}
      </div>
    </div>
  );
}
