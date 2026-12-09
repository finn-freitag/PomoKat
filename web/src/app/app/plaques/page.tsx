import { isGoneStatus, isUuid } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { listMeadows, listTrees } from '@/lib/data/queries';
import { env } from '@/lib/env';
import { PlaqueBuilder } from './PlaqueBuilder';

export const metadata = { title: 'QR-Plaketten' };

export default async function Page(props: PageProps<'/app/plaques'>) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const meadow = typeof sp.meadow === 'string' && isUuid(sp.meadow) ? sp.meadow : null;
  const [trees, meadows] = await Promise.all([listTrees(user.id), listMeadows(user.id)]);
  const host = env.baseUrl.replace(/^https?:\/\//, '');
  return (
    <div className="container page stack-lg">
      <div>
        <h1>QR-Plaketten</h1>
        <p className="muted" style={{ maxWidth: 780 }}>
          Plaketten im Format 85 × 55 mm – ideal für witterungsbeständige Alu-Schilder. <b>Baum-Plaketten</b> zeigen groß die Sorte und führen zur Infoseite <span className="mono">{host}/b/…</span>.{' '}
          <b>Flächen-Plaketten</b> für den Eingang einer Fläche zeigen den Namen der Fläche und führen zur Flächenseite <span className="mono">{host}/w/…</span> mit Karte, allen Sorten und Reifekalender. Was dort
          öffentlich erscheint, stellst du in der Sichtbarkeit von Konto, Fläche oder Baum ein.
        </p>
      </div>
      <PlaqueBuilder
        initialMeadow={meadow}
        instanceName={env.instanceName}
        meadows={meadows.map((m) => ({ id: m.id, name: m.name, tree_count: m.tree_count, short_id: m.short_id }))}
        trees={trees.filter((t) => !isGoneStatus(t.tree_status)).map((t) => ({ id: t.id, label: t.label, short_id: t.short_id, meadow_id: t.meadow_id, meadow_name: t.meadow_name, varieties: t.varieties, worst_status: t.worst_status }))}
      />
    </div>
  );
}
