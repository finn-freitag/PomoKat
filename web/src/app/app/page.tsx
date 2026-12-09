import { isUuid } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { getUserSettings, listMeadows, listTrees } from '@/lib/data/queries';
import { DashboardMap } from './DashboardMap';

export const metadata = { title: 'Karte' };

export default async function Dashboard(props: PageProps<'/app'>) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const [trees, meadows, settings] = await Promise.all([listTrees(user.id), listMeadows(user.id), getUserSettings(user.id)]);
  const editMeadow = typeof sp.editMeadow === 'string' && isUuid(sp.editMeadow) ? sp.editMeadow : null;
  const moveTree = typeof sp.moveTree === 'string' && isUuid(sp.moveTree) ? sp.moveTree : null;
  const place = sp.place === '1';
  const draw = sp.draw === '1';
  return (
    <div className="container page">
      {sp.welcome ? (
        <div className="alert ok" style={{ marginBottom: 16 }}>
          Willkommen bei PomoKat, {user.display_name}! Zeichne deine erste Fläche oder setze einen Baum. Mit der Android-App kannst du dich mit demselben Konto anmelden und alles synchronisieren.
        </div>
      ) : null}
      <DashboardMap
        tileSource={settings.tile_source}
        customTileUrl={settings.custom_tile_url}
        initialTask={editMeadow ? { kind: 'draw', meadowId: editMeadow } : moveTree ? { kind: 'move', treeId: moveTree } : place ? { kind: 'place' } : draw ? { kind: 'draw' } : { kind: 'none' }}
        meadows={meadows.map((m) => ({ id: m.id, name: m.name, color: m.color, polygon: m.polygon, shared: m.role !== 'owner', owner_name: m.owner_name, canEdit: canEdit(m.role) }))}
        trees={trees.map((t) => ({
          id: t.id,
          lat: t.lat,
          lng: t.lng,
          label: t.label,
          status: t.worst_status,
          pick: t.pick_allowed,
          varieties: t.varieties,
          meadow_name: t.meadow_name,
          owner_name: t.owner_name,
          shared: t.role !== 'owner',
          species: t.species,
          tree_status: t.tree_status,
        }))}
      />
    </div>
  );
}
