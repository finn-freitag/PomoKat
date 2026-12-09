import Link from 'next/link';

import { ActionForm, SubmitButton } from '@/components/forms';
import { verifyAction } from '../../actions';

export const metadata = { title: 'E-Mail bestätigen', robots: { index: false } };

/**
 * Bestätigt erst nach Klick auf den Button (POST). Ein bloßer Seitenaufruf – etwa
 * durch den Link-Scanner eines Mailanbieters – ändert nichts.
 */
export default async function VerifyPage(props: PageProps<'/verify/[token]'>) {
  const { token } = await props.params;
  return (
    <div className="narrow page stack-lg">
      <h1>E-Mail-Adresse bestätigen</h1>
      <div className="card">
        <ActionForm action={verifyAction}>
          <input type="hidden" name="token" value={token} />
          <p>Bitte bestätige mit einem Klick, dass diese E-Mail-Adresse dir gehört.</p>
          <SubmitButton big icon="check">
            E-Mail-Adresse bestätigen
          </SubmitButton>
        </ActionForm>
      </div>
      <div className="stack small">
        <Link href="/login">Zur Anmeldung</Link>
        <Link href="/verify">Neue Bestätigungsmail anfordern</Link>
      </div>
    </div>
  );
}
