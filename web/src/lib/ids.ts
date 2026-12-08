import { randomBytes, randomUUID } from 'node:crypto';

import { shortIdFromBytes } from '@pomokat/shared';

export const uuid = () => randomUUID();

export function randomShortId(length = 5): string {
  return shortIdFromBytes(randomBytes(length), length);
}
