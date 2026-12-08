import { ActionForm, SubmitButton } from '@/components/forms';
import { t } from '@/lib/i18n';
import { forgotAction } from '../actions';

export const metadata = { title: 'Passwort vergessen' };

export default function ForgotPage() {
  return (
    <div className="narrow page stack-lg">
      <h1>Passwort vergessen</h1>
      <div className="card">
        <ActionForm action={forgotAction}>
          <div className="field">
            <label htmlFor="identifier">{t('auth.identifier')}</label>
            <input className="input" id="identifier" name="identifier" required />
          </div>
          <SubmitButton>Link zum Zurücksetzen senden</SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}
