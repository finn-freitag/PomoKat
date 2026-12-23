import Link from 'next/link';

import { ActionForm, SubmitButton } from '@/components/forms';
import { PASSWORD_MIN } from '@/lib/auth/password';
import { resetAction } from '../../actions';

export const metadata = { title: 'Neues Passwort', robots: { index: false } };

export default async function ResetPage(props: PageProps<'/reset/[token]'>) {
  const { token } = await props.params;
  return (
    <div className="narrow page stack-lg">
      <h1>Neues Passwort setzen</h1>
      <div className="card">
        <ActionForm action={resetAction}>
          <input type="hidden" name="token" value={token} />
          <div className="field">
            <label htmlFor="password">Neues Passwort</label>
            <input className="input" id="password" name="password" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} />
          </div>
          <div className="field">
            <label htmlFor="password2">Wiederholen</label>
            <input className="input" id="password2" name="password2" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} />
          </div>
          <SubmitButton>Passwort speichern</SubmitButton>
        </ActionForm>
      </div>
      <Link href="/login">Zur Anmeldung</Link>
    </div>
  );
}
