import { env } from '@/lib/env';
import { renderMarkdown } from '@/lib/markdown';

export const metadata = { title: 'Impressum' };
export const dynamic = 'force-dynamic';

export default function Page() {
  const md = env.imprint;
  return (
    <div className="container page">
      {md.trim() ? (
        <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />
      ) : (
        <div className="prose">
          <h1>Impressum</h1>
          <p className="muted">Die Betreiber dieser Instanz haben noch keinen Text hinterlegt (Umgebungsvariable IMPRINT_MARKDOWN bzw. *_FILE).</p>
        </div>
      )}
    </div>
  );
}
