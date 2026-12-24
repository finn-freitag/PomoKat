import { env } from '@/lib/env';
import { renderMarkdown } from '@/lib/markdown';

export const metadata = { title: 'Datenschutzerklärung' };
export const dynamic = 'force-dynamic';

export default function Page() {
  const md = env.privacy;
  return (
    <div className="container page">
      {md.trim() ? (
        <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />
      ) : (
        <div className="prose">
          <h1>Datenschutzerklärung</h1>
          <p className="muted">
            Die Betreiber dieser Instanz haben noch keinen Text hinterlegt (Umgebungsvariable <code className="mono">PRIVACY_MARKDOWN</code> bzw. <code className="mono">PRIVACY_MARKDOWN_FILE</code>). Eine auf PomoKat zugeschnittene Vorlage liegt im Repository unter <code className="mono">web/docs/datenschutz-vorlage.md</code>.
          </p>
        </div>
      )}
    </div>
  );
}
