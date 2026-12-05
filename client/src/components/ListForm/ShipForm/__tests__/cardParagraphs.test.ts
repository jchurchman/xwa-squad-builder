import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { pilotCardText, upgradeCardText } from '@/components/ListForm/ShipForm/cardParagraphs';
import { PilotSchema, UpgradeSchema, UpgradeSideSchema } from '@/gen/xwa/cards/v1/cards_pb';

describe('pilotCardText', () => {
  it('lists the ability, the text and the named ship ability', () => {
    const pilot = create(PilotSchema, {
      ability: 'After you [Focus], gain 1 [Force].',
      shipAbility: 'Autothrusters',
      shipAbilityText: 'After you perform an action, you may perform a red [Boost].',
      text: 'A farm boy.',
    });

    expect(pilotCardText(pilot)).toEqual([
      'After you [Focus], gain 1 [Force].',
      'A farm boy.',
      'Autothrusters: After you perform an action, you may perform a red [Boost].',
    ]);
  });

  it('leaves out empty parts and text that repeats the ability', () => {
    const pilot = create(PilotSchema, { ability: 'Same words.', text: 'Same words.' });

    expect(pilotCardText(pilot)).toEqual(['Same words.']);
    expect(pilotCardText(create(PilotSchema, {}))).toEqual([]);
  });
});

describe('upgradeCardText', () => {
  it('lists a one-sided upgrade’s ability and text without its title', () => {
    const upgrade = create(UpgradeSchema, {
      sides: [
        create(UpgradeSideSchema, {
          ability: 'Attack (lock).',
          text: 'Hit hard.',
          title: 'Torpedoes',
        }),
      ],
    });

    expect(upgradeCardText(upgrade)).toEqual(['Attack (lock).', 'Hit hard.']);
  });

  it('names each side of a two-sided upgrade', () => {
    const upgrade = create(UpgradeSchema, {
      sides: [
        create(UpgradeSideSchema, { ability: 'Closed side.', title: 'S-foils (Closed)' }),
        create(UpgradeSideSchema, {
          ability: 'Open side.',
          text: 'Flip it.',
          title: 'S-foils (Open)',
        }),
      ],
    });

    expect(upgradeCardText(upgrade)).toEqual([
      'S-foils (Closed): Closed side.',
      'S-foils (Open): Open side.',
      'Flip it.',
    ]);
  });
});
