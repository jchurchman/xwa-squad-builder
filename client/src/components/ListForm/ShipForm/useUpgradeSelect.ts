import { useCallback, useMemo } from 'react';

import { useAppDispatch, useAppSelector } from '@/hooks/state';
import { useSquad } from '@/hooks/useSquad';
import { getUpgradeCost } from '@/rules/pointsRules';
import { chooseFittedUpgrade, getPilotSlots, getUpgradeOptions } from '@/rules/upgradeRules';
import { selectShipById } from '@/state/selectors/list';
import { chooseUpgrades } from '@/state/slices/listSlice';
import { withPoints } from '@/strings/points';
import { withDisallowedChoice } from '@/utils/withDisallowedChoice';

import { upgradeCardText } from './cardParagraphs';

import type { Slot } from '@/types/slot';

interface UpgradeSelectArgs {
  shipId: string;
  slotId: string;
  slotType: Slot;
}

export function useUpgradeSelect({ shipId, slotId, slotType }: UpgradeSelectArgs) {
  const dispatch = useAppDispatch();
  const { factionXws, format, isLoading, points, squad, upgrades, upgradesByXws } = useSquad();
  const choices = useAppSelector((state) => selectShipById(state, shipId)?.upgrades);
  const selected = choices?.[slotId];
  const pilot = squad.find((ship) => ship.id === shipId)?.pilot;
  const current = selected ? upgradesByXws.get(selected) : undefined;

  const options = useMemo(() => {
    const context = { factionXws, format, shipId, slotId, squad };
    const legal = getUpgradeOptions(upgrades, slotType, context, points).map((upgrade) => ({
      label: withPoints(upgrade.name, getUpgradeCost(points, upgrade.xws, factionXws)),
      value: upgrade.xws,
    }));
    return withDisallowedChoice(legal, current && { label: current.name, value: current.xws });
  }, [current, factionXws, format, points, shipId, slotId, slotType, squad, upgrades]);

  const onSelect = useCallback(
    (upgradeXws?: string) => {
      if (!pilot || !choices) {
        return;
      }
      const pilotSlots = getPilotSlots(pilot, points.pilots.get(pilot.xws)?.slots ?? []);
      const upgrades = chooseFittedUpgrade(pilotSlots, choices, slotId, upgradeXws, upgradesByXws);
      dispatch(chooseUpgrades({ shipId, upgrades }));
    },
    [choices, dispatch, pilot, points, shipId, slotId, upgradesByXws]
  );

  const text = useMemo(() => (current ? upgradeCardText(current) : []), [current]);

  return { isLoading, onClear: onSelect, onSelect, options, selected, text };
}
