import type { ManeuverGrant } from '@/gen/xwa/cards/v1/cards_pb';

import type { SquadShip } from '@/types/squad';
import type { ValueOf } from '@/types/utility';

export const DIFFICULTY = {
  B: 'blue',
  P: 'purple',
  R: 'red',
  W: 'white',
} as const;

export type Difficulty = ValueOf<typeof DIFFICULTY>;

/** Glyph name in `xwing-miniatures.css` (`xwing-miniatures-font-<icon>`) for each bearing code. */
export const BEARING_ICON = {
  A: 'reversebankleft',
  B: 'bankleft',
  D: 'reversestraight',
  E: 'trollleft',
  F: 'straight',
  K: 'kturn',
  L: 'sloopleft',
  N: 'bankright',
  O: 'stop',
  P: 'sloopright',
  R: 'trollright',
  S: 'reversebankright',
  T: 'turnleft',
  Y: 'turnright',
} as const;

export type BearingCode = keyof typeof BEARING_ICON;

/** Bearings from left to right, as on the printed dial. */
const BEARING_ORDER: BearingCode[] = [
  'E',
  'L',
  'T',
  'B',
  'F',
  'N',
  'Y',
  'P',
  'R',
  'K',
  'O',
  'A',
  'D',
  'S',
];

export interface Maneuver {
  bearing: BearingCode;
  difficulty: Difficulty;
  icon: ValueOf<typeof BEARING_ICON>;
  /** Whether this maneuver, as it is now, is not on the printed dial. */
  isChanged: boolean;
  speed: number;
}

export interface DialGrid {
  /** The bearings that at least one maneuver uses, in dial order. */
  bearings: BearingCode[];
  /** One row per speed, in the order of `speeds`; one cell per bearing, `null` if none. */
  rows: (Maneuver | null)[][];
  /** The speeds the dial has, fastest first. */
  speeds: number[];
}

const MANEUVER_CODE = /^(\d)([A-Z])([A-Z])$/;

function isBearing(code: string): code is BearingCode {
  return code in BEARING_ICON;
}

function isDifficulty(code: string): code is keyof typeof DIFFICULTY {
  return code in DIFFICULTY;
}

function parseManeuver(code: string, printed: ReadonlySet<string>): Maneuver | undefined {
  const [, speed = '', bearing = '', difficulty = ''] = MANEUVER_CODE.exec(code) ?? [];
  if (!isBearing(bearing) || !isDifficulty(difficulty)) {
    return undefined;
  }
  return {
    bearing,
    difficulty: DIFFICULTY[difficulty],
    icon: BEARING_ICON[bearing],
    isChanged: !printed.has(code),
    speed: Number(speed),
  };
}

/** Difficulty codes a grant can move between, easiest first. Purple never changes. */
const GRANTABLE_DIFFICULTIES = ['B', 'W', 'R'];

function applyGrantsToManeuver(code: string, grants: readonly ManeuverGrant[]): string {
  const [, speed = '', bearing = '', difficulty = ''] = MANEUVER_CODE.exec(code) ?? [];
  const index = GRANTABLE_DIFFICULTIES.indexOf(difficulty);
  if (index < 0) {
    return code;
  }
  const amount = grants
    .filter(
      (grant) =>
        (grant.speeds.length === 0 || grant.speeds.includes(Number(speed))) &&
        (grant.bearings.length === 0 || grant.bearings.includes(bearing))
    )
    .reduce((sum, grant) => sum + grant.amount, 0);
  const next = Math.min(Math.max(index + amount, 0), GRANTABLE_DIFFICULTIES.length - 1);
  return `${speed}${bearing}${GRANTABLE_DIFFICULTIES[next]}`;
}

/**
 * The dial with the grants' difficulty changes applied, e.g. a -1 turns a red maneuver white. The
 * changes to a maneuver are added up before it is held between blue and red, so grant order
 * doesn't matter.
 */
export function applyManeuverGrants(
  dial: readonly string[],
  grants: readonly ManeuverGrant[]
): string[] {
  return dial.map((code) => applyGrantsToManeuver(code, grants));
}

/** The dial before grants: the pilot's own if it has one, else the ship's. */
export function getBaseDial({ pilot, ship }: Pick<SquadShip, 'pilot' | 'ship'>): string[] {
  return pilot.dial.length > 0 ? pilot.dial : ship.dial;
}

/** The ship's dial in a list: its base dial with the equipped upgrades' maneuver grants applied. */
export function getShipDial(squadShip: SquadShip): string[] {
  const grants = Object.values(squadShip.upgrades).flatMap(
    (upgrade) => upgrade.grants?.maneuvers ?? []
  );
  return applyManeuverGrants(getBaseDial(squadShip), grants);
}

/**
 * Turns a ship's dial, e.g. `["1TW", "2BB"]` (speed, bearing, difficulty), into a grid. A code it
 * doesn't know is left out, so new data can't break rendering. A maneuver that is not in
 * `printedDial` is marked changed.
 */
export function getDialGrid(
  dial: readonly string[],
  printedDial: readonly string[] = dial
): DialGrid {
  const printed = new Set(printedDial);
  const maneuvers = dial
    .map((code) => parseManeuver(code, printed))
    .filter((maneuver) => maneuver !== undefined);
  const speeds = [...new Set(maneuvers.map((maneuver) => maneuver.speed))].sort((a, b) => b - a);
  const bearings = BEARING_ORDER.filter((bearing) =>
    maneuvers.some((maneuver) => maneuver.bearing === bearing)
  );
  const rows = speeds.map((speed) =>
    bearings.map(
      (bearing) =>
        maneuvers.find((maneuver) => maneuver.speed === speed && maneuver.bearing === bearing) ??
        null
    )
  );
  return { bearings, rows, speeds };
}
