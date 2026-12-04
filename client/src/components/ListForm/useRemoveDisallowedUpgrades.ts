import { useEffect, useMemo } from 'react';

import { useAppDispatch } from '@/hooks/state';
import { useSquad } from '@/hooks/useSquad';
import { getDisallowedUpgrades } from '@/rules/upgradeRules';
import { removeUpgrades } from '@/state/slices/listSlice';

/**
 * Removes equipped upgrades from the list as soon as a change to the squad makes them illegal, e.g.
 * 0-0-0 when Darth Vader leaves a non-Scum list (docs/architecture.md, D8).
 */
export function useRemoveDisallowedUpgrades() {
  const dispatch = useAppDispatch();
  const { factionXws, format, isLoading, points, squad } = useSquad();

  const disallowed = useMemo(
    () => (isLoading ? [] : getDisallowedUpgrades(squad, points, factionXws, format)),
    [factionXws, format, isLoading, points, squad]
  );

  useEffect(() => {
    if (disallowed.length > 0) {
      dispatch(removeUpgrades(disallowed));
    }
  }, [disallowed, dispatch]);
}
