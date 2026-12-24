import { notFound } from 'next/navigation';

import { env } from '@/lib/env';
import { renderMarkdown } from '@/lib/markdown';

export const metadata = { title: 'Nutzungsbedingungen' };
export const dynamic = 'force-dynamic';

export default function Page() {
  const md = env.terms;
  if (!md.trim()) notFound();
  return (
    <div className="container page">
      <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />
    </div>
  );
}
