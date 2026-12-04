import { v4 as uuidv4 } from 'uuid';

import type { EquippedSlot } from '@/rules/upgradeRules';

import { createAppSlice } from './createAppSlice';

import type { PayloadAction } from '@reduxjs/toolkit';

import type { ListState, ShipId, ShipState } from '@/types/state';

const initialState: ListState = {
  shipOrder: [],
  ships: {},
};

function createNewShip(): ShipState {
  return { id: uuidv4(), upgrades: {} };
}

function addShipToState(state: ListState, newShip: ShipState): ListState {
  return {
    shipOrder: state.shipOrder.concat(newShip.id),
    ships: {
      ...state.ships,
      [newShip.id]: newShip,
    },
  };
}

const reducers = {
  addShip: (state: ListState) => addShipToState(state, createNewShip()),
  choosePilot: (
    state: ListState,
    action: PayloadAction<{ pilotXws: string | undefined; shipId: ShipId }>
  ) => {
    const ship = state.ships[action.payload.shipId];
    if (!ship) {
      return;
    }
    ship.pilotXws = action.payload.pilotXws;
    ship.upgrades = {};
  },
  choosePlatform: (
    state: ListState,
    action: PayloadAction<{ platformXws: string | undefined; shipId: ShipId }>
  ) => {
    const ship = state.ships[action.payload.shipId];
    if (!ship) {
      return;
    }
    ship.platformXws = action.payload.platformXws;
    ship.pilotXws = undefined;
    ship.upgrades = {};
  },
  chooseUpgrades: (
    state: ListState,
    action: PayloadAction<{ shipId: ShipId; upgrades: Record<string, string> }>
  ) => {
    const ship = state.ships[action.payload.shipId];
    if (!ship) {
      return;
    }
    ship.upgrades = action.payload.upgrades;
  },
  deleteShip: (state: ListState, action: PayloadAction<ShipId>) => {
    const { [action.payload]: _, ...ships } = state.ships;
    state.ships = ships;
    state.shipOrder = state.shipOrder.filter((id) => id !== action.payload);
  },
  newList: () => addShipToState(initialState, createNewShip()),
  removeUpgrades: (state: ListState, action: PayloadAction<EquippedSlot[]>) => {
    for (const { shipId, slotId } of action.payload) {
      const ship = state.ships[shipId];
      if (ship) {
        const { [slotId]: _, ...upgrades } = ship.upgrades;
        ship.upgrades = upgrades;
      }
    }
  },
};

const listSlice = createAppSlice({
  initialState,
  name: 'list',
  reducers,
});

export default listSlice.reducer;
export const {
  addShip,
  choosePilot,
  choosePlatform,
  chooseUpgrades,
  deleteShip,
  newList,
  removeUpgrades,
} = listSlice.actions;
