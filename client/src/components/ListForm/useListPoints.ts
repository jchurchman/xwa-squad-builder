import { useMemo } from 'react';

import { useSquad } from '@/hooks/useSquad';
import { getListPoints } from '@/rules/pointsRules';

/** The list's pilot points and the most the points version allows. */
export function useListPoints() {
  const { points, squad } = useSquad();
  const total = useMemo(() => getListPoints(squad, points), [squad, points]);

  return { max: points.maxListPoints, total };
}
