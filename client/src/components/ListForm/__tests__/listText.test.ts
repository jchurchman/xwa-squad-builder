import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { listToText } from '@/components/ListForm/listText';
import { FACTION, FORMAT } from '@/constants';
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
      create(PilotCostSchema, { cost: 5, pilotXws: 'hansolo' }),
      create(PilotCostSchema, { cost: 3, pilotXws: 'redsquadronbomber' }),
    ],
    upgradeCosts: [
      create(UpgradeCostSchema, { cost: 3, upgradeXws: 'r2d2' }),
      create(UpgradeCostSchema, { cost: 4, upgradeXws: 'protontorpedoes' }),
      create(UpgradeCostSchema, { cost: 1, upgradeXws: 'outmaneuver' }),
      create(UpgradeCostSchema, { cost: 2, upgradeXws: 'chewbacca' }),
      create(UpgradeCostSchema, { cost: 2, upgradeXws: 'protonbombs' }),
    ],
  })
);

const upgrade = (xws: string, name: string, slots: string[]) =>
  create(UpgradeSchema, { name, slots, xws });
const r2d2 = upgrade('r2d2', 'R2-D2', ['Astromech']);
const torpedoes = upgrade('protontorpedoes', 'Proton Torpedoes', ['Torpedo']);
const outmaneuver = upgrade('outmaneuver', 'Outmaneuver', ['Talent']);
const chewbacca = upgrade('chewbacca', 'Chewbacca', ['Crew']);
const bombs = upgrade('protonbombs', 'Proton Bombs', ['Device']);
const unpriced = upgrade('unpriced', 'Unpriced Mod', ['Modification']);

const ship = (
  id: string,
  pilotXws: string,
  pilotName: string,
  slots: Slot[],
  upgrades: SquadShip['upgrades'],
  standardLoadout: string[] = []
): SquadShip => ({
  id,
  pilot: create(PilotSchema, { name: pilotName, standardLoadout, xws: pilotXws }),
  ship: create(ShipSchema),
  slots,
  upgrades,
});

describe('listToText', () => {
  it('writes the faction and format, a line per ship, and the total', () => {
    const squad = [
      ship('a', 'lukeskywalker', 'Luke Skywalker', ['Torpedo', 'Astromech', 'Talent'], {
        'astromech-0': r2d2,
        'talent-0': outmaneuver,
        'torpedo-0': torpedoes,
      }),
      ship('b', 'wedgeantilles', 'Wedge Antilles', ['Talent', 'Modification'], {
        'modification-0': unpriced,
      }),
      ship('c', 'hansolo', 'Han Solo', ['Crew'], { 'crew-0': chewbacca }),
      ship('d', 'redsquadronbomber', 'Red Squadron Bomber', [], { 'standard-0': bombs }, [
        'protonbombs',
      ]),
    ];

    expect(
      listToText({
        faction: FACTION.REBELS,
        format: FORMAT.STANDARD,
        points,
        squad,
      })
    ).toBe(
      [
        'Rebel Alliance (Standard)',
        '',
        'Luke Skywalker (6) + Outmaneuver (1) + Proton Torpedoes (4) + R2-D2 (3)',
        'Wedge Antilles (4) + Unpriced Mod',
        'Han Solo (5) + Chewbacca (2)',
        'Red Squadron Bomber (3) + Proton Bombs',
        '',
        'Total: 18/50',
      ].join('\n')
    );
  });

  it('writes only the heading and total for an empty list', () => {
    expect(
      listToText({
        faction: FACTION.REBELS,
        format: FORMAT.EPIC,
        points,
        squad: [],
      })
    ).toBe(['Rebel Alliance (Epic)', '', 'Total: 0/50'].join('\n'));
  });
});
