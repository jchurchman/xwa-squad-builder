import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { SLOT } from '@/constants';
import {
  ActionSchema,
  PilotSchema,
  RestrictionGroupSchema,
  ShipSchema,
  SlotGrantSchema,
  UpgradeGrantsSchema,
  UpgradeSchema,
} from '@/gen/xwa/cards/v1/cards_pb';
import type { RestrictedEntry } from '@/gen/xwa/points/v1/points_pb';
import {
  PilotCostSchema,
  PointsVersionSchema,
  RestrictedEntrySchema,
  UpgradeCostSchema,
  UpgradeRestrictionsSchema,
} from '@/gen/xwa/points/v1/points_pb';
import { indexPointsVersion } from '@/rules/pointsRules';
import {
  canEquipUpgrade,
  chooseFittedUpgrade,
  fitsRestrictedList,
  fitsRestrictedListAsPilot,
  fitUpgradesToGrantedSlots,
  getClaimedSlots,
  getDisallowedUpgrades,
  getPilotSlots,
  getShipSlots,
  getUpgradeOptions,
  placeUpgrades,
  type SlotContext,
} from '@/rules/upgradeRules';
import { isSlot } from '@/utils/isSlot';

import type { MessageInitShape } from '@bufbuild/protobuf';

import type { Slot } from '@/types/slot';
import type { SquadShip } from '@/types/squad';

const REBELS = 'rebelalliance';
const SCUM = 'scumandvillainy';

const xwing = create(ShipSchema, {
  actions: [create(ActionSchema, { difficulty: 'White', type: 'Focus' })],
  arcs: ['Front Arc'],
  name: 'T-65 X-wing',
  size: 'Small',
  xws: 't65xwing',
});

const yt1300 = create(ShipSchema, {
  actions: [create(ActionSchema, { difficulty: 'White', type: 'Rotate Arc' })],
  arcs: ['Double Turret Arc'],
  name: 'Modified YT-1300 Light Freighter',
  size: 'Large',
  xws: 'modifiedyt1300lightfreighter',
});

const luke = create(PilotSchema, {
  forceSides: ['light'],
  keywords: ['X-wing'],
  limited: 1,
  name: 'Luke Skywalker',
  slots: ['Astromech', 'Force Power', 'Talent', 'Torpedo'],
  xws: 'lukeskywalker',
});

const han = create(PilotSchema, {
  limited: 1,
  name: 'Han Solo',
  slots: ['Crew', 'Crew', 'Gunner', 'Cannon', 'Cannon'],
  xws: 'hansolo-modifiedyt1300lightfreighter',
});

function makeUpgrade(
  init: MessageInitShape<typeof UpgradeSchema>,
  restrictions: MessageInitShape<typeof RestrictionGroupSchema>[] = []
) {
  return create(UpgradeSchema, {
    ...init,
    restrictions: restrictions.map((group) => create(RestrictionGroupSchema, group)),
  });
}

const r2d2 = makeUpgrade({ limited: 1, name: 'R2-D2', slots: ['Astromech'], xws: 'r2d2' }, [
  { factions: [REBELS] },
]);
const chewbaccaCrew = makeUpgrade({
  limited: 1,
  name: 'Chewbacca',
  slots: ['Crew'],
  xws: 'chewbacca',
});
const hanCrew = makeUpgrade({ limited: 1, name: 'Han Solo', slots: ['Crew'], xws: 'hansolo' });
const ooo = makeUpgrade({ limited: 1, name: '0-0-0', slots: ['Crew'], xws: '000' }, [
  { factions: [SCUM], names: ['Darth Vader'] },
]);
const protonCannons = makeUpgrade({
  name: 'Proton Cannons',
  slots: ['Cannon', 'Cannon'],
  xws: 'protoncannons',
});
const l4er5 = makeUpgrade({ limited: 1, name: 'L4-ER5', slots: ['Astromech'], xws: 'l4er5' }, [
  { actions: [create(ActionSchema, { type: 'Rotate Arc' })] },
]);
const hate = makeUpgrade({ name: 'Hate', slots: ['Force Power'], xws: 'hate' }, [
  { forceSides: ['dark'] },
]);
const sparePartsCanisters = makeUpgrade(
  { name: 'Spare Parts Canisters', slots: ['Modification'], xws: 'sparepartscanisters' },
  [{ equipped: ['Astromech'] }]
);
const solitaryCrew = makeUpgrade({ name: 'Kraken', slots: ['Crew'], xws: 'kraken' }, [
  { solitary: true },
]);
const standardizedOnly = makeUpgrade({ name: 'Sensitive Controls', slots: ['Crew'], xws: 'sc' }, [
  { standardized: true },
]);

function makeSquadShip(id: string, ship: typeof xwing, pilot: typeof luke, upgrades = {}) {
  return { id, pilot, ship, slots: pilot.slots.filter(isSlot), upgrades } satisfies SquadShip;
}

function makeContext(squad: SquadShip[], overrides: Partial<SlotContext> = {}): SlotContext {
  const [first] = squad;
  if (!first) {
    throw new Error('makeContext needs at least one ship');
  }
  return {
    factionXws: REBELS,
    format: 'standard',
    shipId: first.id,
    slotId: 'crew-0',
    squad,
    ...overrides,
  };
}

describe('getPilotSlots', () => {
  const pointsSlots = ['Talent', 'Modification'];
  const makePilot = (init: MessageInitShape<typeof PilotSchema>) =>
    create(PilotSchema, { name: 'Pilot', xws: 'pilot', ...init });

  it.each(['Weapon Hardpoint', 'Versatile Frame'])(
    'adds a %s slot from the ship ability',
    (ability) => {
      expect(getPilotSlots(makePilot({ shipAbility: ability }), pointsSlots)).toEqual([
        'Talent',
        'Modification',
        ability,
      ]);
    }
  );

  it('adds nothing for other ship abilities', () => {
    expect(getPilotSlots(makePilot({ shipAbility: 'Co-Pilot' }), pointsSlots)).toEqual(pointsSlots);
  });

  it('leaves out slot names that are not known slots', () => {
    expect(getPilotSlots(makePilot({ shipAbility: 'Co-Pilot' }), ['Talent', 'Payload'])).toEqual([
      'Talent',
    ]);
  });

  it('gives standard loadout pilots no slots', () => {
    const pilot = makePilot({ shipAbility: 'Weapon Hardpoint', standardLoadout: ['ioncannon'] });
    expect(getPilotSlots(pilot, [])).toEqual([]);
  });
});

describe('fitUpgradesToGrantedSlots', () => {
  const makeSlotGranting = (xws: string, slot: string, grants: [string, number][]) =>
    makeUpgrade({
      grants: create(UpgradeGrantsSchema, {
        slots: grants.map(([type, amount]) => create(SlotGrantSchema, { amount, slot: type })),
      }),
      name: xws,
      slots: [slot],
      xws,
    });
  const arsenal = makeSlotGranting('arsenal', 'Configuration', [
    ['Torpedo', 1],
    ['Missile', 1],
  ]);
  const havoc = makeSlotGranting('havoc', 'Title', [
    ['Sensor', 1],
    ['Crew', -1],
  ]);
  const torpedo = makeUpgrade({ name: 'Proton Torpedoes', slots: ['Torpedo'], xws: 'pt' });

  it('adds the slots an upgrade grants, keeping what is in them', () => {
    const upgrades = { 'configuration-0': arsenal, 'torpedo-0': torpedo };
    expect(fitUpgradesToGrantedSlots(['Configuration'], upgrades)).toEqual({
      slots: ['Configuration', 'Torpedo', 'Missile'],
      upgrades,
    });
  });

  it('removes the last slot of a type, dropping the upgrade in it', () => {
    const upgrades = { 'crew-0': chewbaccaCrew, 'crew-1': hanCrew, 'title-0': havoc };
    expect(fitUpgradesToGrantedSlots(['Crew', 'Crew', 'Title'], upgrades)).toEqual({
      slots: ['Crew', 'Title', 'Sensor'],
      upgrades: { 'crew-0': chewbaccaCrew, 'title-0': havoc },
    });
  });

  it('drops upgrades whose granted slot is gone', () => {
    expect(fitUpgradesToGrantedSlots(['Configuration'], { 'torpedo-0': torpedo })).toEqual({
      slots: ['Configuration'],
      upgrades: {},
    });
  });

  it('repeats until dropping upgrades changes nothing', () => {
    const crewGrantingTorpedoSlot = makeSlotGranting('torpedocrew', 'Crew', [['Torpedo', 1]]);
    const upgrades = { 'crew-0': crewGrantingTorpedoSlot, 'title-0': havoc, 'torpedo-0': torpedo };
    expect(fitUpgradesToGrantedSlots(['Crew', 'Title'], upgrades)).toEqual({
      slots: ['Title', 'Sensor'],
      upgrades: { 'title-0': havoc },
    });
  });

  it('cannot remove a slot type the ship does not have', () => {
    expect(fitUpgradesToGrantedSlots(['Title'], { 'title-0': havoc })).toEqual({
      slots: ['Title', 'Sensor'],
      upgrades: { 'title-0': havoc },
    });
  });
});

describe('chooseFittedUpgrade', () => {
  const havoc = makeUpgrade({
    grants: create(UpgradeGrantsSchema, {
      slots: [create(SlotGrantSchema, { amount: -1, slot: 'Crew' })],
    }),
    name: 'Havoc',
    slots: ['Title'],
    xws: 'havoc',
  });
  const upgradesByXws = new Map(
    [chewbaccaCrew, hanCrew, havoc].map((upgrade) => [upgrade.xws, upgrade])
  );
  const pilotSlots: Slot[] = ['Crew', 'Crew', 'Title'];
  const crew = { 'crew-0': 'chewbacca', 'crew-1': 'hansolo' };

  it('removes the choice in a slot the new upgrade removes', () => {
    expect(chooseFittedUpgrade(pilotSlots, crew, 'title-0', 'havoc', upgradesByXws)).toEqual({
      'crew-0': 'chewbacca',
      'title-0': 'havoc',
    });
  });

  it('clears a slot', () => {
    expect(chooseFittedUpgrade(pilotSlots, crew, 'crew-1', undefined, upgradesByXws)).toEqual({
      'crew-0': 'chewbacca',
    });
  });
});

describe('placeUpgrades', () => {
  const xwsBySlot = (placed: Record<string, { xws: string }>) =>
    Object.fromEntries(Object.entries(placed).map(([slotId, upgrade]) => [slotId, upgrade.xws]));

  it('puts an upgrade in a slot that takes several types when its own type is full', () => {
    const cannon = makeUpgrade({ name: 'Ion Cannon', slots: ['Cannon'], xws: 'ioncannon' });
    const heavyLaser = makeUpgrade({ name: 'Heavy Laser', slots: ['Cannon'], xws: 'heavylaser' });
    const { placed, unplaced } = placeUpgrades(
      ['Cannon', 'Weapon Hardpoint'],
      [cannon, heavyLaser]
    );

    expect(xwsBySlot(placed)).toEqual({
      'cannon-0': 'ioncannon',
      'weapon-hardpoint-0': 'heavylaser',
    });
    expect(unplaced).toEqual([]);
  });

  it('leaves out an upgrade whose slot another upgrade removes', () => {
    const havoc = makeUpgrade({
      grants: create(UpgradeGrantsSchema, {
        slots: [create(SlotGrantSchema, { amount: -1, slot: 'Crew' })],
      }),
      name: 'Havoc',
      slots: ['Title'],
      xws: 'havoc',
    });
    const { placed, unplaced } = placeUpgrades(
      ['Crew', 'Crew', 'Title'],
      [chewbaccaCrew, hanCrew, havoc]
    );

    expect(xwsBySlot(placed)).toEqual({ 'crew-0': 'chewbacca', 'title-0': 'havoc' });
    expect(unplaced).toEqual([hanCrew]);
  });
});

describe('getShipSlots', () => {
  it('orders slots by type and numbers repeats', () => {
    expect(getShipSlots(han.slots.filter(isSlot))).toEqual([
      { id: 'cannon-0', type: 'Cannon' },
      { id: 'cannon-1', type: 'Cannon' },
      { id: 'crew-0', type: 'Crew' },
      { id: 'crew-1', type: 'Crew' },
      { id: 'gunner-0', type: 'Gunner' },
    ]);
  });

  it("puts every slot type in YASB's order", () => {
    const reversed = Object.values(SLOT).sort().reverse();
    expect(getShipSlots(reversed).map((slot) => slot.type)).toEqual([
      'Talent',
      'Force Power',
      'Tactical Relay',
      'Turret',
      'Tech',
      'Sensor',
      'Cannon',
      'Torpedo',
      'Missile',
      'Weapon Hardpoint',
      'Versatile Frame',
      'Crew',
      'Gunner',
      'Astromech',
      'Device',
      'Illicit',
      'Modification',
      'Configuration',
      'Title',
      'Command',
      'Hardpoint',
      'Cargo',
      'Team',
      'Hyperdrive',
    ]);
  });

  it('uses dashes for multi-word slot types', () => {
    expect(getShipSlots(luke.slots.filter(isSlot)).map((slot) => slot.id)).toEqual([
      'talent-0',
      'force-power-0',
      'torpedo-0',
      'astromech-0',
    ]);
  });
});

describe('getClaimedSlots', () => {
  it('gives an upgrade its extra slots from the first free slot of each type', () => {
    const slots = getShipSlots(han.slots.filter(isSlot));
    expect(getClaimedSlots(slots, { 'cannon-0': protonCannons })).toEqual({
      'cannon-1': 'cannon-0',
    });
  });
});

describe('canEquipUpgrade', () => {
  it('checks faction restrictions', () => {
    const squad = [makeSquadShip('a', xwing, luke)];
    const context = makeContext(squad, { slotId: 'astromech-0' });
    expect(canEquipUpgrade(r2d2, context)).toBe(true);
    expect(canEquipUpgrade(r2d2, { ...context, factionXws: SCUM })).toBe(false);
  });

  it('passes a group when any one of its conditions is met', () => {
    const squad = [makeSquadShip('a', yt1300, han)];
    expect(canEquipUpgrade(ooo, makeContext(squad))).toBe(false);
    expect(canEquipUpgrade(ooo, makeContext(squad, { factionXws: SCUM }))).toBe(true);

    const withVader = [
      ...squad,
      makeSquadShip('b', xwing, create(PilotSchema, { name: 'Darth Vader', xws: 'darthvader' })),
    ];
    expect(canEquipUpgrade(ooo, makeContext(withVader))).toBe(true);
  });

  it('does not count a ship ability toward the limited count', () => {
    const loadoutPilot = create(PilotSchema, {
      name: 'Ace',
      shipAbility: 'R2-D2',
      standardLoadout: [r2d2.xws],
      xws: 'ace',
    });
    const squad = [makeSquadShip('a', xwing, luke), makeSquadShip('b', xwing, loadoutPilot)];
    expect(canEquipUpgrade(r2d2, makeContext(squad, { slotId: 'astromech-0' }))).toBe(true);
  });

  it('checks the ship has a required action', () => {
    expect(
      canEquipUpgrade(l4er5, makeContext([makeSquadShip('a', yt1300, han)], { slotId: 'x' }))
    ).toBe(true);
    expect(
      canEquipUpgrade(l4er5, makeContext([makeSquadShip('a', xwing, luke)], { slotId: 'x' }))
    ).toBe(false);
  });

  it('checks Force side', () => {
    const context = makeContext([makeSquadShip('a', xwing, luke)], { slotId: 'force-power-0' });
    expect(canEquipUpgrade(hate, context)).toBe(false);
  });

  describe("counts what the ship's other upgrades grant", () => {
    const makeGranting = (grants: MessageInitShape<typeof UpgradeGrantsSchema>) =>
      makeUpgrade({
        grants: create(UpgradeGrantsSchema, grants),
        name: 'Granting Mod',
        slots: ['Modification'],
        xws: 'grantingmod',
      });
    const rotateArc = create(ActionSchema, { difficulty: 'White', type: 'Rotate Arc' });
    const withGrant = (grants: MessageInitShape<typeof UpgradeGrantsSchema>) =>
      makeContext([makeSquadShip('a', xwing, luke, { 'modification-0': makeGranting(grants) })], {
        slotId: 'x',
      });

    it('actions', () => {
      expect(canEquipUpgrade(l4er5, withGrant({ actions: [rotateArc] }))).toBe(true);
    });

    it('Force sides', () => {
      expect(canEquipUpgrade(hate, withGrant({ forceSides: ['dark'] }))).toBe(true);
    });

    it('arcs', () => {
      const turretCrew = makeUpgrade({ name: 'Gunner', slots: ['Crew'], xws: 'gunner' }, [
        { arcs: ['Single Turret Arc'] },
      ]);
      expect(canEquipUpgrade(turretCrew, withGrant({}))).toBe(false);
      expect(canEquipUpgrade(turretCrew, withGrant({ arcs: ['Single Turret Arc'] }))).toBe(true);
    });

    it("but not the upgrade's own grants", () => {
      const selfGranting = makeUpgrade(
        {
          grants: create(UpgradeGrantsSchema, { actions: [rotateArc] }),
          name: 'Self Granting',
          slots: ['Astromech'],
          xws: 'selfgranting',
        },
        [{ actions: [create(ActionSchema, { type: 'Rotate Arc' })] }]
      );
      const context = makeContext([makeSquadShip('a', xwing, luke)], { slotId: 'astromech-0' });
      expect(canEquipUpgrade(selfGranting, context)).toBe(false);
    });
  });

  it('requires another slot type to be filled for "equipped" restrictions', () => {
    const bare = makeContext([makeSquadShip('a', xwing, luke)], { slotId: 'modification-0' });
    expect(canEquipUpgrade(sparePartsCanisters, bare)).toBe(false);

    const withAstromech = makeContext([makeSquadShip('a', xwing, luke, { 'astromech-0': r2d2 })], {
      slotId: 'modification-0',
    });
    expect(canEquipUpgrade(sparePartsCanisters, withAstromech)).toBe(true);
  });

  it('enforces name limits across pilots and upgrades', () => {
    const squad = [makeSquadShip('a', yt1300, han)];
    expect(canEquipUpgrade(hanCrew, makeContext(squad))).toBe(false);
    expect(canEquipUpgrade(chewbaccaCrew, makeContext(squad))).toBe(true);
  });

  it('ignores the upgrade being replaced when counting copies', () => {
    const squad = [makeSquadShip('a', yt1300, han, { 'crew-0': chewbaccaCrew })];
    expect(canEquipUpgrade(chewbaccaCrew, makeContext(squad, { slotId: 'crew-0' }))).toBe(true);
    expect(canEquipUpgrade(chewbaccaCrew, makeContext(squad, { slotId: 'crew-1' }))).toBe(false);
  });

  it('needs free slots for every slot an upgrade occupies', () => {
    const empty = makeContext([makeSquadShip('a', yt1300, han)], { slotId: 'cannon-0' });
    expect(canEquipUpgrade(protonCannons, empty)).toBe(true);

    const otherCannonUsed = makeContext(
      [makeSquadShip('a', yt1300, han, { 'cannon-1': protonCannons })],
      { slotId: 'cannon-0' }
    );
    expect(canEquipUpgrade(protonCannons, otherCannonUsed)).toBe(false);
  });

  it('allows only one ship to use an upgrade type when the upgrade is solitary', () => {
    const withoutCrew = makeSquadShip('a', yt1300, han);
    const squad = [withoutCrew, makeSquadShip('b', yt1300, han, { 'crew-0': chewbaccaCrew })];
    expect(canEquipUpgrade(solitaryCrew, makeContext(squad))).toBe(false);
    expect(canEquipUpgrade(solitaryCrew, makeContext([withoutCrew]))).toBe(true);
  });

  it('does not block on restrictions that are not enforced yet', () => {
    expect(canEquipUpgrade(standardizedOnly, makeContext([makeSquadShip('a', yt1300, han)]))).toBe(
      true
    );
  });

  describe('checks ship and pilot conditions', () => {
    type GroupInit = MessageInitShape<typeof RestrictionGroupSchema>;

    const pilot = create(PilotSchema, {
      keywords: ['Freighter'],
      name: 'Test Pilot',
      shipAbility: 'Co-Pilot',
      slots: ['Crew'],
      xws: 'testpilot',
    });
    const context = makeContext([makeSquadShip('a', yt1300, pilot)]);
    const makeRestrictedCrew = (group: GroupInit) =>
      makeUpgrade({ name: 'Test Crew', slots: ['Crew'], xws: 'testcrew' }, [group]);

    it.each<[string, GroupInit, GroupInit]>([
      ['ships', { ships: [yt1300.xws] }, { ships: [xwing.xws] }],
      ['sizes', { sizes: ['Large'] }, { sizes: ['Small'] }],
      ['keywords', { keywords: ['Freighter'] }, { keywords: ['X-wing'] }],
      ['ship abilities', { shipAbilities: ['Co-Pilot'] }, { shipAbilities: ['Autothrusters'] }],
      ['arcs', { arcs: ['Double Turret Arc'] }, { arcs: ['Front Arc'] }],
    ])('%s', (_, met, unmet) => {
      expect(canEquipUpgrade(makeRestrictedCrew(met), context)).toBe(true);
      expect(canEquipUpgrade(makeRestrictedCrew(unmet), context)).toBe(false);
    });
  });
});

describe('getDisallowedUpgrades', () => {
  const pointsFor = (...pilots: (typeof luke)[]) =>
    indexPointsVersion(
      create(PointsVersionSchema, {
        pilotCosts: pilots.map((pilot) =>
          create(PilotCostSchema, { pilotXws: pilot.xws, slots: pilot.slots })
        ),
      })
    );
  const vader = create(PilotSchema, { limited: 1, name: 'Darth Vader', xws: 'darthvader' });
  const getDisallowed = (squad: SquadShip[], points = pointsFor(luke, han, vader)) =>
    getDisallowedUpgrades(squad, points, REBELS, 'standard');

  it('finds an upgrade whose restriction is no longer met', () => {
    const hanWith000 = makeSquadShip('a', yt1300, han, { 'crew-0': ooo });
    expect(getDisallowed([hanWith000, makeSquadShip('b', xwing, vader)])).toEqual([]);
    expect(getDisallowed([hanWith000])).toEqual([{ shipId: 'a', slotId: 'crew-0' }]);
  });

  it("checks an upgrade against the points version's restrictions, not the card's", () => {
    const hanWith000 = makeSquadShip('a', yt1300, han, { 'crew-0': ooo });
    const points = indexPointsVersion(
      create(PointsVersionSchema, {
        pilotCosts: [create(PilotCostSchema, { pilotXws: han.xws, slots: han.slots })],
        upgradeRestrictions: [{ groups: [], upgradeXws: ooo.xws }],
      })
    );
    expect(getDisallowed([hanWith000], points)).toEqual([]);
  });

  it('also finds upgrades that relied on what a disallowed upgrade granted', () => {
    const scumRotateArc = makeUpgrade(
      {
        grants: create(UpgradeGrantsSchema, {
          actions: [create(ActionSchema, { difficulty: 'White', type: 'Rotate Arc' })],
        }),
        name: 'Scum Turret Mod',
        slots: ['Modification'],
        xws: 'scumturretmod',
      },
      [{ factions: [SCUM] }]
    );
    const lukeWithMods = create(PilotSchema, { ...luke, slots: [...luke.slots, 'Modification'] });
    const squad = [
      makeSquadShip('a', xwing, lukeWithMods, {
        'astromech-0': l4er5,
        'modification-0': scumRotateArc,
      }),
    ];
    expect(getDisallowed(squad, pointsFor(lukeWithMods))).toEqual([
      { shipId: 'a', slotId: 'modification-0' },
      { shipId: 'a', slotId: 'astromech-0' },
    ]);
  });

  it('also finds upgrades left without the slot a disallowed upgrade granted', () => {
    const scumTorpedoMount = makeUpgrade(
      {
        grants: create(UpgradeGrantsSchema, {
          slots: [create(SlotGrantSchema, { amount: 1, slot: 'Torpedo' })],
        }),
        name: 'Scum Torpedo Mount',
        slots: ['Modification'],
        xws: 'scumtorpedomount',
      },
      [{ factions: [SCUM] }]
    );
    const protonTorpedoes = makeUpgrade({
      name: 'Proton Torpedoes',
      slots: ['Torpedo'],
      xws: 'protontorpedoes',
    });
    const lukeWithMods = create(PilotSchema, { ...luke, slots: [...luke.slots, 'Modification'] });
    const fitted = fitUpgradesToGrantedSlots(lukeWithMods.slots.filter(isSlot), {
      'modification-0': scumTorpedoMount,
      'torpedo-1': protonTorpedoes,
    });
    expect(fitted.upgrades).toHaveProperty('torpedo-1');
    const squad = [
      { ...makeSquadShip('a', xwing, lukeWithMods, fitted.upgrades), slots: fitted.slots },
    ];

    expect(getDisallowed(squad, pointsFor(lukeWithMods))).toEqual([
      { shipId: 'a', slotId: 'modification-0' },
      { shipId: 'a', slotId: 'torpedo-1' },
    ]);
  });

  it('keeps the first copy when copies are over their limit', () => {
    const squad = [
      makeSquadShip('a', yt1300, han, { 'crew-0': chewbaccaCrew }),
      makeSquadShip('b', yt1300, han, { 'crew-0': chewbaccaCrew }),
    ];
    expect(getDisallowed(squad)).toEqual([{ shipId: 'b', slotId: 'crew-0' }]);
  });

  it('leaves standard loadout upgrades alone', () => {
    const standard = create(PilotSchema, { name: 'Standard', standardLoadout: ['000'], xws: 's' });
    const squad = [{ ...makeSquadShip('a', yt1300, standard), upgrades: { 'standard-0': ooo } }];
    expect(getDisallowed(squad)).toEqual([]);
  });
});

describe('getUpgradeOptions', () => {
  const STANDARD_AND_EPIC = ['standard', 'epic'];
  const unpriced = makeUpgrade({ name: 'Admiral Ozzel', slots: ['Crew'], xws: 'admiralozzel' });
  const neverPriced = makeUpgrade({ name: 'Boarding Tube', slots: ['Crew'], xws: 'tube' });
  const epicOnly = makeUpgrade({ name: 'Epic Crew', slots: ['Crew'], xws: 'epiccrew' });
  const upgrades = [hanCrew, chewbaccaCrew, r2d2, unpriced, neverPriced, epicOnly, ooo];

  const makePoints = (
    loadout: number,
    restrictedEntries: RestrictedEntry[] = [],
    upgradeRestrictions: MessageInitShape<typeof UpgradeRestrictionsSchema>[] = []
  ) =>
    indexPointsVersion(
      create(PointsVersionSchema, {
        pilotCosts: [
          create(PilotCostSchema, { formats: STANDARD_AND_EPIC, loadout, pilotXws: han.xws }),
        ],
        restrictedEntries,
        upgradeCosts: [
          ...[hanCrew, r2d2, ooo].map((upgrade) =>
            create(UpgradeCostSchema, {
              cost: 4,
              formats: STANDARD_AND_EPIC,
              upgradeXws: upgrade.xws,
            })
          ),
          create(UpgradeCostSchema, {
            cost: 6,
            formats: STANDARD_AND_EPIC,
            upgradeXws: chewbaccaCrew.xws,
          }),
          create(UpgradeCostSchema, { cost: 1, formats: ['epic'], upgradeXws: epicOnly.xws }),
          create(UpgradeCostSchema, { upgradeXws: neverPriced.xws }),
        ],
        upgradeRestrictions,
      })
    );
  const getOptionNames = (points: ReturnType<typeof makePoints>, context: SlotContext) =>
    getUpgradeOptions(upgrades, 'Crew', context, points).map((upgrade) => upgrade.name);

  it('lists legal upgrades for the slot type that the points version prices, sorted by name', () => {
    const context = makeContext([makeSquadShip('a', yt1300, han)]);
    expect(getOptionNames(makePoints(10), context)).toEqual(['Chewbacca']);
  });

  it("uses the points version's restrictions in place of the card's", () => {
    const context = makeContext([makeSquadShip('a', yt1300, han)]);
    const scumOnly = [
      { groups: [{ factions: [SCUM] }], upgradeXws: chewbaccaCrew.xws },
      { groups: [], upgradeXws: r2d2.xws },
    ];
    expect(getOptionNames(makePoints(10, [], scumOnly), context)).toEqual([]);
    expect(getOptionNames(makePoints(10, [], scumOnly), { ...context, factionXws: SCUM })).toEqual([
      '0-0-0',
      'Chewbacca',
    ]);
    const scumContext = { ...context, factionXws: SCUM };
    const getAstromechNames = (points: ReturnType<typeof makePoints>) =>
      getUpgradeOptions([r2d2], 'Astromech', scumContext, points).map((upgrade) => upgrade.name);
    expect(getAstromechNames(makePoints(10, [], scumOnly))).toEqual(['R2-D2']);
    expect(getAstromechNames(makePoints(10))).toEqual([]);
  });

  it('lists only upgrades allowed in the format', () => {
    const context = makeContext([makeSquadShip('a', yt1300, han)], { format: 'epic' });
    expect(getOptionNames(makePoints(10), context)).toEqual(['Chewbacca', 'Epic Crew']);
  });

  it('leaves out upgrades the restricted list allows no more of, ignoring the slot being chosen', () => {
    const points = makePoints(10, [
      create(RestrictedEntrySchema, { faction: 'Generic', maxCopies: 1, name: 'Chewbacca' }),
    ]);
    const elsewhere = [
      makeSquadShip('a', yt1300, han),
      makeSquadShip('b', yt1300, han, { 'crew-0': chewbaccaCrew }),
    ];
    expect(getOptionNames(points, makeContext(elsewhere))).toEqual([]);
    const inThisSlot = [makeSquadShip('a', yt1300, han, { 'crew-0': chewbaccaCrew })];
    expect(getOptionNames(points, makeContext(inThisSlot))).toEqual(['Chewbacca']);
  });

  it('lists only upgrades that fit what is left of the loadout, ignoring the slot being chosen', () => {
    const squad = [makeSquadShip('a', yt1300, han, { 'crew-0': hanCrew, 'gunner-0': r2d2 })];
    expect(getOptionNames(makePoints(10), makeContext(squad))).toEqual(['Chewbacca']);
    expect(getOptionNames(makePoints(9), makeContext(squad))).toEqual([]);
  });

  describe('slots that take more than one upgrade type', () => {
    const ionCannon = makeUpgrade({ name: 'Ion Cannon', slots: ['Cannon'], xws: 'ioncannon' });
    const protonTorpedoes = makeUpgrade({
      name: 'Proton Torpedoes',
      slots: ['Torpedo'],
      xws: 'protontorpedoes',
    });
    const homingMissiles = makeUpgrade({
      name: 'Homing Missiles',
      slots: ['Missile'],
      xws: 'homingmissiles',
    });
    const weapons = [ionCannon, protonTorpedoes, homingMissiles, chewbaccaCrew];
    const weaponPoints = indexPointsVersion(
      create(PointsVersionSchema, {
        pilotCosts: [
          create(PilotCostSchema, { formats: STANDARD_AND_EPIC, loadout: 20, pilotXws: han.xws }),
        ],
        upgradeCosts: weapons.map((upgrade) =>
          create(UpgradeCostSchema, {
            cost: 2,
            formats: STANDARD_AND_EPIC,
            upgradeXws: upgrade.xws,
          })
        ),
      })
    );
    const getWeaponNames = (slotType: Slot, slotId: string) =>
      getUpgradeOptions(
        weapons,
        slotType,
        makeContext([makeSquadShip('a', yt1300, han)], { slotId }),
        weaponPoints
      ).map((upgrade) => upgrade.name);

    it('lists cannons, torpedoes, and missiles for a Weapon Hardpoint', () => {
      expect(getWeaponNames('Weapon Hardpoint', 'weapon-hardpoint-0')).toEqual([
        'Homing Missiles',
        'Ion Cannon',
        'Proton Torpedoes',
      ]);
    });

    it('lists torpedoes and missiles for a Versatile Frame', () => {
      expect(getWeaponNames('Versatile Frame', 'versatile-frame-0')).toEqual([
        'Homing Missiles',
        'Proton Torpedoes',
      ]);
    });

    it('still lists only one type for other slots', () => {
      expect(getWeaponNames('Torpedo', 'torpedo-0')).toEqual(['Proton Torpedoes']);
    });
  });
});

describe('fitsRestrictedList', () => {
  const restrict = (faction: string, name: string, maxCopies: number) =>
    create(RestrictedEntrySchema, { faction, maxCopies, name });
  const pointsWith = (...restrictedEntries: ReturnType<typeof restrict>[]) =>
    indexPointsVersion(create(PointsVersionSchema, { restrictedEntries }));
  const hanTwice = [
    makeSquadShip('a', yt1300, han),
    makeSquadShip('b', yt1300, luke, { 'crew-0': hanCrew }),
  ];

  it.each([
    [
      'under the limit',
      [makeSquadShip('a', yt1300, han)],
      pointsWith(restrict(REBELS, 'Han Solo', 2)),
      true,
    ],
    ['at the limit', hanTwice, pointsWith(restrict(REBELS, 'Han Solo', 2)), false],
    ['over the limit', hanTwice, pointsWith(restrict(REBELS, 'Han Solo', 1)), false],
    ['another faction', hanTwice, pointsWith(restrict(SCUM, 'Han Solo', 1)), true],
    ['a Generic entry', hanTwice, pointsWith(restrict('Generic', 'Han Solo', 2)), false],
    ['another name', hanTwice, pointsWith(restrict(REBELS, 'Chewbacca', 1)), true],
    ['a version with no restricted list', hanTwice, pointsWith(), true],
  ])('%s', (_, squad, points, expected) => {
    expect(fitsRestrictedList(['Han Solo'], squad, points, REBELS)).toBe(expected);
  });
});

describe('fitsRestrictedListAsPilot', () => {
  const points = indexPointsVersion(
    create(PointsVersionSchema, {
      restrictedEntries: [
        create(RestrictedEntrySchema, { faction: REBELS, maxCopies: 1, name: 'Han Solo' }),
        create(RestrictedEntrySchema, { faction: 'Generic', maxCopies: 1, name: 'R2-D2' }),
      ],
    })
  );
  const upgradesByXws = new Map([[r2d2.xws, r2d2]]);
  const fits = (pilot: typeof luke, squad: SquadShip[]) =>
    fitsRestrictedListAsPilot(pilot, 'a', { factionXws: REBELS, points, squad, upgradesByXws });

  it('does not count the ship the pilot replaces', () => {
    expect(fits(han, [makeSquadShip('a', yt1300, han, { 'crew-0': hanCrew })])).toBe(true);
  });

  it('counts the other ships', () => {
    const squad = [
      makeSquadShip('a', xwing, luke),
      makeSquadShip('b', xwing, luke, { 'crew-0': hanCrew }),
    ];
    expect(fits(han, squad)).toBe(false);
  });

  it("counts a standard loadout pilot's upgrades", () => {
    const loadoutPilot = create(PilotSchema, {
      name: 'Blue Leader',
      standardLoadout: [r2d2.xws],
      xws: 'blue',
    });
    const squad = [
      makeSquadShip('a', xwing, luke),
      makeSquadShip('b', xwing, luke, { 'astromech-0': r2d2 }),
    ];
    expect(fits(loadoutPilot, squad)).toBe(false);
    expect(fits(loadoutPilot, [makeSquadShip('a', xwing, luke)])).toBe(true);
  });

  describe('ship abilities', () => {
    const abilityPoints = indexPointsVersion(
      create(PointsVersionSchema, {
        restrictedEntries: [
          create(RestrictedEntrySchema, { faction: REBELS, maxCopies: 1, name: 'Merciless' }),
        ],
      })
    );
    const withAbility = (standardLoadout: string[]) =>
      create(PilotSchema, { name: 'Ace', shipAbility: 'Merciless', standardLoadout, xws: 'ace' });
    const fitsAbility = (pilot: typeof luke, squad: SquadShip[]) =>
      fitsRestrictedListAsPilot(pilot, 'a', {
        factionXws: REBELS,
        points: abilityPoints,
        squad,
        upgradesByXws,
      });
    const heldByLoadoutPilot = [makeSquadShip('b', xwing, withAbility([r2d2.xws]))];

    it('counts a standard loadout pilot by its ship ability', () => {
      expect(fitsAbility(withAbility([r2d2.xws]), heldByLoadoutPilot)).toBe(false);
      expect(fitsAbility(withAbility([r2d2.xws]), [])).toBe(true);
    });

    it('does not count a pilot with no standard loadout by its ship ability', () => {
      expect(fitsAbility(withAbility([]), heldByLoadoutPilot)).toBe(true);
      expect(
        fitsAbility(withAbility([r2d2.xws]), [makeSquadShip('b', xwing, withAbility([]))])
      ).toBe(true);
    });
  });

  it('does not skip a loadout upgrade that is not loaded', () => {
    const loadoutPilot = create(PilotSchema, { standardLoadout: ['nosuchupgrade'], xws: 'blue' });
    expect(() => fits(loadoutPilot, [])).toThrow('nosuchupgrade');
  });
});
