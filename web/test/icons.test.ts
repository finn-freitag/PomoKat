import { describe, expect, it } from 'vitest';

import { CROWN_FORMS, LOG_TYPES, PHOTO_KINDS, SPECIES, STATUS } from '@pomokat/shared';
import { ICONS } from '@/components/icons';

/** Alle Icons aus den gemeinsamen Konstanten müssen im Web vorhanden sein (sonst Rückfall-Icon). */
describe('Web-Icons', () => {
  it('decken alle Konstanten ab', () => {
    void CROWN_FORMS;
    const need = new Set([
      ...LOG_TYPES.map((l) => l.icon),
      ...PHOTO_KINDS.map((p) => p.icon),
      ...SPECIES.map((s) => s.icon),
      ...Object.values(STATUS).map((s) => s.icon),
      'grave-stone',
      'alert-outline',
      'minus-circle-outline',
    ]);
    expect([...need].filter((i) => !ICONS[i])).toEqual([]);
  });
});
