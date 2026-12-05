import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { listStateToUrlParam, urlParamToListShips } from '@/components/ListForm/listUrl';
import {
  PilotSchema,
  ShipSchema,
  SlotGrantSchema,
  UpgradeGrantsSchema,
  UpgradeSchema,
} from '@/gen/xwa/cards/v1/cards_pb';
import { PilotCostSchema, PointsVersionSchema } from '@/gen/xwa/points/v1/points_pb';
import { indexPointsVersion } from '@/rules/pointsRules';

import type { ListState } from '@/types/state';

const pilotSlots: Record<string, string[]> = {
  hansolo: ['Crew', 'Crew', 'Missile', 'Title'],
  lukeskywalker: ['Astromech', 'Torpedo'],
  wedgeantilles: ['Configuration'],
};

const xwing = create(ShipSchema, {
  pilots: [
    create(PilotSchema, { xws: 'lukeskywalker' }),
    create(PilotSchema, { xws: 'wedgeantilles' }),
  ],
  xws: 't65xwing',
});
const yt1300 = create(ShipSchema, {
  pilots: [create(PilotSchema, { xws: 'hansolo' })],
  xws: 'modifiedyt1300lightfreighter',
});
const ships = [xwing, yt1300];

const points = indexPointsVersion(
  create(PointsVersionSchema, {
    pilotCosts: Object.entries(pilotSlots).map(([pilotXws, slots]) =>
      create(PilotCostSchema, { pilotXws, slots })
    ),
  })
);

const upgradesByXws = new Map(
  [
    { slots: ['Astromech'], xws: 'r2d2' },
    { slots: ['Crew', 'Crew'], xws: 'jabbathehutt' },
    { slots: ['Missile'], xws: 'concussionmissiles' },
    { slots: ['Title'], xws: 'millenniumfalcon' },
    { slots: ['Torpedo'], xws: 'protontorpedoes' },
    {
      grants: create(UpgradeGrantsSchema, {
        slots: [create(SlotGrantSchema, { amount: 1, slot: 'Torpedo' })],
      }),
      slots: ['Configuration'],
      xws: 'torpedomount',
    },
  ].map((init) => [init.xws, create(UpgradeSchema, init)])
);

const decode = (param: string) => urlParamToListShips(param, ships, upgradesByXws, points);

const list: ListState = {
  shipOrder: ['a', 'b', 'c', 'd'],
  ships: {
    a: {
      id: 'a',
      pilotXws: 'lukeskywalker',
      platformXws: 't65xwing',
      upgrades: { 'astromech-0': 'r2d2', 'torpedo-0': 'protontorpedoes' },
    },
    b: { id: 'b', platformXws: 't65xwing', upgrades: {} },
    c: {
      id: 'c',
      pilotXws: 'hansolo',
      platformXws: 'modifiedyt1300lightfreighter',
      upgrades: {
        'crew-0': 'jabbathehutt',
        'missile-0': 'concussionmissiles',
        'title-0': 'millenniumfalcon',
      },
    },
    d: {
      id: 'd',
      pilotXws: 'wedgeantilles',
      platformXws: 't65xwing',
      upgrades: { 'configuration-0': 'torpedomount', 'torpedo-0': 'protontorpedoes' },
    },
  },
};

describe('listStateToUrlParam', () => {
  it('writes the version, then each ship with a pilot and its upgrades, in list order', () => {
    expect(listStateToUrlParam(list)).toBe(
      'v1_lukeskywalker.r2d2.protontorpedoes' +
        '_hansolo.jabbathehutt.concussionmissiles.millenniumfalcon' +
        '_wedgeantilles.torpedomount.protontorpedoes'
    );
  });

  it('writes nothing for a list without pilots', () => {
    expect(listStateToUrlParam({ shipOrder: ['b'], ships: { b: { id: 'b', upgrades: {} } } })).toBe(
      ''
    );
  });
});

describe('urlParamToListShips', () => {
  it('round-trips a list with several ships, multi-slot upgrades and granted slots', () => {
    const decoded = decode(listStateToUrlParam(list));

    expect(decoded.droppedXws).toEqual([]);
    expect(decoded.readable).toBe(true);
    expect(decoded.ships).toEqual(
      ['a', 'c', 'd'].map((id) => {
        const { id: _, ...ship } = list.ships[id] ?? { id };
        return ship;
      })
    );
  });

  it('places an upgrade in a slot another upgrade grants, whichever comes first', () => {
    expect(decode('v1_wedgeantilles.protontorpedoes.torpedomount').ships).toEqual([
      {
        pilotXws: 'wedgeantilles',
        platformXws: 't65xwing',
        upgrades: { 'configuration-0': 'torpedomount', 'torpedo-0': 'protontorpedoes' },
      },
    ]);
  });

  it('drops and reports an unknown pilot, an unknown upgrade, and an upgrade with no slot', () => {
    const decoded = decode('v1_darthvader.jabbathehutt_lukeskywalker.r2d2.gone.millenniumfalcon');

    expect(decoded.droppedXws).toEqual(['darthvader', 'gone', 'millenniumfalcon']);
    expect(decoded.ships).toEqual([
      { pilotXws: 'lukeskywalker', platformXws: 't65xwing', upgrades: { 'astromech-0': 'r2d2' } },
    ]);
  });

  it('reads an empty parameter as an empty list', () => {
    expect(decode('')).toEqual({ droppedXws: [], readable: true, ships: [] });
  });

  it('reports a link in another format as unreadable', () => {
    expect(decode('lukeskywalker.astromech-0.r2d2')).toEqual({
      droppedXws: [],
      readable: false,
      ships: [],
    });
  });
});
