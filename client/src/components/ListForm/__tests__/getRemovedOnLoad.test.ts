import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { getRemovedOnLoad } from '@/components/ListForm/getRemovedOnLoad';
import {
  PilotSchema,
  RestrictionGroupSchema,
  ShipSchema,
  UpgradeSchema,
} from '@/gen/xwa/cards/v1/cards_pb';
import { PilotCostSchema, PointsVersionSchema } from '@/gen/xwa/points/v1/points_pb';
import { indexPointsVersion } from '@/rules/pointsRules';

const pilot = create(PilotSchema, { name: 'Luke Skywalker', xws: 'lukeskywalker' });
const ship = create(ShipSchema, { pilots: [pilot], xws: 't65xwing' });
const scumCrew = create(UpgradeSchema, {
  name: 'Scum Crew',
  restrictions: [create(RestrictionGroupSchema, { factions: ['scumandvillainy'] })],
  slots: ['Crew'],
  xws: 'scumcrew',
});
const points = indexPointsVersion(
  create(PointsVersionSchema, {
    pilotCosts: [create(PilotCostSchema, { pilotXws: pilot.xws, slots: ['Crew'] })],
  })
);
const upgradesByXws = new Map([[scumCrew.xws, scumCrew]]);
const choices = [
  { pilotXws: pilot.xws, platformXws: ship.xws, upgrades: { 'crew-0': scumCrew.xws } },
];

function removed(factionXws: string) {
  return getRemovedOnLoad(choices, [ship], upgradesByXws, points, factionXws, 'standard');
}

describe('getRemovedOnLoad', () => {
  it('names loaded upgrades that fail their restrictions', () => {
    expect(removed('rebelalliance')).toEqual(['Scum Crew']);
  });

  it('names nothing when every upgrade is allowed', () => {
    expect(removed('scumandvillainy')).toEqual([]);
  });

  it('names an upgrade once when several ships lose it', () => {
    const twoShips = [choices[0]!, choices[0]!];
    expect(
      getRemovedOnLoad(twoShips, [ship], upgradesByXws, points, 'rebelalliance', 'standard')
    ).toEqual(['Scum Crew']);
  });
});
