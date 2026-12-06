import { SLOT } from '@/constants';

import type { Slot } from '@/types/slot';

const SLOTS = new Set<string>(Object.values(SLOT));

export function isSlot(value: string | undefined): value is Slot {
  return value !== undefined && SLOTS.has(value);
}
