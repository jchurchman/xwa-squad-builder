import type { Faction } from '@/types/faction';

/** Faction IDs. URL-safe, and also the faction's CSS class and icon name. */
export const FACTION = {
  EMPIRE: 'galactic-empire',
  FIRST_ORDER: 'first-order',
  REBELS: 'rebel-alliance',
  REPUBLIC: 'galactic-republic',
  RESISTANCE: 'resistance',
  SCUM: 'scum-and-villainy',
  SEPARATISTS: 'separatist-alliance',
} as const;

// Maps faction IDs to the XWS faction IDs the backend expects.
export const FACTION_XWS: Record<Faction, string> = Object.freeze({
  [FACTION.EMPIRE]: 'galacticempire',
  [FACTION.FIRST_ORDER]: 'firstorder',
  [FACTION.REBELS]: 'rebelalliance',
  [FACTION.REPUBLIC]: 'galacticrepublic',
  [FACTION.RESISTANCE]: 'resistance',
  [FACTION.SCUM]: 'scumandvillainy',
  [FACTION.SEPARATISTS]: 'separatistalliance',
});

/** List formats. URL-safe, and the format names points versions use (docs/architecture.md, D4). */
export const FORMAT = {
  EPIC: 'epic',
  EXTENDED: 'extended',
  STANDARD: 'standard',
} as const;

// The formats XWA points offer, in display order. XWA's data also flags Extended legality, but XWA
// plays only Standard and Epic. AMG offers all three; switch this along with POINTS_SOURCE.
export const FORMAT_ORDER = Object.freeze([FORMAT.STANDARD, FORMAT.EPIC]);

// The query parameter that holds the list's format, e.g. "?format=extended".
export const FORMAT_PARAM = 'format';
