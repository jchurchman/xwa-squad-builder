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

function parseManeuver(code: string): Maneuver | undefined {
  const [, speed = '', bearing = '', difficulty = ''] = MANEUVER_CODE.exec(code) ?? [];
  if (!isBearing(bearing) || !isDifficulty(difficulty)) {
    return undefined;
  }
  return {
    bearing,
    difficulty: DIFFICULTY[difficulty],
    icon: BEARING_ICON[bearing],
    speed: Number(speed),
  };
}

/**
 * Turns a ship's dial, e.g. `["1TW", "2BB"]` (speed, bearing, difficulty), into a grid. A code it
 * doesn't know is left out, so new data can't break rendering.
 */
export function getDialGrid(dial: readonly string[]): DialGrid {
  const maneuvers = dial.map(parseManeuver).filter((maneuver) => maneuver !== undefined);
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
