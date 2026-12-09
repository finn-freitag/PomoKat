import { requireUser } from '@/lib/auth/current';
import { listVarieties } from '@/lib/data/queries';
import { VarietyCatalog } from './VarietyCatalog';

export const metadata = { title: 'Sortenkatalog' };

export default async function Page() {
  const user = await requireUser();
  const varieties = await listVarieties(user.id);
  return (
    <div className="container page">
      <VarietyCatalog userId={user.id} varieties={varieties} />
    </div>
  );
}
