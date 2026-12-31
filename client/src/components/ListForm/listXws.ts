import { FACTION_XWS } from '@/constants';
import { getLoadoutPoints } from '@/rules/pointsRules';

import type { Faction } from '@/types/faction';
import type { PointsIndex } from '@/types/points';
import type { SquadShip } from '@/types/squad';

const XWS_VERSION = '2.0.0';

/** One pilot in an XWS list. */
export interface XwsPilot {
  id: string;
  points: number;
  ship: string;
  /** Upgrade XWS IDs by slot key. Left out when the pilot has none. */
  upgrades?: Record<string, string[]>;
}

/** A list in the XWS format (https://github.com/elistevens/xws-spec). */
export interface XwsList {
  faction: string;
  pilots: XwsPilot[];
  points: number;
  version: string;
}

interface ListXwsInput {
  faction: Faction;
  points: PointsIndex;
  squad: SquadShip[];
}

/** A slot's XWS key, spelled as the XWS README and YASB do: "Force Power" is "force-power". */
function slotXwsKey(slot: string): string {
  return slot.toLowerCase().replace(/\s+/g, '-');
}

/**
 * A ship's upgrades by XWS slot key. Each is keyed by its own first slot, not the pilot slot it
 * sits in, so an upgrade that takes two slots is listed once. A standard loadout's upgrades are part of
 * the pilot, so they are left out.
 */
function xwsUpgrades(squadShip: SquadShip): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (squadShip.pilot.standardLoadout.length > 0) {
    return result;
  }
  for (const upgrade of Object.values(squadShip.upgrades)) {
    const [slot] = upgrade.slots;
    if (slot) {
      const key = slotXwsKey(slot);
      result[key] = [...(result[key] ?? []), upgrade.xws];
    }
  }
  return result;
}

function xwsPilot(squadShip: SquadShip, points: PointsIndex, factionXws: string): XwsPilot {
  const upgrades = xwsUpgrades(squadShip);
  const isStandard = squadShip.pilot.standardLoadout.length > 0;
  return {
    id: squadShip.pilot.xws,
    points:
      (points.pilots.get(squadShip.pilot.xws)?.cost ?? 0) +
      (isStandard ? 0 : getLoadoutPoints(squadShip, points, factionXws)),
    ship: squadShip.ship.xws,
    ...(Object.keys(upgrades).length > 0 && { upgrades }),
  };
}

/**
 * The list as XWS. XWS has no field for a points version, so none is written. A pilot's points
 * include its upgrades, and the list's points are the pilots' together.
 */
export function listToXws({ faction, points, squad }: ListXwsInput): XwsList {
  const factionXws = FACTION_XWS[faction];
  const pilots = squad.map((squadShip) => xwsPilot(squadShip, points, factionXws));
  return {
    faction: factionXws,
    pilots,
    points: pilots.reduce((total, pilot) => total + pilot.points, 0),
    version: XWS_VERSION,
  };
}
