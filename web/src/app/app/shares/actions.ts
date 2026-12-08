'use server';

import { revalidatePath } from 'next/cache';

import type { FormState } from '@/components/forms';
import { requireUser } from '@/lib/auth/current';
import { createShare, deleteShare, updateShare } from '@/lib/data/shares';

export async function createShareAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await requireUser();
  const r = await createShare(u.id, String(fd.get('scope')), String(fd.get('scope_id')), String(fd.get('username') ?? ''), String(fd.get('role')));
  if (!r.ok) return { error: r.error };
  revalidatePath('/app', 'layout');
  return { ok: 'Freigegeben.' };
}

export async function setShareRoleAction(id: string, role: string) {
  const u = await requireUser();
  await updateShare(u.id, id, role);
  revalidatePath('/app', 'layout');
}

export async function deleteShareAction(id: string) {
  const u = await requireUser();
  await deleteShare(u.id, id);
  revalidatePath('/app', 'layout');
}
