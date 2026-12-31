import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { getUpgradesToRemove } from '@/components/ListForm/getUpgradesToRemove';
import {
  PilotSchema,
  RestrictionGroupSchema,
  ShipSchema,
  UpgradeSchema,
} from '@/gen/xwa/cards/v1/cards_pb';
import { PilotCostSchema, PointsVersionSchema } from '@/gen/xwa/points/v1/points_pb';
import { indexPointsVersion } from '@/rules/pointsRules';
import { isSlot } from '@/utils/isSlot';

const SCUM = 'scumandvillainy';

const ship = create(ShipSchema, { name: 'T-65 X-wing', size: 'Small', xws: 't65xwing' });
const pilot = create(PilotSchema, {
  name: 'Luke Skywalker',
  slots: ['Crew'],
  xws: 'lukeskywalker',
});
const scumCrew = create(UpgradeSchema, {
  name: 'Scum Crew',
  restrictions: [create(RestrictionGroupSchema, { factions: [SCUM] })],
  slots: ['Crew'],
  xws: 'scumcrew',
});
const points = indexPointsVersion(
  create(PointsVersionSchema, {
    pilotCosts: [create(PilotCostSchema, { pilotXws: pilot.xws, slots: pilot.slots })],
  })
);
const squad = [
  { id: 'a', pilot, ship, slots: pilot.slots.filter(isSlot), upgrades: { 'crew-0': scumCrew } },
];
const input = {
  factionXws: 'rebelalliance',
  format: 'standard',
  isFetching: false,
  isLoading: false,
  points,
  squad,
} as const;

describe('getUpgradesToRemove', () => {
  it('finds upgrades the faction cannot use', () => {
    expect(getUpgradesToRemove(input)).toEqual([{ shipId: 'a', slotId: 'crew-0' }]);
  });

  it('removes nothing while the faction ships refetch', () => {
    expect(getUpgradesToRemove({ ...input, isFetching: true })).toEqual([]);
  });

  it('removes nothing while cards load', () => {
    expect(getUpgradesToRemove({ ...input, isLoading: true })).toEqual([]);
  });
});
