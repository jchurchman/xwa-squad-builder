import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { listStateToUrlParam, urlParamToListShips } from '@/components/ListForm/listUrl';
import { PilotSchema, ShipSchema, UpgradeSchema } from '@/gen/xwa/cards/v1/cards_pb';

import type { ListState } from '@/types/state';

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

const upgradesByXws = new Map(
  [
    { slots: ['Astromech'], xws: 'r2d2' },
    { slots: ['Configuration'], xws: 'servomotorsfoils' },
    { slots: ['Crew', 'Crew'], xws: 'jabbathehutt' },
    { slots: ['Missile'], xws: 'concussionmissiles' },
    { slots: ['Title'], xws: 'millenniumfalcon' },
    { slots: ['Torpedo'], xws: 'protontorpedoes' },
  ].map((init) => [init.xws, create(UpgradeSchema, init)])
);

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
      upgrades: { 'configuration-0': 'servomotorsfoils' },
    },
  },
};

describe('listStateToUrlParam', () => {
  it('writes each ship with a pilot, in list order', () => {
    expect(listStateToUrlParam(list)).toBe(
      'lukeskywalker.astromech-0.r2d2.torpedo-0.protontorpedoes' +
        '_hansolo.crew-0.jabbathehutt.missile-0.concussionmissiles.title-0.millenniumfalcon' +
        '_wedgeantilles.configuration-0.servomotorsfoils'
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
    const param = listStateToUrlParam(list);
    const decoded = urlParamToListShips(param, ships, upgradesByXws);

    expect(decoded.droppedXws).toEqual([]);
    expect(decoded.ships).toEqual(
      ['a', 'c', 'd'].map((id) => {
        const { id: _, ...ship } = list.ships[id] ?? { id };
        return ship;
      })
    );
    const reloaded: ListState = {
      shipOrder: decoded.ships.map((_, index) => String(index)),
      ships: Object.fromEntries(
        decoded.ships.map((ship, index) => [String(index), { ...ship, id: String(index) }])
      ),
    };
    expect(listStateToUrlParam(reloaded)).toBe(param);
  });

  it('drops and reports an unknown pilot with its upgrades, and an unknown upgrade', () => {
    const decoded = urlParamToListShips(
      'darthvader.crew-0.jabbathehutt_lukeskywalker.astromech-0.r2d2.torpedo-0.gone',
      ships,
      upgradesByXws
    );

    expect(decoded.droppedXws).toEqual(['darthvader', 'gone']);
    expect(decoded.ships).toEqual([
      { pilotXws: 'lukeskywalker', platformXws: 't65xwing', upgrades: { 'astromech-0': 'r2d2' } },
    ]);
  });

  it('ignores empty ships and a slot without an upgrade', () => {
    const decoded = urlParamToListShips('__wedgeantilles.astromech-0', ships, upgradesByXws);

    expect(decoded).toEqual({
      droppedXws: [],
      ships: [{ pilotXws: 'wedgeantilles', platformXws: 't65xwing', upgrades: {} }],
    });
  });
});
