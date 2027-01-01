import { SLOT } from '@/constants';
import type { Action, Pilot, RestrictionGroup, Upgrade } from '@/gen/xwa/cards/v1/cards_pb';
import { isSlot } from '@/utils/isSlot';

import {
  getLoadout,
  getLoadoutPoints,
  getUpgradeCost,
  getUpgradeRestrictions,
  isUpgradeLegal,
} from './pointsRules';

import type { Format } from '@/types/format';
import type { PointsIndex } from '@/types/points';
import type { Slot } from '@/types/slot';
import type { EquippedSlot, SlotId, SquadShip } from '@/types/squad';

const SLOT_ID_SEPARATOR = '-';

/** The faction of a restricted list entry that applies to every faction. */
const RESTRICTED_GENERIC = 'Generic';

const SLOT_DISPLAY_ORDER: readonly Slot[] = Object.freeze([
  SLOT.TALENT,
  SLOT.FORCE_POWER,
  SLOT.TACTICAL_RELAY,
  SLOT.TURRET,
  SLOT.TECH,
  SLOT.SENSOR,
  SLOT.CANNON,
  SLOT.TORPEDO,
  SLOT.MISSILE,
  SLOT.WEAPON_HARDPOINT,
  SLOT.VERSATILE_FRAME,
  SLOT.CREW,
  SLOT.GUNNER,
  SLOT.ASTROMECH,
  SLOT.DEVICE,
  SLOT.ILLICIT,
  SLOT.MODIFICATION,
  SLOT.CONFIGURATION,
  SLOT.TITLE,
  SLOT.COMMAND,
  SLOT.HARDPOINT,
  SLOT.CARGO,
  SLOT.TEAM,
  SLOT.HYPERDRIVE,
]);

/**
 * Slots that take more than one upgrade type. A pilot gets one through its ship ability of the same
 * name.
 */
const MULTI_TYPE_SLOTS: Readonly<Partial<Record<Slot, readonly Slot[]>>> = Object.freeze({
  [SLOT.VERSATILE_FRAME]: [SLOT.TORPEDO, SLOT.MISSILE],
  [SLOT.WEAPON_HARDPOINT]: [SLOT.CANNON, SLOT.TORPEDO, SLOT.MISSILE],
});

export interface ShipSlot {
  id: SlotId;
  type: Slot;
}

/** Where an upgrade is being chosen: which faction, format, squad, ship, and slot. */
export interface SlotContext {
  factionXws: string;
  format: Format;
  shipId: string;
  slotId: SlotId;
  squad: SquadShip[];
}

function slotTypeToSlotIdPrefix(slotType: Slot): string {
  return slotType.toLowerCase().replace(/\s+/g, SLOT_ID_SEPARATOR);
}

/**
 * A pilot's upgrade slots: those the points version lists, plus the slot its ship ability grants.
 * Neither points source lists the Weapon Hardpoint or Versatile Frame slot; the card data names it
 * as the pilot's ship ability instead. Standard loadout pilots have no slots. Names that are not
 * slots are left out; the import rejects them, so there are none in practice.
 */
export function getPilotSlots(pilot: Pilot, pointsSlots: string[]): Slot[] {
  if (pilot.standardLoadout.length > 0) {
    return [];
  }
  const slots = pointsSlots.filter(isSlot);
  const { shipAbility } = pilot;
  return isSlot(shipAbility) && shipAbility in MULTI_TYPE_SLOTS ? [...slots, shipAbility] : slots;
}

/** Upgrade slots in display order, each with a stable ID. */
export function getShipSlots(slotTypes: Slot[]): ShipSlot[] {
  const counts: Partial<Record<Slot, number>> = {};
  return [...slotTypes]
    .sort((a, b) => SLOT_DISPLAY_ORDER.indexOf(a) - SLOT_DISPLAY_ORDER.indexOf(b))
    .map((type) => {
      const index = counts[type] ?? 0;
      counts[type] = index + 1;
      return { id: `${slotTypeToSlotIdPrefix(type)}${SLOT_ID_SEPARATOR}${index}`, type };
    });
}

/**
 * Slot types after upgrades add or remove slots, e.g. Havoc's Sensor +1 and Crew -1. A removed slot
 * is the last one of its type; a type cannot go below none.
 */
function getSlotTypesWithGrants(slotTypes: Slot[], upgrades: Upgrade[]): Slot[] {
  const result = [...slotTypes];
  for (const { amount, slot } of upgrades.flatMap((upgrade) => upgrade.grants?.slots ?? [])) {
    if (!isSlot(slot)) {
      continue;
    }
    for (let added = 0; added < amount; added++) {
      result.push(slot);
    }
    for (let removed = 0; removed < -amount; removed++) {
      const last = result.lastIndexOf(slot);
      if (last !== -1) {
        result.splice(last, 1);
      }
    }
  }
  return result;
}

function getUpgradesInSlots(
  slotTypes: Slot[],
  upgrades: Record<SlotId, Upgrade>
): Record<SlotId, Upgrade> {
  const slotIds = new Set(getShipSlots(slotTypes).map((slot) => slot.id));
  return Object.fromEntries(Object.entries(upgrades).filter(([slotId]) => slotIds.has(slotId)));
}

/**
 * Fits a ship's equipped upgrades to the slots they grant: the pilot's slots plus or minus each
 * upgrade's slot grants. An upgrade left without its slot is dropped, e.g. the Crew in the last
 * Crew slot when Havoc removes one, or a Torpedo when the upgrade that granted its slot is removed.
 * Dropping an upgrade can change the slots again, so this repeats until nothing changes.
 */
export function fitUpgradesToGrantedSlots(
  pilotSlots: Slot[],
  upgrades: Record<SlotId, Upgrade>
): { slots: Slot[]; upgrades: Record<SlotId, Upgrade> } {
  const slots = getSlotTypesWithGrants(pilotSlots, Object.values(upgrades));
  const fitted = getUpgradesInSlots(slots, upgrades);
  if (Object.keys(fitted).length === Object.keys(upgrades).length) {
    return { slots, upgrades };
  }
  return fitUpgradesToGrantedSlots(pilotSlots, fitted);
}

/**
 * A ship's upgrade choices (XWS IDs by slot ID) after choosing `upgradeXws` in `slotId`, or clearing
 * it when undefined. Choices left without a slot are removed, so a slot that later returns is empty.
 */
export function chooseFittedUpgrade(
  pilotSlots: Slot[],
  choices: Record<SlotId, string>,
  slotId: SlotId,
  upgradeXws: string | undefined,
  upgradesByXws: Map<string, Upgrade>
): Record<SlotId, string> {
  const { [slotId]: _, ...others } = choices;
  const chosen = upgradeXws ? { ...others, [slotId]: upgradeXws } : others;
  const upgrades: Record<SlotId, Upgrade> = {};
  for (const [id, xws] of Object.entries(chosen)) {
    const upgrade = upgradesByXws.get(xws);
    if (upgrade) {
      upgrades[id] = upgrade;
    }
  }
  const fitted = fitUpgradesToGrantedSlots(pilotSlots, upgrades);
  return Object.fromEntries(
    Object.entries(fitted.upgrades).map(([id, upgrade]) => [id, upgrade.xws])
  );
}

/**
 * Some upgrades occupy more than one slot. The slot an upgrade is chosen in is its primary slot;
 * each extra slot it needs is filled by the first free slot of that type. Returns which primary
 * slot claims each extra slot.
 */
export function getClaimedSlots(
  slots: ShipSlot[],
  upgrades: Record<SlotId, Upgrade>
): Record<SlotId, SlotId> {
  const claimed: Record<SlotId, SlotId> = {};
  const isFree = (slot: ShipSlot) => !upgrades[slot.id] && !claimed[slot.id];

  for (const primary of slots) {
    const upgrade = upgrades[primary.id];
    if (!upgrade) {
      continue;
    }
    for (const extraType of upgrade.slots.slice(1)) {
      const free = slots.find((slot) => slot.type === extraType && isFree(slot));
      if (free) {
        claimed[free.id] = primary.id;
      }
    }
  }
  return claimed;
}

function getPrimarySlotType(upgrade: Upgrade): Slot | undefined {
  const [primary] = upgrade.slots;
  return isSlot(primary) ? primary : undefined;
}

/** Whether an upgrade can be chosen in a slot: its primary type is one the slot takes. */
function fitsSlotType(upgrade: Upgrade, slotType: Slot): boolean {
  const accepted = MULTI_TYPE_SLOTS[slotType] ?? [slotType];
  const primary = getPrimarySlotType(upgrade);
  return primary !== undefined && accepted.includes(primary);
}

function getSquadWithoutSlot(context: SlotContext): SquadShip[] {
  return context.squad.map((squadShip) => {
    if (squadShip.id !== context.shipId) {
      return squadShip;
    }
    const { [context.slotId]: _, ...upgrades } = squadShip.upgrades;
    return { ...squadShip, upgrades };
  });
}

function getCardNames(squad: SquadShip[]): string[] {
  return squad.flatMap((squadShip) => [
    squadShip.pilot.name,
    ...Object.values(squadShip.upgrades).map((upgrade) => upgrade.name),
  ]);
}

/** The names the restricted list counts: a standard loadout pilot also counts by its ship ability. */
function getRestrictedNames(squad: SquadShip[]): string[] {
  const abilityNames = squad.flatMap(({ pilot }) =>
    pilot.standardLoadout.length > 0 && pilot.shipAbility ? [pilot.shipAbility] : []
  );
  return [...getCardNames(squad), ...abilityNames];
}

function hasAction(actions: Action[], required: Action): boolean {
  return actions.some(
    (action) =>
      action.type === required.type &&
      (!required.difficulty || action.difficulty === required.difficulty)
  );
}

function includesAny(values: (string | undefined)[], wanted: string[]): boolean {
  return wanted.some((value) => values.includes(value));
}

interface RestrictionCheckArgs {
  context: SlotContext;
  group: RestrictionGroup;
  squad: SquadShip[];
  thisShip: SquadShip;
  upgrade: Upgrade;
}

interface RestrictionCondition {
  /** Whether the group sets this condition. */
  appliesTo: (group: RestrictionGroup) => boolean;
  isMet: (args: RestrictionCheckArgs) => boolean;
}

function getEquippedUpgrades(squadShip: SquadShip): Upgrade[] {
  return Object.values(squadShip.upgrades);
}

/** The ship's actions: the pilot's or ship's own, plus those its upgrades grant. */
function getShipActions(squadShip: SquadShip): Action[] {
  const { pilot, ship } = squadShip;
  const own = pilot.shipActions.length > 0 ? pilot.shipActions : ship.actions;
  return [...own, ...getEquippedUpgrades(squadShip).flatMap((u) => u.grants?.actions ?? [])];
}

/** The arcs the ship attacks in: its own, plus those its upgrades grant. */
function getShipArcs(squadShip: SquadShip): string[] {
  return [
    ...squadShip.ship.arcs,
    ...getEquippedUpgrades(squadShip).flatMap((u) => u.grants?.arcs ?? []),
  ];
}

/** The ship's Force sides: the pilot's, plus those its upgrades grant. */
function getShipForceSides(squadShip: SquadShip): string[] {
  return [
    ...squadShip.pilot.forceSides,
    ...getEquippedUpgrades(squadShip).flatMap((u) => u.grants?.forceSides ?? []),
  ];
}

/** Solitary: no other ship may have an upgrade of the same type. */
function isOnlyUpgradeOfItsType({ context, squad, upgrade }: RestrictionCheckArgs): boolean {
  const slotType = getPrimarySlotType(upgrade);
  return squad
    .filter((squadShip) => squadShip.id !== context.shipId)
    .every((other) =>
      Object.values(other.upgrades).every((equipped) => getPrimarySlotType(equipped) !== slotType)
    );
}

/**
 * Every condition a restriction group can set. Conditions that are recorded but not enforced yet
 * (standardized, non-limited) are left out, so a group made only of those always passes.
 */
const RESTRICTION_CONDITIONS: RestrictionCondition[] = [
  {
    appliesTo: (group) => group.factions.length > 0,
    isMet: ({ context, group }) => group.factions.includes(context.factionXws),
  },
  {
    appliesTo: (group) => group.ships.length > 0,
    isMet: ({ group, thisShip }) => group.ships.includes(thisShip.ship.xws),
  },
  {
    appliesTo: (group) => group.sizes.length > 0,
    isMet: ({ group, thisShip }) => group.sizes.includes(thisShip.ship.size),
  },
  {
    appliesTo: (group) => group.actions.length > 0,
    isMet: ({ group, thisShip }) =>
      group.actions.some((required) => hasAction(getShipActions(thisShip), required)),
  },
  {
    appliesTo: (group) => group.keywords.length > 0,
    isMet: ({ group, thisShip }) => includesAny(thisShip.pilot.keywords, group.keywords),
  },
  {
    appliesTo: (group) => group.shipAbilities.length > 0,
    isMet: ({ group, thisShip }) => group.shipAbilities.includes(thisShip.pilot.shipAbility),
  },
  {
    appliesTo: (group) => group.names.length > 0,
    isMet: ({ group, squad }) => includesAny(getCardNames(squad), group.names),
  },
  {
    appliesTo: (group) => group.equipped.length > 0,
    isMet: ({ group, thisShip }) =>
      includesAny(Object.values(thisShip.upgrades).map(getPrimarySlotType), group.equipped),
  },
  {
    appliesTo: (group) => group.arcs.length > 0,
    isMet: ({ group, thisShip }) => includesAny(getShipArcs(thisShip), group.arcs),
  },
  {
    appliesTo: (group) => group.forceSides.length > 0,
    isMet: ({ group, thisShip }) => includesAny(getShipForceSides(thisShip), group.forceSides),
  },
  {
    appliesTo: (group) => group.solitary,
    isMet: isOnlyUpgradeOfItsType,
  },
];

/** A group is met when any one of the conditions it sets is met, or when it sets none. */
function meetsRestrictionGroup(
  group: RestrictionGroup,
  thisShip: SquadShip,
  squad: SquadShip[],
  context: SlotContext,
  upgrade: Upgrade
): boolean {
  const args = { context, group, squad, thisShip, upgrade };
  const setConditions = RESTRICTION_CONDITIONS.filter((condition) => condition.appliesTo(group));
  return setConditions.length === 0 || setConditions.some((condition) => condition.isMet(args));
}

function isWithinNameLimit(upgrade: Upgrade, squad: SquadShip[]): boolean {
  if (upgrade.limited === 0) {
    return true;
  }
  const copies = getCardNames(squad).filter((name) => name === upgrade.name).length;
  return copies < upgrade.limited;
}

/**
 * Whether the points version's restricted list lets the squad take these cards' names on top of
 * those it holds. Pilots, upgrades and the ship abilities of standard loadout pilots with a name
 * count together (docs/architecture.md, D8).
 */
export function fitsRestrictedList(
  names: string[],
  squad: SquadShip[],
  points: PointsIndex,
  factionXws: string
): boolean {
  const held = getRestrictedNames(squad);
  return points.restricted.every((entry) => {
    const added = names.filter((name) => name === entry.name).length;
    if (added === 0 || (entry.faction !== factionXws && entry.faction !== RESTRICTED_GENERIC)) {
      return true;
    }
    return held.filter((name) => name === entry.name).length + added <= entry.maxCopies;
  });
}

/** What the restricted list is checked against when a ship is given a pilot. */
export interface PilotChoiceContext {
  factionXws: string;
  points: PointsIndex;
  squad: SquadShip[];
  upgradesByXws: Map<string, Upgrade>;
}

/**
 * Whether the restricted list lets the ship take this pilot, with its standard loadout if it has
 * one. The ship's current pilot and upgrades do not count, since choosing a pilot replaces them.
 * A pilot with a loadout upgrade that is not loaded does not fit: its names cannot be counted.
 */
export function fitsRestrictedListAsPilot(
  pilot: Pilot,
  shipId: string,
  context: PilotChoiceContext
): boolean {
  const loadoutUpgrades = pilot.standardLoadout.map((xws) => context.upgradesByXws.get(xws));
  const loadoutNames = loadoutUpgrades.flatMap((upgrade) => upgrade?.name ?? []);
  if (loadoutNames.length < loadoutUpgrades.length) {
    return false;
  }
  const abilityNames =
    pilot.standardLoadout.length > 0 && pilot.shipAbility ? [pilot.shipAbility] : [];
  const otherShips = context.squad.filter((squadShip) => squadShip.id !== shipId);
  return fitsRestrictedList(
    [pilot.name, ...abilityNames, ...loadoutNames],
    otherShips,
    context.points,
    context.factionXws
  );
}

function hasRoomForExtraSlots(upgrade: Upgrade, thisShip: SquadShip, slotId: SlotId): boolean {
  const extraTypes = upgrade.slots.slice(1);
  if (extraTypes.length === 0) {
    return true;
  }

  const slots = getShipSlots(thisShip.slots);
  const claimed = getClaimedSlots(slots, thisShip.upgrades);
  const freeSlots = slots.filter(
    (slot) => slot.id !== slotId && !thisShip.upgrades[slot.id] && !claimed[slot.id]
  );

  return extraTypes.every((type, index) => {
    const needed = extraTypes.slice(0, index + 1).filter((t) => t === type).length;
    return freeSlots.filter((slot) => slot.type === type).length >= needed;
  });
}

/**
 * Whether the upgrade's restrictions, its `limited` count and its extra slots allow it in the slot.
 * `restrictions` are the points version's, from `getUpgradeRestrictions`, when it has its own.
 */
export function canEquipUpgrade(
  upgrade: Upgrade,
  context: SlotContext,
  restrictions: RestrictionGroup[] = upgrade.restrictions
): boolean {
  const squad = getSquadWithoutSlot(context);
  const thisShip = squad.find((squadShip) => squadShip.id === context.shipId);
  if (!thisShip) {
    return false;
  }

  return (
    restrictions.every((group) =>
      meetsRestrictionGroup(group, thisShip, squad, context, upgrade)
    ) &&
    isWithinNameLimit(upgrade, squad) &&
    hasRoomForExtraSlots(upgrade, thisShip, context.slotId)
  );
}

/** Whether the upgrade's cost fits in what is left of the ship's loadout, ignoring the slot. */
function isWithinLoadout(upgrade: Upgrade, context: SlotContext, points: PointsIndex): boolean {
  const thisShip = getSquadWithoutSlot(context).find(
    (squadShip) => squadShip.id === context.shipId
  );
  if (!thisShip) {
    return false;
  }
  const cost = getUpgradeCost(points, upgrade.xws, context.factionXws) ?? 0;
  const used = getLoadoutPoints(thisShip, points, context.factionXws);
  return used + cost <= getLoadout(points, thisShip.pilot.xws);
}

/**
 * Upgrades a player can choose for a slot, sorted by name: those the points version allows for the
 * faction and format, of a type the slot takes, that fit the ship's loadout, the restricted list,
 * and the rest of the squad.
 */
export function getUpgradeOptions(
  upgrades: Upgrade[],
  slotType: Slot,
  context: SlotContext,
  points: PointsIndex
): Upgrade[] {
  const otherSlots = getSquadWithoutSlot(context);
  return upgrades
    .filter(
      (upgrade) =>
        isUpgradeLegal(points, upgrade.xws, context.factionXws, context.format) &&
        fitsSlotType(upgrade, slotType) &&
        isWithinLoadout(upgrade, context, points) &&
        fitsRestrictedList([upgrade.name], otherSlots, points, context.factionXws) &&
        canEquipUpgrade(upgrade, context, getUpgradeRestrictions(points, upgrade))
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

function findDisallowedUpgrade(
  squad: SquadShip[],
  points: PointsIndex,
  factionXws: string,
  format: Format
): EquippedSlot | undefined {
  for (const squadShip of [...squad].reverse()) {
    if (squadShip.pilot.standardLoadout.length > 0) {
      continue;
    }
    for (const slot of getShipSlots(squadShip.slots).reverse()) {
      const upgrade = squadShip.upgrades[slot.id];
      const context = { factionXws, format, shipId: squadShip.id, slotId: slot.id, squad };
      if (upgrade && !canEquipUpgrade(upgrade, context, getUpgradeRestrictions(points, upgrade))) {
        return { shipId: squadShip.id, slotId: slot.id };
      }
    }
  }
  return undefined;
}

function withoutUpgrade(
  squad: SquadShip[],
  { shipId, slotId }: EquippedSlot,
  points: PointsIndex
): SquadShip[] {
  return squad.map((squadShip) => {
    if (squadShip.id !== shipId) {
      return squadShip;
    }
    const { [slotId]: _, ...rest } = squadShip.upgrades;
    const pilotSlots = getPilotSlots(
      squadShip.pilot,
      points.pilots.get(squadShip.pilot.xws)?.slots ?? []
    );
    const fitted = fitUpgradesToGrantedSlots(pilotSlots, rest);
    return { ...squadShip, slots: fitted.slots, upgrades: fitted.upgrades };
  });
}

/**
 * Equipped upgrades that no longer meet their restrictions, limits, or extra slots, in the order to
 * remove them. Includes upgrades that relied on another removed upgrade's grants, or sat in a slot
 * it granted. Upgrades are checked from the last ship's last slot backwards, so of copies over their
 * limit, the earliest that fit are kept. Never includes standard loadout upgrades or pilots, so a
 * copy that clashes with one of those is removed even when it comes first.
 */
export function getDisallowedUpgrades(
  squad: SquadShip[],
  points: PointsIndex,
  factionXws: string,
  format: Format
): EquippedSlot[] {
  const found = findDisallowedUpgrade(squad, points, factionXws, format);
  if (!found) {
    return [];
  }
  const next = withoutUpgrade(squad, found, points);
  return [
    found,
    ...getDroppedUpgrades(squad, next, found),
    ...getDisallowedUpgrades(next, points, factionXws, format),
  ];
}

function getDroppedUpgrades(
  before: SquadShip[],
  after: SquadShip[],
  removed: EquippedSlot
): EquippedSlot[] {
  const was = before.find((squadShip) => squadShip.id === removed.shipId);
  const now = after.find((squadShip) => squadShip.id === removed.shipId);
  if (!was || !now) {
    return [];
  }
  return Object.keys(was.upgrades)
    .filter((slotId) => slotId !== removed.slotId && !(slotId in now.upgrades))
    .map((slotId) => ({ shipId: removed.shipId, slotId }));
}

function findFreeSlot(
  slots: ShipSlot[],
  placed: Record<SlotId, Upgrade>,
  upgrade: Upgrade
): ShipSlot | undefined {
  const claimed = getClaimedSlots(slots, placed);
  const free = slots.filter((slot) => !placed[slot.id] && !claimed[slot.id]);
  const primary = free.find((slot) => fitsSlotType(upgrade, slot.type));
  if (!primary) {
    return undefined;
  }
  const rest = free.filter((slot) => slot !== primary);
  const extraTypes = upgrade.slots.slice(1);
  const hasRoom = extraTypes.every((type, index) => {
    const needed = extraTypes.slice(0, index + 1).filter((t) => t === type).length;
    return rest.filter((slot) => slot.type === type).length >= needed;
  });
  return hasRoom ? primary : undefined;
}

function placeEach(
  pilotSlots: Slot[],
  placed: Record<SlotId, Upgrade>,
  pending: Upgrade[]
): { placed: Record<SlotId, Upgrade>; unplaced: Upgrade[] } {
  const slots = getShipSlots(getSlotTypesWithGrants(pilotSlots, Object.values(placed)));
  for (const [index, upgrade] of pending.entries()) {
    const slot = findFreeSlot(slots, placed, upgrade);
    if (slot) {
      const others = pending.filter((_, other) => other !== index);
      return placeEach(pilotSlots, { ...placed, [slot.id]: upgrade }, others);
    }
  }
  return { placed, unplaced: pending };
}

/**
 * Places upgrades into a ship's slots when only the upgrades are known, e.g. from a shared link.
 * Each goes in the first free slot that takes its primary type, with room for its extra slots;
 * slots an upgrade grants are available to the others, whatever order they come in. Upgrades that
 * fit nowhere, or lose their slot to another's grant, are returned in `unplaced`.
 */
export function placeUpgrades(
  pilotSlots: Slot[],
  upgrades: Upgrade[]
): { placed: Record<SlotId, Upgrade>; unplaced: Upgrade[] } {
  const { placed, unplaced } = placeEach(pilotSlots, {}, upgrades);
  const fitted = fitUpgradesToGrantedSlots(pilotSlots, placed);
  const lost = Object.entries(placed)
    .filter(([slotId]) => !(slotId in fitted.upgrades))
    .map(([, upgrade]) => upgrade);
  return { placed: fitted.upgrades, unplaced: [...unplaced, ...lost] };
}
