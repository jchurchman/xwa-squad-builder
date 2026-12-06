import { describe, expect, it } from 'vitest';

import { isSlot } from '@/utils/isSlot';

describe('isSlot', () => {
  it('accepts the card data slot names, spelled as the card data spells them', () => {
    expect(isSlot('Force Power')).toBe(true);
    expect(isSlot('Weapon Hardpoint')).toBe(true);
  });

  it('rejects other names, other spellings, and undefined', () => {
    expect(isSlot('Payload')).toBe(false);
    expect(isSlot('force power')).toBe(false);
    expect(isSlot(undefined)).toBe(false);
  });
});
