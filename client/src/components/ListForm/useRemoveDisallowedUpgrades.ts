import { useEffect, useMemo } from 'react';

import { useAppDispatch } from '@/hooks/state';
import { useSquad } from '@/hooks/useSquad';
import { removeUpgrades } from '@/state/slices/listSlice';

import { getUpgradesToRemove } from './getUpgradesToRemove';

export function useRemoveDisallowedUpgrades() {
  const dispatch = useAppDispatch();
  const { factionXws, format, isFetching, isLoading, points, squad } = useSquad();

  const disallowed = useMemo(
    () => getUpgradesToRemove({ factionXws, format, isFetching, isLoading, points, squad }),
    [factionXws, format, isFetching, isLoading, points, squad]
  );

  useEffect(() => {
    if (disallowed.length > 0) {
      dispatch(removeUpgrades(disallowed));
    }
  }, [disallowed, dispatch]);
}
