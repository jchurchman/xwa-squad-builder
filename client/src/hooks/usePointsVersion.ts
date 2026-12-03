import { useMemo } from 'react';

import { indexPointsVersion } from '@/rules/pointsRules';
import { useGetPointsVersionQuery } from '@/state/slices/apiSlice';

// TODO: Take the points source from a query parameter, defaulting to the latest XWA version, so
// AMG's points stay reachable.
const POINTS_SOURCE = 'xwa';

/** The points source's newest published points version. Every caller shares one cached query. */
export function usePointsVersion() {
  const { data, isError, isLoading } = useGetPointsVersionQuery(POINTS_SOURCE);
  const points = useMemo(() => indexPointsVersion(data), [data]);

  return { isError, isLoading, points };
}
