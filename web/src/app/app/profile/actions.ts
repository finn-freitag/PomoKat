'use server';

import { revalidatePath } from 'next/cache';

import type { ProfileSettings } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { saveProfileSettings } from '@/lib/data/profile';

export async function saveProfileAction(p: ProfileSettings) {
  const u = await requireUser();
  await saveProfileSettings(u.id, p);
  revalidatePath(`/${u.username}`);
  revalidatePath('/app/profile');
  return { ok: true };
}
