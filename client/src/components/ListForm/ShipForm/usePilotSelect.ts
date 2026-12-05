import { useCallback, useMemo } from 'react';

import { useAppDispatch, useAppSelector } from '@/hooks/state';
import { useFactionShips } from '@/hooks/useFactionShips';
import { usePointsVersion } from '@/hooks/usePointsVersion';
import { useTypedParams } from '@/hooks/useTypedParams';
import { isPilotLegal } from '@/rules/pointsRules';
import { selectShipById } from '@/state/selectors/list';
import { choosePilot } from '@/state/slices/listSlice';
import { withPoints } from '@/strings/points';
import { withDisallowedChoice } from '@/utils/withDisallowedChoice';

import { pilotCardText } from './cardParagraphs';

export function usePilotSelect({ shipId }: { shipId: string }) {
  const dispatch = useAppDispatch();

  const { ships } = useFactionShips();
  const { points } = usePointsVersion();
  const { format } = useTypedParams();
  const ship = useAppSelector((state) => selectShipById(state, shipId));

  const pilots = useMemo(
    () => ships.find((s) => s.xws === ship?.platformXws)?.pilots ?? [],
    [ships, ship?.platformXws]
  );
  const current = pilots.find((pilot) => pilot.xws === ship?.pilotXws);

  const options = useMemo(() => {
    const legal = pilots
      .filter((pilot) => isPilotLegal(points, pilot.xws, format))
      .map((pilot) => ({
        label: withPoints(pilot.name, points.pilots.get(pilot.xws)?.cost),
        value: pilot.xws,
      }));
    return withDisallowedChoice(legal, current && { label: current.name, value: current.xws });
  }, [current, format, pilots, points]);

  const onSelect = useCallback(
    (pilotXws?: string) => {
      dispatch(choosePilot({ pilotXws, shipId }));
    },
    [dispatch, shipId]
  );

  const text = useMemo(() => (current ? pilotCardText(current) : []), [current]);

  return { onClear: onSelect, onSelect, options, selected: ship?.pilotXws, text };
}
