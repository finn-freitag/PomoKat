import { requireUser } from '@/lib/auth/current';
import { listMeadows, listTrees } from '@/lib/data/queries';
import { env } from '@/lib/env';
import { PlaqueBuilder } from './PlaqueBuilder';

export const metadata = { title: 'QR-Plaketten' };

export default async function Page() {
  const user = await requireUser();
  const [trees, meadows] = await Promise.all([listTrees(user.id), listMeadows(user.id)]);
  return (
    <div className="container page stack-lg">
      <div>
        <h1>QR-Baumplaketten</h1>
        <p className="muted" style={{ maxWidth: 780 }}>
          Jeder Baum hat eine dauerhafte Kurz-URL <span className="mono">{env.baseUrl.replace(/^https?:\/\//, '')}/b/&lt;ID&gt;</span>. Die Plakette (85 × 55 mm) zeigt QR-Code und Baum-ID im Klartext – ideal
          für witterungsbeständige Alu-Schilder. Wird die Sorte später bestimmt, aktualisiert sich die Infoseite; das Schild bleibt. Was dort öffentlich erscheint, stellst du in der Sichtbarkeit von Konto,
          Fläche oder Baum ein.
        </p>
      </div>
      <PlaqueBuilder
        meadows={meadows.map((m) => ({ id: m.id, name: m.name }))}
        trees={trees.map((t) => ({ id: t.id, label: t.label, short_id: t.short_id, meadow_id: t.meadow_id, meadow_name: t.meadow_name, varieties: t.varieties }))}
      />
    </div>
  );
}
