import { useEffect, useMemo } from 'react';

import { useAppDispatch } from '@/hooks/state';
import { useSquad } from '@/hooks/useSquad';
import { getDisallowedUpgrades } from '@/rules/upgradeRules';
import { removeUpgrades } from '@/state/slices/listSlice';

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
