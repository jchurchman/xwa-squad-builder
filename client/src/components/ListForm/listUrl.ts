import type { Ship, Upgrade } from '@/gen/xwa/cards/v1/cards_pb';

import type { ListState, ShipChoices, ShipState } from '@/types/state';

const SHIP_SEPARATOR = '_';
const FIELD_SEPARATOR = '.';

/** The ships a list URL names, and the XWS IDs in it that name no card. */
export interface DecodedListUrl {
  droppedXws: string[];
  ships: ShipChoices[];
}

function shipStateToUrlPart(ship: ShipState): string {
  const upgrades = Object.entries(ship.upgrades).flat();
  return [ship.pilotXws, ...upgrades].join(FIELD_SEPARATOR);
}

/**
 * Encodes a list for the URL: ships separated by "_", each as its pilot's XWS ID followed by slot
 * ID and upgrade XWS ID pairs, all separated by ".", e.g.
 * "lukeskywalker.astromech-0.r2d2_wedgeantilles". Ships without a pilot are left out.
 */
export function listStateToUrlParam(list: ListState): string {
  return list.shipOrder
    .flatMap((shipId) => {
      const ship = list.ships[shipId];
      return ship?.pilotXws ? [shipStateToUrlPart(ship)] : [];
    })
    .join(SHIP_SEPARATOR);
}

function findPilotShip(ships: Ship[], pilotXws: string): Ship | undefined {
  return ships.find((ship) => ship.pilots.some((pilot) => pilot.xws === pilotXws));
}

function urlPartToUpgrades(
  fields: string[],
  upgradesByXws: Map<string, Upgrade>
): { droppedXws: string[]; upgrades: Record<string, string> } {
  const upgrades: Record<string, string> = {};
  const droppedXws: string[] = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const slotId = fields[index];
    const upgradeXws = fields[index + 1];
    if (!slotId || !upgradeXws) {
      continue;
    }
    if (upgradesByXws.has(upgradeXws)) {
      upgrades[slotId] = upgradeXws;
    } else {
      droppedXws.push(upgradeXws);
    }
  }
  return { droppedXws, upgrades };
}

/**
 * Decodes a list URL parameter written by listStateToUrlParam. A pilot that is not one of the
 * faction's ships is dropped with its upgrades; an upgrade with no card is dropped. Both are
 * reported in droppedXws.
 */
export function urlParamToListShips(
  param: string,
  ships: Ship[],
  upgradesByXws: Map<string, Upgrade>
): DecodedListUrl {
  const decoded: DecodedListUrl = { droppedXws: [], ships: [] };
  for (const part of param.split(SHIP_SEPARATOR)) {
    const [pilotXws, ...fields] = part.split(FIELD_SEPARATOR);
    if (!pilotXws) {
      continue;
    }
    const ship = findPilotShip(ships, pilotXws);
    if (!ship) {
      decoded.droppedXws.push(pilotXws);
      continue;
    }
    const { droppedXws, upgrades } = urlPartToUpgrades(fields, upgradesByXws);
    decoded.droppedXws.push(...droppedXws);
    decoded.ships.push({ pilotXws, platformXws: ship.xws, upgrades });
  }
  return decoded;
}
