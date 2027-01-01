import { useMemo } from 'react';

import { useSquad } from '@/hooks/useSquad';
import { getBaseDial, getDialGrid, getShipDial } from '@/rules/dialRules';

/**
 * The ship's dial with its equipped upgrades' grants applied, marking what differs from the
 * base dial (the pilot's own, else the platform's). Undefined without a pilot, or if the ship has no dial.
 */
export function useShipDial({ shipId }: { shipId: string }) {
  const { squad } = useSquad();
  const squadShip = squad.find((s) => s.id === shipId);

  return useMemo(() => {
    const grid = squadShip && getDialGrid(getShipDial(squadShip), getBaseDial(squadShip));
    return grid && grid.speeds.length > 0 ? grid : undefined;
  }, [squadShip]);
}
