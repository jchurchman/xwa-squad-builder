import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { listToXws } from '@/components/ListForm/listXws';
import { FACTION } from '@/constants';
import { PilotSchema, ShipSchema, UpgradeSchema } from '@/gen/xwa/cards/v1/cards_pb';
import {
  PilotCostSchema,
  PointsVersionSchema,
  UpgradeCostSchema,
} from '@/gen/xwa/points/v1/points_pb';
import { indexPointsVersion } from '@/rules/pointsRules';

import type { Slot } from '@/types/slot';
import type { SquadShip } from '@/types/squad';

const points = indexPointsVersion(
  create(PointsVersionSchema, {
    maxListPoints: 50,
    pilotCosts: [
      create(PilotCostSchema, { cost: 6, pilotXws: 'lukeskywalker' }),
      create(PilotCostSchema, { cost: 4, pilotXws: 'wedgeantilles' }),
      create(PilotCostSchema, { cost: 3, pilotXws: 'redsquadronbomber' }),
    ],
    upgradeCosts: [
      create(UpgradeCostSchema, { cost: 3, upgradeXws: 'r2d2' }),
      create(UpgradeCostSchema, { cost: 4, upgradeXws: 'protontorpedoes' }),
      create(UpgradeCostSchema, { cost: 2, upgradeXws: 'brilliantevasion' }),
      create(UpgradeCostSchema, { cost: 5, upgradeXws: 'cluster' }),
      create(UpgradeCostSchema, { cost: 2, upgradeXws: 'protonbombs' }),
    ],
  })
);

const upgrade = (xws: string, slots: string[]) => create(UpgradeSchema, { name: xws, slots, xws });
const r2d2 = upgrade('r2d2', ['Astromech']);
const torpedoes = upgrade('protontorpedoes', ['Torpedo']);
const brilliantEvasion = upgrade('brilliantevasion', ['Force Power']);
const cluster = upgrade('cluster', ['Torpedo', 'Missile']);
const bombs = upgrade('protonbombs', ['Device']);

const ship = (
  id: string,
  shipXws: string,
  pilotXws: string,
  slots: Slot[],
  upgrades: SquadShip['upgrades'],
  standardLoadout: string[] = []
): SquadShip => ({
  id,
  pilot: create(PilotSchema, { standardLoadout, xws: pilotXws }),
  ship: create(ShipSchema, { xws: shipXws }),
  slots,
  upgrades,
});

describe('listToXws', () => {
  it('keys each upgrade by its own first slot, not the slot it sits in, with points including upgrades', () => {
    const squad = [
      ship('a', 't65xwing', 'lukeskywalker', ['Astromech', 'Torpedo', 'Missile', 'Force Power'], {
        'astromech-0': r2d2,
        'force-power-0': brilliantEvasion,
        'missile-0': cluster,
        'torpedo-1': torpedoes,
      }),
      ship('b', 'rz1awing', 'redsquadronbomber', [], { 'standard-0': bombs }, ['protonbombs']),
      ship('c', 'rz1awing', 'wedgeantilles', ['Talent'], {}),
    ];

    expect(listToXws({ faction: FACTION.REBELS, points, squad })).toEqual({
      faction: 'rebelalliance',
      pilots: [
        {
          id: 'lukeskywalker',
          points: 6 + 3 + 2 + 5 + 4,
          ship: 't65xwing',
          upgrades: {
            astromech: ['r2d2'],
            'force-power': ['brilliantevasion'],
            torpedo: ['cluster', 'protontorpedoes'],
          },
        },
        { id: 'redsquadronbomber', points: 3, ship: 'rz1awing' },
        { id: 'wedgeantilles', points: 4, ship: 'rz1awing' },
      ],
      points: 20 + 3 + 4,
      version: '2.0.0',
    });
  });

  it('exports an empty list', () => {
    expect(listToXws({ faction: FACTION.EMPIRE, points, squad: [] })).toEqual({
      faction: 'galacticempire',
      pilots: [],
      points: 0,
      version: '2.0.0',
    });
  });
});
