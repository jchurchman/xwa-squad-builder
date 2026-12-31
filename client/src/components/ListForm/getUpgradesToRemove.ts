import { getDisallowedUpgrades } from '@/rules/upgradeRules';

import type { Format } from '@/types/format';
import type { PointsIndex } from '@/types/points';
import type { SquadShip } from '@/types/squad';

interface RemovalInput {
  factionXws: string;
  format: Format;
  isFetching: boolean;
  isLoading: boolean;
  points: PointsIndex;
  squad: SquadShip[];
}

/**
 * The upgrades to remove from the list now. None while cards load or the faction's ships refetch,
 * because the squad may then be the previous faction's list checked against the new faction
 * (RTK Query keeps `isLoading` false and returns the old data during a refetch).
 */
export function getUpgradesToRemove({
  factionXws,
  format,
  isFetching,
  isLoading,
  points,
  squad,
}: RemovalInput) {
  return isLoading || isFetching ? [] : getDisallowedUpgrades(squad, points, factionXws, format);
}
