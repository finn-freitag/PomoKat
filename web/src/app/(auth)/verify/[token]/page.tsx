import Link from 'next/link';

import { verifyEmailToken } from '@/lib/accounts';

export const metadata = { title: 'E-Mail bestätigen' };

export default async function VerifyPage(props: PageProps<'/verify/[token]'>) {
  const { token } = await props.params;
  const ok = await verifyEmailToken(token);
  return (
    <div className="narrow page stack">
      <h1>{ok ? 'E-Mail bestätigt' : 'Link ungültig'}</h1>
      <p>{ok ? 'Danke! Deine E-Mail-Adresse ist bestätigt.' : 'Der Link ist ungültig oder abgelaufen.'}</p>
      <Link href="/login" className="btn">
        Weiter
      </Link>
    </div>
  );
}
