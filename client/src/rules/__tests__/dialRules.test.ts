import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import {
  ManeuverGrantSchema,
  PilotSchema,
  ShipSchema,
  UpgradeGrantsSchema,
  UpgradeSchema,
} from '@/gen/xwa/cards/v1/cards_pb';
import {
  applyManeuverGrants,
  BEARING_ICON,
  DIFFICULTY,
  getBaseDial,
  getDialGrid,
  getShipDial,
} from '@/rules/dialRules';

import type { SquadShip } from '@/types/squad';

describe('getDialGrid', () => {
  it('lays out one row per speed, fastest first, and one column per bearing used', () => {
    const grid = getDialGrid(['1TW', '2BB', '2FW', '3FB', '1YR']);

    expect(grid.speeds).toEqual([3, 2, 1]);
    expect(grid.bearings).toEqual(['T', 'B', 'F', 'Y']);
    expect(grid.rows[1]).toEqual([
      null,
      { bearing: 'B', difficulty: DIFFICULTY.B, icon: BEARING_ICON.B, isChanged: false, speed: 2 },
      { bearing: 'F', difficulty: DIFFICULTY.W, icon: BEARING_ICON.F, isChanged: false, speed: 2 },
      null,
    ]);
    expect(grid.rows[2]?.[3]?.difficulty).toBe(DIFFICULTY.R);
  });

  it('keeps speed 0 and puts bearings in dial order, whatever order the data has', () => {
    const grid = getDialGrid(['0OR', '2FW', '2TW']);

    expect(grid.speeds).toEqual([2, 0]);
    expect(grid.bearings).toEqual(['T', 'F', 'O']);
    expect(grid.rows[1]?.[2]?.icon).toBe('stop');
  });

  it('has a glyph and a difficulty for every code in the data', () => {
    const bearings = 'TBFNYKOERLPSAD'.split('');
    const grid = getDialGrid(bearings.map((bearing) => `1${bearing}W`));

    expect(grid.bearings).toHaveLength(14);
    expect(grid.rows[0]?.every((cell) => cell?.icon)).toBe(true);
    for (const difficulty of 'WBRP') {
      expect(getDialGrid([`1F${difficulty}`]).rows[0]?.[0]?.difficulty).toBeDefined();
    }
  });

  it('is empty for a ship with no dial', () => {
    expect(getDialGrid([])).toEqual({ bearings: [], rows: [], speeds: [] });
  });

  it('leaves out a code it does not know', () => {
    const grid = getDialGrid(['1QW', '1FX', 'F', '2FW']);

    expect(grid.speeds).toEqual([2]);
    expect(grid.bearings).toEqual(['F']);
  });
});

describe('getDialGrid changed maneuvers', () => {
  it('marks a maneuver that is not on the printed dial', () => {
    const grid = getDialGrid(['2FW', '2BB'], ['2FR', '2BB']);

    expect(grid.rows[0]?.map((cell) => cell?.isChanged)).toEqual([false, true]);
  });
});

describe('applyManeuverGrants', () => {
  const grant = (amount: number, speeds: number[] = [], bearings: string[] = []) =>
    create(ManeuverGrantSchema, { amount, bearings, speeds });

  it('moves a maneuver one difficulty step', () => {
    expect(applyManeuverGrants(['2FR', '2BW'], [grant(-1)])).toEqual(['2FW', '2BB']);
    expect(applyManeuverGrants(['2FB', '2BW'], [grant(1)])).toEqual(['2FW', '2BR']);
  });

  it('stops at blue and red, and never touches purple', () => {
    expect(applyManeuverGrants(['2FB', '2BR', '2TP'], [grant(-1)])).toEqual(['2FB', '2BW', '2TP']);
    expect(applyManeuverGrants(['2FB', '2BR', '2TP'], [grant(1)])).toEqual(['2FW', '2BR', '2TP']);
  });

  it('only changes the speeds and bearings the grant names; none named means all', () => {
    const dial = ['1FR', '2FR', '2BR'];

    expect(applyManeuverGrants(dial, [grant(-1, [2])])).toEqual(['1FR', '2FW', '2BW']);
    expect(applyManeuverGrants(dial, [grant(-1, [], ['F'])])).toEqual(['1FW', '2FW', '2BR']);
    expect(applyManeuverGrants(dial, [grant(-1, [2], ['B'])])).toEqual(['1FR', '2FR', '2BW']);
  });

  it('adds up the grants to a maneuver before holding it between blue and red', () => {
    expect(applyManeuverGrants(['2FB'], [grant(-1), grant(1)])).toEqual(['2FB']);
    expect(applyManeuverGrants(['2FB'], [grant(1), grant(-1)])).toEqual(['2FB']);
    expect(applyManeuverGrants(['2FB'], [grant(1), grant(1)])).toEqual(['2FR']);
  });

  it('applies every grant, and leaves the dial alone without any', () => {
    expect(applyManeuverGrants(['2FR'], [grant(-1), grant(-1)])).toEqual(['2FB']);
    expect(applyManeuverGrants(['2FR'], [])).toEqual(['2FR']);
  });
});

describe('getBaseDial', () => {
  it("is the pilot's dial if it has one, else the ship's", () => {
    const ship = create(ShipSchema, { dial: ['2FR'] });

    expect(getBaseDial({ pilot: create(PilotSchema), ship })).toEqual(['2FR']);
    expect(getBaseDial({ pilot: create(PilotSchema, { dial: ['1TR'] }), ship })).toEqual(['1TR']);
  });
});

describe('getShipDial', () => {
  const ship = create(ShipSchema, { dial: ['2FR', '3FW'] });
  const granting = create(UpgradeSchema, {
    grants: create(UpgradeGrantsSchema, {
      maneuvers: [create(ManeuverGrantSchema, { amount: -1 })],
    }),
  });
  const makeSquadShip = ({
    dial = [],
    ...overrides
  }: Partial<SquadShip> & { dial?: string[] } = {}): SquadShip => ({
    id: 's1',
    pilot: create(PilotSchema, { dial }),
    ship,
    slots: [],
    upgrades: {},
    ...overrides,
  });

  it('is the ship dial when nothing changes it', () => {
    expect(getShipDial(makeSquadShip())).toEqual(['2FR', '3FW']);
  });

  it('applies the grants of the equipped upgrades, and drops them when removed', () => {
    expect(getShipDial(makeSquadShip({ upgrades: { 'crew-0': granting } }))).toEqual([
      '2FW',
      '3FB',
    ]);
    expect(getShipDial(makeSquadShip({ upgrades: {} }))).toEqual(['2FR', '3FW']);
  });

  it("uses the pilot's own dial in place of the ship's, then applies grants to it", () => {
    const squadShip = makeSquadShip({ dial: ['1TR'], upgrades: { 'crew-0': granting } });

    expect(getShipDial(squadShip)).toEqual(['1TW']);
  });
});
