import type { Pilot, Ship, Upgrade } from '@/gen/xwa/cards/v1/cards_pb';

import type { Slot } from '@/types/slot';

/** A slot type and its index among slots of that type, e.g. "crew-1". */
export type SlotId = string;

export interface EquippedSlot {
  shipId: string;
  slotId: SlotId;
}

/** One ship in the squad, resolved to its cards. */
export interface SquadShip {
  id: string;
  pilot: Pilot;
  ship: Ship;
  /**
   * Upgrade slots from the points version plus any the ship ability grants, repeats included.
   * Empty for standard loadout pilots.
   */
  slots: Slot[];
  /** Equipped upgrades by slot. Standard loadout upgrades are keyed by their own IDs. */
  upgrades: Record<SlotId, Upgrade>;
}
