import { useCallback, useMemo } from 'react';

import { useAppDispatch, useAppSelector } from '@/hooks/state';
import { useFactionShips } from '@/hooks/useFactionShips';
import { useSquad } from '@/hooks/useSquad';
import { isPilotLegal } from '@/rules/pointsRules';
import { fitsRestrictedListAsPilot } from '@/rules/upgradeRules';
import { selectShipById } from '@/state/selectors/list';
import { choosePilot } from '@/state/slices/listSlice';
import { withPoints } from '@/strings/points';
import { withDisallowedChoice } from '@/utils/withDisallowedChoice';

import { pilotCardText } from './cardParagraphs';

export function usePilotSelect({ shipId }: { shipId: string }) {
  const dispatch = useAppDispatch();

  const { ships } = useFactionShips();
  const { factionXws, format, points, squad, upgradesByXws } = useSquad();
  const ship = useAppSelector((state) => selectShipById(state, shipId));

  const pilots = useMemo(
    () => ships.find((s) => s.xws === ship?.platformXws)?.pilots ?? [],
    [ships, ship?.platformXws]
  );
  const current = pilots.find((pilot) => pilot.xws === ship?.pilotXws);

  const options = useMemo(() => {
    const context = { factionXws, points, squad, upgradesByXws };
    const legal = pilots
      .filter(
        (pilot) =>
          isPilotLegal(points, pilot.xws, format) &&
          fitsRestrictedListAsPilot(pilot, shipId, context)
      )
      .map((pilot) => ({
        label: withPoints(pilot.name, points.pilots.get(pilot.xws)?.cost),
        value: pilot.xws,
      }));
    return withDisallowedChoice(legal, current && { label: current.name, value: current.xws });
  }, [current, factionXws, format, pilots, points, shipId, squad, upgradesByXws]);

  const onSelect = useCallback(
    (pilotXws?: string) => {
      dispatch(choosePilot({ pilotXws, shipId }));
    },
    [dispatch, shipId]
  );

  const text = useMemo(() => (current ? pilotCardText(current) : []), [current]);

  return { onClear: onSelect, onSelect, options, selected: ship?.pilotXws, text };
}
