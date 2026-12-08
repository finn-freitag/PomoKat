import Link from 'next/link';

import { APP_VERSION, env } from '@/lib/env';
import { t } from '@/lib/i18n';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container row-between">
        <span>
          {env.instanceName} · PomoKat {APP_VERSION} · Open Source (MIT)
        </span>
        <span className="row">
          <Link href="/impressum">{t('footer.imprint')}</Link>
          <Link href="/datenschutz">{t('footer.privacy')}</Link>
          <a href={`https://github.com/${env.githubRepo}`} rel="noopener">
            {t('footer.source')}
          </a>
        </span>
      </div>
    </footer>
  );
}
