import Link from 'next/link';

import { getUser } from '@/lib/auth/current';
import { env } from '@/lib/env';
import { t } from '@/lib/i18n';
import { Icon } from './Icon';
import { NavLinks } from './NavLinks';
import { PublicNav } from './PublicNav';

export async function SiteHeader() {
  const user = await getUser();
  const appNav = [
    { href: '/app', label: t('nav.map'), icon: 'map-outline', exact: true },
    { href: '/app/trees', label: t('nav.trees'), icon: 'tree-outline' },
    { href: '/app/meadows', label: t('nav.meadows'), icon: 'vector-polygon' },
    { href: '/app/stats', label: t('nav.stats'), icon: 'chart-bar' },
    { href: '/app/tasks', label: t('nav.tasks'), icon: 'calendar-clock' },
    { href: '/app/work', label: t('nav.work'), icon: 'clock-outline' },
    { href: '/app/plaques', label: t('nav.plaques'), icon: 'qrcode' },
    { href: '/app/shares', label: t('nav.shares'), icon: 'account-multiple-outline' },
    { href: '/app/profile', label: t('nav.profile'), icon: 'account-outline' },
    { href: '/app/settings', label: t('nav.settings'), icon: 'cog' },
    ...(env.selfPickMap ? [{ href: '/selbstpfluecken', label: t('nav.selfpick'), icon: 'hand-heart-outline' }] : []),
    ...(user?.role === 'admin' ? [{ href: '/admin', label: t('nav.admin'), icon: 'shield-check-outline' }] : []),
  ];
  const publicNav = [
    ...(env.selfPickMap ? [{ href: '/selbstpfluecken', label: t('nav.selfpick') }] : []),
    { href: '/funktionen', label: t('nav.features') },
    { href: '/download', label: t('nav.download') },
    { href: '/hilfe', label: t('nav.help') },
    { href: '/selbsthosten', label: t('nav.selfhost') },
  ];
  return (
    <header className="site-header">
      <div className="container">
        <Link href={user ? '/app' : '/'} className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pomokat-icon.svg" alt="" width={38} height={38} />
          <span>{env.instanceName}</span>
        </Link>
        {user ? (
          <>
            <NavLinks items={appNav} />
            <form action="/logout" method="post">
              <button className="btn ghost compact" type="submit" title={`Angemeldet als ${user.username}`}>
                <Icon name="logout" size={20} /> {t('nav.logout')}
              </button>
            </form>
          </>
        ) : (
          <PublicNav
            items={publicNav}
            allowSignup={env.allowSignup}
            loginLabel={t('nav.login')}
            signupLabel={t('nav.signup')}
          />
        )}
      </div>
    </header>
  );
}
