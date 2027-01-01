import { useMemo } from 'react';

import { FACTION_XWS } from '@/constants';
import type { Pilot, Ship, Upgrade } from '@/gen/xwa/cards/v1/cards_pb';
import { fitUpgradesToGrantedSlots, getPilotSlots } from '@/rules/upgradeRules';
import { selectList } from '@/state/selectors/list';

import { useAppSelector } from './state';
import { useFactionShips } from './useFactionShips';
import { usePointsVersion } from './usePointsVersion';
import { useTypedParams } from './useTypedParams';
import { useUpgrades } from './useUpgrades';

import type { PointsIndex } from '@/types/points';
import type { SquadShip } from '@/types/squad';
import type { ListState, ShipState } from '@/types/state';

const STANDARD_LOADOUT_SLOT_PREFIX = 'standard-';

/** The ship's upgrades by slot ID: the pilot's standard loadout if it has one, else those chosen. */
function resolveUpgrades(
  pilot: Pilot,
  shipState: ShipState,
  upgradesByXws: Map<string, Upgrade>
): Record<string, Upgrade> {
  const upgrades: Record<string, Upgrade> = {};
  if (pilot.standardLoadout.length > 0) {
    pilot.standardLoadout.forEach((xws, index) => {
      const upgrade = upgradesByXws.get(xws);
      if (upgrade) {
        upgrades[`${STANDARD_LOADOUT_SLOT_PREFIX}${index}`] = upgrade;
      }
    });
  } else {
    for (const [slotId, xws] of Object.entries(shipState.upgrades)) {
      const upgrade = upgradesByXws.get(xws);
      if (upgrade) {
        upgrades[slotId] = upgrade;
      }
    }
  }
  return upgrades;
}

/**
 * Resolves the list's XWS IDs to cards, with slots from the points version plus those the equipped
 * upgrades grant. Upgrades left without a slot are dropped. Ships without a chosen pilot are left
 * out.
 */
export function listStateToSquad(
  list: ListState,
  ships: Ship[],
  upgradesByXws: Map<string, Upgrade>,
  points: PointsIndex
): SquadShip[] {
  return list.shipOrder.flatMap((shipId) => {
    const shipState = list.ships[shipId];
    if (!shipState) {
      return [];
    }
    const ship = ships.find((s) => s.xws === shipState.platformXws);
    const pilot = ship?.pilots.find((p) => p.xws === shipState.pilotXws);
    if (!ship || !pilot) {
      return [];
    }

    const upgrades = resolveUpgrades(pilot, shipState, upgradesByXws);
    const pilotSlots = getPilotSlots(pilot, points.pilots.get(pilot.xws)?.slots ?? []);
    if (pilot.standardLoadout.length > 0) {
      return [{ id: shipId, pilot, ship, slots: pilotSlots, upgrades }];
    }
    const fitted = fitUpgradesToGrantedSlots(pilotSlots, upgrades);
    return [{ id: shipId, pilot, ship, slots: fitted.slots, upgrades: fitted.upgrades }];
  });
}

/**
 * The current faction's squad resolved to cards, plus every upgrade card and the points version.
 * `isFetching` is true while the faction's ships load, when `squad` may still hold the previous
 * faction's list and ships.
 */
export function useSquad() {
  const { faction, format } = useTypedParams();
  const ships = useFactionShips();
  const { upgrades, upgradesByXws, ...upgradesQuery } = useUpgrades();
  const { points, ...pointsQuery } = usePointsVersion();
  const list = useAppSelector(selectList);

  const squad = useMemo(
    () => listStateToSquad(list, ships.ships, upgradesByXws, points),
    [list, ships.ships, upgradesByXws, points]
  );

  return {
    factionXws: FACTION_XWS[faction],
    format,
    isFetching: ships.isFetching,
    isLoading: ships.isLoading || upgradesQuery.isLoading || pointsQuery.isLoading,
    points,
    squad,
    upgrades,
    upgradesByXws,
  };
}
