import Link from 'next/link';

import { Icon } from '@/components/Icon';
import { requireUser } from '@/lib/auth/current';
import { getProfileSettings } from '@/lib/data/profile';
import { env } from '@/lib/env';
import { ProfileEditor } from './ProfileEditor';

export const metadata = { title: 'Profil' };

export default async function ProfilePage() {
  const user = await requireUser();
  const profile = await getProfileSettings(user.id);
  return (
    <div className="container page stack-lg" style={{ maxWidth: 860 }}>
      <div className="page-head">
        <h1>Öffentliches Profil</h1>
        <Link className="btn secondary" href={`/${user.username}`}>
          <Icon name="eye" /> Profil ansehen
        </Link>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        Deine Profilseite <span className="mono">{env.baseUrl.replace(/^https?:\/\//, '')}/{user.username}</span> besteht aus Kacheln. Blende sie ein oder aus, ordne sie per Ziehen (oder mit den Pfeilen) und lege fest,
        ob eine Kachel öffentlich ist. Private Kacheln siehst nur du und Personen, mit denen du etwas teilst. Zusätzlich gilt immer die Sichtbarkeit jeder Fläche und jedes Baums – private Bäume erscheinen öffentlich
        in keiner Kachel.
      </p>
      <ProfileEditor initial={profile} />
    </div>
  );
}
