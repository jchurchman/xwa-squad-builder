import { useMemo } from 'react';

import type { Upgrade } from '@/gen/xwa/cards/v1/cards_pb';
import { useSquad } from '@/hooks/useSquad';
import { getClaimedSlots, getShipSlots, type ShipSlot } from '@/rules/upgradeRules';

export interface UpgradeSlotDisplay extends ShipSlot {
  /** Name of the upgrade in another slot that also occupies this one. */
  claimedBy?: string;
}

const NO_SLOTS: UpgradeSlotDisplay[] = [];
const NO_UPGRADES: Upgrade[] = [];

/** The slots to show for a ship, or its fixed upgrades if the pilot has a standard loadout. */
export function useShipUpgradesForm({ shipId }: { shipId: string }) {
  const { squad } = useSquad();
  const squadShip = squad.find((s) => s.id === shipId);

  return useMemo(() => {
    if (!squadShip) {
      return { slots: NO_SLOTS, standardLoadout: NO_UPGRADES };
    }
    if (squadShip.pilot.standardLoadout.length > 0) {
      return { slots: NO_SLOTS, standardLoadout: Object.values(squadShip.upgrades) };
    }

    const slots = getShipSlots(squadShip.slots);
    const claimed = getClaimedSlots(slots, squadShip.upgrades);
    return {
      slots: slots.map((slot) => {
        const claimant = claimed[slot.id];
        return { ...slot, claimedBy: claimant ? squadShip.upgrades[claimant]?.name : undefined };
      }),
      standardLoadout: NO_UPGRADES,
    };
  }, [squadShip]);
}
