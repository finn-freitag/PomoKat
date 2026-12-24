import Link from 'next/link';

import { APP_VERSION, env } from '@/lib/env';
import { t } from '@/lib/i18n';

export function SiteFooter() {
  const repo = `https://github.com/${env.githubRepo}`;
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <div className="row" style={{ gap: 8 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pomokat-icon.svg" alt="" width={28} height={28} loading="lazy" />
            <strong style={{ color: 'var(--text)' }}>{env.instanceName}</strong>
          </div>
          <p className="small muted" style={{ margin: '6px 0 0' }}>
            Freie Open-Source-Software für Streuobstwiesen, Sortenbestimmung und Baumpflege.
          </p>
          <p className="tiny muted" style={{ margin: '6px 0 0' }}>
            PomoKat {APP_VERSION} · MIT-Lizenz · Kein Tracking
          </p>
        </div>

        <div className="footer-col">
          <p className="footer-heading">PomoKat</p>
          <ul>
            {env.selfPickMap ? (
              <li>
                <Link href="/selbstpfluecken">{t('nav.selfpick')}</Link>
              </li>
            ) : null}
            <li>
              <Link href="/funktionen">{t('nav.features')}</Link>
            </li>
            <li>
              <Link href="/download">{t('nav.download')}</Link>
            </li>
            <li>
              <Link href="/hilfe">{t('nav.help')}</Link>
            </li>
            <li>
              <Link href="/selbsthosten">Selbst hosten &amp; Mitmachen</Link>
            </li>
          </ul>
        </div>

        <div className="footer-col">
          <p className="footer-heading">Projekt &amp; Rechtliches</p>
          <ul>
            <li>
              <a href={repo} rel="noopener noreferrer">
                {t('footer.source')} (GitHub)
              </a>
            </li>
            <li>
              <a href={`${repo}/releases`} rel="noopener noreferrer">
                Alle App-Versionen
              </a>
            </li>
            <li>
              <Link href="/impressum">{t('footer.imprint')}</Link>
            </li>
            <li>
              <Link href="/datenschutz">{t('footer.privacy')}</Link>
            </li>
            {env.terms.trim() ? (
              <li>
                <Link href="/nutzungsbedingungen">{t('footer.terms')}</Link>
              </li>
            ) : null}
          </ul>
        </div>
      </div>
    </footer>
  );
}
