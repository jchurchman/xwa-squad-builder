import { FACTION_XWS } from '@/constants';
import { isFaction } from '@/utils/isFaction';

import { listStateToUrlParam } from './listUrl';

import type { Faction } from '@/types/faction';
import type { ListState, ShipState } from '@/types/state';
import type { ValueOf } from '@/types/utility';

export const XWS_IMPORT_ERROR = {
  INVALID_JSON: 'invalid-json',
  NO_PILOTS: 'no-pilots',
  UNKNOWN_FACTION: 'unknown-faction',
} as const;

export type XwsImportError = ValueOf<typeof XWS_IMPORT_ERROR>;

/** An imported list as a list URL parameter (docs/architecture.md, D7), with the faction it is for. */
export type XwsImportResult =
  | { error: XwsImportError; ok: false }
  | { faction: Faction; ok: true; param: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The list URL separates ships and upgrades with "_" and ".", so an ID holding either would split. No card ID does; the changed ID is reported as not found. */
function urlSafe(xws: string): string {
  return xws.replace(/[._]/g, '-');
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item !== '')
    : [];
}

/** The upgrade IDs of an XWS pilot, in slot order as written. Slot keys are not used: placing finds the slot. */
function pilotUpgradeXws(pilot: Record<string, unknown>): string[] {
  return isRecord(pilot.upgrades)
    ? Object.values(pilot.upgrades).flatMap(strings).map(urlSafe)
    : [];
}

/**
 * Reads XWS JSON (https://github.com/elistevens/xws-spec) as the list URL parameter for its
 * faction, so an import loads the way a shared link does and reports what it left out the same way.
 * Pilots without an ID are skipped; which IDs name real cards is decided when the list loads.
 */
export function xwsToListUrl(text: string): XwsImportResult {
  let xws: unknown;
  try {
    xws = JSON.parse(text);
  } catch {
    return { error: XWS_IMPORT_ERROR.INVALID_JSON, ok: false };
  }
  if (!isRecord(xws)) {
    return { error: XWS_IMPORT_ERROR.INVALID_JSON, ok: false };
  }
  const faction = Object.keys(FACTION_XWS).find(
    (key) => isFaction(key) && FACTION_XWS[key] === xws.faction
  );
  if (!isFaction(faction)) {
    return { error: XWS_IMPORT_ERROR.UNKNOWN_FACTION, ok: false };
  }
  const pilots = Array.isArray(xws.pilots) ? xws.pilots.filter(isRecord) : [];
  const ships: ShipState[] = [];
  for (const pilot of pilots) {
    if (typeof pilot.id === 'string' && pilot.id !== '') {
      const upgradeXws = pilotUpgradeXws(pilot);
      ships.push({
        id: String(ships.length),
        pilotXws: urlSafe(pilot.id),
        upgrades: Object.fromEntries(upgradeXws.map((xws, index) => [String(index), xws])),
      });
    }
  }
  if (ships.length === 0) {
    return { error: XWS_IMPORT_ERROR.NO_PILOTS, ok: false };
  }
  const list: ListState = {
    shipOrder: ships.map((ship) => ship.id),
    ships: Object.fromEntries(ships.map((ship) => [ship.id, ship])),
  };
  return { faction, ok: true, param: listStateToUrlParam(list) };
}
