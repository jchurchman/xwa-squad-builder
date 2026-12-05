import { FACTION_XWS } from '@/constants';
import { getListPoints, getUpgradeCost } from '@/rules/pointsRules';
import { getShipSlots } from '@/rules/upgradeRules';
import { FACTION_NAMES } from '@/strings/factionNames';
import { FORMAT_NAMES } from '@/strings/formatNames';
import { LIST_TEXT_SEPARATOR, listTextHeading, listTextTotal } from '@/strings/listText';
import { withPoints } from '@/strings/points';

import type { Faction } from '@/types/faction';
import type { Format } from '@/types/format';
import type { PointsIndex } from '@/types/points';
import type { SquadShip } from '@/types/squad';

interface ListTextInput {
  faction: Faction;
  format: Format;
  points: PointsIndex;
  squad: SquadShip[];
}

/**
 * A ship's upgrades with their costs, in slot display order. A standard loadout's upgrades are part
 * of the pilot's cost, so they are written without one.
 */
function upgradeLabels(squadShip: SquadShip, points: PointsIndex, factionXws: string): string[] {
  if (squadShip.pilot.standardLoadout.length > 0) {
    return Object.values(squadShip.upgrades).map((upgrade) => upgrade.name);
  }
  return getShipSlots(squadShip.slots).flatMap((slot) => {
    const upgrade = squadShip.upgrades[slot.id];
    return upgrade
      ? [withPoints(upgrade.name, getUpgradeCost(points, upgrade.xws, factionXws))]
      : [];
  });
}

/**
 * The list as plain text to paste into chat or a forum: the faction and format, one line per ship
 * with its pilot and upgrades, then the list's points against its maximum.
 */
export function listToText({ faction, format, points, squad }: ListTextInput): string {
  const factionXws = FACTION_XWS[faction];
  const shipLines = squad.map((squadShip) =>
    [
      withPoints(squadShip.pilot.name, points.pilots.get(squadShip.pilot.xws)?.cost),
      ...upgradeLabels(squadShip, points, factionXws),
    ].join(LIST_TEXT_SEPARATOR)
  );
  return [
    listTextHeading(FACTION_NAMES[faction], FORMAT_NAMES[format]),
    '',
    ...shipLines,
    ...(shipLines.length > 0 ? [''] : []),
    listTextTotal(getListPoints(squad, points), points.maxListPoints),
  ].join('\n');
}
