import { parseSpeciesFilter } from '@pomokat/shared';

import { requireUser } from '@/lib/auth/current';
import { listTrees } from '@/lib/data/queries';
import { TreeList } from './TreeList';

export const metadata = { title: 'Bäume' };

export default async function TreesPage(props: PageProps<'/app/trees'>) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const trees = await listTrees(user.id);
  return (
    <div className="container page">
      <TreeList trees={trees} initialFilter={typeof sp.filter === 'string' ? sp.filter : 'all'} initialMonth={typeof sp.month === 'string' ? Number(sp.month) : null} initialSpecies={parseSpeciesFilter(sp.species)} />
    </div>
  );
}
