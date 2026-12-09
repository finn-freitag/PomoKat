import 'server-only';

import { requireAuth } from '../auth/current';
import type { Actor } from './mutate';

export async function currentActor(): Promise<Actor> {
  const a = await requireAuth();
  return { id: a.user.id, display_name: a.user.display_name };
}
