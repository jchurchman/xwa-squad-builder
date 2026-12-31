import { usePilotSelect } from './usePilotSelect';
import { usePlatformSelect } from './usePlatformSelect';
import { useShipDial } from './useShipDial';
import { useShipLoadout } from './useShipLoadout';

export function useShipForm({ shipId }: { shipId: string }) {
  const platform = usePlatformSelect({ shipId });
  const pilot = usePilotSelect({ shipId });
  const loadout = useShipLoadout({ shipId });
  const dial = useShipDial({ shipId });

  return {
    dial,
    loadout,
    pilot,
    platform,
  };
}
