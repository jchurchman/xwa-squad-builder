import type { Ship, Upgrade } from '@/gen/xwa/cards/v1/cards_pb';
import { listStateToSquad } from '@/hooks/useSquad';
import { getDisallowedUpgrades } from '@/rules/upgradeRules';

import type { Format } from '@/types/format';
import type { PointsIndex } from '@/types/points';
import type { ListState, ShipChoices } from '@/types/state';

/**
 * The names of the upgrades `useRemoveDisallowedUpgrades` will remove from a list just loaded from
 * a link, so the player can be told. Checked on the decoded ships, not on later edits.
 */
export function getRemovedOnLoad(
  loaded: ShipChoices[],
  ships: Ship[],
  upgradesByXws: Map<string, Upgrade>,
  points: PointsIndex,
  factionXws: string,
  format: Format
): string[] {
  const list: ListState = { shipOrder: [], ships: {} };
  loaded.forEach((choices, index) => {
    const id = String(index);
    list.shipOrder.push(id);
    list.ships[id] = { ...choices, id };
  });
  const squad = listStateToSquad(list, ships, upgradesByXws, points);
  const names = getDisallowedUpgrades(squad, points, factionXws, format).flatMap(
    ({ shipId, slotId }) => {
      const upgrade = squad.find((squadShip) => squadShip.id === shipId)?.upgrades[slotId];
      return upgrade ? [upgrade.name] : [];
    }
  );
  return [...new Set(names)];
}
