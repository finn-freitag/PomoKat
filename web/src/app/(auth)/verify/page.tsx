import Link from 'next/link';

import { ActionForm, SubmitButton } from '@/components/forms';
import { t } from '@/lib/i18n';
import { mailEnabled } from '@/lib/mail';
import { resendVerificationAction } from '../actions';

export const metadata = { title: 'Bestätigungsmail anfordern' };

export default function ResendVerificationPage() {
  return (
    <div className="narrow page stack-lg">
      <h1>Bestätigungsmail anfordern</h1>
      {mailEnabled() ? (
        <div className="card">
          <ActionForm action={resendVerificationAction}>
            <p>Keine Mail bekommen oder der Link ist abgelaufen? Gib deine E-Mail-Adresse oder deinen Benutzernamen ein, dann schicken wir dir einen neuen Bestätigungslink. Ältere Links werden damit ungültig.</p>
            <div className="field">
              <label htmlFor="identifier">{t('auth.identifier')}</label>
              <input className="input" id="identifier" name="identifier" autoComplete="username" required autoFocus />
            </div>
            <SubmitButton>Bestätigungsmail senden</SubmitButton>
          </ActionForm>
        </div>
      ) : (
        <p className="muted">Auf dieser Instanz ist kein E-Mail-Versand eingerichtet. Bitte wende dich an die Betreiber.</p>
      )}
      <Link href="/login">Zur Anmeldung</Link>
    </div>
  );
}
