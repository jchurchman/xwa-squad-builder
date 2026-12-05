import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import type { Upgrade } from '@/gen/xwa/cards/v1/cards_pb';
import { SlotGrantSchema, UpgradeGrantsSchema, UpgradeSchema } from '@/gen/xwa/cards/v1/cards_pb';
import { chooseFittedUpgrade } from '@/rules/upgradeRules';
import reducer, {
  addShip,
  chooseUpgrades,
  deleteShip,
  loadList,
  removeUpgrades,
} from '@/state/slices/listSlice';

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

describe('loadList', () => {
  it('replaces the list with the loaded ships, each with a new ID', () => {
    const state: ListState = { shipOrder: ['old'], ships: { old: { id: 'old', upgrades: {} } } };
    const next = reducer(
      state,
      loadList([
        { pilotXws: 'lukeskywalker', platformXws: 't65xwing', upgrades: { 'astromech-0': 'r2d2' } },
        { pilotXws: 'hansolo', platformXws: 'modifiedyt1300lightfreighter', upgrades: {} },
      ])
    );

    expect(next.shipOrder).toHaveLength(2);
    expect(next.shipOrder).not.toContain('old');
    expect(next.shipOrder.map((id) => next.ships[id]?.pilotXws)).toEqual([
      'lukeskywalker',
      'hansolo',
    ]);
    expect(next.ships[next.shipOrder[0] ?? '']?.upgrades).toEqual({ 'astromech-0': 'r2d2' });
  });

  it('starts an empty ship when nothing loads', () => {
    const next = reducer(undefined, loadList([]));

    expect(next.shipOrder).toHaveLength(1);
    expect(Object.values(next.ships)).toEqual([{ id: next.shipOrder[0], upgrades: {} }]);
  });
});

describe('deleteShip', () => {
  it('starts an empty ship when the last one is deleted', () => {
    const state: ListState = {
      shipOrder: ['a'],
      ships: { a: { id: 'a', pilotXws: 'hansolo', upgrades: {} } },
    };
    const next = reducer(state, deleteShip('a'));

    expect(next.shipOrder).toHaveLength(1);
    expect(next.shipOrder).not.toContain('a');
  });
});

describe('initial state', () => {
  it('has one empty ship', () => {
    expect(reducer(undefined, { type: 'unknown' }).shipOrder).toHaveLength(1);
  });
});
