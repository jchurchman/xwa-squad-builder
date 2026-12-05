import { v4 as uuidv4 } from 'uuid';

import { createAppSlice } from './createAppSlice';

import type { PayloadAction } from '@reduxjs/toolkit';

import type { EquippedSlot } from '@/types/squad';
import type { ListState, ShipChoices, ShipId, ShipState } from '@/types/state';

const EMPTY_LIST: ListState = {
  shipOrder: [],
  ships: {},
};

function createNewShip(choices: ShipChoices = { upgrades: {} }): ShipState {
  return { ...choices, id: uuidv4() };
}

/** A list of the given ships, or of one empty ship if there are none, so the form has a row. */
function createList(ships: ShipChoices[]): ListState {
  const newShips = ships.length > 0 ? ships.map(createNewShip) : [createNewShip()];
  return newShips.reduce(addShipToState, EMPTY_LIST);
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
    const shipOrder = state.shipOrder.filter((id) => id !== action.payload);
    return shipOrder.length > 0 ? { shipOrder, ships } : createList([]);
  },
  loadList: (_state: ListState, action: PayloadAction<ShipChoices[]>) => createList(action.payload),
  newList: () => createList([]),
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
  initialState: () => createList([]),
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
  loadList,
  newList,
  removeUpgrades,
} = listSlice.actions;
