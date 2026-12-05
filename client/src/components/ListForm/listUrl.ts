import type { Pilot, Ship, Upgrade } from '@/gen/xwa/cards/v1/cards_pb';
import { getPilotSlots, placeUpgrades } from '@/rules/upgradeRules';

import type { PointsIndex } from '@/types/points';
import type { ListState, ShipChoices, ShipState } from '@/types/state';

const FORMAT_VERSION = 'v1';
const SHIP_SEPARATOR = '_';
const FIELD_SEPARATOR = '.';

/** The ships a list URL names, and the XWS IDs in it that could not be added. */
export interface DecodedListUrl {
  droppedXws: string[];
  /** False when the link is in a format this client cannot read; `ships` is then empty. */
  readable: boolean;
  ships: ShipChoices[];
}

function shipStateToUrlPart(ship: ShipState): string {
  return [ship.pilotXws, ...Object.values(ship.upgrades)].join(FIELD_SEPARATOR);
}

/**
 * Encodes a list for the URL: the format version, then the ships, separated by "_". Each ship is
 * its pilot's XWS ID followed by its upgrades' XWS IDs, separated by ".", e.g.
 * "v1_lukeskywalker.r2d2.protontorpedoes_wedgeantilles". Slots are not written: decoding places
 * the upgrades. Ships without a pilot are left out; a list with none encodes as "".
 */
export function listStateToUrlParam(list: ListState): string {
  const ships = list.shipOrder.flatMap((shipId) => {
    const ship = list.ships[shipId];
    return ship?.pilotXws ? [shipStateToUrlPart(ship)] : [];
  });
  return ships.length > 0 ? [FORMAT_VERSION, ...ships].join(SHIP_SEPARATOR) : '';
}

function findPilot(ships: Ship[], pilotXws: string): { pilot: Pilot; ship: Ship } | undefined {
  for (const ship of ships) {
    const pilot = ship.pilots.find((candidate) => candidate.xws === pilotXws);
    if (pilot) {
      return { pilot, ship };
    }
  }
  return undefined;
}

/**
 * Decodes a list URL parameter written by listStateToUrlParam. A pilot that is not one of the
 * faction's ships is dropped with its upgrades; an upgrade with no card, or with no slot to go in,
 * is dropped. Both are reported in droppedXws.
 */
export function urlParamToListShips(
  param: string,
  ships: Ship[],
  upgradesByXws: Map<string, Upgrade>,
  points: PointsIndex
): DecodedListUrl {
  const [version, ...parts] = param.split(SHIP_SEPARATOR);
  if (version !== FORMAT_VERSION) {
    return { droppedXws: [], readable: param === '', ships: [] };
  }
  const decoded: DecodedListUrl = { droppedXws: [], readable: true, ships: [] };
  for (const part of parts) {
    const [pilotXws, ...upgradeXws] = part.split(FIELD_SEPARATOR);
    if (!pilotXws) {
      continue;
    }
    const found = findPilot(ships, pilotXws);
    if (!found) {
      decoded.droppedXws.push(pilotXws);
      continue;
    }
    const known: Upgrade[] = [];
    for (const xws of upgradeXws.filter(Boolean)) {
      const upgrade = upgradesByXws.get(xws);
      if (upgrade) {
        known.push(upgrade);
      } else {
        decoded.droppedXws.push(xws);
      }
    }
    const pilotSlots = getPilotSlots(found.pilot, points.pilots.get(pilotXws)?.slots ?? []);
    const { placed, unplaced } = placeUpgrades(pilotSlots, known);
    decoded.droppedXws.push(...unplaced.map((upgrade) => upgrade.xws));
    decoded.ships.push({
      pilotXws,
      platformXws: found.ship.xws,
      upgrades: Object.fromEntries(
        Object.entries(placed).map(([slotId, upgrade]) => [slotId, upgrade.xws])
      ),
    });
  }
  return decoded;
}
