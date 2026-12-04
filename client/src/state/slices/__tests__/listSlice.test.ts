import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import type { Upgrade } from '@/gen/xwa/cards/v1/cards_pb';
import { SlotGrantSchema, UpgradeGrantsSchema, UpgradeSchema } from '@/gen/xwa/cards/v1/cards_pb';
import { chooseFittedUpgrade } from '@/rules/upgradeRules';
import reducer, { addShip, chooseUpgrades, removeUpgrades } from '@/state/slices/listSlice';

import type { ListState } from '@/types/state';

const arsenal = create(UpgradeSchema, {
  grants: create(UpgradeGrantsSchema, {
    slots: [create(SlotGrantSchema, { amount: 1, slot: 'Torpedo' })],
  }),
  name: 'Arsenal',
  slots: ['Configuration'],
  xws: 'arsenal',
});
const torpedo = create(UpgradeSchema, { name: 'Proton Torpedoes', slots: ['Torpedo'], xws: 'pt' });
const upgradesByXws = new Map<string, Upgrade>(
  [arsenal, torpedo].map((upgrade) => [upgrade.xws, upgrade])
);

describe('chooseUpgrades', () => {
  it('leaves a granted slot empty when it returns', () => {
    let state = reducer(undefined, addShip());
    const [shipId = ''] = state.shipOrder;
    const choose = (slotId: string, upgradeXws?: string) => {
      const choices = state.ships[shipId]?.upgrades ?? {};
      const upgrades = chooseFittedUpgrade(
        ['Configuration'],
        choices,
        slotId,
        upgradeXws,
        upgradesByXws
      );
      state = reducer(state, chooseUpgrades({ shipId, upgrades }));
    };

    choose('configuration-0', 'arsenal');
    choose('torpedo-0', 'pt');
    expect(state.ships[shipId]?.upgrades).toEqual({
      'configuration-0': 'arsenal',
      'torpedo-0': 'pt',
    });

    choose('configuration-0');
    expect(state.ships[shipId]?.upgrades).toEqual({});

    choose('configuration-0', 'arsenal');
    expect(state.ships[shipId]?.upgrades).toEqual({ 'configuration-0': 'arsenal' });
  });
});

describe('removeUpgrades', () => {
  it('removes the named upgrades and keeps the rest', () => {
    const state: ListState = {
      shipOrder: ['a', 'b'],
      ships: {
        a: { id: 'a', upgrades: { 'crew-0': '000', 'gunner-0': 'hotshotgunner' } },
        b: { id: 'b', upgrades: { 'crew-0': 'chewbacca' } },
      },
    };
    const next = reducer(
      state,
      removeUpgrades([
        { shipId: 'a', slotId: 'crew-0' },
        { shipId: 'b', slotId: 'crew-0' },
        { shipId: 'gone', slotId: 'crew-0' },
      ])
    );
    expect(next.ships).toEqual({
      a: { id: 'a', upgrades: { 'gunner-0': 'hotshotgunner' } },
      b: { id: 'b', upgrades: {} },
    });
  });
});
