import { useMemo } from 'react';

import { useSquad } from '@/hooks/useSquad';
import { getDialGrid } from '@/rules/dialRules';

/** The base dial of the ship's platform. Undefined without a pilot, or if the ship has no dial. */
export function useShipDial({ shipId }: { shipId: string }) {
  const { squad } = useSquad();
  const dial = squad.find((s) => s.id === shipId)?.ship.dial;

  return useMemo(() => {
    const grid = dial && getDialGrid(dial);
    return grid && grid.speeds.length > 0 ? grid : undefined;
  }, [dial]);
}
